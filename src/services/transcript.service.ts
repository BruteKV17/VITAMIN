import type {
  TranscriptErrorCode,
  TranscriptProvider,
  TranscriptProviderContext,
  TranscriptResult,
  TranscriptSegment,
} from '@/types/course';

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_POLL_TIMEOUT_MS = 120_000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;

/**
 * Helper to create a timeout-scoped AbortController that also mirrors an optional
 * external cancellation signal, preserving caller cancellation without truncating
 * longer async polling phases.
 */
const createScopedAbort = (timeoutMs: number, parentSignal?: AbortSignal) => {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();

  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
};

/**
 * Optional server-side boundary for transcribing user-authorized audio sources.
 * Never downloads YouTube videos or extracts audio via unofficial methods.
 */
export interface AuthorizedAudioTranscriptionRequest {
  sourceType: 'authorized_audio_upload' | 'creator_audio_url';
  audioRef: string;
  languageHint?: string;
}

const unavailableResult = (
  errorCode: TranscriptErrorCode,
  reason: string,
  providerId?: string,
): TranscriptResult => ({
  available: false,
  source: 'unavailable',
  segments: [],
  rawText: '',
  hasTimestamps: false,
  errorCode,
  reason,
  ...(providerId ? { providerId } : {}),
});

/**
 * Parses timestamps like "01:23:45", "12:34", "00:05.200", or "00:05,200" into seconds.
 */
export const parseTimestampToSeconds = (raw: string): number | undefined => {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return undefined;

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return undefined;
};

/**
 * Parses SubRip (.srt) and WebVTT (.vtt) subtitle files into timestamped segments.
 */
export const parseSubtitleText = (content: string): TranscriptSegment[] => {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT.*$/gm, '');

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];
  const timeRangeRegex =
    /(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeLineIndex = lines.findIndex((line) => timeRangeRegex.test(line));
    if (timeLineIndex === -1) continue;

    const match = lines[timeLineIndex].match(timeRangeRegex);
    if (!match) continue;

    const startSeconds = parseTimestampToSeconds(match[1]);
    const endSeconds = parseTimestampToSeconds(match[2]);
    if (startSeconds !== undefined && endSeconds !== undefined && endSeconds < startSeconds) {
      throw new Error(
        `Invalid subtitle timestamp range (${match[1]} --> ${match[2]}): end time is before start time.`,
      );
    }

    const text = lines
      .slice(timeLineIndex + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (!text) continue;
    segments.push({ text, startSeconds, endSeconds });
  }

  return segments;
};

/**
 * Parses plain text or line-timestamped transcript text such as:
 *   [00:00] Introduction to vectors
 *   05:12 Matrix multiplication
 */
export const parsePlainTranscriptText = (content: string): TranscriptSegment[] => {
  const lines = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const leadingTimestampRegex = /^[\[(]?(\d{1,2}:\d{2}(?::\d{2})?)[\])]?\s*[-–:]?\s*(.+)$/;
  const segments: TranscriptSegment[] = [];

  for (const line of lines) {
    const match = line.match(leadingTimestampRegex);
    if (match) {
      const startSeconds = parseTimestampToSeconds(match[1]);
      segments.push({ text: match[2].trim(), startSeconds });
    } else {
      segments.push({ text: line });
    }
  }

  return segments;
};

const normalizeSegments = (raw: unknown[]): TranscriptSegment[] =>
  raw
    .filter((s): s is TranscriptSegment => Boolean(s && typeof (s as TranscriptSegment).text === 'string'))
    .map((s) => ({
      text: s.text.trim(),
      ...(typeof s.startSeconds === 'number' && Number.isFinite(s.startSeconds) && s.startSeconds >= 0
        ? { startSeconds: s.startSeconds }
        : {}),
      ...(typeof s.endSeconds === 'number' && Number.isFinite(s.endSeconds) && s.endSeconds >= 0
        ? { endSeconds: s.endSeconds }
        : {}),
    }))
    .filter((s) => s.text.length > 0);

/**
 * Provider 1: User-provided transcript fallback (.srt, .vtt, .txt upload or pasted text).
 */
export const userProvidedTranscriptProvider: TranscriptProvider = {
  id: 'user_provided',
  label: 'Provided transcript',
  isConfigured: (ctx) => Boolean(ctx.userProvidedText && ctx.userProvidedText.trim().length > 0),
  fetch: async (ctx) => {
    const trimmed = ctx.userProvidedText?.trim() ?? '';
    const isSubtitle =
      Boolean(ctx.uploadedFileName && /\.(srt|vtt)$/i.test(ctx.uploadedFileName)) ||
      /-->/.test(trimmed);

    let segments: TranscriptSegment[];
    try {
      segments = isSubtitle
        ? parseSubtitleText(trimmed)
        : parsePlainTranscriptText(trimmed);
    } catch (err) {
      return unavailableResult(
        'INVALID_TRANSCRIPT',
        err instanceof Error
          ? err.message
          : 'We could not read the timestamps in this transcript. Please check the file and try again.',
        'user_provided',
      );
    }

    if (segments.length === 0) {
      return unavailableResult(
        'INVALID_TRANSCRIPT',
        'We could not find readable text in the transcript you provided. Please try another file or paste plain text.',
        'user_provided',
      );
    }

    return {
      available: true,
      source: ctx.uploadedFileName ? 'user_upload' : 'user_paste',
      segments,
      rawText: segments.map((s) => s.text).join('\n'),
      hasTimestamps: segments.some((s) => typeof s.startSeconds === 'number'),
      providerId: 'user_provided',
    };
  },
};

/**
 * Resolves the transcript API base URL:
 * 1. Explicit `VITE_TRANSCRIPT_API_URL` (trailing slash stripped) when set.
 * 2. Same-origin `/api` in production builds so co-deployed Vercel apps still call `/api/transcript`.
 */
const resolveTranscriptBaseUrl = (): string | null => {
  const configured = import.meta.env.VITE_TRANSCRIPT_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  if (import.meta.env.PROD && typeof window !== 'undefined') {
    return `${window.location.origin}/api`;
  }
  return null;
};

/**
 * Provider 2: Authorized server-side caption retrieval provider.
 * Uses Firebase ID token for authentication; keeps all API credentials server-side.
 * Never exposes endpoint URLs or env variable names to end users.
 */
export const authorizedCaptionProvider: TranscriptProvider = {
  id: 'authorized_captions',
  label: 'Authorized captions',
  isConfigured: () => Boolean(resolveTranscriptBaseUrl()),
  fetch: async (ctx, signal) => {
    const endpoint = resolveTranscriptBaseUrl();
    if (!endpoint) {
      return unavailableResult(
        'TRANSCRIPT_UNAVAILABLE',
        "Vitamin couldn't access captions for this video.",
        'authorized_captions',
      );
    }

    const initialScoped = createScopedAbort(ctx.timeoutMs ?? DEFAULT_TIMEOUT_MS, signal);
    let response: Response;
    try {
      response = await fetch(
        `${endpoint}/transcript?videoId=${encodeURIComponent(ctx.videoId)}`,
        {
          method: 'GET',
          signal: initialScoped.signal,
          headers: {
            Accept: 'application/json',
            ...(ctx.idToken ? { Authorization: `Bearer ${ctx.idToken}` } : {}),
          },
        },
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return unavailableResult(
          'PROVIDER_TIMEOUT',
          'Fetching captions took too long. Please retry or provide a transcript to continue.',
          'authorized_captions',
        );
      }
      console.warn('[transcript] network request failed');
      return unavailableResult(
        'PROVIDER_UNAVAILABLE',
        'We could not reach the caption service right now. Please retry or add a transcript manually.',
        'authorized_captions',
      );
    } finally {
      initialScoped.cleanup();
    }

    try {
      if (response.status === 401 || response.status === 403) {
        let serverErrorCode: string | undefined;
        try {
          const errBody = (await response.json()) as { errorCode?: unknown };
          if (typeof errBody.errorCode === 'string') serverErrorCode = errBody.errorCode;
        } catch {
          // ignore non-JSON body
        }
        console.warn('[transcript] auth/permission response', {
          status: response.status,
          errorCode: serverErrorCode ?? 'UNKNOWN',
        });

        if (serverErrorCode === 'CREATOR_AUTH_REQUIRED') {
          return unavailableResult(
            'TRANSCRIPT_UNAVAILABLE',
            "This video has captions, but YouTube only lets the creator share them directly. Please upload or paste the transcript below.",
            'authorized_captions',
          );
        }

        return unavailableResult(
          'UNAUTHORIZED',
          'Your session could not be verified to access captions. Please sign in again and retry.',
          'authorized_captions',
        );
      }

      if (response.status === 402) {
        console.warn('[transcript] insufficient provider credits', { status: 402 });
        return unavailableResult(
          'PROVIDER_UNAVAILABLE',
          'Automatic caption processing is temporarily unavailable. Please try again later or add a transcript below.',
          'authorized_captions',
        );
      }

      if (response.status === 429) {
        console.warn('[transcript] rate/quota limit reached', { status: 429 });
        return unavailableResult(
          'PROVIDER_UNAVAILABLE',
          'You have reached your temporary caption request limit. Please try again later or add a transcript below.',
          'authorized_captions',
        );
      }

      if (response.status === 404) {
        let serverErrorCode: string | undefined;
        try {
          const errBody = (await response.json()) as { errorCode?: unknown };
          if (typeof errBody.errorCode === 'string') serverErrorCode = errBody.errorCode;
        } catch {
          // ignore non-JSON body
        }
        console.warn('[transcript] 404 response', {
          status: 404,
          errorCode: serverErrorCode ?? 'NOT_FOUND',
        });
        return unavailableResult(
          'TRANSCRIPT_UNAVAILABLE',
          "Vitamin couldn't access captions for this video.",
          'authorized_captions',
        );
      }

      if (response.status === 202) {
        const jobBody = (await response.json()) as { jobId?: unknown; lang?: unknown };
        if (typeof jobBody.jobId !== 'string' || !jobBody.jobId) {
          return unavailableResult(
            'PROVIDER_UNAVAILABLE',
            'The caption service returned an invalid processing job. Please retry.',
            'authorized_captions',
          );
        }

        const jobId = jobBody.jobId;
        const jobLang = typeof jobBody.lang === 'string' ? jobBody.lang : 'en';
        const pollUrl = `${endpoint.replace(/\/$/, '')}/transcriptJob?jobId=${encodeURIComponent(jobId)}&videoId=${encodeURIComponent(ctx.videoId)}&lang=${encodeURIComponent(jobLang)}`;
        const pollIntervalMs = ctx.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
        const pollBudgetMs = ctx.pollTimeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
        const pollDeadline = Date.now() + pollBudgetMs;

        while (Date.now() < pollDeadline) {
          if (signal.aborted) {
            return unavailableResult(
              'PROVIDER_TIMEOUT',
              'Fetching captions was cancelled or took too long. Please retry or provide a transcript to continue.',
              'authorized_captions',
            );
          }

          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, pollIntervalMs);
            signal.addEventListener(
              'abort',
              () => {
                clearTimeout(t);
                resolve();
              },
              { once: true },
            );
          });

          if (signal.aborted) {
            return unavailableResult(
              'PROVIDER_TIMEOUT',
              'Fetching captions was cancelled or took too long. Please retry or provide a transcript to continue.',
              'authorized_captions',
            );
          }

          const remainingMs = Math.max(1_000, pollDeadline - Date.now());
          const pollScoped = createScopedAbort(
            Math.min(ctx.timeoutMs ?? DEFAULT_TIMEOUT_MS, remainingMs),
            signal,
          );
          let pollResp: Response;
          try {
            pollResp = await fetch(pollUrl, {
              method: 'GET',
              signal: pollScoped.signal,
              headers: {
                Accept: 'application/json',
                ...(ctx.idToken ? { Authorization: `Bearer ${ctx.idToken}` } : {}),
              },
            });
          } finally {
            pollScoped.cleanup();
          }

          if (!pollResp.ok) {
            return unavailableResult(
              'PROVIDER_UNAVAILABLE',
              'Could not check caption processing status. Please try again.',
              'authorized_captions',
            );
          }

          const pollData = (await pollResp.json()) as {
            status?: string;
            segments?: unknown;
            lang?: string;
            error?: string;
          };

          if (pollData.status === 'completed' && Array.isArray(pollData.segments)) {
            const segments = normalizeSegments(pollData.segments);
            if (segments.length === 0) {
              return unavailableResult(
                'TRANSCRIPT_UNAVAILABLE',
                "Vitamin couldn't access captions for this video.",
                'authorized_captions',
              );
            }
            return {
              available: true,
              source: 'authorized_provider',
              segments,
              rawText: segments.map((s) => s.text).join('\n'),
              hasTimestamps: segments.some((s) => typeof s.startSeconds === 'number'),
              ...(typeof pollData.lang === 'string' ? { language: pollData.lang } : {}),
              providerId: 'authorized_captions',
            };
          }

          if (pollData.status === 'failed') {
            return unavailableResult(
              'TRANSCRIPT_UNAVAILABLE',
              "Vitamin couldn't access captions for this video.",
              'authorized_captions',
            );
          }
        }

        return unavailableResult(
          'PROVIDER_TIMEOUT',
          'Caption processing is taking longer than expected. Please retry in a moment.',
          'authorized_captions',
        );
      }

      if (!response.ok) {
        return unavailableResult(
          'PROVIDER_UNAVAILABLE',
          'The caption service is temporarily unavailable. Please try again in a moment or add a transcript manually.',
          'authorized_captions',
        );
      }

      const data = (await response.json()) as { segments?: unknown; language?: unknown };
      if (!data || !Array.isArray(data.segments)) {
        return unavailableResult(
          'TRANSCRIPT_UNAVAILABLE',
          "Vitamin couldn't access captions for this video.",
          'authorized_captions',
        );
      }

      const segments = normalizeSegments(data.segments);
      if (segments.length === 0) {
        return unavailableResult(
          'TRANSCRIPT_UNAVAILABLE',
          "Vitamin couldn't access captions for this video.",
          'authorized_captions',
        );
      }

      return {
        available: true,
        source: 'authorized_provider',
        segments,
        rawText: segments.map((s) => s.text).join('\n'),
        hasTimestamps: segments.some((s) => typeof s.startSeconds === 'number'),
        ...(typeof data.language === 'string' ? { language: data.language } : {}),
        providerId: 'authorized_captions',
      };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return unavailableResult(
          'PROVIDER_TIMEOUT',
          'Fetching captions took too long. Please retry or provide a transcript to continue.',
          'authorized_captions',
        );
      }
      return unavailableResult(
        'PROVIDER_UNAVAILABLE',
        'We could not reach the caption service right now. Please retry or add a transcript manually.',
        'authorized_captions',
      );
    }
  },
};

export const hasConfiguredTranscriptProvider = (): boolean =>
  Boolean(resolveTranscriptBaseUrl());

export interface RetrieveTranscriptParams extends TranscriptProviderContext {
  providers?: TranscriptProvider[];
}

/**
 * Runs configured transcript providers in priority order with timeout protection:
 * 1. User-supplied transcript (if provided via the fallback option)
 * 2. Authorized caption provider (automatic primary workflow)
 * 3. Any additional compliant providers passed via `providers`
 *
 * Returns a structured, student-friendly result on failure — never fabricates transcripts
 * and never exposes environment variable names, URLs, or stack traces.
 */
export const retrieveTranscript = async (
  params: RetrieveTranscriptParams,
): Promise<TranscriptResult> => {
  const orderedProviders = params.providers ?? [
    userProvidedTranscriptProvider,
    authorizedCaptionProvider,
  ];

  const configured = orderedProviders.filter((p) => p.isConfigured(params));
  if (configured.length === 0) {
    return unavailableResult(
      'TRANSCRIPT_UNAVAILABLE',
      "Vitamin couldn't access captions for this video.",
    );
  }

  const pollTimeoutMs = params.pollTimeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
  let lastFailure: TranscriptResult | null = null;

  for (const provider of configured) {
    // Use the longer async polling budget on the outer signal so legitimate HTTP 202
    // jobs are not aborted at 15s, while still honoring caller-supplied `params.signal`.
    // Each individual HTTP call still enforces the shorter `timeoutMs` (15s default).
    const outerBudgetMs =
      provider.id === 'authorized_captions'
        ? Math.max(params.timeoutMs ?? DEFAULT_TIMEOUT_MS, pollTimeoutMs)
        : (params.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    const scoped = createScopedAbort(outerBudgetMs, params.signal);
    try {
      const result = await provider.fetch(params, scoped.signal);
      if (result.available) {
        return result;
      }
      lastFailure = result;
      // If user explicitly provided an invalid transcript, surface that immediately.
      if (provider.id === 'user_provided' && result.errorCode === 'INVALID_TRANSCRIPT') {
        return result;
      }
    } finally {
      scoped.cleanup();
    }
  }

  return (
    lastFailure ??
    unavailableResult(
      'TRANSCRIPT_UNAVAILABLE',
      "Vitamin couldn't access captions for this video.",
    )
  );
};

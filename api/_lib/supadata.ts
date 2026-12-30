import type { ApiRequestLike, ApiResponseLike } from './http.js';
import { getHeader, getQueryParam } from './http.js';

export const SUPADATA_BASE_URL = 'https://api.supadata.ai/v1';
export const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
export const JOB_ID_REGEX = /^[A-Za-z0-9_-]{6,128}$/;
export const LANG_REGEX = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/;

export const LOCK_TTL_MS = 5 * 60 * 1000; // 5 minutes stale-lock protection

export interface NormalizedSegment {
  text: string;
  startSeconds?: number;
  endSeconds?: number;
}

export interface CachedTranscript {
  videoId: string;
  lang: string;
  availableLangs: string[];
  segments: NormalizedSegment[];
  mode: string;
  durationSeconds: number;
}

export interface SupadataJobRecord {
  jobId: string;
  uid: string;
  videoId: string;
  lang: string;
  mode: 'native' | 'generate';
  status: 'processing' | 'completed' | 'failed';
  error?: string;
}

export interface UsageRecord {
  uid: string;
  date: string;
  nativeRequests: number;
  generateRequests: number;
  failedRequests: number;
  retriedRequests: number;
  estimatedCredits: number;
  totalDurationSeconds: number;
}

export interface UsageDelta {
  nativeRequests?: number;
  generateRequests?: number;
  failedRequests?: number;
  retriedRequests?: number;
  estimatedCredits?: number;
  durationSeconds?: number;
}

export interface TranscriptLimits {
  maxDailyNativeRequests: number;
  maxDailyGenerateRequests: number;
  maxGenerateDurationSeconds: number;
}

export const getConfiguredLimits = (): TranscriptLimits => ({
  maxDailyNativeRequests: Number(process.env.MAX_DAILY_NATIVE_REQUESTS ?? '25'),
  maxDailyGenerateRequests: Number(process.env.MAX_DAILY_GENERATE_REQUESTS ?? '3'),
  maxGenerateDurationSeconds: Number(process.env.MAX_GENERATE_DURATION_SECONDS ?? '3600'),
});

export interface QuotaReservationResult {
  allowed: boolean;
  reason?: 'USAGE_LIMIT_REACHED' | 'GENERATE_LIMIT_REACHED';
  usage: { nativeRequests: number; generateRequests: number };
}

export interface LockAcquisitionResult {
  acquired: boolean;
  existingJobId?: string;
  existingOwnerUid?: string;
}

/**
 * Storage boundary implemented by Firebase Admin Firestore in production
 * and by an atomic in-memory store in unit tests.
 */
export interface TranscriptStore {
  getCachedTranscript: (cacheKey: string) => Promise<CachedTranscript | null>;
  saveCachedTranscript: (cacheKey: string, data: CachedTranscript) => Promise<void>;

  /** Must execute inside an atomic Firestore transaction. */
  reserveQuota: (
    uid: string,
    dateKey: string,
    kind: 'native' | 'generate',
    estimatedCredits: number,
    limits: TranscriptLimits,
  ) => Promise<QuotaReservationResult>;

  /** Releases a previously reserved quota slot on upstream auth/config failure if desired. */
  recordUsageStats: (uid: string, dateKey: string, delta: UsageDelta) => Promise<void>;

  /**
   * Must execute inside an atomic Firestore transaction.
   * Prevents duplicate concurrent Supadata requests for the same `(videoId, lang)`.
   */
  acquireInFlightLock: (
    cacheKey: string,
    uid: string,
    nowMs: number,
  ) => Promise<LockAcquisitionResult>;

  attachJobToLock: (cacheKey: string, uid: string, jobId: string) => Promise<void>;
  releaseInFlightLock: (cacheKey: string) => Promise<void>;

  createSupadataJob: (record: SupadataJobRecord) => Promise<void>;
  getSupadataJob: (jobId: string) => Promise<SupadataJobRecord | null>;
  updateSupadataJob: (
    jobId: string,
    updates: Partial<Pick<SupadataJobRecord, 'status' | 'error'>>,
  ) => Promise<void>;
}

export type DiagnosticStage =
  | 'request_init'
  | 'request_validation'
  | 'firebase_admin_init'
  | 'firebase_id_token_verification'
  | 'firestore_cache_check'
  | 'duplicate_job_lock'
  | 'firestore_quota_reservation'
  | 'supadata_request'
  | 'response_construction';

export interface SupadataHandlerDeps {
  verifyBearerToken: (authHeader?: string) => Promise<string | null>;
  getApiKey: () => string | undefined;
  getLimits: () => TranscriptLimits;
  store: TranscriptStore;
  fetchImpl: typeof fetch;
  now?: () => Date;
  onStage?: (stage: DiagnosticStage, phase: 'start' | 'end', meta?: Record<string, unknown>) => void;
}

interface SupadataChunk {
  text?: unknown;
  offset?: unknown;
  duration?: unknown;
}

export const normalizeSupadataContent = (content: unknown): NormalizedSegment[] => {
  if (typeof content === 'string') {
    const trimmed = content.trim();
    return trimmed ? [{ text: trimmed }] : [];
  }
  if (!Array.isArray(content)) return [];

  const segments: NormalizedSegment[] = [];
  for (const item of content as SupadataChunk[]) {
    if (!item || typeof item.text !== 'string') continue;
    const text = item.text.trim();
    if (!text) continue;

    const hasOffset =
      typeof item.offset === 'number' && Number.isFinite(item.offset) && item.offset >= 0;
    const hasDuration =
      typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0;

    const seg: NormalizedSegment = { text };
    if (hasOffset) {
      seg.startSeconds = Math.round(((item.offset as number) / 1000) * 100) / 100;
      if (hasDuration) {
        seg.endSeconds =
          Math.round((((item.offset as number) + (item.duration as number)) / 1000) * 100) / 100;
      }
    }
    segments.push(seg);
  }
  return segments;
};

export const estimateDurationSeconds = (segments: NormalizedSegment[]): number =>
  Math.round(
    segments.reduce((max, s) => Math.max(max, s.endSeconds ?? s.startSeconds ?? 0), 0),
  );

export type NetworkFailureKind =
  | 'abort'
  | 'timeout'
  | 'dns'
  | 'connection_reset'
  | 'tls'
  | 'network'
  | 'unknown';

const truncateSafe = (value: unknown, maxLen = 180): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
};

export const classifyNetworkError = (err: unknown): NetworkFailureKind => {
  const e = err as {
    name?: string;
    code?: string;
    message?: string;
    cause?: { code?: string; name?: string; message?: string };
  };
  const name = (e?.name ?? '').toLowerCase();
  const code = (e?.code ?? e?.cause?.code ?? '').toUpperCase();
  const msg = `${e?.message ?? ''} ${e?.cause?.message ?? ''}`.toLowerCase();

  if (name === 'aborterror' || code === 'ABORT_ERR') return 'abort';
  if (name === 'timeouterror' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' || msg.includes('timeout')) {
    return 'timeout';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || msg.includes('getaddrinfo')) return 'dns';
  if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'UND_ERR_SOCKET' || msg.includes('socket hang up')) {
    return 'connection_reset';
  }
  if (
    code.startsWith('CERT_') ||
    code.startsWith('ERR_TLS_') ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    msg.includes('certificate') ||
    msg.includes('tls')
  ) {
    return 'tls';
  }
  if (code === 'ECONNREFUSED' || code === 'ENETUNREACH' || name === 'typeerror' && msg.includes('fetch failed')) {
    return 'network';
  }
  return 'unknown';
};

const readSafeUpstreamError = async (
  resp: Response,
): Promise<{ contentType: string; upstreamErrorCode?: string; upstreamErrorMessage?: string }> => {
  const contentType = resp.headers.get('content-type') ?? 'unknown';
  try {
    if (contentType.includes('application/json')) {
      const json = (await resp.clone().json()) as {
        error?: unknown;
        errorCode?: unknown;
        message?: unknown;
        code?: unknown;
      };
      const upstreamErrorCode =
        truncateSafe(json.errorCode) ??
        truncateSafe(json.code) ??
        (typeof json.error === 'string' ? truncateSafe(json.error, 64) : undefined);
      const upstreamErrorMessage =
        truncateSafe(json.message) ??
        (typeof json.error === 'string' ? truncateSafe(json.error) : undefined);
      return {
        contentType,
        ...(upstreamErrorCode ? { upstreamErrorCode } : {}),
        ...(upstreamErrorMessage ? { upstreamErrorMessage } : {}),
      };
    }
    const text = await resp.clone().text();
    return {
      contentType,
      ...(truncateSafe(text) ? { upstreamErrorMessage: truncateSafe(text) } : {}),
    };
  } catch {
    return { contentType };
  }
};

export const getCacheKey = (videoId: string, lang: string): string =>
  `${videoId}_${lang.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'en'}`;

export const getDateKey = (date: Date): string => date.toISOString().slice(0, 10);

const callSupadataTranscript = async (params: {
  fetchImpl: typeof fetch;
  apiKey: string;
  videoUrl: string;
  mode: 'native' | 'generate' | 'auto';
  lang?: string;
}) => {
  const search = new URLSearchParams({
    url: params.videoUrl,
    mode: params.mode,
    text: 'false',
  });
  if (params.lang) {
    search.set('lang', params.lang);
  }
  return params.fetchImpl(`${SUPADATA_BASE_URL}/transcript?${search.toString()}`, {
    method: 'GET',
    headers: {
      'x-api-key': params.apiKey,
      Accept: 'application/json',
    },
  });
};

/**
 * Handler for `GET /api/transcript`.
 * Preserves the exact response contract of the Firebase Cloud Function implementation,
 * while enforcing explicit auth, validation, atomic quota transactions, and duplicate-job locks.
 */
export const handleTranscriptRequest = async (
  deps: SupadataHandlerDeps,
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> => {
  const stage = (name: DiagnosticStage, phase: 'start' | 'end', meta?: Record<string, unknown>) => {
    deps.onStage?.(name, phase, meta);
  };

  stage('request_validation', 'start');
  if (req.method !== 'GET') {
    stage('request_validation', 'end', { method: req.method, rejected: true });
    res.status(405).json({ errorCode: 'METHOD_NOT_ALLOWED', error: 'Only GET is supported.' });
    return;
  }

  stage('firebase_id_token_verification', 'start');
  const uid = await deps.verifyBearerToken(getHeader(req, 'authorization'));
  stage('firebase_id_token_verification', 'end', { authenticated: Boolean(uid) });
  if (!uid) {
    res.status(401).json({ errorCode: 'UNAUTHORIZED', error: 'Valid Firebase ID token required.' });
    return;
  }

  const videoId = getQueryParam(req, 'videoId');
  if (!VIDEO_ID_REGEX.test(videoId)) {
    stage('request_validation', 'end', { rejected: 'INVALID_VIDEO_ID' });
    res.status(400).json({ errorCode: 'INVALID_VIDEO_ID', error: 'Invalid 11-character YouTube video ID.' });
    return;
  }

  const rawLang = getQueryParam(req, 'lang');
  if (rawLang && !LANG_REGEX.test(rawLang)) {
    stage('request_validation', 'end', { rejected: 'INVALID_LANGUAGE' });
    res.status(400).json({ errorCode: 'INVALID_LANGUAGE', error: 'Invalid language code.' });
    return;
  }
  const lang = rawLang || 'en';
  const allowGenerate = getQueryParam(req, 'allowGenerate') === 'true';

  const rawDuration = getQueryParam(req, 'durationSeconds');
  const durationHint = rawDuration ? Number(rawDuration) : 0;
  if (rawDuration && (!Number.isFinite(durationHint) || durationHint < 0 || durationHint > 86_400)) {
    stage('request_validation', 'end', { rejected: 'INVALID_DURATION' });
    res.status(400).json({ errorCode: 'INVALID_DURATION', error: 'Invalid duration hint.' });
    return;
  }

  const apiKey = deps.getApiKey()?.trim();
  if (!apiKey) {
    stage('request_validation', 'end', { rejected: 'PROVIDER_NOT_CONFIGURED' });
    res.status(503).json({
      errorCode: 'PROVIDER_NOT_CONFIGURED',
      error: 'Automatic caption service is not yet configured on the server.',
    });
    return;
  }
  stage('request_validation', 'end', { videoId, lang, allowGenerate });

  const now = (deps.now ?? (() => new Date()))();
  const dateKey = getDateKey(now);
  const limits = deps.getLimits();
  const cacheKey = getCacheKey(videoId, lang);
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // 1. Check Firestore cache first to avoid duplicate provider billing.
  stage('firestore_cache_check', 'start', { cacheKey });
  const cached = await deps.store.getCachedTranscript(cacheKey);
  stage('firestore_cache_check', 'end', { hit: Boolean(cached && cached.segments.length > 0) });
  if (cached && cached.segments.length > 0) {
    stage('response_construction', 'start', { status: 200, cached: true });
    res.status(200).json({
      videoId,
      lang: cached.lang,
      availableLangs: cached.availableLangs,
      segments: cached.segments,
      mode: cached.mode,
      cached: true,
    });
    stage('response_construction', 'end', { status: 200, cached: true });
    return;
  }

  // 2. Acquire atomic duplicate-request lock for (videoId, lang).
  stage('duplicate_job_lock', 'start', { cacheKey });
  const lock = await deps.store.acquireInFlightLock(cacheKey, uid, now.getTime());
  stage('duplicate_job_lock', 'end', { acquired: lock.acquired });
  if (!lock.acquired) {
    if (lock.existingJobId && lock.existingOwnerUid === uid) {
      stage('response_construction', 'start', { status: 202, deduplicated: true });
      res.status(202).json({
        status: 'processing',
        jobId: lock.existingJobId,
        videoId,
        lang,
        mode: 'native',
        deduplicated: true,
      });
      stage('response_construction', 'end', { status: 202, deduplicated: true });
      return;
    }
    stage('response_construction', 'start', { status: 409 });
    res.status(409).json({
      errorCode: 'DUPLICATE_IN_PROGRESS',
      error: 'This video is already being processed. Please wait a moment and retry.',
    });
    stage('response_construction', 'end', { status: 409 });
    return;
  }

  let shouldReleaseLock = true;

  try {
    // 3. Atomically reserve native quota before calling Supadata.
    stage('firestore_quota_reservation', 'start', { kind: 'native' });
    const nativeQuota = await deps.store.reserveQuota(uid, dateKey, 'native', 1, limits);
    stage('firestore_quota_reservation', 'end', { kind: 'native', allowed: nativeQuota.allowed });
    if (!nativeQuota.allowed) {
      res.status(429).json({
        errorCode: 'USAGE_LIMIT_REACHED',
        error: 'Daily transcript limit reached. Please try again tomorrow.',
      });
      return;
    }

    // Stage 1: Native captions first (minimizes AI transcription costs).
    stage('supadata_request', 'start', { mode: 'native', videoId });
    const nativeStartedAt = Date.now();
    let nativeResp: Response;
    try {
      nativeResp = await callSupadataTranscript({
        fetchImpl: deps.fetchImpl,
        apiKey,
        videoUrl: canonicalUrl,
        mode: 'native',
        lang: rawLang || undefined,
      });
    } catch (fetchErr) {
      const durationMs = Date.now() - nativeStartedAt;
      const exceptionKind = classifyNetworkError(fetchErr);
      const errObj = fetchErr instanceof Error ? fetchErr : new Error(String(fetchErr));
      stage('supadata_request', 'end', {
        mode: 'native',
        fetchCompleted: false,
        reachedSupadata: false,
        durationMs,
        exceptionKind,
        errorName: errObj.name,
        errorMessage: truncateSafe(errObj.message),
      });
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 }).catch(() => {});
      res.status(502).json({
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: 'Failed to reach the transcript provider.',
      });
      return;
    }

    const nativeDurationMs = Date.now() - nativeStartedAt;
    const nativeContentType = nativeResp.headers.get('content-type') ?? 'unknown';
    stage('supadata_request', 'end', {
      mode: 'native',
      fetchCompleted: true,
      reachedSupadata: true,
      durationMs: nativeDurationMs,
      upstreamStatus: nativeResp.status,
      upstreamContentType: nativeContentType,
    });

    if (nativeResp.status === 401) {
      const meta = await readSafeUpstreamError(nativeResp);
      stage('supadata_request', 'end', { mode: 'native', classification: 'PROVIDER_AUTH_ERROR', ...meta });
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
      res.status(502).json({ errorCode: 'PROVIDER_AUTH_ERROR', error: 'Caption provider authentication failed.' });
      return;
    }
    if (nativeResp.status === 402) {
      const meta = await readSafeUpstreamError(nativeResp);
      stage('supadata_request', 'end', { mode: 'native', classification: 'INSUFFICIENT_CREDITS', ...meta });
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
      res.status(402).json({ errorCode: 'INSUFFICIENT_CREDITS', error: 'Caption provider credit limit reached.' });
      return;
    }
    if (nativeResp.status === 429) {
      const meta = await readSafeUpstreamError(nativeResp);
      stage('supadata_request', 'end', { mode: 'native', classification: 'RATE_LIMITED', ...meta });
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
      res.status(429).json({
        errorCode: 'RATE_LIMITED',
        error: 'Caption provider rate limit reached. Please retry shortly.',
      });
      return;
    }
    if (nativeResp.status >= 500) {
      const meta = await readSafeUpstreamError(nativeResp);
      stage('supadata_request', 'end', { mode: 'native', classification: 'UPSTREAM_ERROR', ...meta });
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
      res.status(502).json({
        errorCode: 'UPSTREAM_ERROR',
        error: 'The caption provider returned a server error. Please retry shortly.',
      });
      return;
    }

    if (nativeResp.status === 200) {
      let data: {
        content?: unknown;
        lang?: string;
        availableLangs?: string[];
      };
      try {
        data = (await nativeResp.json()) as {
          content?: unknown;
          lang?: string;
          availableLangs?: string[];
        };
      } catch (parseErr) {
        const errObj = parseErr instanceof Error ? parseErr : new Error(String(parseErr));
        stage('response_construction', 'end', {
          classification: 'INVALID_UPSTREAM_RESPONSE',
          upstreamStatus: 200,
          upstreamContentType: nativeContentType,
          errorName: errObj.name,
          errorMessage: truncateSafe(errObj.message),
        });
        await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 }).catch(() => {});
        res.status(502).json({
          errorCode: 'INVALID_UPSTREAM_RESPONSE',
          error: 'The caption provider returned an unreadable response.',
        });
        return;
      }

      const segments = normalizeSupadataContent(data.content);
      if (segments.length > 0) {
        const durationSeconds = estimateDurationSeconds(segments);
        const resolvedLang = data.lang ?? lang;

        // Cache persistence should never discard a valid transcript response (e.g., if >1MB Firestore doc limit).
        try {
          await deps.store.saveCachedTranscript(cacheKey, {
            videoId,
            lang: resolvedLang,
            availableLangs: data.availableLangs ?? [],
            segments,
            mode: 'native',
            durationSeconds,
          });
        } catch (cacheErr) {
          const errObj = cacheErr instanceof Error ? cacheErr : new Error(String(cacheErr));
          stage('firestore_cache_check', 'end', {
            cacheWriteFailed: true,
            segmentCount: segments.length,
            errorName: errObj.name,
            errorMessage: truncateSafe(errObj.message),
          });
        }

        await deps.store.recordUsageStats(uid, dateKey, { durationSeconds }).catch(() => {});

        stage('response_construction', 'start', { status: 200, cached: false, segmentCount: segments.length });
        res.status(200).json({
          videoId,
          lang: resolvedLang,
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'native',
          cached: false,
        });
        stage('response_construction', 'end', { status: 200, cached: false });
        return;
      }
    }

    if (nativeResp.status === 202) {
      let data: { jobId?: string };
      try {
        data = (await nativeResp.json()) as { jobId?: string };
      } catch (parseErr) {
        const errObj = parseErr instanceof Error ? parseErr : new Error(String(parseErr));
        stage('response_construction', 'end', {
          classification: 'INVALID_UPSTREAM_RESPONSE',
          upstreamStatus: 202,
          upstreamContentType: nativeContentType,
          errorName: errObj.name,
          errorMessage: truncateSafe(errObj.message),
        });
        res.status(502).json({
          errorCode: 'INVALID_UPSTREAM_RESPONSE',
          error: 'The caption provider returned an unreadable job response.',
        });
        return;
      }

      if (data.jobId && JOB_ID_REGEX.test(data.jobId)) {
        await deps.store.createSupadataJob({
          jobId: data.jobId,
          uid,
          videoId,
          lang,
          mode: 'native',
          status: 'processing',
        });
        await deps.store.attachJobToLock(cacheKey, uid, data.jobId);
        shouldReleaseLock = false;
        res.status(202).json({
          status: 'processing',
          jobId: data.jobId,
          videoId,
          lang,
          mode: 'native',
        });
        return;
      }
    }

    // Stage 2: Optional AI transcription only when explicitly requested & within budget.
    if (!allowGenerate) {
      res.status(404).json({
        errorCode: 'TRANSCRIPT_UNAVAILABLE',
        error: 'No existing captions were found for this video.',
        canGenerate:
          nativeQuota.usage.generateRequests < limits.maxDailyGenerateRequests &&
          (durationHint <= 0 || durationHint <= limits.maxGenerateDurationSeconds),
      });
      return;
    }

    if (durationHint > limits.maxGenerateDurationSeconds) {
      res.status(400).json({
        errorCode: 'DURATION_LIMIT_EXCEEDED',
        error: 'This video exceeds the maximum duration allowed for AI transcription.',
      });
      return;
    }

    const estimatedGenCredits = Math.max(1, Math.ceil((durationHint || 600) / 60));
    const genQuota = await deps.store.reserveQuota(
      uid,
      dateKey,
      'generate',
      estimatedGenCredits,
      limits,
    );
    if (!genQuota.allowed) {
      res.status(429).json({
        errorCode: 'GENERATE_LIMIT_REACHED',
        error: 'Daily AI transcription limit reached.',
      });
      return;
    }

    const genResp = await callSupadataTranscript({
      fetchImpl: deps.fetchImpl,
      apiKey,
      videoUrl: canonicalUrl,
      mode: 'generate',
      lang: rawLang || undefined,
    });

    if (genResp.status === 202) {
      const data = (await genResp.json()) as { jobId?: string };
      if (data.jobId && JOB_ID_REGEX.test(data.jobId)) {
        await deps.store.createSupadataJob({
          jobId: data.jobId,
          uid,
          videoId,
          lang,
          mode: 'generate',
          status: 'processing',
        });
        await deps.store.attachJobToLock(cacheKey, uid, data.jobId);
        shouldReleaseLock = false;
        res.status(202).json({
          status: 'processing',
          jobId: data.jobId,
          videoId,
          lang,
          mode: 'generate',
        });
        return;
      }
    }

    if (genResp.status === 200) {
      const data = (await genResp.json()) as {
        content?: unknown;
        lang?: string;
        availableLangs?: string[];
      };
      const segments = normalizeSupadataContent(data.content);
      if (segments.length > 0) {
        const durationSeconds = estimateDurationSeconds(segments);
        const resolvedLang = data.lang ?? lang;
        await deps.store.saveCachedTranscript(cacheKey, {
          videoId,
          lang: resolvedLang,
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'generate',
          durationSeconds,
        });
        await deps.store.recordUsageStats(uid, dateKey, { durationSeconds });
        res.status(200).json({
          videoId,
          lang: resolvedLang,
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'generate',
          cached: false,
        });
        return;
      }
    }

    await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
    res.status(genResp.status >= 400 ? genResp.status : 404).json({
      errorCode: genResp.status === 402 ? 'INSUFFICIENT_CREDITS' : 'TRANSCRIPT_UNAVAILABLE',
      error: 'Could not obtain a transcript for this video.',
    });
  } catch (err) {
    const errObj = err instanceof Error ? err : new Error(String(err));
    const exceptionKind = classifyNetworkError(err);
    stage('supadata_request', 'end', {
      fetchCompleted: false,
      exceptionKind,
      errorName: errObj.name,
      errorMessage: truncateSafe(errObj.message),
    });
    await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 }).catch(() => {});
    res.status(502).json({
      errorCode: 'PROVIDER_UNAVAILABLE',
      error: 'Failed to reach the transcript provider.',
    });
  } finally {
    if (shouldReleaseLock) {
      await deps.store.releaseInFlightLock(cacheKey).catch(() => {});
    }
  }
};

/**
 * Handler for `GET /api/transcriptJob`.
 * Strictly enforces job record existence AND UID ownership because Firebase Admin bypasses rules.
 */
export const handleTranscriptJobRequest = async (
  deps: SupadataHandlerDeps,
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> => {
  if (req.method !== 'GET') {
    res.status(405).json({ errorCode: 'METHOD_NOT_ALLOWED', error: 'Only GET is supported.' });
    return;
  }

  const uid = await deps.verifyBearerToken(getHeader(req, 'authorization'));
  if (!uid) {
    res.status(401).json({ errorCode: 'UNAUTHORIZED', error: 'Valid Firebase ID token required.' });
    return;
  }

  const jobId = getQueryParam(req, 'jobId');
  if (!JOB_ID_REGEX.test(jobId)) {
    res.status(400).json({ errorCode: 'INVALID_JOB_ID', error: 'Invalid transcript job ID.' });
    return;
  }

  const rawVideoId = getQueryParam(req, 'videoId');
  const rawLang = getQueryParam(req, 'lang');

  const apiKey = deps.getApiKey()?.trim();
  if (!apiKey) {
    res.status(503).json({
      errorCode: 'PROVIDER_NOT_CONFIGURED',
      error: 'Transcript provider is not configured.',
    });
    return;
  }

  // Strict ownership check: job record MUST exist and belong to the caller.
  const job = await deps.store.getSupadataJob(jobId);
  if (!job) {
    res.status(404).json({ errorCode: 'JOB_NOT_FOUND', error: 'Transcript job was not found.' });
    return;
  }
  if (job.uid !== uid) {
    res.status(403).json({ errorCode: 'FORBIDDEN', error: 'You do not have access to this job.' });
    return;
  }

  const videoId = job.videoId || rawVideoId;
  const lang = job.lang || rawLang || 'en';
  const cacheKey = getCacheKey(videoId, lang);
  const dateKey = getDateKey((deps.now ?? (() => new Date()))());

  try {
    const resp = await deps.fetchImpl(`${SUPADATA_BASE_URL}/transcript/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
    });

    if (resp.status === 404) {
      await deps.store.updateSupadataJob(jobId, { status: 'failed', error: 'Job expired' });
      await deps.store.releaseInFlightLock(cacheKey).catch(() => {});
      res.status(404).json({ errorCode: 'JOB_NOT_FOUND', error: 'Transcript job expired or was not found.' });
      return;
    }

    if (!resp.ok) {
      res.status(502).json({
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: 'Could not check transcript job status.',
      });
      return;
    }

    const data = (await resp.json()) as {
      status?: 'queued' | 'active' | 'completed' | 'failed';
      content?: unknown;
      lang?: string;
      availableLangs?: string[];
      error?: string;
    };

    if (data.status === 'failed') {
      await deps.store.updateSupadataJob(jobId, {
        status: 'failed',
        error: data.error ?? 'Job failed',
      });
      await deps.store.releaseInFlightLock(cacheKey).catch(() => {});
      await deps.store.recordUsageStats(uid, dateKey, { failedRequests: 1 });
      res.status(200).json({
        status: 'failed',
        errorCode: 'TRANSCRIPT_UNAVAILABLE',
        error: data.error ?? 'Transcription failed.',
      });
      return;
    }

    if (data.status === 'completed') {
      const segments = normalizeSupadataContent(data.content);
      if (segments.length === 0) {
        await deps.store.updateSupadataJob(jobId, {
          status: 'failed',
          error: 'No usable segments returned',
        });
        await deps.store.releaseInFlightLock(cacheKey).catch(() => {});
        res.status(200).json({
          status: 'failed',
          errorCode: 'TRANSCRIPT_UNAVAILABLE',
          error: 'No usable segments returned.',
        });
        return;
      }

      const resolvedLang = data.lang ?? lang;
      if (VIDEO_ID_REGEX.test(videoId)) {
        const durationSeconds = estimateDurationSeconds(segments);
        await deps.store.saveCachedTranscript(getCacheKey(videoId, resolvedLang), {
          videoId,
          lang: resolvedLang,
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: job.mode,
          durationSeconds,
        });
        await deps.store.recordUsageStats(uid, dateKey, { durationSeconds });
      }

      await deps.store.updateSupadataJob(jobId, { status: 'completed' });
      await deps.store.releaseInFlightLock(cacheKey).catch(() => {});

      res.status(200).json({
        status: 'completed',
        videoId,
        lang: resolvedLang,
        availableLangs: data.availableLangs ?? [],
        segments,
      });
      return;
    }

    res.status(200).json({ status: data.status ?? 'active', jobId });
  } catch {
    res.status(502).json({
      errorCode: 'PROVIDER_UNAVAILABLE',
      error: 'Failed to poll transcript job.',
    });
  }
};

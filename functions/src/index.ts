import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';

admin.initializeApp();
const db = admin.firestore();

const SUPADATA_BASE_URL = 'https://api.supadata.ai/v1';
const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const MAX_DAILY_NATIVE_REQUESTS = Number(process.env.MAX_DAILY_NATIVE_REQUESTS ?? '25');
const MAX_DAILY_GENERATE_REQUESTS = Number(process.env.MAX_DAILY_GENERATE_REQUESTS ?? '3');
const MAX_GENERATE_DURATION_SECONDS = Number(process.env.MAX_GENERATE_DURATION_SECONDS ?? '3600');

interface SupadataChunk {
  text?: unknown;
  offset?: unknown;
  duration?: unknown;
  lang?: unknown;
}

interface NormalizedSegment {
  text: string;
  startSeconds?: number;
  endSeconds?: number;
}

const normalizeSupadataContent = (content: unknown): NormalizedSegment[] => {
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

    const hasOffset = typeof item.offset === 'number' && Number.isFinite(item.offset) && item.offset >= 0;
    const hasDuration = typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0;

    const seg: NormalizedSegment = { text };
    if (hasOffset) {
      seg.startSeconds = Math.round(((item.offset as number) / 1000) * 100) / 100;
      if (hasDuration) {
        seg.endSeconds = Math.round((((item.offset as number) + (item.duration as number)) / 1000) * 100) / 100;
      }
    }
    segments.push(seg);
  }
  return segments;
};

const estimateDurationSeconds = (segments: NormalizedSegment[]): number => {
  const lastEnd = segments.reduce((max, s) => Math.max(max, s.endSeconds ?? s.startSeconds ?? 0), 0);
  return Math.round(lastEnd);
};

const todayKey = (): string => new Date().toISOString().slice(0, 10);

const getUsageRef = (uid: string) => db.collection('usage').doc(`${uid}_${todayKey()}`);

const incrementUsage = async (
  uid: string,
  delta: {
    nativeRequests?: number;
    generateRequests?: number;
    failedRequests?: number;
    retriedRequests?: number;
    estimatedCredits?: number;
    durationSeconds?: number;
  },
) => {
  const ref = getUsageRef(uid);
  const inc = admin.firestore.FieldValue.increment;
  await ref.set(
    {
      uid,
      date: todayKey(),
      ...(delta.nativeRequests ? { nativeRequests: inc(delta.nativeRequests) } : {}),
      ...(delta.generateRequests ? { generateRequests: inc(delta.generateRequests) } : {}),
      ...(delta.failedRequests ? { failedRequests: inc(delta.failedRequests) } : {}),
      ...(delta.retriedRequests ? { retriedRequests: inc(delta.retriedRequests) } : {}),
      ...(delta.estimatedCredits ? { estimatedCredits: inc(delta.estimatedCredits) } : {}),
      ...(delta.durationSeconds ? { totalDurationSeconds: inc(delta.durationSeconds) } : {}),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
};

const getCurrentUsage = async (uid: string) => {
  const snap = await getUsageRef(uid).get();
  const data = snap.data() ?? {};
  return {
    nativeRequests: Number(data.nativeRequests ?? 0),
    generateRequests: Number(data.generateRequests ?? 0),
    estimatedCredits: Number(data.estimatedCredits ?? 0),
  };
};

const verifyBearerToken = async (authHeader: string): Promise<string | null> => {
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
};

const getCacheKey = (videoId: string, lang: string): string =>
  `${videoId}_${lang.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'auto'}`;

const callSupadataTranscript = async (params: {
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
  return fetch(`${SUPADATA_BASE_URL}/transcript?${search.toString()}`, {
    method: 'GET',
    headers: {
      'x-api-key': params.apiKey,
      Accept: 'application/json',
    },
  });
};

/**
 * Primary automatic transcript endpoint backed by Supadata (`GET /v1/transcript`).
 *
 * Two-stage retrieval strategy:
 * - Stage 1: Requests `mode=native` (existing captions, minimal credit cost).
 * - Stage 2: Only if no native captions exist AND `allowGenerate=true` AND user is
 *   within server-side daily usage & duration limits, requests `mode=generate`.
 *
 * Security:
 * - Verifies Firebase ID token on every request.
 * - Reads `SUPADATA_API_KEY` strictly from server-side environment/secret.
 * - Checks Firestore transcript cache first to prevent duplicate billing.
 */
export const transcript = onRequest({ cors: true, maxInstances: 10 }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ errorCode: 'METHOD_NOT_ALLOWED', error: 'Only GET is supported.' });
    return;
  }

  const uid = await verifyBearerToken(req.headers.authorization ?? '');
  if (!uid) {
    res.status(401).json({ errorCode: 'UNAUTHORIZED', error: 'Valid Firebase ID token required.' });
    return;
  }

  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
  if (!VIDEO_ID_REGEX.test(videoId)) {
    res.status(400).json({ errorCode: 'INVALID_VIDEO_ID', error: 'Invalid 11-character YouTube video ID.' });
    return;
  }

  const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : '';
  const allowGenerate = req.query.allowGenerate === 'true';
  const durationHint = Number(req.query.durationSeconds ?? 0);
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const apiKey = process.env.SUPADATA_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      errorCode: 'PROVIDER_NOT_CONFIGURED',
      error: 'Automatic caption service is not yet configured on the server.',
    });
    return;
  }

  // 1. Reuse cached transcript to avoid duplicate provider charges.
  const cacheRef = db.collection('transcriptCache').doc(getCacheKey(videoId, lang || 'en'));
  const cachedSnap = await cacheRef.get();
  if (cachedSnap.exists) {
    const cached = cachedSnap.data() ?? {};
    if (Array.isArray(cached.segments) && cached.segments.length > 0) {
      res.status(200).json({
        videoId,
        lang: cached.lang ?? lang ?? 'en',
        availableLangs: cached.availableLangs ?? [],
        segments: cached.segments,
        mode: cached.mode ?? 'cached',
        cached: true,
      });
      return;
    }
  }

  // 2. Enforce daily native request limit
  const usage = await getCurrentUsage(uid);
  if (usage.nativeRequests >= MAX_DAILY_NATIVE_REQUESTS) {
    res.status(429).json({
      errorCode: 'USAGE_LIMIT_REACHED',
      error: 'Daily transcript limit reached. Please try again tomorrow.',
    });
    return;
  }

  try {
    // Stage 1: Native captions first (avoids unnecessary AI generation cost)
    const nativeResp = await callSupadataTranscript({
      apiKey,
      videoUrl: canonicalUrl,
      mode: 'native',
      lang: lang || undefined,
    });

    await incrementUsage(uid, { nativeRequests: 1, estimatedCredits: 1 });

    if (nativeResp.status === 401) {
      await incrementUsage(uid, { failedRequests: 1 });
      res.status(502).json({ errorCode: 'PROVIDER_AUTH_ERROR', error: 'Caption provider authentication failed.' });
      return;
    }
    if (nativeResp.status === 402) {
      await incrementUsage(uid, { failedRequests: 1 });
      res.status(402).json({ errorCode: 'INSUFFICIENT_CREDITS', error: 'Caption provider credit limit reached.' });
      return;
    }
    if (nativeResp.status === 429) {
      await incrementUsage(uid, { failedRequests: 1 });
      res.status(429).json({ errorCode: 'RATE_LIMITED', error: 'Caption provider rate limit reached. Please retry shortly.' });
      return;
    }

    if (nativeResp.status === 200) {
      const data = (await nativeResp.json()) as {
        content?: unknown;
        lang?: string;
        availableLangs?: string[];
      };
      const segments = normalizeSupadataContent(data.content);
      if (segments.length > 0) {
        const durationSeconds = estimateDurationSeconds(segments);
        await cacheRef.set({
          videoId,
          lang: data.lang ?? lang ?? 'en',
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'native',
          durationSeconds,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        await incrementUsage(uid, { durationSeconds });

        res.status(200).json({
          videoId,
          lang: data.lang ?? lang ?? 'en',
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'native',
          cached: false,
        });
        return;
      }
    }

    if (nativeResp.status === 202) {
      const data = (await nativeResp.json()) as { jobId?: string };
      if (data.jobId) {
        res.status(202).json({
          status: 'processing',
          jobId: data.jobId,
          videoId,
          lang: lang || 'en',
          mode: 'native',
        });
        return;
      }
    }

    // Stage 2: Optional AI transcription fallback only when explicitly allowed & budgeted
    if (!allowGenerate) {
      res.status(404).json({
        errorCode: 'TRANSCRIPT_UNAVAILABLE',
        error: 'No existing captions were found for this video.',
        canGenerate:
          usage.generateRequests < MAX_DAILY_GENERATE_REQUESTS &&
          (durationHint <= 0 || durationHint <= MAX_GENERATE_DURATION_SECONDS),
      });
      return;
    }

    if (usage.generateRequests >= MAX_DAILY_GENERATE_REQUESTS) {
      res.status(429).json({
        errorCode: 'GENERATE_LIMIT_REACHED',
        error: 'Daily AI transcription limit reached.',
      });
      return;
    }

    if (durationHint > MAX_GENERATE_DURATION_SECONDS) {
      res.status(400).json({
        errorCode: 'DURATION_LIMIT_EXCEEDED',
        error: 'This video exceeds the maximum duration allowed for AI transcription.',
      });
      return;
    }

    const genResp = await callSupadataTranscript({
      apiKey,
      videoUrl: canonicalUrl,
      mode: 'generate',
      lang: lang || undefined,
    });

    await incrementUsage(uid, {
      generateRequests: 1,
      estimatedCredits: Math.max(1, Math.ceil((durationHint || 600) / 60)),
    });

    if (genResp.status === 202) {
      const data = (await genResp.json()) as { jobId?: string };
      if (data.jobId) {
        await db.collection('supadataJobs').doc(data.jobId).set({
          jobId: data.jobId,
          uid,
          videoId,
          lang: lang || 'en',
          mode: 'generate',
          status: 'processing',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        res.status(202).json({
          status: 'processing',
          jobId: data.jobId,
          videoId,
          lang: lang || 'en',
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
        await cacheRef.set({
          videoId,
          lang: data.lang ?? lang ?? 'en',
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'generate',
          durationSeconds,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        await incrementUsage(uid, { durationSeconds });
        res.status(200).json({
          videoId,
          lang: data.lang ?? lang ?? 'en',
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: 'generate',
          cached: false,
        });
        return;
      }
    }

    await incrementUsage(uid, { failedRequests: 1 });
    res.status(genResp.status >= 400 ? genResp.status : 404).json({
      errorCode: genResp.status === 402 ? 'INSUFFICIENT_CREDITS' : 'TRANSCRIPT_UNAVAILABLE',
      error: 'Could not obtain a transcript for this video.',
    });
  } catch {
    await incrementUsage(uid, { failedRequests: 1 });
    res.status(502).json({
      errorCode: 'PROVIDER_UNAVAILABLE',
      error: 'Failed to reach the transcript provider.',
    });
  }
});

/**
 * Polling endpoint for asynchronous Supadata HTTP 202 transcript jobs.
 * Official endpoint: GET https://api.supadata.ai/v1/transcript/{jobId}
 */
export const transcriptJob = onRequest({ cors: true, maxInstances: 10 }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ errorCode: 'METHOD_NOT_ALLOWED', error: 'Only GET is supported.' });
    return;
  }

  const uid = await verifyBearerToken(req.headers.authorization ?? '');
  if (!uid) {
    res.status(401).json({ errorCode: 'UNAUTHORIZED', error: 'Valid Firebase ID token required.' });
    return;
  }

  const jobId = typeof req.query.jobId === 'string' ? req.query.jobId.trim() : '';
  const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
  const lang = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'en';

  if (!jobId || !/^[A-Za-z0-9_-]{6,128}$/.test(jobId)) {
    res.status(400).json({ errorCode: 'INVALID_JOB_ID', error: 'Invalid transcript job ID.' });
    return;
  }

  const apiKey = process.env.SUPADATA_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({ errorCode: 'PROVIDER_NOT_CONFIGURED', error: 'Transcript provider is not configured.' });
    return;
  }

  // Enforce ownership if job record exists
  const jobRef = db.collection('supadataJobs').doc(jobId);
  const jobSnap = await jobRef.get();
  if (jobSnap.exists && jobSnap.data()?.uid !== uid) {
    res.status(403).json({ errorCode: 'FORBIDDEN', error: 'You do not have access to this job.' });
    return;
  }

  try {
    const resp = await fetch(`${SUPADATA_BASE_URL}/transcript/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
    });

    if (resp.status === 404) {
      res.status(404).json({ errorCode: 'JOB_NOT_FOUND', error: 'Transcript job expired or was not found.' });
      return;
    }

    if (!resp.ok) {
      res.status(502).json({ errorCode: 'PROVIDER_UNAVAILABLE', error: 'Could not check transcript job status.' });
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
      await jobRef.set(
        { status: 'failed', error: data.error ?? 'Job failed', updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true },
      );
      await incrementUsage(uid, { failedRequests: 1 });
      res.status(200).json({ status: 'failed', errorCode: 'TRANSCRIPT_UNAVAILABLE', error: data.error ?? 'Transcription failed.' });
      return;
    }

    if (data.status === 'completed') {
      const segments = normalizeSupadataContent(data.content);
      if (segments.length === 0) {
        res.status(200).json({ status: 'failed', errorCode: 'TRANSCRIPT_UNAVAILABLE', error: 'No usable segments returned.' });
        return;
      }

      if (VIDEO_ID_REGEX.test(videoId)) {
        const durationSeconds = estimateDurationSeconds(segments);
        const cacheRef = db.collection('transcriptCache').doc(getCacheKey(videoId, data.lang ?? lang));
        await cacheRef.set({
          videoId,
          lang: data.lang ?? lang,
          availableLangs: data.availableLangs ?? [],
          segments,
          mode: jobSnap.data()?.mode ?? 'generate',
          durationSeconds,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        await incrementUsage(uid, { durationSeconds });
      }

      await jobRef.set(
        { status: 'completed', updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true },
      );

      res.status(200).json({
        status: 'completed',
        videoId,
        lang: data.lang ?? lang,
        availableLangs: data.availableLangs ?? [],
        segments,
      });
      return;
    }

    res.status(200).json({ status: data.status ?? 'active', jobId });
  } catch {
    res.status(502).json({ errorCode: 'PROVIDER_UNAVAILABLE', error: 'Failed to poll transcript job.' });
  }
});

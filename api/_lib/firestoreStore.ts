import * as admin from 'firebase-admin';
import { getAdminDb } from './firebaseAdmin.js';
import type {
  CachedTranscript,
  LockAcquisitionResult,
  QuotaReservationResult,
  SupadataJobRecord,
  TranscriptLimits,
  TranscriptStore,
  UsageDelta,
} from './supadata.js';
import { LOCK_TTL_MS } from './supadata.js';

/**
 * Firestore Admin implementation of TranscriptStore.
 * Because Firebase Admin bypasses Firestore Security Rules, every quota check
 * and duplicate-job lock uses an atomic `db.runTransaction(...)`.
 */
export const createFirestoreTranscriptStore = (): TranscriptStore => {
  const db = getAdminDb();
  const usageRef = (uid: string, dateKey: string) => db.collection('usage').doc(`${uid}_${dateKey}`);

  return {
    getCachedTranscript: async (cacheKey: string): Promise<CachedTranscript | null> => {
      const snap = await db.collection('transcriptCache').doc(cacheKey).get();
      if (!snap.exists) return null;
      const d = snap.data() ?? {};
      if (!Array.isArray(d.segments) || d.segments.length === 0) return null;
      return {
        videoId: String(d.videoId ?? ''),
        lang: String(d.lang ?? 'en'),
        availableLangs: Array.isArray(d.availableLangs) ? d.availableLangs : [],
        segments: d.segments,
        mode: String(d.mode ?? 'cached'),
        durationSeconds: Number(d.durationSeconds ?? 0),
      };
    },

    saveCachedTranscript: async (cacheKey: string, data: CachedTranscript): Promise<void> => {
      await db.collection('transcriptCache').doc(cacheKey).set({
        ...data,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    },

    reserveQuota: async (
      uid: string,
      dateKey: string,
      kind: 'native' | 'generate',
      estimatedCredits: number,
      limits: TranscriptLimits,
    ): Promise<QuotaReservationResult> => {
      const ref = usageRef(uid, dateKey);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() ?? {};
        const nativeRequests = Number(data.nativeRequests ?? 0);
        const generateRequests = Number(data.generateRequests ?? 0);

        if (kind === 'native' && nativeRequests >= limits.maxDailyNativeRequests) {
          return {
            allowed: false,
            reason: 'USAGE_LIMIT_REACHED',
            usage: { nativeRequests, generateRequests },
          };
        }

        if (kind === 'generate' && generateRequests >= limits.maxDailyGenerateRequests) {
          return {
            allowed: false,
            reason: 'GENERATE_LIMIT_REACHED',
            usage: { nativeRequests, generateRequests },
          };
        }

        const nextNative = kind === 'native' ? nativeRequests + 1 : nativeRequests;
        const nextGenerate = kind === 'generate' ? generateRequests + 1 : generateRequests;
        const nextCredits = Number(data.estimatedCredits ?? 0) + estimatedCredits;

        tx.set(
          ref,
          {
            uid,
            date: dateKey,
            nativeRequests: nextNative,
            generateRequests: nextGenerate,
            estimatedCredits: nextCredits,
            failedRequests: Number(data.failedRequests ?? 0),
            retriedRequests: Number(data.retriedRequests ?? 0),
            totalDurationSeconds: Number(data.totalDurationSeconds ?? 0),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );

        return {
          allowed: true,
          usage: { nativeRequests: nextNative, generateRequests: nextGenerate },
        };
      });
    },

    recordUsageStats: async (uid: string, dateKey: string, delta: UsageDelta): Promise<void> => {
      const inc = admin.firestore.FieldValue.increment;
      await usageRef(uid, dateKey).set(
        {
          uid,
          date: dateKey,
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
    },

    acquireInFlightLock: async (
      cacheKey: string,
      uid: string,
      nowMs: number,
    ): Promise<LockAcquisitionResult> => {
      const ref = db.collection('supadataLocks').doc(cacheKey);
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          const data = snap.data() ?? {};
          const expiresAtMs = Number(data.expiresAtMs ?? 0);
          if (expiresAtMs > nowMs) {
            return {
              acquired: false,
              existingJobId: typeof data.jobId === 'string' ? data.jobId : undefined,
              existingOwnerUid: typeof data.uid === 'string' ? data.uid : undefined,
            };
          }
        }

        tx.set(ref, {
          uid,
          expiresAtMs: nowMs + LOCK_TTL_MS,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return { acquired: true };
      });
    },

    attachJobToLock: async (cacheKey: string, uid: string, jobId: string): Promise<void> => {
      await db.collection('supadataLocks').doc(cacheKey).set(
        {
          uid,
          jobId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    },

    releaseInFlightLock: async (cacheKey: string): Promise<void> => {
      await db.collection('supadataLocks').doc(cacheKey).delete();
    },

    createSupadataJob: async (record: SupadataJobRecord): Promise<void> => {
      await db.collection('supadataJobs').doc(record.jobId).set({
        ...record,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    },

    getSupadataJob: async (jobId: string): Promise<SupadataJobRecord | null> => {
      const snap = await db.collection('supadataJobs').doc(jobId).get();
      if (!snap.exists) return null;
      const d = snap.data() ?? {};
      return {
        jobId: String(d.jobId ?? jobId),
        uid: String(d.uid ?? ''),
        videoId: String(d.videoId ?? ''),
        lang: String(d.lang ?? 'en'),
        mode: d.mode === 'generate' ? 'generate' : 'native',
        status:
          d.status === 'completed' || d.status === 'failed' ? d.status : 'processing',
        ...(typeof d.error === 'string' ? { error: d.error } : {}),
      };
    },

    updateSupadataJob: async (
      jobId: string,
      updates: Partial<Pick<SupadataJobRecord, 'status' | 'error'>>,
    ): Promise<void> => {
      await db.collection('supadataJobs').doc(jobId).set(
        {
          ...updates,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    },
  };
};

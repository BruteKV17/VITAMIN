import { verifyBearerToken } from './_lib/firebaseAdmin.js';
import { createFirestoreTranscriptStore } from './_lib/firestoreStore.js';
import { applyCors, type ApiRequestLike, type ApiResponseLike } from './_lib/http.js';
import { getConfiguredLimits, handleTranscriptJobRequest } from './_lib/supadata.js';

export default async function handler(req: ApiRequestLike, res: ApiResponseLike): Promise<void> {
  if (applyCors(req, res)) return;

  try {
    await handleTranscriptJobRequest(
      {
        verifyBearerToken,
        getApiKey: () => process.env.SUPADATA_API_KEY,
        getLimits: getConfiguredLimits,
        store: createFirestoreTranscriptStore(),
        fetchImpl: fetch,
      },
      req,
      res,
    );
  } catch {
    res.status(500).json({
      errorCode: 'INTERNAL_ERROR',
      error: 'Unexpected server error while checking transcript job.',
    });
  }
}

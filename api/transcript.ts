import { randomUUID } from 'node:crypto';
import { initFirebaseAdmin, verifyBearerToken } from './_lib/firebaseAdmin.js';
import { createFirestoreTranscriptStore } from './_lib/firestoreStore.js';
import { applyCors, type ApiRequestLike, type ApiResponseLike } from './_lib/http.js';
import {
  getConfiguredLimits,
  handleTranscriptRequest,
  type DiagnosticStage,
} from './_lib/supadata.js';

export default async function handler(req: ApiRequestLike, res: ApiResponseLike): Promise<void> {
  if (applyCors(req, res)) return;

  const requestId = randomUUID();
  res.setHeader('X-Request-Id', requestId);

  let currentStage: DiagnosticStage = 'request_init';
  const onStage = (
    stage: DiagnosticStage,
    phase: 'start' | 'end',
    meta?: Record<string, unknown>,
  ) => {
    currentStage = stage;
    console.info(
      JSON.stringify({
        level: 'info',
        requestId,
        endpoint: '/api/transcript',
        stage,
        phase,
        ...(meta ? { meta } : {}),
      }),
    );
  };

  try {
    onStage('firebase_admin_init', 'start');
    initFirebaseAdmin();
    const store = createFirestoreTranscriptStore();
    onStage('firebase_admin_init', 'end');

    await handleTranscriptRequest(
      {
        verifyBearerToken,
        getApiKey: () => process.env.SUPADATA_API_KEY,
        getLimits: getConfiguredLimits,
        store,
        fetchImpl: fetch,
        onStage,
      },
      req,
      res,
    );
  } catch (err) {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    console.error(
      JSON.stringify({
        level: 'error',
        requestId,
        endpoint: '/api/transcript',
        stage: currentStage,
        errorName: errorObj.name,
        errorMessage: errorObj.message,
        stack: errorObj.stack,
      }),
    );
    // Preserve generic client-facing response; never expose internal stack traces or secrets.
    res.status(500).json({
      errorCode: 'INTERNAL_ERROR',
      error: 'Unexpected server error while handling transcript request.',
      requestId,
    });
  }
}

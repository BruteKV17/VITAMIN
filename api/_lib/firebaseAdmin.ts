import admin from 'firebase-admin';

let initialized = false;

export const initFirebaseAdmin = (): admin.app.App => {
  if (initialized && admin.apps.length > 0) {
    return admin.app();
  }

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawServiceAccount) {
    throw new Error('Server-side Firebase Admin credentials are not configured.');
  }

  let credentialObject: admin.ServiceAccount;
  try {
    credentialObject = JSON.parse(rawServiceAccount) as admin.ServiceAccount;
  } catch {
    // Never log raw service account JSON.
    throw new Error('Server-side Firebase Admin credential JSON is invalid.');
  }

  const app = admin.apps.length > 0
    ? admin.app()
    : admin.initializeApp({
        credential: admin.credential.cert(credentialObject),
      });

  initialized = true;
  return app;
};

export const getAdminDb = (): admin.firestore.Firestore => {
  initFirebaseAdmin();
  return admin.firestore();
};

export const getAdminAuth = (): admin.auth.Auth => {
  initFirebaseAdmin();
  return admin.auth();
};

/**
 * Verifies a Firebase ID token from the `Authorization: Bearer <token>` header.
 * Never logs the token value or raw header.
 */
export const verifyBearerToken = async (authHeader?: string): Promise<string | null> => {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return decoded.uid;
  } catch {
    return null;
  }
};

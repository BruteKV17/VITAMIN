import {
  signInWithPopup,
  signOut as firebaseSignOut,
  GoogleAuthProvider,
  type User,
} from 'firebase/auth';
import { auth } from '@/lib/auth';

const googleProvider = new GoogleAuthProvider();

export interface AuthError {
  code: string;
  message: string;
}

export const signInWithGoogle = async (): Promise<User | null> => {
  const firebaseAuth = auth;
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Check your environment variables.');
  }
  try {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    return result.user;
  } catch (error: any) {
    const authError: AuthError = {
      code: error.code ?? 'unknown-error',
      message: error.message ?? 'An unknown authentication error occurred.',
    };

    if (authError.code === 'auth/popup-blocked') {
      throw new Error(
        'Popup was blocked by your browser. Please allow popups for this site and try again.',
      );
    }

    if (authError.code === 'auth/popup-closed-by-user') {
      throw new Error('Sign-in was cancelled. Please try again.');
    }

    throw new Error(authError.message);
  }
};

export const signOut = async (): Promise<void> => {
  const firebaseAuth = auth;
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Check your environment variables.');
  }
  try {
    await firebaseSignOut(firebaseAuth);
  } catch (error: any) {
    throw new Error(error.message ?? 'Failed to sign out.');
  }
};

export { googleProvider };

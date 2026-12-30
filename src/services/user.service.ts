import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { db } from '@/lib/firestore';

export interface UserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  onboardingCompleted: boolean;
  accountStatus: string;
}

const requireDb = (): Firestore => {
  if (!db) {
    throw new Error('Firestore is not configured. Check your environment variables.');
  }
  return db;
};

/**
 * Single source of truth for user document paths: `users/{uid}`
 * Matches `firestore.rules`: match /users/{userId}
 */
const userDocRef = (uid: string) => doc(requireDb(), 'users', uid);

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const userDoc = await getDoc(userDocRef(uid));
  if (!userDoc.exists()) {
    return null;
  }
  const data = userDoc.data() as DocumentData;
  return {
    uid: userDoc.id,
    displayName: data.displayName ?? null,
    email: data.email ?? null,
    photoURL: data.photoURL ?? null,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
    onboardingCompleted: data.onboardingCompleted ?? false,
    accountStatus: data.accountStatus ?? 'active',
  };
};

export const createUserProfile = async (
  uid: string,
  profile: Partial<UserProfile>,
): Promise<UserProfile> => {
  const existing = await getUserProfile(uid);
  if (existing) {
    return existing;
  }

  const newProfile: Partial<UserProfile> = {
    uid,
    displayName: profile.displayName ?? null,
    email: profile.email ?? null,
    photoURL: profile.photoURL ?? null,
    onboardingCompleted: false,
    accountStatus: 'active',
  };

  await setDoc(userDocRef(uid), {
    ...newProfile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const created = await getUserProfile(uid);
  if (!created) {
    throw new Error('Failed to create user profile.');
  }
  return created;
};

export const updateUserProfile = async (
  uid: string,
  updates: Partial<UserProfile>,
): Promise<void> => {
  await setDoc(
    userDocRef(uid),
    { ...updates, updatedAt: serverTimestamp() },
    { merge: true },
  );
};

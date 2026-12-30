import * as React from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, hasFirebaseConfig } from '@/lib/auth';
import { signInWithGoogle, signOut } from '@/services/auth.service';
import {
  getUserProfile,
  createUserProfile,
  type UserProfile,
} from '@/services/user.service';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
}

interface AuthContextProviderProps {
  children: React.ReactNode;
}

const AuthContext = React.createContext<AuthContextType | null>(null);

export const AuthContextProvider: React.FC<AuthContextProviderProps> = ({
  children,
}) => {
  const [user, setUser] = React.useState<User | null>(null);
  const [userProfile, setUserProfile] = React.useState<UserProfile | null>(null);
  const [loading, setLoading] = React.useState(true);

  // Deduplicates concurrent profile fetches/creates between onAuthStateChanged
  // and handleSignInWithGoogle so duplicate writes cannot race.
  const inflightProfileRef = React.useRef<{
    uid: string;
    promise: Promise<UserProfile>;
  } | null>(null);

  const ensureUserProfile = React.useCallback(async (firebaseUser: User): Promise<UserProfile> => {
    if (inflightProfileRef.current?.uid === firebaseUser.uid) {
      return inflightProfileRef.current.promise;
    }

    const promise = (async () => {
      // Ensure the Auth ID token is ready before issuing the first Firestore request.
      await firebaseUser.getIdToken();

      let existing: UserProfile | null;
      try {
        existing = await getUserProfile(firebaseUser.uid);
      } catch (err) {
        const code = (err as { code?: string })?.code ?? 'unknown';
        console.error(`[AuthContext] getUserProfile failed (code=${code}, path=users/${firebaseUser.uid}):`, err);
        throw err;
      }

      if (existing) return existing;

      try {
        return await createUserProfile(firebaseUser.uid, {
          displayName: firebaseUser.displayName,
          email: firebaseUser.email,
          photoURL: firebaseUser.photoURL,
        });
      } catch (err) {
        const code = (err as { code?: string })?.code ?? 'unknown';
        console.error(`[AuthContext] createUserProfile failed (code=${code}, path=users/${firebaseUser.uid}):`, err);
        throw err;
      }
    })();

    inflightProfileRef.current = { uid: firebaseUser.uid, promise };
    try {
      return await promise;
    } finally {
      if (inflightProfileRef.current?.uid === firebaseUser.uid) {
        inflightProfileRef.current = null;
      }
    }
  }, []);

  React.useEffect(() => {
    if (!hasFirebaseConfig || !auth) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;
      setUser(firebaseUser);

      if (firebaseUser) {
        try {
          const profile = await ensureUserProfile(firebaseUser);
          if (isMounted) setUserProfile(profile);
        } catch (error) {
          console.error('Error loading user profile:', error);
          if (isMounted) setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }

      if (isMounted) setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [ensureUserProfile]);

  const handleSignInWithGoogle = React.useCallback(async () => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check your environment variables.');
    }
    setLoading(true);
    try {
      const firebaseUser = await signInWithGoogle();
      if (firebaseUser) {
        setUser(firebaseUser);
        const profile = await ensureUserProfile(firebaseUser);
        setUserProfile(profile);
      }
    } catch (error) {
      console.error('Google sign-in error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [ensureUserProfile]);

  const handleSignOut = React.useCallback(async () => {
    if (!auth) {
      throw new Error('Firebase is not configured. Check your environment variables.');
    }
    setLoading(true);
    try {
      await signOut();
      inflightProfileRef.current = null;
      setUser(null);
      setUserProfile(null);
    } catch (error) {
      console.error('Sign out error:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshUserProfile = React.useCallback(async () => {
    if (!user) return;
    try {
      const profile = await getUserProfile(user.uid);
      if (profile) {
        setUserProfile(profile);
      }
    } catch (error) {
      console.error('Error refreshing user profile:', error);
    }
  }, [user]);

  const isAuthenticated = !!user;

  const value = React.useMemo(
    () => ({
      user,
      userProfile,
      loading,
      isAuthenticated,
      signInWithGoogle: handleSignInWithGoogle,
      signOut: handleSignOut,
      refreshUserProfile,
    }),
    [
      user,
      userProfile,
      loading,
      isAuthenticated,
      handleSignInWithGoogle,
      handleSignOut,
      refreshUserProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthContextProvider');
  }
  return context;
};

export default AuthContext;

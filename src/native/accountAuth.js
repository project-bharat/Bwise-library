import { getItem, setItem } from './storage';
import { Capacitor } from '@capacitor/core';
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';
import { getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};
const googleWebClientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim();

let auth = null;
let setupPromise = null;

export function initializeAccountAuth() {
  if (!setupPromise) {
    setupPromise = (async () => {
      const missing = Object.entries(config).filter(([, value]) => !value).map(([key]) => key);


      if (Capacitor.isNativePlatform()) {
        if (!googleWebClientId) {
          return { configured: false, auth: null, reason: 'client' };
        }
        await GoogleSignIn.initialize({ clientId: googleWebClientId });
        if (missing.length) {
          let user = null;
          try {
            user = JSON.parse(await getItem('google-display-profile') || 'null');
          } catch {
            // A stale local display profile must not block interactive sign-in.
          }
          return { configured: true, auth: null, user };
        }
      }

      if (missing.length) return { configured:false, auth:null, reason:'firebase' };
      const app = getApps().find(item => item.name === 'bwise-library') || initializeApp(config, 'bwise-library');
      auth = getAuth(app);
      return { configured: true, auth, reason: '' };
    })().catch(error => {
      setupPromise = null;
      throw error;
    });
  }
  return setupPromise;
}

export function observeAccount(callback) {
  if (!auth) throw new Error('Google sign-in is not initialized.');
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  if (Capacitor.isNativePlatform()) {
    if (!googleWebClientId) throw new Error('Google Web Client ID is missing. Set GOOGLE_WEB_CLIENT_ID in the app build configuration.');
    let result;
    try {
      result = await GoogleSignIn.signIn();
    } catch (error) {
      if (!/account reauth failed/i.test(String(error?.message || ''))) throw error;
      try {
        await GoogleSignIn.signOut();
      } catch {
        // Still present the interactive Google prompt if clearing state fails.
      }
      result = await GoogleSignIn.signIn();
    }
    if (!result.idToken) throw new Error('Google sign-in did not return an ID token.');
    if (!auth) {
      const user={displayName:result.displayName,email:result.email,photoURL:result.imageUrl};
      await setItem('google-display-profile',JSON.stringify(user));
      return {user};
    }
    return signInWithCredential(auth, GoogleAuthProvider.credential(result.idToken));
  }

  return signInWithPopup(auth, new GoogleAuthProvider());
}

export async function signOutAccount() {
  if (auth) await signOut(auth);
  await setItem('google-display-profile','null');
  if (Capacitor.isNativePlatform()) await GoogleSignIn.signOut();
}

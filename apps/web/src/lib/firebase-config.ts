// Firebase web config, read from environment variables while the app is running (not at build time).
// These values are public by design: the browser needs them to sign in.
export type FirebaseWebConfig = { apiKey?: string; authDomain?: string; projectId?: string; appId?: string };

/** Server only. The bracket lookup through a variable stops Next.js from inlining the value during the build. */
export function readFirebaseConfig(): FirebaseWebConfig {
  const env = (name: string) => {
    const value = process.env[name];
    if (!value) console.error(`[firebase-config] ${name} is not set`);
    return value;
  };
  return {
    apiKey: env("NEXT_PUBLIC_FIREBASE_API_KEY"),
    authDomain: env("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
    projectId: env("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
    appId: env("NEXT_PUBLIC_FIREBASE_APP_ID"),
  };
}

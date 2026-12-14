import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  updateProfile,
  type User,
} from "firebase/auth";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface ExternalIdentity {
  email: string;
  displayName: string;
  externalId: string;
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let firebaseApp: ReturnType<typeof initializeApp> | null = null;
function getFirebaseAuth() {
  if (!firebaseApp) {
    firebaseApp = initializeApp(firebaseConfig);
  }
  return getAuth(firebaseApp);
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

function identityFromUser(user: User): ExternalIdentity {
  const email = user.email || `${user.uid}@firebase.journal.app`;
  return {
    email,
    displayName: user.displayName || user.email?.split("@")[0] || email.split("@")[0],
    externalId: user.uid,
  };
}

export async function signUpWithFirebase(
  email: string,
  password: string,
  displayName?: string,
): Promise<ExternalIdentity> {
  const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName });
  }
  return identityFromUser(cred.user);
}

export async function signInWithFirebase(
  email: string,
  password: string,
): Promise<ExternalIdentity> {
  const cred = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  return identityFromUser(cred.user);
}

export async function signUpWithSupabase(
  email: string,
  password: string,
  displayName?: string,
): Promise<ExternalIdentity> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { displayName } },
  });
  if (error) throw new Error(error.message);
  const user = data.user;
  if (!user) throw new Error("Supabase sign-up did not return a user.");
  return {
    email: user.email || `${user.id}@supabase.journal.app`,
    displayName: (user.user_metadata?.displayName as string) || user.email?.split("@")[0] || user.id,
    externalId: user.id,
  };
}

export async function signInWithSupabase(
  email: string,
  password: string,
): Promise<ExternalIdentity> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(error?.message || "Supabase sign-in failed.");
  const user = data.user;
  return {
    email: user.email || `${user.id}@supabase.journal.app`,
    displayName: (user.user_metadata?.displayName as string) || user.email?.split("@")[0] || user.id,
    externalId: user.id,
  };
}

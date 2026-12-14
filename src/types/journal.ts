export type ThemePreference = "system" | "light" | "dark";
export type MoodKind = "moment" | "daily";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  profileColor: string | null;
  profileSongUrl: string | null;
  topConnections: string[];
  isPro: boolean;
  planType: string;
  subscriptionStatus: string;
  stripeCustomerId: string | null;
  subscriptionCurrentPeriodEnd: number | null;
  hasPasscode: boolean;
  autoLockMinutes: number;
  themePreference: ThemePreference;
  createdAt: number;
  updatedAt: number;
}

export interface DeviceSession {
  id: string;
  deviceName: string;
  createdAt: number;
  lastSeenAt: number;
  isCurrent: boolean;
}

export interface JournalAttachment {
  id: string;
  entryId: string;
  kind: "photo" | "audio";
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  durationSec: number | null;
  caption: string;
  waveform: number[] | null;
  url: string;
  localDataUrl?: string; // Used when pending offline upload
  pendingUpload?: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface JournalEntry {
  id: string;
  title: string;
  body: string;
  entryDate: number;
  moodValence: number | null; // -1.0 to 1.0
  moodKind: MoodKind | null;
  feelings: string[];
  contexts: string[];
  promptId: string | null;
  promptText: string | null;
  locationLabel: string;
  isBookmarked: boolean;
  isPinned: boolean;
  wordCount: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  dirty?: boolean; // Unsynced local edit waiting for push
}

export type EntryFilter = "all" | "bookmarked" | "reflections" | "moods" | "photos" | "audio";

export type SyncState = "synced" | "syncing" | "offline" | "error";

export interface ReflectionPrompt {
  id: string;
  category:
    | "Unpack a Feeling"
    | "Stress & Relief"
    | "Self-Compassion"
    | "Relationships"
    | "Gratitude"
    | "Evening Wind-Down";
  text: string;
  hint: string;
}

export interface SavedLink {
  id: string;
  url: string;
  title: string;
  description: string;
  sourcePlatform: string;
  tags: string[];
  status: "want" | "remember" | "got";
  createdAt: number;
  updatedAt: number;
}

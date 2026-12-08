export type ValenceLevel = "very-unpleasant" | "unpleasant" | "neutral" | "pleasant" | "very-pleasant";

export interface ValenceMeta {
  level: ValenceLevel;
  label: string;
  shortLabel: string;
  fgVar: string;
  bgVar: string;
  petalVar: string;
  suggestions: string[];
}

export function getValenceMeta(valence: number): ValenceMeta {
  if (valence <= -0.55) {
    return {
      level: "very-unpleasant",
      label: "Very Unpleasant",
      shortLabel: "Heavy",
      fgVar: "var(--mood-vu-fg)",
      bgVar: "var(--mood-vu-bg)",
      petalVar: "var(--mood-vu-petal)",
      suggestions: [
        "Overwhelmed",
        "Anxious",
        "Drained",
        "Sad",
        "Lonely",
        "Hopeless",
        "Angry",
        "Ashamed",
        "Grieving",
      ],
    };
  }
  if (valence <= -0.15) {
    return {
      level: "unpleasant",
      label: "Slightly Unpleasant",
      shortLabel: "Unsettled",
      fgVar: "var(--mood-u-fg)",
      bgVar: "var(--mood-u-bg)",
      petalVar: "var(--mood-u-petal)",
      suggestions: [
        "Worried",
        "Restless",
        "Stressed",
        "Frustrated",
        "Tired",
        "Uneasy",
        "Discouraged",
        "Tense",
        "Irritable",
      ],
    };
  }
  if (valence < 0.15) {
    return {
      level: "neutral",
      label: "Neutral",
      shortLabel: "Steady",
      fgVar: "var(--mood-n-fg)",
      bgVar: "var(--mood-n-bg)",
      petalVar: "var(--mood-n-petal)",
      suggestions: [
        "Calm",
        "Reflective",
        "Quiet",
        "Grounded",
        "Uncertain",
        "Numb",
        "Thoughtful",
        "Indifferent",
        "Patient",
      ],
    };
  }
  if (valence < 0.55) {
    return {
      level: "pleasant",
      label: "Slightly Pleasant",
      shortLabel: "Warm",
      fgVar: "var(--mood-p-fg)",
      bgVar: "var(--mood-p-bg)",
      petalVar: "var(--mood-p-petal)",
      suggestions: [
        "Relieved",
        "Hopeful",
        "Content",
        "Peaceful",
        "Curious",
        "Supported",
        "Warm",
        "Encouraged",
        "Clear",
      ],
    };
  }
  return {
    level: "very-pleasant",
    label: "Very Pleasant",
    shortLabel: "Bright",
    fgVar: "var(--mood-vp-fg)",
    bgVar: "var(--mood-vp-bg)",
    petalVar: "var(--mood-vp-petal)",
    suggestions: [
      "Grateful",
      "Joyful",
      "Loved",
      "Inspired",
      "Proud",
      "Energized",
      "Free",
      "Delighted",
      "Excited",
    ],
  };
}

export const LIFE_CONTEXTS = [
  "Work",
  "Family",
  "Friends",
  "Partner",
  "Health",
  "Sleep",
  "Self-Care",
  "Morning",
  "Evening",
  "Creativity",
  "Money",
  "Travel",
];

export const QUICK_PLACES = ["Home", "Bedroom", "Walk", "Café", "Desk", "Commute"];

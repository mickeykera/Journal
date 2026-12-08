import type { ReflectionPrompt } from "../types/journal";

export const REFLECTION_PROMPTS: ReflectionPrompt[] = [
  {
    id: "unpack-weight",
    category: "Unpack a Feeling",
    text: "What feels heaviest right now, and what part of it can wait until tomorrow?",
    hint: "Try separating what needs action today from what is simply asking to be noticed.",
  },
  {
    id: "body-check",
    category: "Unpack a Feeling",
    text: "If your body could speak for your current mood, where are you holding it and what would soften it?",
    hint: "Notice your shoulders, jaw, chest, or breath without trying to fix them immediately.",
  },
  {
    id: "unsaid-truth",
    category: "Unpack a Feeling",
    text: "What have you been hesitant to admit out loud—even to yourself—this week?",
    hint: "Write it plainly, knowing nobody else is reading over your shoulder.",
  },
  {
    id: "stress-trigger",
    category: "Stress & Relief",
    text: "What drained your energy today, and what gave even a small amount back?",
    hint: "Notice both sides so one hard hour doesn't define the whole day.",
  },
  {
    id: "let-go",
    category: "Stress & Relief",
    text: "What expectation are you carrying today that wasn’t actually yours to pick up?",
    hint: "Name who or what set that standard, and decide if it still serves you.",
  },
  {
    id: "friend-advice",
    category: "Self-Compassion",
    text: "If someone you loved came to you feeling exactly how you feel right now, what would you tell them?",
    hint: "Offer yourself the same tone of patience and warmth.",
  },
  {
    id: "good-enough",
    category: "Self-Compassion",
    text: "Where did you try hard today, even if the outcome wasn’t tidy?",
    hint: "Effort counts, especially on low-energy days.",
  },
  {
    id: "connection-moment",
    category: "Relationships",
    text: "Who crossed your mind today, and what feeling came with thinking of them?",
    hint: "It could be gratitude, longing, friction, or simply missing someone.",
  },
  {
    id: "boundary-check",
    category: "Relationships",
    text: "Was there a moment recently where you needed more space—or more closeness—than you asked for?",
    hint: "Explore what made it hard or easy to ask.",
  },
  {
    id: "small-joy",
    category: "Gratitude",
    text: "Describe one quiet moment from today you want to remember.",
    hint: "A sound, a slant of light, a kind sentence, or an ordinary comfort.",
  },
  {
    id: "unexpected-ease",
    category: "Gratitude",
    text: "What went smoother today than you worried it would?",
    hint: "Let your mind register when things turn out okay.",
  },
  {
    id: "evening-close",
    category: "Evening Wind-Down",
    text: "Before today closes, what three words sum up your inner weather—and why?",
    hint: "No need for a neat lesson; just set the day down on paper.",
  },
];

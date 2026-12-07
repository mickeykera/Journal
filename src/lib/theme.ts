import type { ThemePreference } from "../types/journal";

const STORAGE_KEY = "journal_theme_pref";

export function getStoredThemePreference(): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // ignore storage errors
  }
  return "system";
}

export function resolveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

/**
 * Suppresses transitions briefly during theme flips so colors commit cleanly without smearing
 * (from better-motion transitions.md).
 */
export function applyThemeWithSuppression(pref: ThemePreference): "light" | "dark" {
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // ignore
  }

  const resolved = resolveTheme(pref);
  const style = document.createElement("style");
  style.append(document.createTextNode("*,*::before,*::after{transition:none !important}"));
  document.head.append(style);

  document.documentElement.dataset.theme = resolved;

  const lightMeta = document.querySelector('meta[name="theme-color"][media*="light"]');
  const darkMeta = document.querySelector('meta[name="theme-color"][media*="dark"]');
  if (lightMeta && darkMeta) {
    if (pref === "system") {
      lightMeta.setAttribute("content", "#F4F3F8");
      darkMeta.setAttribute("content", "#0E0D14");
    } else {
      const activeColor = resolved === "dark" ? "#0E0D14" : "#F4F3F8";
      lightMeta.setAttribute("content", activeColor);
      darkMeta.setAttribute("content", activeColor);
    }
  }

  void document.body.offsetHeight;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => style.remove());
  });

  return resolved;
}

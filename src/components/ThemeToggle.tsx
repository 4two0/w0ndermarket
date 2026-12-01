"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

// Umschalter Hell/Dunkel. Setzt data-theme auf <html> und merkt sich die Wahl lokal.
// Das Anti-Flicker-Script im Layout setzt das Theme bereits vor dem ersten Paint.

export default function ThemeToggle({ className }: { className?: string }) {
  const t = useT("home");
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "light" ? "light" : "dark");
  }, []);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("wm-theme", next);
    } catch {
      /* ignore */
    }
  }

  const label = theme === "light" ? t("theme.toDark") : t("theme.toLight");
  return (
    <button type="button" onClick={toggle} className={className ?? "theme-toggle"} aria-label={label} title={label}>
      <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
    </button>
  );
}

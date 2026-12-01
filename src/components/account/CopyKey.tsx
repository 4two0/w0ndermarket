"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

export default function CopyKey({ value }: { value: string }) {
  const codeRef = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "selected">("idle");
  const t = useT("account");

  function selectText() {
    const el = codeRef.current;
    if (!el) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      selectText();
      setStatus("selected");
    }
    window.setTimeout(() => setStatus("idle"), 2200);
  }

  return (
    <div className="acc-key">
      <code ref={codeRef}>{value}</code>
      <button type="button" className="iconbtn acc-copy" onClick={copy}>
        {status === "copied" ? t("copy.copied") : status === "selected" ? t("copy.selected") : t("copy.copy")}
      </button>
    </div>
  );
}

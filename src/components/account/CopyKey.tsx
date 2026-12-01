"use client";

import { useRef, useState } from "react";

export default function CopyKey({ value }: { value: string }) {
  const codeRef = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "selected">("idle");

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
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard nicht verfügbar");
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
        {status === "copied" ? "Kopiert ✓" : status === "selected" ? "Markiert – Strg+C" : "Kopieren"}
      </button>
    </div>
  );
}

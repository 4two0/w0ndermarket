"use client";

import { useT } from "@/lib/i18n/client";

// [DISCORD] Wiederverwendbarer Button, der zum Login-Route-Handler führt.
// Als <a>, kein <button>, damit der Browser eine echte GET-Navigation (Redirect zu Discord) macht.
// Styles inline gehalten, da die Discord-Marke in den vorhandenen CSS-Dateien nicht vorkommt.
const DISCORD_BLURPLE = "#5865F2";

export default function DiscordLoginButton() {
  const t = useT("social");
  return (
    <div style={{ marginTop: 20 }}>
      <div
        role="separator"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          margin: "16px 0",
          color: "#7a8aa8",
          fontSize: 13,
        }}
      >
        <span style={{ flex: 1, height: 1, background: "rgba(122,138,168,.3)" }} />
        <span>{t("discord.orDivider")}</span>
        <span style={{ flex: 1, height: 1, background: "rgba(122,138,168,.3)" }} />
      </div>
      <a
        href="/api/auth/discord/login"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          width: "100%",
          padding: "12px 16px",
          borderRadius: 10,
          background: DISCORD_BLURPLE,
          color: "#fff",
          fontWeight: 600,
          textDecoration: "none",
          boxSizing: "border-box",
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M20.317 4.369A19.79 19.79 0 0 0 15.885 3c-.21.375-.45.88-.617 1.28a18.27 18.27 0 0 0-5.537 0A12.6 12.6 0 0 0 9.11 3 19.74 19.74 0 0 0 4.677 4.37C1.9 8.48 1.144 12.49 1.522 16.44a19.9 19.9 0 0 0 6.073 3.058c.49-.666.927-1.374 1.304-2.118a12.9 12.9 0 0 1-2.053-.983c.172-.126.34-.258.502-.393a14.2 14.2 0 0 0 12.3 0c.164.14.332.272.502.393-.656.387-1.345.717-2.055.984.377.743.814 1.451 1.304 2.117a19.84 19.84 0 0 0 6.075-3.057c.443-4.58-.757-8.556-3.167-12.072ZM8.68 14.01c-1.183 0-2.157-1.085-2.157-2.42 0-1.333.955-2.42 2.157-2.42 1.21 0 2.176 1.096 2.157 2.42 0 1.335-.955 2.42-2.157 2.42Zm6.64 0c-1.183 0-2.157-1.085-2.157-2.42 0-1.333.955-2.42 2.157-2.42 1.21 0 2.176 1.096 2.157 2.42 0 1.335-.946 2.42-2.157 2.42Z"
          />
        </svg>
        <span>{t("discord.loginButton")}</span>
      </a>
    </div>
  );
}

"use client";

import { useFormState } from "react-dom";
import { unlinkDiscordAction, type FormState } from "@/lib/auth-actions";
import { useT } from "@/lib/i18n/client";
import SubmitButton from "@/components/account/SubmitButton";
import FormMessage from "@/components/account/FormMessage";

const initial: FormState = {};

// Konto-Einstellungen: Discord verknüpfen (Link zum OAuth-Start) oder trennen (Server Action).
export default function DiscordSection({
  linked,
  username,
}: {
  linked: boolean;
  username: string | null;
}) {
  const [state, formAction] = useFormState(unlinkDiscordAction, initial);
  const t = useT("social");

  return (
    <div className="acc-form">
      <FormMessage state={state} />
      {linked ? (
        <>
          <p className="acc-muted">{t("account.discordLinkedAs", { name: username || "Discord" })}</p>
          <form action={formAction}>
            <SubmitButton pendingText={t("account.resendPending")} className="btn-primary acc-btn-inline">
              {t("account.discordUnlinkButton")}
            </SubmitButton>
          </form>
        </>
      ) : (
        <>
          <p className="acc-muted">{t("account.discordNotLinked")}</p>
          {/* [DISCORD] Verknüpfen läuft über denselben OAuth-Start; im Callback wird an das
              eingeloggte Konto angehängt. */}
          <a
            href="/api/auth/discord/login"
            style={{
              display: "inline-block",
              padding: "10px 16px",
              borderRadius: 10,
              background: "#5865F2",
              color: "#fff",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {t("account.discordLinkButton")}
          </a>
        </>
      )}
    </div>
  );
}

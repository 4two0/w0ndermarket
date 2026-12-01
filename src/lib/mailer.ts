import "server-only";
import nodemailer from "nodemailer";
import { DEFAULT_LOCALE, type Locale } from "./i18n/config";

// E-Mail-Versand per SMTP. Alle Zugangsdaten kommen aus der Server-Umgebung, nie aus dem Chat:
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE ("1" für Port 465)
// Fehlt die Konfiguration, wird die Mail nur geloggt (Dev) statt versendet – nie geworfen.

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || process.env.APP_URL || "https://w0nder.eu").replace(/\/$/, "");
}

let cached: nodemailer.Transporter | null | undefined;

function transport(): nodemailer.Transporter | null {
  if (cached !== undefined) return cached;
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    cached = null;
    return null;
  }
  cached = nodemailer.createTransport({
    host,
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "1",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return cached;
}

function fromAddress(): string {
  return process.env.SMTP_FROM?.trim() || "w0nder.Market <no-reply@w0nder.eu>";
}

export function isMailConfigured(): boolean {
  return !!process.env.SMTP_HOST?.trim();
}

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendMail(mail: Mail): Promise<boolean> {
  const tx = transport();
  if (!tx) {
    console.info(`[mail] SMTP nicht konfiguriert – würde an ${mail.to} senden: "${mail.subject}"`);
    return false;
  }
  try {
    await tx.sendMail({
      from: fromAddress(),
      to: mail.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text ?? mail.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    });
    return true;
  } catch (err) {
    console.warn("[mail] Versand fehlgeschlagen:", err);
    return false;
  }
}

/** Markenrahmen (Chrome/Blau) um einen HTML-Inhalt – für alle Transaktions-Mails. */
export function brandedEmail(opts: { heading: string; bodyHtml: string; locale?: Locale }): string {
  const url = appUrl();
  return `<!doctype html><html lang="${opts.locale ?? DEFAULT_LOCALE}"><body style="margin:0;background:#0b1220;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#e5eaf5">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:560px;background:#111a2e;border:1px solid #1e2a44;border-radius:16px;overflow:hidden">
      <tr><td style="padding:24px 28px;background:linear-gradient(135deg,#1e3a8a,#2563eb);text-align:center">
        <span style="font-size:20px;font-weight:700;letter-spacing:.5px;color:#fff">w0nder.Market</span>
      </td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 16px;font-size:20px;color:#fff">${opts.heading}</h1>
        <div style="font-size:15px;line-height:1.6;color:#c7d2e5">${opts.bodyHtml}</div>
      </td></tr>
      <tr><td style="padding:18px 28px;border-top:1px solid #1e2a44;font-size:12px;color:#7a8aa8;text-align:center">
        <a href="${url}" style="color:#60a5fa;text-decoration:none">w0nder.eu</a>
      </td></tr>
    </table>
  </td></tr></table>
  </body></html>`;
}

export { appUrl };

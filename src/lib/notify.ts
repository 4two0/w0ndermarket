import "server-only";
import { getSetting, SETTING_KEYS } from "./settings";

// Discord-Webhook-Benachrichtigungen (Kauf, Lagerwarnung). Fehlt die Webhook-URL,
// wird nur geloggt – nie geworfen, damit Checkout/Fulfillment nie daran scheitern.
// Die Webhook-URL steht in der Server-Umgebung (DISCORD_WEBHOOK_URL), nicht im Chat.

function webhookUrl(): string | null {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  return url && /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(url) ? url : null;
}

interface Embed {
  title: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
}

async function send(embed: Embed): Promise<void> {
  const url = webhookUrl();
  if (!url) {
    console.info("[notify] DISCORD_WEBHOOK_URL nicht gesetzt – übersprungen:", embed.title);
    return;
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ embeds: [{ color: 0x3b82f6, ...embed }] }),
    });
    if (!res.ok) console.warn("[notify] Discord-Webhook antwortete", res.status);
  } catch (err) {
    console.warn("[notify] Discord-Webhook fehlgeschlagen:", err);
  }
}

export async function notifyPurchase(opts: {
  orderId: string;
  email: string;
  totalCents: number;
  items: { title: string; duration: string }[];
}): Promise<void> {
  const total = (opts.totalCents / 100).toFixed(2);
  await send({
    title: "🛒 Neuer Verkauf",
    color: 0x22c55e,
    fields: [
      { name: "Betrag", value: `${total} €`, inline: true },
      { name: "Bestellung", value: `\`${opts.orderId}\``, inline: true },
      { name: "Kunde", value: opts.email, inline: false },
      {
        name: "Artikel",
        value: opts.items.map((i) => `• ${i.title} (${i.duration})`).join("\n").slice(0, 1000) || "—",
      },
    ],
  });
}

export async function notifyLowStock(opts: {
  productTitle: string;
  duration: string;
  remaining: number;
}): Promise<void> {
  const threshold = parseInt(await getSetting(SETTING_KEYS.lowStockThreshold), 10) || 3;
  await send({
    title: "⚠️ Lagerbestand niedrig",
    color: 0xf59e0b,
    description: `**${opts.productTitle}** (${opts.duration}) hat nur noch **${opts.remaining}** Key(s) übrig (Warnschwelle: ${threshold}).`,
  });
}

export async function notifyNewTicket(opts: { subject: string; email: string }): Promise<void> {
  await send({
    title: "🎫 Neues Support-Ticket",
    color: 0x6366f1,
    fields: [
      { name: "Betreff", value: opts.subject.slice(0, 256) },
      { name: "Von", value: opts.email, inline: true },
    ],
  });
}

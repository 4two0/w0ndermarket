import "server-only";
import { getSetting, SETTING_KEYS } from "./settings";

// [COMMERCE] Privater Discord-Bestell-Kanal („Ticket") pro bezahltem Kauf – neutral vom
// zweiten Shop übernommen. Nur Käufer, Team-Rolle und Bot sehen den Kanal. Inhalt: eine
// neutrale Bestellbestätigung mit Eckdaten und (falls vorhanden) dem Lizenz-Key.
//
// Konfiguration:
//   DISCORD_BOT_TOKEN          – Bot-Token (bereits für die Rollen-Vergabe genutzt)
//   DISCORD_ORDER_TICKETS=1    – Funktion aktivieren (sonst passiert nichts)
//   DISCORD_TICKET_CATEGORY_ID – optional: Kategorie, in der die Kanäle entstehen
//   DISCORD_STAFF_ROLE_ID      – optional: Team-Rolle, die Zugriff bekommt
// Guild-ID kommt aus den Einstellungen (discord.guild_id), Einladungslink aus discord.invite.

const DISCORD_API = "https://discord.com/api/v10";

// Berechtigungs-Bits (Discord permissions).
const VIEW_CHANNEL = 1024n;
const SEND_MESSAGES = 2048n;
const EMBED_LINKS = 16384n;
const ATTACH_FILES = 32768n;
const READ_HISTORY = 65536n;
const MANAGE_CHANNELS = 16n;
const MANAGE_MESSAGES = 8192n;
const MEMBER_VIEW = VIEW_CHANNEL | SEND_MESSAGES | EMBED_LINKS | ATTACH_FILES | READ_HISTORY;

function ticketsEnabled(): boolean {
  const flag = (process.env.DISCORD_ORDER_TICKETS || "").toLowerCase();
  return ["1", "true", "yes", "on"].includes(flag) && !!process.env.DISCORD_BOT_TOKEN?.trim();
}

async function discordApi(
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> }> {
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
  const headers: Record<string, string> = {
    Authorization: `Bot ${botToken}`,
    "Content-Type": "application/json",
    "User-Agent": "DiscordBot (w0nder.Market, 1.0)",
  };
  // Einfaches Rate-Limit-Handling (max. 1 Wiederholung bei 429).
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${DISCORD_API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.status === 429) {
      const retry = Math.min(5, Number(json.retry_after) || 1);
      await new Promise((r) => setTimeout(r, retry * 1000));
      continue;
    }
    return { status: res.status, json };
  }
  return { status: 429, json: {} };
}

export interface OrderTicketInput {
  orderId: string;
  productSummary: string;
  paidLabel: string;
  couponCode: string | null;
  email: string;
  keys: string[];
  customerDiscordId: string | null;
  customerName: string | null;
}

/**
 * Erstellt einen privaten Bestell-Kanal und postet die Bestätigung. Best effort:
 * Fehler werden protokolliert, aber nie nach außen geworfen (die Lieferung darf nie scheitern).
 */
export async function createOrderTicket(input: OrderTicketInput): Promise<void> {
  if (!ticketsEnabled()) return;

  const guildId = (await getSetting(SETTING_KEYS.discordGuildId))?.trim() || process.env.DISCORD_GUILD_ID?.trim() || "";
  if (!guildId) return;

  const categoryId = process.env.DISCORD_TICKET_CATEGORY_ID?.trim() || "";
  const staffRoleId = process.env.DISCORD_STAFF_ROLE_ID?.trim() || "";
  const inviteUrl = (await getSetting(SETTING_KEYS.discordInvite))?.trim() || "";

  // Bot-ID für die eigene Kanal-Berechtigung ermitteln.
  const me = await discordApi("GET", "/users/@me");
  const botId = typeof me.json.id === "string" ? me.json.id : null;

  const baseOverwrites: Array<Record<string, unknown>> = [
    { id: guildId, type: 0, allow: "0", deny: VIEW_CHANNEL.toString() }, // @everyone: nicht sehen
  ];
  if (botId) {
    baseOverwrites.push({ id: botId, type: 1, allow: (MEMBER_VIEW | MANAGE_CHANNELS | MANAGE_MESSAGES).toString(), deny: "0" });
  }
  if (staffRoleId) {
    baseOverwrites.push({ id: staffRoleId, type: 0, allow: (MEMBER_VIEW | MANAGE_MESSAGES).toString(), deny: "0" });
  }

  const uname = (input.customerName || "kunde").toLowerCase().replace(/[^a-z0-9]/g, "") || "kunde";
  const shortId = input.orderId.replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase();
  const channelName = `bestellung-${shortId}-${uname}`.slice(0, 90);
  const topic = `Bestellung ${input.orderId} | ${input.productSummary}`.slice(0, 1024);

  const payload: Record<string, unknown> = { name: channelName, type: 0, topic };
  if (categoryId) payload.parent_id = categoryId;

  // Zuerst MIT Käufer-Zugriff versuchen; ist er (noch) nicht auf dem Server, ohne ihn anlegen.
  let needsJoin = false;
  const withCustomer = input.customerDiscordId
    ? [...baseOverwrites, { id: input.customerDiscordId, type: 1, allow: MEMBER_VIEW.toString(), deny: "0" }]
    : baseOverwrites;

  let res = await discordApi("POST", `/guilds/${guildId}/channels`, { ...payload, permission_overwrites: withCustomer });
  if ((res.status === 400 || res.status === 404) && input.customerDiscordId) {
    needsJoin = true;
    res = await discordApi("POST", `/guilds/${guildId}/channels`, { ...payload, permission_overwrites: baseOverwrites });
  }
  if (res.status !== 200 && res.status !== 201) {
    console.warn(`[discord-ticket] Kanal für Bestellung ${input.orderId} nicht erstellt: HTTP ${res.status}`);
    return;
  }
  const channelId = typeof res.json.id === "string" ? res.json.id : null;
  if (!channelId) return;

  const customerField = input.customerDiscordId
    ? `<@${input.customerDiscordId}>${input.customerName ? ` (\`${input.customerName}\`)` : ""}`
    : input.email || "—";

  const fields = [
    { name: "Bestellung", value: `\`${input.orderId}\``, inline: true },
    { name: "Produkt(e)", value: input.productSummary.slice(0, 1024), inline: true },
    { name: "Betrag", value: input.paidLabel, inline: true },
    { name: "Kunde", value: customerField.slice(0, 1024), inline: true },
    { name: "Gutschein", value: input.couponCode || "–", inline: true },
  ];
  fields.push(
    input.keys.length > 0
      ? { name: "Lizenz-Key(s) – automatisch geliefert", value: "```\n" + input.keys.join("\n").slice(0, 1000) + "\n```", inline: false }
      : { name: "Lieferung", value: "Es wurde noch kein Key automatisch zugewiesen – das Team liefert ihn gleich hier im Ticket nach.", inline: false }
  );

  const mentions: string[] = [];
  if (input.customerDiscordId) mentions.push(`<@${input.customerDiscordId}>`);
  if (staffRoleId) mentions.push(`<@&${staffRoleId}>`);
  let content = `${mentions.join(" ")}\nVielen Dank für deinen Kauf! Deine Bestellung ist bestätigt. Fragen? Einfach hier schreiben – wir sind für dich da.`;
  if (needsJoin && inviteUrl) {
    content += `\n(Der Kunde ist noch nicht auf dem Server – Einladung: ${inviteUrl})`;
  }

  await discordApi("POST", `/channels/${channelId}/messages`, {
    content: content.slice(0, 2000),
    embeds: [{ title: `Neue Bestellung ${input.orderId}`, color: 0x3b8cff, fields, timestamp: new Date().toISOString() }],
    allowed_mentions: { parse: ["users", "roles"] },
  });

  console.log(`[discord-ticket] Bestell-Kanal ${channelId} für Bestellung ${input.orderId} angelegt.`);
}

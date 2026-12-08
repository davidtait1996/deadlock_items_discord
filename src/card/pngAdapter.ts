import puppeteer, { type Browser } from "puppeteer";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import type { AbilityCard, Accent, Card, ItemCard, ItemEffect } from "./card.js";

let browser: Browser | null = null;
let server: Server | null = null;
let serverPort: number | null = null;

const htmlStore = new Map<string, string>();

export const ACCENT_HEX: Record<Accent, string> = {
  weapon: "#e8a838",
  vitality: "#86c921",
  spirit: "#9f6aff",
  neutral: "#8855cc",
  ability: "#bc8ee8",
};

const VIEWPORT_WIDTH: Record<Card["kind"], number> = { item: 420, ability: 440 };

/** Renders a Card to a PNG screenshot of its HTML layout. */
export async function renderCardPng(card: Card): Promise<Buffer> {
  const html = card.kind === "item" ? itemHtml(card) : abilityHtml(card);
  const [b, port] = await Promise.all([getBrowser(), getServerPort()]);
  const page = await b.newPage();

  const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  htmlStore.set(key, html);

  try {
    await page.setViewport({ width: VIEWPORT_WIDTH[card.kind], height: 900 });
    await page.goto(`http://127.0.0.1:${port}/${key}`, { waitUntil: "domcontentloaded" });
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 });

    const el = await page.waitForSelector(".card", { timeout: 5000 });
    if (!el) throw new Error(".card element not found");

    return Buffer.from(await el.screenshot({ type: "png" }));
  } finally {
    htmlStore.delete(key);
    await page.close();
  }
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
  if (server) {
    server.close();
    server = null;
    serverPort = null;
  }
}

async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.connected) {
    browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox"],
    });
  }
  return browser;
}

// Serves the card HTML to Chromium over loopback so remote images load like a normal page.
async function getServerPort(): Promise<number> {
  if (serverPort !== null) return serverPort;
  return new Promise((resolve) => {
    server = createServer((req, res) => {
      const key = req.url?.slice(1) ?? "";
      const html = htmlStore.get(key) ?? "<html><body></body></html>";
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    });
    server.listen(0, "127.0.0.1", () => {
      serverPort = (server!.address() as AddressInfo).port;
      resolve(serverPort);
    });
  });
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function itemHtml(card: ItemCard): string {
  const color = ACCENT_HEX[card.accent];
  const facts = card.facts
    .map((f) => `<div class="meta-item">${esc(f.label)}<strong>${esc(f.value)}</strong></div>`)
    .join("");
  const innate = card.innate
    .map((s) => `<div class="innate-row"><span class="innate-val">${esc(s.value)}</span><span class="innate-label">${esc(s.label)}</span></div>`)
    .join("");
  const effects = card.effects.map(effectHtml).join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; background: transparent; display: inline-block; }
  .card { width: 380px; background: #16181f; border: 2px solid ${color}; border-radius: 10px; overflow: hidden; color: white; }
  .header { background: linear-gradient(90deg, ${color}33, ${color}11); border-bottom: 2px solid ${color}; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .name { font-size: 19px; font-weight: 700; color: ${color}; line-height: 1.2; }
  .tier-badge { background: ${color}; color: #111; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 4px; white-space: nowrap; }
  .image-wrap { background: radial-gradient(circle at center, ${color}22, #0e1015 70%); display: flex; justify-content: center; padding: 12px; border-bottom: 1px solid #ffffff18; }
  .image-wrap img { max-height: 120px; object-fit: contain; }
  .meta { display: flex; border-bottom: 1px solid #ffffff18; }
  .meta-item { flex: 1; padding: 7px 12px; font-size: 11px; color: #999; border-right: 1px solid #ffffff18; }
  .meta-item:last-child { border-right: none; }
  .meta-item strong { display: block; font-size: 14px; color: white; }
  .innate { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; padding: 10px 14px; background: #0e1015; border-bottom: 1px solid #ffffff18; }
  .innate-row { display: flex; align-items: baseline; gap: 6px; font-size: 13px; }
  .innate-val { color: ${color}; font-weight: 700; white-space: nowrap; }
  .innate-label { color: #ccc; }
  .effect { margin: 10px 12px; border: 1px solid #ffffff1f; border-radius: 8px; overflow: hidden; background: #1b1e27; }
  .effect-head { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: #ffffff0d; border-bottom: 1px solid #ffffff14; }
  .kind { font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: ${color}; }
  .effect.active .kind { background: ${color}; color: #111; padding: 1px 7px; border-radius: 3px; }
  .cooldown { font-size: 12px; color: #ddd; font-weight: 600; }
  .cooldown span { color: #888; font-weight: 400; margin-right: 4px; }
  .block { padding: 9px 10px; }
  .block + .block { border-top: 1px dashed #ffffff1a; }
  .desc { font-size: 13px; color: #d4d4d4; line-height: 1.45; white-space: pre-line; }
  .statuses { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .status { font-size: 11px; font-weight: 700; color: #ff8a8a; border: 1px solid #ff8a8a66; background: #ff8a8a14; padding: 1px 8px; border-radius: 10px; }
  .highlights { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .hl { flex: 1 1 0; min-width: 96px; background: #0e1015; border: 1px solid ${color}55; border-radius: 6px; padding: 6px 8px; text-align: center; }
  .hl-scale { font-size: 10px; color: ${color}bb; }
  .hl-val { font-size: 18px; font-weight: 700; color: ${color}; line-height: 1.2; }
  .hl-label { font-size: 11px; color: #aaa; }
  .stats { margin-top: 8px; }
  .stat-row { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; font-size: 12px; }
  .stat-label { color: #999; }
  .stat-val { color: #eee; font-weight: 600; white-space: nowrap; }
  .stat-val em { font-style: normal; color: ${color}bb; font-weight: 400; margin-left: 4px; font-size: 11px; }
  .spacer { height: 2px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <span class="name">${esc(card.name)}</span>
    ${card.tierLabel ? `<span class="tier-badge">${esc(card.tierLabel)}</span>` : ""}
  </div>
  ${card.imageUrl ? `<div class="image-wrap"><img src="${esc(card.imageUrl)}" /></div>` : ""}
  ${facts ? `<div class="meta">${facts}</div>` : ""}
  ${innate ? `<div class="innate">${innate}</div>` : ""}
  ${effects}
  <div class="spacer"></div>
</div>
</body>
</html>`;
}

function effectHtml(effect: ItemEffect): string {
  const blocks = effect.blocks
    .map((b) => {
      const statuses = b.statuses.map((s) => `<span class="status">${esc(s)}</span>`).join("");
      const highlights = b.highlights
        .map((s) => `<div class="hl">${s.scaling ? `<div class="hl-scale">${esc(s.scaling)}</div>` : ""}<div class="hl-val">${esc(s.value)}</div><div class="hl-label">${esc(s.label)}</div></div>`)
        .join("");
      const stats = b.stats
        .map((s) => `<div class="stat-row"><span class="stat-label">${esc(s.label)}</span><span class="stat-val">${esc(s.value)}${s.scaling ? `<em>${esc(s.scaling)}</em>` : ""}</span></div>`)
        .join("");
      return `<div class="block">
        ${b.text ? `<div class="desc">${esc(b.text)}</div>` : ""}
        ${statuses ? `<div class="statuses">${statuses}</div>` : ""}
        ${highlights ? `<div class="highlights">${highlights}</div>` : ""}
        ${stats ? `<div class="stats">${stats}</div>` : ""}
      </div>`;
    })
    .join("");
  return `<div class="effect ${effect.kind}">
    <div class="effect-head">
      <span class="kind">${effect.kind}</span>
      ${effect.cooldown ? `<span class="cooldown"><span>Cooldown</span>${esc(effect.cooldown)}</span>` : ""}
    </div>
    ${blocks}
  </div>`;
}

const WEAPON_TONE_HEX = "#ec981a";

function abilityHtml(card: AbilityCard): string {
  const color = ACCENT_HEX[card.accent];
  const statBoxes = card.stats
    .map((s) => `
        <div class="stat-box${s.tone === "weapon" ? " weapon" : ""}">
          ${s.scaling ? `<div class="scale-badge">${esc(s.scaling)}</div>` : ""}
          <div class="stat-val">${esc(s.value)}</div>
          <div class="stat-label">${esc(s.label)}</div>
        </div>`)
    .join("");

  const upgradeTiers = card.upgrades
    .map((u) => {
      const lines = u.lines
        .map((l, i, arr) => `<div class="upgrade-line">${esc(l)}${i < arr.length - 1 ? '</div><div class="upgrade-divider"></div>' : "</div>"}`)
        .join("");
      return `
        <div class="upgrade-box">
          <div class="upgrade-cost"><span class="diamond">&#9670;</span>${u.cost}</div>
          <div class="upgrade-body">${lines || "—"}</div>
        </div>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; background: transparent; display: inline-block; }
  .card { width: 400px; background: #16181f; border: 2px solid ${color}; border-radius: 10px; overflow: hidden; color: white; }
  .header { background: ${color}22; border-bottom: 2px solid ${color}; padding: 12px 16px; display: flex; align-items: center; gap: 12px; }
  .header-img { width: 48px; height: 48px; object-fit: contain; flex-shrink: 0; }
  .header-text { flex: 1; }
  .header-name { font-size: 20px; font-weight: 700; color: ${color}; line-height: 1.2; }
  .header-hero { font-size: 12px; color: #aaa; margin-top: 2px; }
  .hero-icon { width: 40px; height: 40px; object-fit: cover; border-radius: 50%; border: 1px solid ${color}55; flex-shrink: 0; }
  .desc { padding: 12px 16px; font-size: 13px; color: #ccc; line-height: 1.55; border-bottom: 1px solid #ffffff18; white-space: pre-line; }
  .section-title { font-size: 11px; font-weight: 700; color: ${color}; text-transform: uppercase; letter-spacing: 0.08em; padding: 10px 16px 6px; }
  .stats-grid { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 12px; }
  .stat-box { background: #0e1015; border: 1px solid ${color}55; border-radius: 6px; padding: 8px 12px; min-width: 100px; flex: 1; text-align: center; }
  .scale-badge { font-size: 10px; color: ${color}bb; margin-bottom: 2px; }
  .stat-val { font-size: 18px; font-weight: 700; color: ${color}; }
  .stat-label { font-size: 11px; color: #aaa; margin-top: 2px; }
  .weapon .scale-badge { color: ${WEAPON_TONE_HEX}bb; }
  .weapon .stat-val { color: ${WEAPON_TONE_HEX}; }
  .upgrades { display: flex; gap: 8px; padding: 0 16px 14px; }
  .upgrade-box { flex: 1; background: #0e1015; border: 1px solid ${color}55; border-radius: 6px; padding: 8px; }
  .upgrade-cost { font-size: 13px; font-weight: 700; color: ${color}; margin-bottom: 6px; }
  .diamond { margin-right: 3px; }
  .upgrade-body { font-size: 12px; color: #ccc; }
  .upgrade-line { text-align: center; padding: 4px 0; line-height: 1.4; }
  .upgrade-divider { border-top: 1px solid #ffffff18; margin: 0 4px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    ${card.imageUrl ? `<img class="header-img" src="${esc(card.imageUrl)}" />` : ""}
    <div class="header-text">
      <div class="header-name">${esc(card.name)}</div>
      ${card.heroName ? `<div class="header-hero">${esc(card.heroName)}</div>` : ""}
    </div>
    ${card.heroIconUrl ? `<img class="hero-icon" src="${esc(card.heroIconUrl)}" />` : ""}
  </div>
  ${card.description ? `<div class="desc">${esc(card.description)}</div>` : ""}
  ${card.stats.length ? `<div class="section-title">Stats</div><div class="stats-grid">${statBoxes}</div>` : ""}
  ${card.upgrades.length ? `<div class="section-title">Upgrades</div><div class="upgrades">${upgradeTiers}</div>` : ""}
</div>
</body>
</html>`;
}

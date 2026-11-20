import puppeteer, { type Browser } from "puppeteer";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import type { AbilityCard, Accent, Card, ItemCard } from "./card.js";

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

const VIEWPORT_WIDTH: Record<Card["kind"], number> = { item: 400, ability: 440 };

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
  const stats = card.stats
    .map((s) => `<div class="stat-row"><span class="stat-label">${esc(s.label)}</span><span class="stat-val">${esc(s.value)}</span></div>`)
    .join("");
  const facts = card.facts
    .map((f) => `<div class="meta-item">${esc(f.label)}<strong>${esc(f.value)}</strong></div>`)
    .join("\n    ");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; background: transparent; display: inline-block; }
  .card { width: 360px; background: #16181f; border: 2px solid ${color}; border-radius: 10px; overflow: hidden; color: white; }
  .header { background: ${color}22; border-bottom: 2px solid ${color}; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; }
  .name { font-size: 18px; font-weight: 700; color: ${color}; }
  .tier-badge { background: ${color}; color: #111; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 4px; }
  .image-wrap { background: #0e1015; display: flex; justify-content: center; padding: 12px; border-bottom: 1px solid #ffffff18; }
  .image-wrap img { max-height: 140px; object-fit: contain; }
  .meta { display: flex; gap: 0; border-bottom: 1px solid #ffffff18; }
  .meta-item { flex: 1; padding: 8px 12px; font-size: 12px; color: #aaa; border-right: 1px solid #ffffff18; }
  .meta-item:last-child { border-right: none; }
  .meta-item strong { display: block; font-size: 14px; color: white; }
  .desc { padding: 10px 14px; font-size: 13px; color: #ccc; line-height: 1.5; border-bottom: 1px solid #ffffff18; white-space: pre-line; }
  .section-title { font-size: 11px; font-weight: 700; color: ${color}; text-transform: uppercase; letter-spacing: 0.08em; padding: 8px 14px 4px; }
  .stat-row { display: flex; justify-content: space-between; padding: 3px 14px; font-size: 13px; }
  .stat-label { color: #bbb; }
  .stat-val { color: ${color}; font-weight: 600; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <span class="name">${esc(card.name)}</span>
    ${card.tierLabel ? `<span class="tier-badge">${esc(card.tierLabel)}</span>` : ""}
  </div>
  ${card.imageUrl ? `<div class="image-wrap"><img src="${esc(card.imageUrl)}" /></div>` : ""}
  <div class="meta">
    ${facts}
  </div>
  ${card.passive ? `<div class="section-title">Passive</div><div class="desc">${esc(card.passive)}</div>` : ""}
  ${card.active ? `<div class="section-title">Active</div><div class="desc">${esc(card.active)}</div>` : ""}
  ${stats ? `<div class="section-title">Stats</div>${stats}` : ""}
</div>
</body>
</html>`;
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

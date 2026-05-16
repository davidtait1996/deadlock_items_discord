import puppeteer, { type Browser } from "puppeteer";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import type { DeadlockItem, ItemProperty, TooltipSection } from "./api.js";
import { getHeroById } from "./itemCache.js";

let browser: Browser | null = null;
let server: Server | null = null;
let serverPort: number | null = null;

const htmlStore = new Map<string, string>();

const SLOT_COLORS: Record<string, string> = {
  weapon: "#e8a838",
  vitality: "#86c921",
  spirit: "#9f6aff",
};

async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.connected) {
    browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox"],
    });
  }
  return browser;
}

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

function stripHtml(text: string): string {
  return text.replace(/<svg[\s\S]*?<\/svg>/gi, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function formatProp(prop: ItemProperty): string {
  const v = typeof prop.value === "number"
    ? Number.isInteger(prop.value) ? String(prop.value) : prop.value.toFixed(2)
    : prop.value;
  return `${v}${prop.postfix ?? ""}`;
}

function buildHtml(item: DeadlockItem): string {
  const color = SLOT_COLORS[item.item_slot_type ?? ""] ?? "#8855cc";
  const category = item.item_slot_type ? item.item_slot_type.charAt(0).toUpperCase() + item.item_slot_type.slice(1) : "";
  function getSectionDesc(type: string): string {
    const section = item.tooltip_sections?.find((s) => s.section_type === type);
    const text = section?.section_attributes?.[0]?.loc_string ?? "";
    return text ? stripHtml(text) : "";
  }

  const passiveDesc = getSectionDesc("passive");
  const activeDesc = getSectionDesc("active");

  const IGNORED = new Set(["model_scale"]);
  const stats = Object.entries(item.properties ?? {})
    .filter(([k, p]) => {
      const v = Number(p.value);
      return !IGNORED.has(k) && v !== 0 && v !== -1 && !!p.label;
    })
    .slice(0, 8)
    .map(([, p]) => `<div class="stat-row"><span class="stat-label">${p.label}</span><span class="stat-val">${formatProp(p)}</span></div>`)
    .join("");

  const image = item.shop_image_webp ?? item.shop_image ?? "";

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
  .desc { padding: 10px 14px; font-size: 13px; color: #ccc; line-height: 1.5; border-bottom: 1px solid #ffffff18; }
  .section-title { font-size: 11px; font-weight: 700; color: ${color}; text-transform: uppercase; letter-spacing: 0.08em; padding: 8px 14px 4px; }
  .stat-row { display: flex; justify-content: space-between; padding: 3px 14px; font-size: 13px; }
  .stat-label { color: #bbb; }
  .stat-val { color: ${color}; font-weight: 600; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <span class="name">${item.name}</span>
    ${item.item_tier != null ? `<span class="tier-badge">Tier ${item.item_tier}</span>` : ""}
  </div>
  ${image ? `<div class="image-wrap"><img src="${image}" /></div>` : ""}
  <div class="meta">
    ${category ? `<div class="meta-item">Category<strong>${category}</strong></div>` : ""}
    ${item.cost != null ? `<div class="meta-item">Cost<strong>${item.cost.toLocaleString()} souls</strong></div>` : ""}
    ${item.is_active_item != null ? `<div class="meta-item">Type<strong>${item.is_active_item ? "Active" : "Passive"}</strong></div>` : ""}
  </div>
  ${passiveDesc ? `<div class="section-title">Passive</div><div class="desc">${passiveDesc}</div>` : ""}
  ${activeDesc ? `<div class="section-title">Active</div><div class="desc">${activeDesc}</div>` : ""}
  ${stats ? `<div class="section-title">Stats</div>${stats}` : ""}
</div>
</body>
</html>`;
}

export async function renderItemCard(item: DeadlockItem): Promise<Buffer> {
  const [b, port] = await Promise.all([getBrowser(), getServerPort()]);
  const page = await b.newPage();

  const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  htmlStore.set(key, buildHtml(item));

  try {
    await page.setViewport({ width: 400, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/${key}`, { waitUntil: "domcontentloaded" });
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 });

    const card = await page.waitForSelector(".card", { timeout: 5000 });
    if (!card) throw new Error(".card element not found");

    const screenshot = await card.screenshot({ type: "png" });
    return Buffer.from(screenshot);
  } finally {
    htmlStore.delete(key);
    await page.close();
  }
}

const ABILITY_COLOR = "#bc8ee8";
const UPGRADE_COSTS = [1, 2, 5];

const SCALE_LABELS: Record<string, string> = {
  scale_function_tech_damage: "spirit",
  scale_function_bullet_damage: "bullet",
  scale_function_healing: "spirit",
  scale_function_health: "spirit",
};

const SPECIFIC_STAT_LABELS: Record<string, string> = {
  ELightMeleeDamage: "light melee",
  EHeavyMeleeDamage: "heavy melee",
  ETechPower: "spirit",
  ETechDuration: "duration",
  ETechRange: "range",
  ETechRadius: "radius",
  ETechCooldown: "cooldown",
  EHealingOutput: "healing",
  EMaxHealth: "max HP",
};

const SCALE_STAT_LABELS: Record<string, string> = {
  ETechPower: "Spirit",
  ETechRange: "Spirit Range",
  EBulletDamage: "Bullet",
  EHealingOutput: "Healing",
  EMaxHealth: "Max Health",
};

function scaleLabel(className: string): string {
  return SCALE_LABELS[className] ?? "scaling";
}

function getSectionText(sections: TooltipSection[], ...types: string[]): string {
  for (const type of types) {
    const section = sections.find((s) => s.section_type === type);
    const text = section?.section_attributes?.[0]?.loc_string ?? "";
    if (text) return stripHtml(text);
  }
  return "";
}

function buildAbilityHtml(item: DeadlockItem): string {
  const sections = item.tooltip_sections ?? [];
  const description =
    getSectionText(sections, "innate", "passive", "active") ||
    stripHtml(item.description?.desc ?? item.description?.active ?? "");

  const allProps = item.properties ?? {};

  const importantKeys: string[] = [];
  const basicKeys: string[] = [];
  for (const section of item.tooltip_details?.info_sections ?? []) {
    for (const block of section.properties_block ?? []) {
      for (const ref of block.properties ?? []) {
        if (ref.important_property && !importantKeys.includes(ref.important_property)) {
          importantKeys.push(ref.important_property);
        }
      }
    }
    for (const key of section.basic_properties ?? []) {
      if (!importantKeys.includes(key) && !basicKeys.includes(key)) {
        basicKeys.push(key);
      }
    }
  }
  const orderedKeys = [...importantKeys, ...basicKeys];

  const heroId = item.hero ?? item.heroes?.[0];
  const heroStartingStats: Record<string, number> = {};
  let heroName = "";
  let heroIconUrl = "";
  if (heroId != null) {
    const hero = getHeroById(heroId);
    heroName = hero?.name ?? "";
    heroIconUrl = hero?.images?.icon_image_small_webp ?? hero?.images?.icon_image_small ?? "";
    for (const stat of Object.values(hero?.starting_stats ?? {})) {
      heroStartingStats[stat.display_stat_name] = stat.value;
    }
  }

  function resolveStatValue(p: ItemProperty): string {
    const v = Number(p.value);
    const scale = p.scale_function;
    if (!isNaN(v) && Math.abs(v) < 0.05 && scale?.stat_scale != null && scale.specific_stat_scale_type) {
      const base = heroStartingStats[scale.specific_stat_scale_type];
      if (base != null) return String(Math.round(base * scale.stat_scale));
    }
    return formatProp(p);
  }

  const IGNORED = new Set(["model_scale"]);
  function isDisplayable(k: string, p: ItemProperty): boolean {
    if (!p.label || IGNORED.has(k)) return false;
    const v = Number(p.value);
    if (!isNaN(v)) {
      if (v === 0 || v === -1) return false;
      if (Math.abs(v) >= 0.05) return true;
      const scale = p.scale_function;
      if (scale?.stat_scale != null && scale.specific_stat_scale_type) {
        return heroStartingStats[scale.specific_stat_scale_type] != null;
      }
      return false;
    }
    return !!p.value;
  }

  const stats: [string, ItemProperty][] = orderedKeys.length > 0
    ? orderedKeys
        .filter((k) => allProps[k] && isDisplayable(k, allProps[k]))
        .slice(0, 6)
        .map((k) => [k, allProps[k]])
    : Object.entries(allProps)
        .filter(([k, p]) => isDisplayable(k, p))
        .slice(0, 6);

  const upgrades = (item.upgrades ?? []).slice(0, 3);
  const image = item.image_webp ?? item.image ?? "";

  const statBoxes = stats
    .map(([, p]) => {
      const scale = p.scale_function;
      const isMelee = scale?.specific_stat_scale_type?.toLowerCase().includes("melee") ?? false;
      const isBullet = !isMelee && (p.css_class === "bullet_damage" || p.css_class === "weapon_damage");
      const scaleBadgeLabel = scale?.specific_stat_scale_type
        ? (SPECIFIC_STAT_LABELS[scale.specific_stat_scale_type] ?? scale.specific_stat_scale_type)
        : scaleLabel(scale?.class_name ?? "");
      const scaleBadge = scale?.stat_scale != null
        ? `<div class="scale-badge">&#x2715;${scale.stat_scale.toFixed(2)} ${scaleBadgeLabel}</div>`
        : "";
      return `
        <div class="stat-box${isMelee ? " melee" : isBullet ? " bullet" : ""}">
          ${scaleBadge}
          <div class="stat-val">${resolveStatValue(p)}</div>
          <div class="stat-label">${p.label}</div>
        </div>`;
    })
    .join("");

  const tierDescs = [item.description?.t1_desc, item.description?.t2_desc, item.description?.t3_desc];

  const propLabels: Record<string, string> = {};
  for (const [k, p] of Object.entries(allProps)) {
    if (p.label) propLabels[k] = p.label;
  }

  function formatUpgradeLine(pu: { name: string; bonus: string | number; upgrade_type?: string; scale_stat_filter?: string }): string | null {
    if (pu.upgrade_type === "EAddToScale") {
      const statLabel = pu.scale_stat_filter ? (SCALE_STAT_LABELS[pu.scale_stat_filter] ?? pu.scale_stat_filter) : "Spirit";
      const propLabel = propLabels[pu.name] ?? pu.name.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([a-z])([A-Z])/g, "$1 $2");
      return `Increased ${propLabel} ${statLabel} Scaling by ×${pu.bonus}`;
    }
    const label = propLabels[pu.name] ?? pu.name.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([a-z])([A-Z])/g, "$1 $2");
    const bonus = String(pu.bonus);
    const prefix = typeof pu.bonus === "number" && pu.bonus > 0 ? "+" : "";
    return `${prefix}${bonus} ${label}`;
  }

  const upgradeTiers = upgrades
    .map((u, i) => {
      const prewritten = tierDescs[i] ? stripHtml(tierDescs[i]!) : null;
      const bodyLines: string[] = prewritten
        ? [prewritten]
        : (u.property_upgrades ?? [])
            .map(formatUpgradeLine)
            .filter((l): l is string => l !== null);

      const lines = bodyLines
        .map((l, li, arr) => `<div class="upgrade-line">${l}${li < arr.length - 1 ? '</div><div class="upgrade-divider"></div>' : "</div>"}`)
        .join("");

      return `
        <div class="upgrade-box">
          <div class="upgrade-cost"><span class="diamond">&#9670;</span>${UPGRADE_COSTS[i] ?? i + 1}</div>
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
  .card { width: 400px; background: #16181f; border: 2px solid ${ABILITY_COLOR}; border-radius: 10px; overflow: hidden; color: white; }
  .header { background: ${ABILITY_COLOR}22; border-bottom: 2px solid ${ABILITY_COLOR}; padding: 12px 16px; display: flex; align-items: center; gap: 12px; }
  .header-img { width: 48px; height: 48px; object-fit: contain; flex-shrink: 0; }
  .header-text { flex: 1; }
  .header-name { font-size: 20px; font-weight: 700; color: ${ABILITY_COLOR}; line-height: 1.2; }
  .header-hero { font-size: 12px; color: #aaa; margin-top: 2px; }
  .hero-icon { width: 40px; height: 40px; object-fit: cover; border-radius: 50%; border: 1px solid ${ABILITY_COLOR}55; flex-shrink: 0; }
  .desc { padding: 12px 16px; font-size: 13px; color: #ccc; line-height: 1.55; border-bottom: 1px solid #ffffff18; }
  .section-title { font-size: 11px; font-weight: 700; color: ${ABILITY_COLOR}; text-transform: uppercase; letter-spacing: 0.08em; padding: 10px 16px 6px; }
  .stats-grid { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 12px; }
  .stat-box { background: #0e1015; border: 1px solid ${ABILITY_COLOR}55; border-radius: 6px; padding: 8px 12px; min-width: 100px; flex: 1; text-align: center; }
  .scale-badge { font-size: 10px; color: ${ABILITY_COLOR}bb; margin-bottom: 2px; }
  .stat-val { font-size: 18px; font-weight: 700; color: ${ABILITY_COLOR}; }
  .stat-label { font-size: 11px; color: #aaa; margin-top: 2px; }
  .melee .scale-badge, .bullet .scale-badge { color: #ec981abb; }
  .melee .stat-val, .bullet .stat-val { color: #ec981a; }
  .upgrades { display: flex; gap: 8px; padding: 0 16px 14px; }
  .upgrade-box { flex: 1; background: #0e1015; border: 1px solid ${ABILITY_COLOR}55; border-radius: 6px; padding: 8px; }
  .upgrade-cost { font-size: 13px; font-weight: 700; color: ${ABILITY_COLOR}; margin-bottom: 6px; }
  .diamond { margin-right: 3px; }
  .upgrade-body { font-size: 12px; color: #ccc; }
  .upgrade-line { text-align: center; padding: 4px 0; line-height: 1.4; }
  .upgrade-divider { border-top: 1px solid #ffffff18; margin: 0 4px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    ${image ? `<img class="header-img" src="${image}" />` : ""}
    <div class="header-text">
      <div class="header-name">${item.name}</div>
      ${heroName ? `<div class="header-hero">${heroName}</div>` : ""}
    </div>
    ${heroIconUrl ? `<img class="hero-icon" src="${heroIconUrl}" />` : ""}
  </div>
  ${description ? `<div class="desc">${description}</div>` : ""}
  ${stats.length ? `<div class="section-title">Stats</div><div class="stats-grid">${statBoxes}</div>` : ""}
  ${upgrades.length ? `<div class="section-title">Upgrades</div><div class="upgrades">${upgradeTiers}</div>` : ""}
</div>
</body>
</html>`;
}

export async function renderAbilityCard(item: DeadlockItem): Promise<Buffer> {
  const [b, port] = await Promise.all([getBrowser(), getServerPort()]);
  const page = await b.newPage();

  const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  htmlStore.set(key, buildAbilityHtml(item));

  try {
    await page.setViewport({ width: 440, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/${key}`, { waitUntil: "domcontentloaded" });
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 });

    const card = await page.waitForSelector(".card", { timeout: 5000 });
    if (!card) throw new Error(".card element not found");

    const screenshot = await card.screenshot({ type: "png" });
    return Buffer.from(screenshot);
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

import { readFileSync } from "fs";
import { join } from "path";
import { afterEach, describe, expect, it, vi } from "vitest";

const fx = JSON.parse(readFileSync(join(__dirname, "fixtures", "catalog.json"), "utf8"));
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));

describe("live Catalog", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("keeps the previous Catalog when a refresh fails", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn((url: string) => ok(url.endsWith("/heroes") ? fx.heroes : fx.items)));
    const { catalog, startCatalogRefresh } = await import("../src/catalog/live.js");

    expect(catalog().counts.items).toBe(0);
    await startCatalogRefresh();
    const loaded = catalog();
    expect(loaded.counts.items).toBe(173);

    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("deadlock-api down"))));
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

    expect(warn).toHaveBeenCalled();
    expect(catalog()).toBe(loaded);
  });
});

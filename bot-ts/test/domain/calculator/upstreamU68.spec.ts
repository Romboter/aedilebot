import { describe, expect, it } from "vitest";
import { defaultDataDir, loadDataSnapshot } from "../../../src/data/loader.js";
import { volleyNote } from "../../../src/domain/calculator/damageCalculator.js";
import {
  buildCalculatorContext,
  commandBunkerKillHandler,
  generalBunkerKillHandler,
  generalKillHandler,
} from "../../../src/domain/calculator/handlers.js";
import type { BunkerSpec } from "../../../src/domain/calculator/bunkerMath.js";
import { BunkerSpecParseError } from "../../../src/domain/errors.js";
import { parseBunkerSpec } from "../../../src/domain/textParsing/bunkerSpecParser.js";
import type { WeaponEntry } from "../../../src/data/schema.js";

// Behaviour ported from upstream's u67/u68 work (tests/test_aedilebot.py).
const ctx = buildCalculatorContext(loadDataSnapshot(defaultDataDir()));
const perShot = (n: string) => ({ "Projectiles Per Shot": n }) as unknown as WeaponEntry;

describe("volley note", () => {
  it("divides every hit count but not the tier labels", () => {
    expect(volleyNote(perShot("3"), "14 to 15")).toBe(" (5 volleys of 3)");
    expect(volleyNote(perShot("3"), "7 (Tier 1) 10 (Tier 2) 13 (Tier 3)")).toBe(" (3 (Tier 1) 4 (Tier 2) 5 (Tier 3) volleys of 3)");
    expect(volleyNote(perShot("3"), 2)).toBe(" (1 volley of 3)");
    expect(volleyNote(perShot("3"), "4 to 5")).toBe(" (2 volleys of 3)");
  });

  it("stays silent for single-shot weapons", () => {
    expect(volleyNote(perShot("1"), 5)).toBe("");
    expect(volleyNote({} as WeaponEntry, 5)).toBe("");
  });

  it("shows up in a kill answer for a multi-projectile weapon only", () => {
    expect(generalKillHandler(ctx, "bastard", "lampades")).toMatch(/White Arrow \(\d+ volleys? of 3\) to kill/);
    expect(generalKillHandler(ctx, "68mm", "lampades")).not.toContain("volley");
  });
});

describe("bunker spec parsing", () => {
  it.each([
    ["radar", 0, 1],
    ["2 small radars", 2, 0],
    ["1 radar gari", 1, 0],
    ["3 radar garrisons", 3, 0],
    ["1 radar(small) 1 radar(large)", 1, 1],
  ])("reads %s", (phrase, small, large) => {
    const spec = parseBunkerSpec(`size 10 t3 bunker with ${phrase}`)!;
    expect([spec["radar(small)"] ?? 0, spec["radar(large)"] ?? 0]).toEqual([small, large]);
  });

  it("counts isg and overwatch together", () => {
    expect(parseBunkerSpec("size 10 t2 bunker with 2 isg 1 overwatch 1 mg")!.isg).toBe(3);
  });

  it.each(["tier 3", "tier3", "Tier 3", "t3", "concrete"])("accepts '%s' as tier 3", (tier) => {
    expect(generalBunkerKillHandler(ctx, "satchel", `size 15 ${tier} bunker with 2 mg`)).toBe(
      generalBunkerKillHandler(ctx, "satchel", "size 15 t3 bunker with 2 mg"),
    );
  });

  it("does not read the tier digit as a mod count", () => {
    expect(parseBunkerSpec("size 10 tier 2 ramp")!.ramp).toBe(1);
  });
});

describe("bunker tier check", () => {
  const base = { size: 15, tier: 3, green: -1, red: -1, wet: 24, mg: 2 } as BunkerSpec;

  it("rejects a piece used at a tier where it does not exist", () => {
    expect(() => generalBunkerKillHandler(ctx, "satchel", "size 10 t2 bunker with 1 radar 2 mg")).toThrow(BunkerSpecParseError);
    expect(() => generalBunkerKillHandler(ctx, "satchel", "size 10 t2 bunker with 1 radar 2 mg")).toThrow(/`radar\(large\)` only exists at T3/);
    expect(() => commandBunkerKillHandler(ctx, "satchel", { ...base, tier: 1, ic: 1 })).toThrow(/`ic` only exists at T3/);
  });

  it("accepts the small radar and ISG at every tier", () => {
    expect(commandBunkerKillHandler(ctx, "satchel", { ...base, tier: 1, "radar(small)": 1 })).toContain("1 radar(small)");
    expect(commandBunkerKillHandler(ctx, "satchel", { ...base, tier: 2, isg: 1 })).toContain("1 isg");
  });
});

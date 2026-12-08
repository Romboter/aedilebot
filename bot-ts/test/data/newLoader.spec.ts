import { describe, expect, it } from "vitest";
import { defaultDataDir, loadDataSnapshot } from "../../src/data/loader.js";
import { buildCalculatorContext, generalDehuskHandler, generalDisableHandler, generalKillHandler } from "../../src/domain/calculator/handlers.js";
import { loadFixtures } from "../fixtures.js";
import { loadNewSnapshot } from "../../src/data/newLoader.js";

const legacy = loadDataSnapshot(defaultDataDir());
const generated = loadNewSnapshot(defaultDataDir());

// Differences between the old hand sheet and the generated data are expected where the game export beats the sheet
// (docs/data-parity-scope.md); these tests pin that the generated snapshot is structurally the same and report the rest.
// Targets and weapons added by upstream's U67/U68 sheet updates that the generated layout (extracted from the U66 game files) does not
// have yet; they disappear from this list when the extractor is re-run on the current game build.
const NOT_YET_EXTRACTED = new Set([
  // Post-U68 upstream sheet: bridge types split, Fire Pit (T1) and pipeline entries.
  "Long Bridge", "Two Tier Bridge", "Double Bridge", "Concrete Bridge", "Train Bridge (Long)", "Train Bridge (Short)", "Fire Pit (T1)",
  "Pipeline (FacilityPipe)", "Pipeline (Underground)", "Pipeline (Overhead)", "Pipeline Valve", "Pipeline (Transfer Point)",
  "Tümmler by VAC (Liquid Ship)", "Tulka S2 Wyvern", "Daimon eO-1 “Siren”", "Lance-50 “Lampades” (AA BT)",
  "Flood Veilcleave Mk. X (AA BT)", "BMS - Stone Camel", "Type F - “Abyss Trawler” (Sonar Boat)",
  "Rinnspeir Reefward Patrol Boat (Sonar Boat)", "Kb-12 “Oracle” (Intel Bike)", "Faden & Co. Augur Relay Bike (Intel Bike)",
  "AF-e “Palaemon” (Light Submarine)", "Hodari (Light Submarine)", "Tulka S2 Wyvern Engine", "Tulka S2 Wyvern Fuselage",
  "Tulka S2 Wyvern Tail", "Tulka S2 Wyvern Wing", "Daimon eO-1 “Siren” Engine", "Daimon eO-1 “Siren” Fuselage",
  "Daimon eO-1 “Siren” Tail", "Daimon eO-1 “Siren” Wing",
  // weapons
  "A51 Venti \"Daedalus\" 20mm (-34% LV)", "Luminary Mk. IV Herald 20mm (-34% LV)", "M925 Austringer Man-O-War Torpedo (-30% LV)",
  "Aircraft Quillback Torpedo (-34% LV)", "Aircraft Hullbreaker Mine (-34% LV)", "85K-a “Spatha” ammo (+20% HV)", "Bolt of Zeus",
  "White Arrow", "White Ember Bomblet", "Cloud Tooth Rocket", "921 Ogre Rocket", "Model-8 “Kappa”", "T1 ISG Garrison Shell",
  "T2 ISG Garrison Shell", "T3 ISG Garrison Shell", "Daimon eO-1 “Siren” Torpedo (-30% LV)", "AF-e “Palaemon” Torpedo", "Hodari Torpedo",
  "Lance-50 “Lampades” Ogre Rocket", "Flood Veilcleave Mk. X Ogre Rocket", "Type F - “Abyss Trawler” Kappa", "Rinnspeir Reefward Kappa",
]);

// Upstream U68 appends the velocity modifier to some weapon names ("Blakerow 871 ammo (-11.2% LV)"); the extractor does not.
const stripVelocity = (name: string): string => name.replace(/ \([+-][\d.]+% [HL]V\)$/, "");
const generatedWeapon = (name: string) => generated.weapons[name] ?? generated.weapons[stripVelocity(name)];

describe("generated data layout parity", () => {
  it("has every legacy target and weapon key, with the same ObjectType", () => {
    const missing = Object.keys(legacy.targets).filter((k) => generated.targets[k] === undefined && !NOT_YET_EXTRACTED.has(k));
    expect(missing).toEqual([]);
    expect(Object.keys(legacy.weapons).filter((k) => generatedWeapon(k) === undefined && !NOT_YET_EXTRACTED.has(k))).toEqual([]);
    const typeDiff = Object.entries(legacy.targets).filter(([k, v]) => !NOT_YET_EXTRACTED.has(k) && generated.targets[k]!.ObjectType !== v.ObjectType);
    expect(typeDiff.map(([k]) => k)).toEqual([]);
  });

  it("reports numeric field differences", () => {
    const diffs: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(legacy.targets)) {
      const g = generated.targets[k] as unknown as Record<string, string>;
      if (g === undefined) continue;
      for (const f of ["Health", "Mitigation Type", "RepairCost", "Repair Cost", "DecayStartHours", "DecayDurationHours", "Disable Level", "Armour Health", "Slots"]) {
        const a = (v as unknown as Record<string, string>)[f];
        if (a === undefined || a === "" || g[f] === undefined) continue;
        const same = a === g[f] || (a !== "" && !Number.isNaN(parseFloat(a)) && Math.abs(parseFloat(a) - parseFloat(g[f]!)) < 1e-4);
        if (!same) (diffs[f] ??= []).push(`${k}: ${a} -> ${g[f]}`);
      }
    }
    for (const w of Object.keys(legacy.weapons)) {
      const a = legacy.weapons[w]!, g = generatedWeapon(w);
      if (g === undefined) continue;
      for (const f of ["Damage", "DamageType"] as const) {
        if (a[f] !== g[f] && !(f === "Damage" && Math.abs(parseFloat(a[f]) - parseFloat(g[f])) < 1e-3 * parseFloat(a[f]))) (diffs[`weapon ${f}`] ??= []).push(`${w}: ${a[f]} -> ${g[f]}`);
      }
    }
    console.log(Object.fromEntries(Object.entries(diffs).map(([f, d]) => [f, `${d.length}: ${d.slice(0, 6).join(" | ")}`])));
    // the documented sheet errors (docs/data-parity-scope.md); a new difference here is a regression or new sheet error
    expect(Object.fromEntries(Object.entries(diffs).map(([f, d]) => [f, d.length]))).toEqual({
      // The sheet is now U68 and the extraction is U66, so most remaining differences are patch drift (docs/data-parity-scope.md);
      // plus native-class armour types corrected from the wiki structures table (the game files do not hold these values).
      "Armour Health": 1, Health: 7, DecayStartHours: 8, DecayDurationHours: 5, RepairCost: 6,
      "Mitigation Type": 6, "weapon Damage": 1,
    });
  });

  it("answers the kill/disable/dehusk fixtures the same way", () => {
    const old = buildCalculatorContext(legacy);
    const gen = buildCalculatorContext(generated);
    const fixtures = loadFixtures<Array<{ id: string; operation: string; input: unknown[]; error?: string }>>("calculator-fixtures.json")
      .filter((f) => ["kill", "disable", "dehusk"].includes(f.operation) && f.error === undefined);
    const handler = { kill: generalKillHandler, disable: generalDisableHandler, dehusk: generalDehuskHandler } as const;
    const differ: string[] = [];
    for (const f of fixtures) {
      const h = handler[f.operation as keyof typeof handler];
      const [a, b] = f.input as [string, string];
      let x: unknown, y: unknown;
      try { x = h(old, a, b); } catch (e) { x = String(e); }
      try { y = h(gen, a, b); } catch (e) { y = String(e); }
      if (JSON.stringify(x) !== JSON.stringify(y)) differ.push(`${f.id}: ${JSON.stringify(x)} vs ${JSON.stringify(y)}`);
    }
    expect({ total: fixtures.length, differ }).toEqual({ total: fixtures.length, differ: [] });
  });
});

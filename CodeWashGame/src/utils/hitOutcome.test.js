// Characterization tests for the hit resolution extracted from the
// `setSkills` updater in App.jsx (D04). The function must be PURE: React
// StrictMode runs state updaters twice in development, so any side effect
// in there fired twice in dev but once in the packaged exe. Here the
// outcome is a return value; the purity tests pin that calling the
// function twice changes nothing and reports the same events both times.
import { describe, it, expect } from "vitest";
import { computeHitOutcome, applyDefeatToStats } from "./hitOutcome";
import {
  calculateXPReward,
  calculateXPToLevel,
  calculateMobHealth,
} from "./gameUtils";

/** A reading-style skill state with every field the save format carries. */
const baseSkill = (overrides = {}) => ({
  level: 1,
  xp: 0,
  currentMob: "Zombie",
  difficulty: 1,
  earnedBadges: [],
  mobHealth: 60,
  mobMaxHealth: 60,
  lostLevel: false,
  recoveryDifficulty: null,
  memoryMob: "Axolotl",
  patternMob: "Spider",
  currentMiniboss: "Evoker",
  currentBoss: "Ender Dragon",
  readingMob: "Skeleton",
  mathMob: "Creeper",
  writingMob: "Husk",
  readingMobAura: "aura-reading",
  mathMobAura: "aura-math",
  writingMobAura: "aura-writing",
  patternMobAura: "aura-pattern",
  currentMinibossAura: "aura-miniboss",
  currentBossAura: "aura-boss",
  ...overrides,
});

/** One hit with App.jsx's regular-combat parameters (difficulty 1 = 12 dmg). */
const hit = (skill, configId = "reading", params = {}) =>
  computeHitOutcome({
    skill,
    skillConfig: { id: configId, fantasyName: `The ${configId}` },
    actualDamage: 12,
    damage: 12,
    isInstantDefeat: false,
    skillDifficulty: skill.difficulty || 1,
    playerLevel: skill.level,
    ...params,
  });

/** An instant-defeat hit (cleaning / memory / miniboss one-shot). */
const instantHit = (skill, configId) =>
  hit(skill, configId, {
    actualDamage: skill.mobHealth,
    isInstantDefeat: true,
  });

describe("computeHitOutcome purity (D04)", () => {
  it("does not mutate the skill state it is given", () => {
    const skill = baseSkill({ mobHealth: 12, xp: 80, earnedBadges: [1] });
    const snapshot = structuredClone(skill);

    hit(skill);

    expect(skill).toEqual(snapshot);
  });

  it("reports the same events when invoked twice with the same state, the way StrictMode invokes updaters", () => {
    const skill = baseSkill({ mobHealth: 12, xp: 80 });

    const first = hit(skill);
    const second = hit(skill);

    // Events are deterministic: a double invocation must not change what
    // the caller would fire (sounds, badges, stats, timers).
    expect(second.events).toEqual(first.events);
    // Deterministic state too, apart from the freshly rolled mobs/auras.
    expect(second.next.level).toBe(first.next.level);
    expect(second.next.xp).toBe(first.next.xp);
    expect(second.next.earnedBadges).toEqual(first.next.earnedBadges);
    expect(second.next.mobHealth).toBe(first.next.mobHealth);
  });
});

describe("computeHitOutcome: non-killing hit", () => {
  it("damages the mob, awards partial XP and reports no event", () => {
    const skill = baseSkill();
    const { next, events } = hit(skill);

    // 60 max HP / 12 damage = 5 hits; 100 XP total / 5 = 20 XP per hit.
    expect(next.mobHealth).toBe(48);
    expect(next.xp).toBe(20);
    expect(next.level).toBe(1);
    expect(events).toEqual({
      defeated: false,
      encounterType: null,
      defeatedMobName: null,
      levelRestored: false,
      badges: [],
      leveledUp: false,
    });
    // The mobs on display do not change mid-fight.
    expect(next.currentMob).toBe("Zombie");
    expect(next.readingMob).toBe("Skeleton");
  });
});

describe("computeHitOutcome: mob defeated", () => {
  it("levels up after the killing blow and reports who fell", () => {
    // Final hit: 4 hits already dealt (80 XP awarded), 12 HP left.
    const skill = baseSkill({ mobHealth: 12, xp: 80 });
    const { next, events } = hit(skill);

    expect(events.defeated).toBe(true);
    expect(events.encounterType).toBe("hostile");
    expect(events.defeatedMobName).toBe("Zombie");
    expect(events.leveledUp).toBe(true);
    expect(events.badges).toEqual([]);
    expect(next.level).toBe(2);
    expect(next.xp).toBe(0);
    // A fresh mob spawns at full health, different from the fallen one.
    expect(next.mobHealth).toBe(60);
    expect(next.mobMaxHealth).toBe(60);
    expect(next.currentMob).not.toBe("Zombie");
    // Reading rolls a new display mob and aura on completion.
    expect(next.readingMob).not.toBe("Skeleton");
    expect(next.readingMobAura).toBeTruthy();
  });

  it("defeats without leveling when playing far below the expected difficulty", () => {
    // Level 21 expects difficulty 2: at difficulty 1 the XP reward is
    // penalized below the level-up threshold.
    const skill = baseSkill({ level: 21, mobHealth: 12 });
    const { next, events } = hit(skill);

    expect(events.defeated).toBe(true);
    expect(events.leveledUp).toBe(false);
    expect(next.level).toBe(21);
    expect(next.xp).toBeLessThan(calculateXPToLevel(1, 21));
    expect(next.xp).toBeGreaterThan(0);
  });

  it("rolls new math and writing display mobs on their own kills", () => {
    const math = hit(baseSkill({ mobHealth: 12 }), "math");
    expect(math.next.mathMob).not.toBe("Creeper");
    expect(math.next.mathMobAura).toBeTruthy();

    const writing = hit(baseSkill({ mobHealth: 12 }), "writing");
    expect(writing.next.writingMob).not.toBe("Husk");
    expect(writing.next.writingMobAura).toBeTruthy();
  });

  it("memory and patterns refresh their stable mobs on completion", () => {
    const memory = instantHit(baseSkill(), "memory");
    expect(memory.events.defeated).toBe(true);
    expect(memory.next.memoryMob).toBeTruthy();

    const patterns = instantHit(baseSkill(), "patterns");
    expect(patterns.next.patternMob).not.toBe("Zombie");
    expect(patterns.next.patternMobAura).toBeTruthy();
  });
});

describe("computeHitOutcome: encounters and badges", () => {
  it("a miniboss kill reports the miniboss and replaces it", () => {
    const skill = baseSkill({ level: 10 });
    const { next, events } = instantHit(skill, "reading");

    expect(events.defeated).toBe(true);
    expect(events.encounterType).toBe("miniboss");
    expect(events.defeatedMobName).toBe("Evoker");
    expect(next.currentMiniboss).toBeTruthy();
    expect(next.currentMinibossAura).toBeTruthy();
  });

  it("crossing a boss level awards the tier badge once and raises the difficulty", () => {
    const skill = baseSkill({
      level: 20,
      mobHealth: 12,
      xp: calculateXPToLevel(1, 20),
    });
    const { next, events } = hit(skill);

    expect(events.encounterType).toBe("boss");
    expect(events.defeatedMobName).toBe("Ender Dragon");
    expect(events.badges).toEqual([{ tier: 1, level: 20 }]);
    expect(events.leveledUp).toBe(true);
    expect(next.level).toBe(21);
    expect(next.earnedBadges).toEqual([1]);
    expect(next.difficulty).toBe(2);
    expect(next.currentBoss).toBeTruthy();
    // The fresh mob spawns with the raised difficulty's health.
    expect(next.mobMaxHealth).toBe(calculateMobHealth(2));
  });

  it("an already-earned badge is not awarded again, difficulty 7 is the cap, tiers above 7 never badge", () => {
    const again = hit(
      baseSkill({
        level: 20,
        mobHealth: 12,
        xp: calculateXPToLevel(1, 20),
        earnedBadges: [1],
      }),
    );
    expect(again.events.badges).toEqual([]);
    expect(again.next.earnedBadges).toEqual([1]);
    expect(again.next.difficulty).toBe(2);

    // Crossing level 160 is tier 8: no badge above tier 7, and the
    // difficulty no longer increments once it sits at the cap.
    const capped = hit(
      baseSkill({
        level: 160,
        difficulty: 7,
        mobHealth: 12,
        xp: calculateXPToLevel(7, 160),
        earnedBadges: [1, 2, 3, 4, 5, 6, 7],
      }),
    );
    expect(capped.events.leveledUp).toBe(true);
    expect(capped.next.level).toBe(161);
    expect(capped.events.badges).toEqual([]);
    expect(capped.next.earnedBadges).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(capped.next.difficulty).toBe(7);
  });

  it("cleaning is exempt from badges and difficulty auto-increment", () => {
    const skill = baseSkill({
      level: 20,
      xp: calculateXPToLevel(1, 20),
    });
    const { next, events } = instantHit(skill, "cleaning");

    expect(events.defeated).toBe(true);
    expect(events.leveledUp).toBe(true);
    expect(events.badges).toEqual([]);
    // One-shot kills award the whole XP at once: the seeded threshold plus
    // the full reward is two levels, crossing boss level 20 on the way.
    expect(next.level).toBe(22);
    expect(next.difficulty).toBe(1);
    expect(next.earnedBadges).toEqual([]);
  });

  it("restores a lost level before processing XP", () => {
    const skill = baseSkill({
      mobHealth: 12,
      lostLevel: true,
      recoveryDifficulty: 1,
    });
    const { next, events } = hit(skill);

    expect(events.levelRestored).toBe(true);
    expect(next.level).toBe(2);
    expect(next.lostLevel).toBe(false);
    expect(next.recoveryDifficulty).toBe(null);
  });

  it("keeps the current mob when landing exactly on a boss level", () => {
    // Level 19 -> 20: both regeneration guards are false on a boss level.
    const skill = baseSkill({
      level: 19,
      mobHealth: 12,
      xp: calculateXPToLevel(1, 19),
    });
    const { next } = hit(skill);

    expect(next.level).toBe(20);
    expect(next.currentMob).toBe("Zombie");
  });

  it("defaults a missing difficulty and badge list, the save quirks included", () => {
    const skill = baseSkill({
      mobHealth: 12,
      difficulty: undefined,
      earnedBadges: undefined,
    });
    const { next } = hit(skill, "reading", { skillDifficulty: 1 });

    expect(next.difficulty).toBe(1);
    expect(next.earnedBadges).toEqual([]);
  });

  it("awards the XP the formulas dictate for the killing blow", () => {
    const skill = baseSkill({ mobHealth: 12, xp: 80 });
    const { next } = hit(skill);

    const total = calculateXPReward(1, 1);
    const xpPerHit = Math.floor(total / 5);
    const remaining = total - 4 * xpPerHit;
    // 80 + remaining = 100 = exactly one level at difficulty 1.
    expect(80 + remaining).toBe(calculateXPToLevel(1, 1));
    expect(next.xp).toBe(0);
  });
});

describe("applyDefeatToStats", () => {
  it("counts a regular mob and remembers unique names, starting from empty stats", () => {
    const stats = applyDefeatToStats(
      {},
      { encounterType: "hostile", defeatedMobName: "Zombie" },
    );

    expect(stats.battlesThisSession).toBe(1);
    expect(stats.totalMobsDefeated).toBe(1);
    expect(stats.uniqueMobsDefeated).toEqual(["Zombie"]);
  });

  it("does not duplicate an already-seen mob", () => {
    const once = applyDefeatToStats(
      { totalMobsDefeated: 3, uniqueMobsDefeated: ["Zombie"] },
      { encounterType: "hostile", defeatedMobName: "Zombie" },
    );

    expect(once.totalMobsDefeated).toBe(4);
    expect(once.uniqueMobsDefeated).toEqual(["Zombie"]);
  });

  it("counts minibosses and bosses in their own tallies", () => {
    const mini = applyDefeatToStats(
      {},
      { encounterType: "miniboss", defeatedMobName: "Evoker" },
    );
    expect(mini.totalMinibossesDefeated).toBe(1);
    expect(mini.uniqueMinibossesDefeated).toEqual(["Evoker"]);

    const firstBoss = applyDefeatToStats(
      {},
      { encounterType: "boss", defeatedMobName: "Wither" },
    );
    expect(firstBoss.totalBossesDefeated).toBe(1);
    expect(firstBoss.uniqueBossesDefeated).toEqual(["Wither"]);

    const boss = applyDefeatToStats(
      { totalBossesDefeated: 1, uniqueBossesDefeated: ["Wither"] },
      { encounterType: "boss", defeatedMobName: "Ender Dragon" },
    );
    expect(boss.totalBossesDefeated).toBe(2);
    expect(boss.uniqueBossesDefeated).toEqual(["Wither", "Ender Dragon"]);
  });

  it("does not mutate the stats it is given", () => {
    const stats = { totalMobsDefeated: 1, uniqueMobsDefeated: ["Zombie"] };
    const snapshot = structuredClone(stats);

    applyDefeatToStats(stats, {
      encounterType: "hostile",
      defeatedMobName: "Spider",
    });

    expect(stats).toEqual(snapshot);
  });
});

/**
 * Successful-hit resolution, moved out of the `setSkills` updater in
 * App.jsx unchanged (D04). State updaters must be pure: React StrictMode
 * runs them twice in development, so the sounds, badge toasts, stat
 * increments and timers that used to live inside the updater fired twice
 * in dev but once in the packaged exe.
 *
 * `computeHitOutcome` is called once per hit, BEFORE the setter. It returns
 * the next skill state plus a description of what happened (`events`), and
 * performs no side effect itself: App fires the sounds/toasts/timers from
 * the event handler and passes the setter the computed state.
 */
import {
  getRandomMob,
  getRandomFriendlyMob,
  getRandomMiniboss,
  getRandomBoss,
  getEncounterType,
  calculateMobHealth,
  calculateXPReward,
  calculateXPToLevel,
} from "./gameUtils";
import { getRandomAura } from "./mobDisplayUtils";
import { addUniqueToArray } from "./achievementUtils";

/**
 * Resolves one successful hit on a skill's current mob.
 *
 * @param {object} args
 * @param {object} args.skill - the skill's current state (pre-hit)
 * @param {object} args.skillConfig - the SKILL_DATA entry for the skill
 * @param {number} args.actualDamage - damage applied by this hit
 * @param {number} args.damage - the regular per-hit damage (XP split basis)
 * @param {boolean} args.isInstantDefeat - cleaning/memory/miniboss one-shot
 * @param {number} args.skillDifficulty - difficulty the hit was scored at
 * @param {number} args.playerLevel - player level when the hit was scored
 * @returns {{ next: object, events: object }} next skill state and the
 *   events the caller must fire (mob defeated, level restored, badges
 *   earned, leveled up).
 */
export function computeHitOutcome({
  skill: current,
  skillConfig,
  actualDamage,
  damage,
  isInstantDefeat,
  skillDifficulty,
  playerLevel,
}) {
  const events = {
    defeated: false,
    encounterType: null,
    defeatedMobName: null,
    levelRestored: false,
    badges: [],
    leveledUp: false,
  };

  let newMobHealth = current.mobHealth - actualDamage;
  let newLevel = current.level;
  let newXp = current.xp;
  let newMob = current.currentMob;
  let newDifficulty = current.difficulty || 1;
  const newBadges = [...(current.earnedBadges || [])];
  let newMobMaxHealth = current.mobMaxHealth;
  let newLostLevel = current.lostLevel;
  let newRecoveryDifficulty = current.recoveryDifficulty;
  let newMemoryMob = current.memoryMob;
  let newPatternMob = current.patternMob;
  let newMiniboss = current.currentMiniboss;
  let newBoss = current.currentBoss;
  let newReadingMob = current.readingMob;
  let newMathMob = current.mathMob;
  let newWritingMob = current.writingMob;
  let newReadingMobAura = current.readingMobAura;
  let newMathMobAura = current.mathMobAura;
  let newWritingMobAura = current.writingMobAura;
  let newPatternMobAura = current.patternMobAura;
  let newMinibossAura = current.currentMinibossAura;
  let newBossAura = current.currentBossAura;

  // Calculate XP reward for this hit
  // Total XP is split evenly among all hits required to defeat the mob
  const totalXPReward = calculateXPReward(skillDifficulty, playerLevel);
  // For instant-defeat mobs (miniboss, cleaning, memory), actualDamage = full health, so hitsToKill = 1
  // For regular mobs, actualDamage = damage, so hitsToKill = mobMaxHealth / damage
  const effectiveDamage = isInstantDefeat ? current.mobMaxHealth : damage;
  const hitsToKill = Math.ceil(current.mobMaxHealth / effectiveDamage);
  const xpPerHit = Math.floor(totalXPReward / hitsToKill);

  // If this hit doesn't defeat the mob, award partial XP
  // If this hit defeats the mob, award any remaining XP (to account for rounding)
  if (newMobHealth > 0) {
    // Award partial XP for non-killing hit
    newXp += xpPerHit;
  }

  // Mob defeated!
  if (newMobHealth <= 0) {
    // Calculate remaining XP to award (total - already awarded)
    const hitsDealt = Math.ceil(
      (current.mobMaxHealth - current.mobHealth) / effectiveDamage,
    );
    const xpAlreadyAwarded = hitsDealt * xpPerHit;
    const remainingXP = totalXPReward - xpAlreadyAwarded;
    newXp += remainingXP;

    // Report the defeat so the caller can track stats and play sounds
    const encounterType = getEncounterType(current.level);
    events.defeated = true;
    events.encounterType = encounterType;
    events.defeatedMobName =
      encounterType === "boss"
        ? current.currentBoss
        : encounterType === "miniboss"
          ? current.currentMiniboss
          : current.currentMob;

    // Update stable mobs for memory and patterns skills on completion
    if (skillConfig.id === "memory") {
      newMemoryMob = getRandomFriendlyMob();
    }
    if (skillConfig.id === "patterns") {
      newPatternMob = getRandomMob(current.currentMob);
      newPatternMobAura = getRandomAura();
    }

    // Update stable mobs for combat skills on completion
    const combatSkillMobUpdates = {
      reading: () => {
        newReadingMob = getRandomMob(current.readingMob);
        newReadingMobAura = getRandomAura();
      },
      math: () => {
        newMathMob = getRandomMob(current.mathMob);
        newMathMobAura = getRandomAura();
      },
      writing: () => {
        newWritingMob = getRandomMob(current.writingMob);
        newWritingMobAura = getRandomAura();
      },
    };

    if (combatSkillMobUpdates[skillConfig.id]) {
      combatSkillMobUpdates[skillConfig.id]();
    }

    // Update miniboss when defeating a miniboss encounter
    if (encounterType === "miniboss") {
      newMiniboss = getRandomMiniboss();
      newMinibossAura = getRandomAura();
    }

    // Update boss when defeating a boss encounter
    if (encounterType === "boss") {
      newBoss = getRandomBoss();
      newBossAura = getRandomAura();
    }

    // Check for level restoration first
    if (newLostLevel) {
      newLevel += 1;
      newLostLevel = false;
      newRecoveryDifficulty = null;
      events.levelRestored = true;
    }

    // Process level ups - use difficulty-scaled XP requirement
    const xpToLevel = calculateXPToLevel(newDifficulty, newLevel);
    if (newXp >= xpToLevel) {
      const levelsGained = Math.floor(newXp / xpToLevel);
      const oldLevel = newLevel;
      newLevel += levelsGained;
      newXp = newXp % xpToLevel;
      events.leveledUp = true;

      // Check if we just defeated a boss (leaving a boss level)
      // Badge/difficulty increment happens when crossing FROM a boss level (e.g., 20->21)
      // not when arriving AT a boss level (e.g., 19->20)
      // Cleaning is exempt from difficulty auto-increment
      if (skillConfig.id !== "cleaning") {
        for (let lvl = oldLevel; lvl < newLevel; lvl++) {
          if (lvl % 20 === 0 && lvl > 0) {
            // Boss at level lvl was just defeated - increment difficulty (max 7)
            const newTier = Math.floor(lvl / 20);
            if (newDifficulty < 7) {
              newDifficulty++;
            }
            // Award badge for this tier if not already earned
            if (!newBadges.includes(newTier) && newTier <= 7) {
              newBadges.push(newTier);
              events.badges.push({ tier: newTier, level: lvl });
            }
          }
        }
      }

      // Get new mob if not at boss level
      if (newLevel % 20 !== 0 && (newLevel - 1) % 20 !== 0) {
        newMob = getRandomMob(current.currentMob);
      }
    }

    // Spawn new mob with fresh health
    newMobMaxHealth = calculateMobHealth(newDifficulty);
    newMobHealth = newMobMaxHealth;
    if (newLevel % 20 !== 0) {
      newMob = getRandomMob(current.currentMob);
    }
  }

  return {
    next: {
      ...current,
      level: newLevel,
      xp: newXp,
      currentMob: newMob,
      difficulty: newDifficulty,
      earnedBadges: newBadges,
      mobHealth: newMobHealth,
      mobMaxHealth: newMobMaxHealth,
      lostLevel: newLostLevel,
      recoveryDifficulty: newRecoveryDifficulty,
      memoryMob: newMemoryMob,
      patternMob: newPatternMob,
      currentMiniboss: newMiniboss,
      currentBoss: newBoss,
      readingMob: newReadingMob,
      mathMob: newMathMob,
      writingMob: newWritingMob,
      readingMobAura: newReadingMobAura,
      mathMobAura: newMathMobAura,
      writingMobAura: newWritingMobAura,
      patternMobAura: newPatternMobAura,
      currentMinibossAura: newMinibossAura,
      currentBossAura: newBossAura,
    },
    events,
  };
}

/**
 * Pure version of the stats tracking that used to run in a `setStats`
 * updater nested inside the `setSkills` updater (D04).
 *
 * @param {object} stats - current stats
 * @param {{ encounterType: string, defeatedMobName: string }} defeat
 * @returns {object} next stats
 */
export function applyDefeatToStats(stats, { encounterType, defeatedMobName }) {
  const newStats = { ...stats };

  // Increment battle session counter
  newStats.battlesThisSession = (newStats.battlesThisSession || 0) + 1;

  if (encounterType === "boss") {
    // Boss defeated
    newStats.totalBossesDefeated = (newStats.totalBossesDefeated || 0) + 1;
    newStats.uniqueBossesDefeated = addUniqueToArray(
      newStats.uniqueBossesDefeated || [],
      defeatedMobName,
    );
  } else if (encounterType === "miniboss") {
    // Miniboss defeated
    newStats.totalMinibossesDefeated =
      (newStats.totalMinibossesDefeated || 0) + 1;
    newStats.uniqueMinibossesDefeated = addUniqueToArray(
      newStats.uniqueMinibossesDefeated || [],
      defeatedMobName,
    );
  } else {
    // Regular mob defeated
    newStats.totalMobsDefeated = (newStats.totalMobsDefeated || 0) + 1;
    newStats.uniqueMobsDefeated = addUniqueToArray(
      newStats.uniqueMobsDefeated || [],
      defeatedMobName,
    );
  }

  return newStats;
}

// Story levels replaced from the Level Builder. Each replacement is a mod
// (electron/mods.cjs createStoryLevelMod): turned on, its
// src/story-levels/level-NNN.json is in the game and levels.js puts it in
// place of that story level; turned off in the Mods window, the original is
// back after a restart. This module only holds which ones are active right
// now, for levels.js and online-leaderboard.js (no global times for them).
//
// Older versions kept the replacements in the save (toast_toss_story_overrides);
// takeLegacyOverrides hands those over once so community-levels.js can turn
// them into mods.

const LEGACY_KEY = 'toast_toss_story_overrides';

// index -> { packed, name, mod } (Level Builder) or { level, name, mod } (Dev Level Builder)
let active = {};

export function setStoryOverrides(map) {
  active = {};
  for (const [key, entry] of Object.entries(map || {})) {
    const index = Number(key);
    const data = entry?.level || entry?.packed;
    if (Number.isInteger(index) && index >= 0 && data && typeof data === 'object') active[index] = entry;
  }
}

// A replacement made in this session (its mod is already on).
export function addStoryOverride(index, entry) {
  active[Number(index)] = entry;
}

export function getStoryOverrides() {
  return active;
}

export function isStoryOverridden(index) {
  return Boolean(active[Number(index)]);
}

// The old save-based replacements: { index: { packed, name, backups: [...] } },
// removed from the save once handed over. Without storage: none.
export function readLegacyOverrides() {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(LEGACY_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function clearLegacyOverrides() {
  try {
    globalThis.localStorage?.removeItem(LEGACY_KEY);
  } catch {
    // stays for the next try
  }
}

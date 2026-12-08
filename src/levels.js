import { normalizeLevel } from './level-editor.js';
import { SAVED_LEVEL_LAYOUTS } from './saved-levels.js';
import { CHAPTER_LEVEL_LAYOUTS } from './chapter-levels.js';
import { DEMO_CONTENT_ONLY, DEMO_LEVEL_COUNT } from './edition.js';
import { STORY_LEVEL_COUNT, BOSS_LEVELS, BOSS_FIGHT_INDEXES, SKY_CUTTER_FROM } from './story-order.js';
import { DEVELOPER_TIMES } from './developer-times.js';
import { unpackLevel } from './level-code.js';
import { getStoryOverrides, setStoryOverrides } from './story-overrides.js';
// The story levels that turned-on mods replace (made by electron/mods.cjs).
import { STORY_LEVEL_MODS } from './story-levels/index.js';

export {
  STORY_LEVEL_COUNT, BOSS_LEVELS, BOSS_LEVEL_INDEXES, BOSS_FIGHT_INDEXES, SAW_WAVE_ROOMS, SKY_CUTTER_FROM,
} from './story-order.js';

// The story: 100 levels, one obstacle per ten (see saved-levels.js for the
// chapter list). Layouts come from the developer's authored levels
// (saved-levels.js) and the code-written ones (chapter-levels.js); an
// authored entry wins when both have one. Bosses and saw-wave rooms: story-order.js.
export const LEVELS = [];

// The demo builds only its own levels: the packaged demo doesn't even contain
// the layouts of the later ones (scripts/build-demo-src.mjs strips them).
const BUILT_LEVEL_COUNT = DEMO_CONTENT_ONLY ? Math.min(STORY_LEVEL_COUNT, DEMO_LEVEL_COUNT) : STORY_LEVEL_COUNT;

for (let index = 0; index < BUILT_LEVEL_COUNT; index++) {
  const layout = SAVED_LEVEL_LAYOUTS[index] || CHAPTER_LEVEL_LAYOUTS[index];
  const name = BOSS_LEVELS[index] || `Level ${index + 1}`;
  if (!layout && !BOSS_FIGHT_INDEXES.has(index)) {
    throw new Error(`Story level ${index + 1} has no layout.`);
  }
  LEVELS.push(normalizeLevel(layout || {}, name));
}

// The boss rooms with a fight: a start shelf, a walled 1080px arena, and an
// exit shelf with the toaster. The toaster stays locked until the boss is
// defeated (boss-brioche.js / boss-baguette.js / boss-graubrot.js / boss-sauerteig.js / boss-pumpernickel.js). The gate saws are ordinary
// breadcutters managed by a room gate: hidden and harmless before the fight.
function bossArena(name, targetTime) {
  const arena = normalizeLevel({
    name,
    width: 3060,
    start: { x: 630, y: 520 },
    goal: { x: 2820, y: 460, w: 100, h: 80 },
    platforms: [
      { x: 840, y: 540, w: 420, h: 60 },
      { x: 1380, y: 540, w: 1080, h: 60 },
      { x: 2580, y: 540, w: 420, h: 60 },
    ],
    wardrobes: [
      { x: 1380, y: 60, w: 60, h: 360, pieces: 6, baseY: 420, isWardrobe: true },
      { x: 2400, y: 60, w: 60, h: 360, pieces: 6, baseY: 420, isWardrobe: true },
    ],
    targetTime,
  }, name);
  arena.bossGateSaws = [
    [1382, 422], [1382, 482], [2402, 422], [2402, 482],
  ].map(([x, y]) => ({ x, y, w: 56, h: 56, rotation: 0, startRotation: 0, spinSpeed: 7, isBreadcutter: true }));
  arena.breadcutters = arena.bossGateSaws;
  arena.breadcutterRoom = {
    x: 1380, y: 420, w: 1080, h: 160,
    triggerX: 1470,
    active: false,
    bossGateRoom: true,
    sawWaves: false,
  };
  return arena;
}
for (const [index, targetTime] of [[19, 60], [39, 75], [59, 90], [79, 100], [99, 120]]) {
  if (index < LEVELS.length) LEVELS[index] = bossArena(BOSS_LEVELS[index], targetTime);
}

// The finale (Levels 90–100) adds the recurring sky cutter, which sweeps over
// the level and switches sides after every pass.
for (let index = SKY_CUTTER_FROM; index < LEVELS.length; index++) LEVELS[index].skyCutterEnabled = true;
// Except the Pumpernickel Panzer's arena: his bullets are enough.
if (LEVELS[99]) LEVELS[99].skyCutterEnabled = false;

// The developer's own best times (TheLonos, recorded before the release) are
// the target times wherever there is one; scripts/sync-developer-times.mjs
// refreshes them before every build.
for (const [index, time] of Object.entries(DEVELOPER_TIMES)) {
  if (LEVELS[index] && time > 0) LEVELS[index].targetTime = time;
}

// The demo build ends after the first DEMO_LEVEL_COUNT levels (BUILT_LEVEL_COUNT
// above). Everything that counts levels (level select, Next, unlocks) follows
// LEVELS.length.

// ── Story levels replaced from the Level Builder (story-overrides.js) ──────
// The levels as the code defines them. Replacements only swap entries of
// LEVELS; these stay as they are, so a reset always gets the original back.
export const ORIGINAL_LEVELS = [...LEVELS];

// Boss arenas and saw-wave rooms keep their own setup (bossArena above,
// SAW_WAVE_ROOMS), so only plain levels can be replaced.
export function canReplaceStoryLevel(index) {
  const original = ORIGINAL_LEVELS[index];
  return Boolean(original) && !original.breadcutterRoom && !BOSS_FIGHT_INDEXES.has(index);
}

// A builder level (packed form, level-code.js) dressed as story level `index`:
// the slot's name and sky cutter, the level's own layout and target time.
export function storyLevelFromPacked(index, packed) {
  const original = ORIGINAL_LEVELS[index];
  const level = normalizeLevel(unpackLevel(packed), original.name);
  level.name = original.name;
  level.skyCutterEnabled = Boolean(original.skyCutterEnabled);
  level.storyOverride = true;
  return level;
}

// A whole level from the Dev Level Builder (level-editor.js "Save"), saved
// into a mod: the level as the developer made it, marked as a replacement.
export function storyLevelFromSaved(index, level) {
  const original = ORIGINAL_LEVELS[index];
  const result = normalizeLevel(level, original.name);
  result.storyOverride = true;
  return result;
}

// Puts the saved replacements into LEVELS (and the originals everywhere else).
// Runs once here and again after every change in the Level Builder.
export function applyStoryOverrides() {
  for (let index = 0; index < ORIGINAL_LEVELS.length; index++) LEVELS[index] = ORIGINAL_LEVELS[index];
  for (const [key, entry] of Object.entries(getStoryOverrides())) {
    const index = Number(key);
    if (!canReplaceStoryLevel(index)) continue;
    try {
      LEVELS[index] = entry.level ? storyLevelFromSaved(index, entry.level) : storyLevelFromPacked(index, entry.packed);
    } catch (error) {
      console.warn(`Story level ${index + 1}: the replacement could not be loaded.`, error);
    }
  }
}
setStoryOverrides(STORY_LEVEL_MODS);
applyStoryOverrides();

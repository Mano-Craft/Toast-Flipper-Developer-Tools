import { formatTime as formatRunTime } from './time-format.js';
import { walletActive, refreshWallet } from './wallet-client.js';
import { CommunityEditor, newCommunityLevel, toCommunityLevel } from './community-editor.js';
import { BOSS_CHOICES, DIFFICULTIES, FREE_SLOTS, LEVEL_TAGS, levelDifficulty, packedTags } from './community-rules.js';
import { ChallengeRun } from './challenge-run.js';
import { UNLOCK_ALL } from './dev-flags.js';
import { decodeLevelCode, encodeLevelCode, packLevel, unpackLevel } from './level-code.js';
import { COMMUNITY_LOGIN_MESSAGE, serverPost, serverRequest } from './online-leaderboard.js';
import { encodeGhost } from './ghost-code.js';
import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';
import { getIdentity } from './identity.js';
import { refreshPodium } from './podium-cursors.js';
import { TITLES, isForSale, titleById, titleRequirement } from './profile-titles.js';
import { giftsOpen, sendGift } from './gift-client.js';
import { GIFT_PRICE } from './winter-event.js';
import { styleTitle, titleTag, withTitle } from './ui/title-tag.js';
import { buyTitle, earnedTitleInfo, localProfile, ownedSkins, ownedTitles, pushProfile, setProfileChoice } from './player-profile.js';
import { COMMUNITY_RANK_SCALE, COMMUNITY_REWARDS, claimOnce, claimRankReward, isClaimed } from './rewards.js';
import { ORIGINAL_LEVELS, applyStoryOverrides, canReplaceStoryLevel, storyLevelFromPacked } from './levels.js';
import { t } from './i18n.js';
import { DEV_TOOLS_ALLOWED } from './mano-loader-check.js';
import { addStoryOverride, clearLegacyOverrides, getStoryOverrides, readLegacyOverrides } from './story-overrides.js';

// Multiplayer → Level Builder and Community Levels.
//
// Drafts live only on this device (toast_toss_* keys, so save-sync keeps them
// in save.json / Steam Cloud). Players can keep as many as they like and
// publish as many as they have slots, each only after clearing that exact
// layout. One slot is free, slots 2–10 are bought here with crumbs, then more
// come from likes (publishSlots in community-rules.js; the worker counts).
// Published levels live on the leaderboard worker (stored in the compact
// level-code.js format) and are shared by their 7-character level ID.
//
// Published levels have their own global leaderboard and a clear rate (the
// share of players who reached the toaster), shown as the level's difficulty.
// Other players earn crumbs there (rewards.js): first clear, beating the
// creator's time and rank tiers, each once per level, half of what story
// levels pay and scaled by the difficulty (community-rules.js), so quick easy
// levels pay little. Creators earn nothing for playing their own levels, but
// get LIKE_REWARD crumbs for every like their levels receive (_claimLikes).

const DRAFTS_KEY = 'toast_toss_community_drafts';
const CLEARED_KEY = 'toast_toss_community_cleared';
const MAX_CLEARED_IDS = 2000;

// LOCAL MODE: "Publish" saves the level on this device instead of sending it
// to the online server; the Community Levels screen lists these local levels.
// No request goes to the server (no times, likes, slots or crumbs).
// Set to false for the original online behaviour.
const LOCAL_ONLY = true;
// MOD (Developer Tools): with Mano-Loader's "Community levels" switch on, the
// Community Levels screen lists and loads the real community levels from the
// server (read only: no times, likes, publishing or crumbs, Mano-Loader blocks
// everything else). Without the switch it shows the local levels as before.
let communityOnline = false;
const communityReady = fetch('__mods/list?kind=mods', { cache: 'no-store' })
  .then((response) => response.json())
  .then((result) => { communityOnline = Boolean(result?.ok && result.value?.communityNow); })
  .catch(() => {});
const localBrowse = () => LOCAL_ONLY && !communityOnline;
const LOCAL_LEVELS_KEY = 'toast_toss_local_levels';

// MOD (Developer Tools): the game's level editor (level-editor.js) keeps every
// Save and Playtest of a story level in this key and lays it over the
// original level at each start - also without a mod, so a test could break a
// story level for good. Levels come into the game only through a mod now, so
// these drafts are moved aside (kept, not deleted) before the editor reads them.
// This module loads before game.js builds the editor.
const EDITOR_DRAFTS_KEY = 'toast_toss_editor_levels';
const EDITOR_DRAFTS_BACKUP_KEY = 'toast_toss_editor_levels_backup';
function moveEditorDraftsAside() {
  try {
    const drafts = localStorage.getItem(EDITOR_DRAFTS_KEY);
    if (drafts === null) return;
    const backup = JSON.parse(localStorage.getItem(EDITOR_DRAFTS_BACKUP_KEY) || '[]');
    const list = Array.isArray(backup) ? backup : [];
    list.push({ movedAt: Date.now(), drafts });
    localStorage.setItem(EDITOR_DRAFTS_BACKUP_KEY, JSON.stringify(list.slice(-10)));
    localStorage.removeItem(EDITOR_DRAFTS_KEY);
  } catch {
    // Storage blocked: nothing to move.
  }
}
moveEditorDraftsAside();

// MOD: asks the desktop game's main process (electron/main.cjs, mods.cjs) to
// create a mod for a replaced story level. → { id, turnedOff }
async function createStoryLevelMod(body) {
  let response;
  try {
    response = await fetch('__mods/story-level', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Replacing story levels needs the desktop game.');
  }
  let result = null;
  try {
    result = await response.json();
  } catch {
    throw new Error('Replacing story levels needs the desktop game.');
  }
  if (!result?.ok) throw new Error(result?.error || 'Something went wrong.');
  return result;
}

// The Dev Level Builder's "Save": the level goes into a mod the player picks
// (electron/mods.cjs saveStoryLevel). Both need the desktop game.
async function modRequest(url, body) {
  let result = null;
  try {
    const response = await fetch(url, body === undefined ? { cache: 'no-store' } : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    result = await response.json();
  } catch {
    throw new Error('Saving levels into a mod needs Mano-Loader.');
  }
  if (!result?.ok) throw new Error(result?.error || 'Something went wrong.');
  return result;
}

const LAST_LEVEL_MOD_KEY = 'toast_toss_dev_builder_mod';
const NEW_MOD_VALUE = '.new'; // no mod folder starts with a dot

// Level files ("Export file" / "Import level file" in the Level Builder).
const LEVEL_FILE_EXTENSION = '.tf1';
const MAX_LEVEL_FILE_BYTES = 1024 * 1024;

// MOD (Developer Tools): a title bought with this save's crumbs, never through
// the server wallet (POST /wallet/buy stays blocked offline). The same keys as
// player-profile.js. → '' or why it didn't work.
function buyTitleLocally(game, id) {
  const title = titleById(id);
  if (!isForSale(title)) return 'That is not for sale.';
  const owned = ownedTitles();
  if (owned.has(id)) return '';
  if (!game._spendCrumbs(title.price)) return `You need ${title.price.toLocaleString('en-US')} crumbs for this title.`;
  owned.add(id);
  localStorage.setItem('toast_toss_titles', JSON.stringify(TITLES.filter((entry) => owned.has(entry.id)).map((entry) => entry.id)));
  setProfileChoice({ title: id });
  return '';
}

// Bosses unlocked with the lock in the Community Level Builder (_hookBossLock).
const EDITOR_BOSSES_KEY = 'toast_toss_dev_editor_bosses';
function editorBosses() {
  const list = readJson(EDITOR_BOSSES_KEY, []);
  return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
}

function readLocalLevels() {
  const list = readJson(LOCAL_LEVELS_KEY, []);
  return Array.isArray(list) ? list.filter((level) => level && typeof level.id === 'string' && level.code) : [];
}

function writeLocalLevels(list) {
  writeJson(LOCAL_LEVELS_KEY, list);
}

function findLocalLevel(id) {
  return readLocalLevels().find((level) => level.id === id) || null;
}

// 7 letters/numbers, like the server's ids, so "Copy ID" and "Open" work.
function newLocalLevelId() {
  const taken = new Set(readLocalLevels().map((level) => level.id));
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (;;) {
    let id = '';
    for (let index = 0; index < 7; index++) id += chars[Math.floor(Math.random() * chars.length)];
    if (!taken.has(id)) return id;
  }
}

// The browser's filters: [browse key, label, [[value, label], …]]. The first
// value is "no filter"; the rest become query parameters of /levels.
const FILTERS = [
  ['difficulty', 'Difficulty', [['', 'Any difficulty'], ...[...DIFFICULTIES].reverse().map(({ id, label }) => [id, label])]],
  ['length', 'Length', [['', 'Any length'], ['0-10', 'Under 10 seconds'], ['10-30', '10 to 30 seconds'], ['30-60', '30 to 60 seconds'], ['60-0', 'Over a minute']]],
  ['uploaded', 'Uploaded', [['', 'Any time'], ['day', 'Today'], ['week', 'This week'], ['month', 'This month']]],
  ['tags', 'Special', [['', 'Any level'], [String(LEVEL_TAGS.superHard), 'Super Hard'], [String(LEVEL_TAGS.boss), 'Boss arena'], [String(LEVEL_TAGS.waves), 'Wave room'], [String(LEVEL_TAGS.vertical), 'Vertical']]],
  ['records', 'Records', [['', 'Any level'], ['mine', 'My records']]], // asked from /levels/records instead
];
const NO_FILTERS = Object.freeze(Object.fromEntries(FILTERS.map(([key]) => [key, ''])));
// 'players' lists players whose name starts with the search instead of levels.
const SORTS = [['new', 'Newest'], ['top', 'Most liked'], ['plays', 'Most played'], ['random', 'Random'], ['players', 'Players']];
const RANDOM_PAGES = 10;

// "Super Hard · Boss arena" for a level's LEVEL_TAGS bits.
function tagText(tags) {
  return [[LEVEL_TAGS.superHard, 'Super Hard'], [LEVEL_TAGS.boss, 'Boss arena'], [LEVEL_TAGS.waves, 'Wave room'], [LEVEL_TAGS.vertical, 'Vertical']]
    .filter(([bit]) => tags & bit).map(([, label]) => label).join(' · ');
}

// Same layout = same fingerprint. The name and target time can change after a
// clear without having to beat the level again.
function layoutFingerprint(level) {
  const { n, t, ...layout } = packLevel(level);
  const serialized = JSON.stringify(layout);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index++) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the draft lasts for this session only.
  }
}

// Published levels are shared by their 7-character server id.
function cleanLevelId(value) {
  const id = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{7}$/.test(id) ? id : '';
}

function randomDraftId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function formatTime(seconds) {
  return `${formatRunTime(seconds)}s`;
}

// "Hard · 42% cleared", or "New · not enough players yet".
const countText = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

function difficultyText(stats) {
  const difficulty = levelDifficulty(stats?.attempts, stats?.clears);
  return difficulty.rate === null
    ? `${difficulty.label} · not enough players yet`
    : `${difficulty.label} · ${Math.round(difficulty.rate * 100)}% cleared`;
}

// A reward amount for a level of this difficulty.
function scaledReward(amount, difficulty) {
  return Math.max(1, Math.round(amount * difficulty.rewardScale));
}

export class CommunityLevels {
  constructor(game) {
    this.game = game;
    this.ui = game.gameUI;
    // MOD: the Multiplayer menu gets a "Dev Level Builder" button.
    this._hookMultiplayerMenu();
    // MOD: replaced story levels from older versions become mods.
    void this._migrateLegacyStoryOverrides();
    this.drafts = this._loadDrafts();
    this.cleared = new Set(readJson(CLEARED_KEY, []));
    this.published = null; // { slots, nextPrice, nextLikes, likes, levels: Map(id → stats) } once loaded
    this.publishedError = '';
    // period: the "Most liked" time span (worker TOP_PERIODS); a week by
    // default, so the list changes instead of always showing the same levels.
    // creator: { id: one of their levels, name } while a profile is open.
    this.browse = { sort: 'new', period: 'week', page: 0, q: '', creator: null, ...NO_FILTERS };
    this.filtersOpen = false;
    this.editingDraftId = null;
    this.editor = new CommunityEditor(game.container, {
      drawLevel: (ctx, level, options) => game.drawLevelPreview(ctx, level, options),
      assetsReady: () => game._getAssetsReadyPromise?.(),
      // MOD: plus the bosses unlocked with the lock in the builder (_hookBossLock).
      bossesUnlocked: () => BOSS_CHOICES.map((_, index) => index)
        .filter((index) => UNLOCK_ALL || game.completedLevels.has(`level_${BOSS_CHOICES[index].level}`)
          || editorBosses().includes(BOSS_CHOICES[index].id)),
      onSave: (level) => this._saveEditedLevel(level),
      onTest: (level) => this._testEditedLevel(level),
      onClose: () => this._closeEditor(),
    });
    this._buildOverlay();
    this.challenge = new ChallengeRun(this);
    // MOD: offline, Mano-Loader runs the Challenge Run on this device.
    if (DEV_TOOLS_ALLOWED) this._hookBossLock();
  }

  openChallenge() { this.challenge.open(); }

  // MOD (Developer Tools): in the Community Level Builder the lock next to a
  // boss that is not beaten yet can be clicked: it unlocks that boss for the
  // builder only. Story progress (completedLevels) is not changed.
  _hookBossLock() {
    const editor = this.editor;
    const sync = editor?._syncArenaBar;
    if (typeof sync !== 'function') return;
    editor._syncArenaBar = function (...args) {
      const result = sync.apply(this, args);
      const lock = this.arenaBar?.querySelector('img[src$="assets/ui/lock.png"]');
      if (!lock) return result;
      const arena = this._arena?.();
      const selected = Boolean(arena) && this.selected?.kind === arena.kind;
      const index = selected ? BOSS_CHOICES.findIndex(({ id }) => id === arena.object.boss) : this.boss;
      const boss = BOSS_CHOICES[index];
      if (!boss) return result;
      lock.style.cursor = 'pointer';
      lock.title = t('Click to unlock this boss (only in the builder)');
      lock.onclick = () => {
        writeJson(EDITOR_BOSSES_KEY, [...new Set([...editorBosses(), boss.id])]);
        this._syncArenaBar();
        this._message?.(t('Boss unlocked in the builder.'));
      };
      return result;
    };
  }

  // ---------------------------------------------------------------- drafts

  _loadDrafts() {
    const saved = readJson(DRAFTS_KEY, []);
    if (!Array.isArray(saved)) return [];
    return saved.filter((draft) => draft && typeof draft.id === 'string' && draft.level);
  }

  _saveDrafts() {
    writeJson(DRAFTS_KEY, this.drafts);
  }

  _draft(id) {
    return this.drafts.find((draft) => draft.id === id) || null;
  }

  _isCleared(draft) {
    return Boolean(draft.clear && draft.clear.fingerprint === layoutFingerprint(draft.level));
  }

  _clearText(draft) {
    return this._isCleared(draft) ? `Cleared in ${formatTime(draft.clear.time)}` : '';
  }

  _addDraft(level) {
    const draft = { id: randomDraftId(), level: toCommunityLevel(level), updatedAt: Date.now(), clear: null, publishedId: null };
    this.drafts.unshift(draft);
    this._saveDrafts();
    return draft;
  }

  _markCleared(id) {
    this.cleared.add(id);
    writeJson(CLEARED_KEY, [...this.cleared].slice(-MAX_CLEARED_IDS));
  }

  // ---------------------------------------------------------------- editor

  _openEditor(draft) {
    this.editingDraftId = draft.id;
    this.overlay.style.display = 'none';
    this.ui._hideScreensExcept(null);
    this.game.state = 'EDITOR';
    this.game.canvas.style.display = 'none';
    this.editor.open(draft.level, this._clearText(draft));
  }

  _saveEditedLevel(level) {
    const draft = this._draft(this.editingDraftId);
    if (!draft) return;
    draft.level = level;
    draft.updatedAt = Date.now();
    this._saveDrafts();
    this.editor.setClearInfo(this._clearText(draft));
  }

  _testEditedLevel(level) {
    const draftId = this.editingDraftId;
    this.game._playCustomLevel(level, {
      label: `Test · ${level.name}`,
      editor: true, // the HUD's Editor button
      onWin: (time, _addLateReward, ghostFrames) => {
        // "Test from here" skips a part of the level.
        if (level.testStart) return 'Toaster reached! Test from the start to be able to publish.';
        const draft = this._draft(draftId);
        if (!draft) return 'Level cleared!';
        const fingerprint = layoutFingerprint(draft.level);
        const sameLayout = draft.clear?.fingerprint === fingerprint;
        const isBest = !sameLayout || time < draft.clear.time;
        if (isBest) {
          draft.clear = { fingerprint, time };
          this._saveDrafts();
          // The best clear's ghost goes on the level's board with its time
          // once published (the board needs a ghost for a top time).
          encodeGhost(ghostFrames || []).then((ghost) => {
            if (draft.clear?.fingerprint !== fingerprint || draft.clear.time !== time) return;
            draft.clear.ghost = ghost;
            this._saveDrafts();
            if (this._isPublishedUnchanged(draft)) this._submitCreatorClear(draft);
          }).catch(() => {});
        }
        if (this._isPublishedUnchanged(draft)) {
          return isBest ? 'Cleared! New best on your published level.' : 'Cleared!';
        }
        return draft.publishedId ? 'Cleared! You can update the published version.' : 'Cleared! You can publish this level now.';
      },
      onExit: () => {
        const draft = this._draft(draftId);
        if (!draft) {
          this.openBuilder();
          return;
        }
        this.editingDraftId = draftId;
        this.game.state = 'EDITOR';
        this.game.canvas.style.display = 'none';
        this.ui._hideScreensExcept(null);
        this.ui._setHudVisible(false);
        this.editor.setClearInfo(this._clearText(draft));
        this.editor.show();
      },
    });
  }

  _closeEditor() {
    this.editingDraftId = null;
    this.game.state = 'MENU';
    this.openBuilder();
  }

  // ---------------------------------------------------------------- server

  async _refreshPublished() {
    if (LOCAL_ONLY) {
      const local = readLocalLevels();
      this.published = {
        slots: Math.max(FREE_SLOTS, 999),
        nextPrice: 0,
        nextLikes: 0,
        likes: 0,
        levels: new Map(local.map((level) => [level.id, level])),
      };
      this.publishedError = '';
      let changed = false;
      for (const draft of this.drafts) {
        if (draft.publishedId && !this.published.levels.has(draft.publishedId)) {
          draft.publishedId = null;
          draft.publishedFingerprint = null;
          changed = true;
        }
      }
      if (changed) this._saveDrafts();
      return;
    }
    if (!ONLINE_SERVER_URL) {
      this.publishedError = 'Publishing needs the online server, which is not configured.';
      return;
    }
    try {
      const data = await serverPost('/levels/mine');
      this.published = {
        slots: Number(data.slots) || FREE_SLOTS,
        nextPrice: Number(data.nextPrice) || 0,
        nextLikes: Number(data.nextLikes) || 0,
        likes: Number(data.likes) || 0,
        levels: new Map((data.levels || []).map((level) => [level.id, level])),
      };
      if (this.published.levels.size) this.game._unlockAchievement('FIRST_PUBLISH');
      if (this.published.likes > 0) this.game._unlockAchievement('FIRST_LIKE');
      this.publishedError = '';
      // A level unpublished elsewhere (or removed by moderation) frees its draft.
      let changed = false;
      for (const draft of this.drafts) {
        if (draft.publishedId && !this.published.levels.has(draft.publishedId)) {
          draft.publishedId = null;
          draft.publishedFingerprint = null;
          changed = true;
        }
      }
      if (changed) this._saveDrafts();
    } catch (error) {
      this.publishedError = error.message;
    }
  }

  async _publish(draft) {
    const code = await encodeLevelCode(packLevel(draft.level));
    if (LOCAL_ONLY) {
      const list = readLocalLevels();
      const existing = draft.publishedId ? list.find((level) => level.id === draft.publishedId) : null;
      const entry = {
        id: existing?.id || newLocalLevelId(),
        code,
        name: draft.level.name,
        author: getIdentity().name || 'Me',
        creatorTime: draft.clear.time,
        likes: 0, plays: 0, attempts: 0, clears: 0,
        mine: true,
        createdAt: existing?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      writeLocalLevels(existing ? list.map((level) => (level.id === entry.id ? entry : level)) : [entry, ...list]);
      draft.publishedId = entry.id;
      draft.publishedFingerprint = JSON.stringify(packLevel(draft.level));
      this._saveDrafts();
      await this._refreshPublished();
      return existing ? 'Local version updated.' : `Saved locally as ${entry.id}. Find it under Community Levels.`;
    }
    const result = await serverPost('/levels/publish', {
      code,
      clearTime: draft.clear.time,
      ...(draft.publishedId ? { replaceId: draft.publishedId } : {}),
    });
    draft.publishedId = result.id;
    draft.publishedFingerprint = JSON.stringify(packLevel(draft.level));
    this._saveDrafts();
    this.game._unlockAchievement('FIRST_PUBLISH');
    // The clear that unlocked publishing is a real run: put it on the board.
    await this._submitCreatorClear(draft);
    await this._refreshPublished();
    return result.updated ? 'Published version updated.' : 'Published! Everyone can play it now.';
  }

  // The draft is published and its layout hasn't changed since.
  _isPublishedUnchanged(draft) {
    return Boolean(draft.publishedId && this._isCleared(draft)
      && draft.publishedFingerprint === JSON.stringify(packLevel(draft.level)));
  }

  // Posts the draft's best test clear to its published level's board. A
  // failure (offline, ghost check) is not an error for publishing.
  async _submitCreatorClear(draft) {
    if (LOCAL_ONLY) return;
    if (!draft.publishedId || !this._isCleared(draft)) return;
    try {
      await this.game.onlineLeaderboard.submitCommunity({
        id: draft.publishedId,
        time: draft.clear.time,
        ghostCode: draft.clear.ghost,
      });
    } catch {
      // The time stays as the creator time; the board just lacks it.
    }
  }

  // The server records the slot first; crumbs are only taken once it agreed.
  async _buySlot() {
    const { slots, nextPrice } = this.published;
    if (!nextPrice) return '';
    if (this.game.crumbs < nextPrice) throw new Error(`Slot ${slots + 1} costs ${nextPrice} crumbs.`);
    await serverPost('/levels/buy-slot', { slot: slots + 1 });
    this.game._spendCrumbs(nextPrice);
    // A server wallet paid on the server: show its new balance.
    if (walletActive()) await refreshWallet();
    await this._refreshPublished();
    return `Slot ${slots + 1} unlocked! You can publish ${slots + 1} levels now.`;
  }

  async _unpublish(draft) {
    if (LOCAL_ONLY) {
      writeLocalLevels(readLocalLevels().filter((level) => level.id !== draft.publishedId));
      draft.publishedId = null;
      draft.publishedFingerprint = null;
      this._saveDrafts();
      await this._refreshPublished();
      return;
    }
    await serverPost('/levels/unpublish', { id: draft.publishedId });
    draft.publishedId = null;
    draft.publishedFingerprint = null;
    this._saveDrafts();
    await this._refreshPublished();
  }

  // ---------------------------------------------------------------- builder screen

  async openBuilder(notice = '', isError = false) {
    this._renderBuilder(notice, isError);
    await this._refreshPublished();
    const likeNotice = await this._claimLikes();
    if (likeNotice && !notice) [notice, isError] = [likeNotice, false];
    if (this.screen === 'builder') this._renderBuilder(notice, isError);
  }

  // Creators earn crumbs for likes on their levels (LIKE_REWARD each). The
  // worker pays every like once, so this can run as often as the screen opens.
  async _claimLikes() {
    if (LOCAL_ONLY || !this.published) return '';
    try {
      const { likes, crumbs } = await serverPost('/levels/claim-likes');
      if (!(crumbs > 0)) return '';
      this.game._addCrumbs(crumbs);
      return `Your levels got ${likes} new ${likes === 1 ? 'like' : 'likes'}: +${crumbs} crumbs!`;
    } catch {
      return ''; // Paid on the next visit instead.
    }
  }

  _renderBuilder(notice = '', isError = false) {
    this.screen = 'builder';
    const body = this._openPanel('Level Builder');
    // Free levels (the developer's hand-added originals) don't take a slot.
    const used = this.published ? [...this.published.levels.values()].filter((level) => !level.free).length : null;
    const slots = this.published?.slots || FREE_SLOTS;

    const info = this._el('div', 'text-align:center; font-size:15px; color:#80532f; margin:0 0 14px;');
    const identity = getIdentity();
    info.textContent = identity.credentials
      ? `Playing as ${identity.name} · Published ${used ?? '–'}/${slots}`
      : 'Not logged in to Steam';
    body.appendChild(info);
    if (notice) body.appendChild(this._notice(notice, isError));
    if (this.publishedError) body.appendChild(this._notice(this.publishedError, true));
    if (identity.credentials && this.published) body.appendChild(this._slotRow());

    const create = this.ui._actionButton('+ New level');
    create.style.cssText += ' display:block; width:100%; margin-bottom:14px;';
    create.onclick = () => this._openEditor(this._addDraft(newCommunityLevel(`My Level ${this.drafts.length + 1}`)));
    body.appendChild(create);

    // Import a level file (made with "Export file") as a new draft.
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = `${LEVEL_FILE_EXTENSION},.txt`;
    importInput.style.display = 'none';
    const importButton = this.ui._actionButton('Import level file');
    importButton.style.cssText += ' display:block; width:100%; margin:-6px 0 14px;';
    importButton.onclick = () => importInput.click();
    importInput.onchange = () => {
      const file = importInput.files?.[0];
      importInput.value = '';
      if (file) this._runAction(importButton, () => this._importLevelFile(file));
    };
    body.append(importInput, importButton);

    if (!this.drafts.length) {
      body.appendChild(this._notice('No levels yet. Press "+ New level" to build your first one.'));
    }
    const list = this._el('div', 'display:flex; flex-direction:column; gap:10px; margin-bottom:16px;');
    for (const draft of [...this.drafts].sort((a, b) => b.updatedAt - a.updatedAt)) {
      list.appendChild(this._draftCard(draft, used, slots));
    }
    body.appendChild(list);
    const storySection = this._storyOverridesSection();
    if (storySection) body.appendChild(storySection);
    body.appendChild(this._backButton('Back', () => this.close()));
  }

  // The next publish slot: a buy button while slots are for sale, then how
  // many likes the next one needs.
  _slotRow() {
    const { slots, nextPrice, nextLikes, likes } = this.published;
    const row = this._el('div', 'display:flex; align-items:center; justify-content:center; gap:10px; flex-wrap:wrap; font-size:15px; color:#80532f; margin:0 0 14px;');
    if (nextPrice) {
      const afford = this.game.crumbs >= nextPrice;
      row.appendChild(this._el('span', '', `Slot ${slots + 1}: ${nextPrice} crumbs`));
      const buy = this._smallButton('Buy slot', !afford);
      buy.title = afford ? '' : `You have ${this.game.crumbs} crumbs.`;
      buy.onclick = () => this._runAction(buy, () => this._buySlot());
      row.appendChild(buy);
    } else if (nextLikes) {
      row.appendChild(this._el('span', '', `Slot ${slots + 1} unlocks at ${nextLikes} likes on your levels (you have ${likes})`));
    } else {
      row.appendChild(this._el('span', '', 'All publish slots unlocked!'));
    }
    return row;
  }

  _draftCard(draft, used, slots) {
    const card = this._card();
    const top = this._el('div', 'display:flex; justify-content:space-between; gap:10px; align-items:baseline;');
    const name = this._el('div', 'font-size:20px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', draft.level.name);
    name.setAttribute('translate', 'no');
    top.appendChild(name);
    const stats = draft.publishedId ? this.published?.levels.get(draft.publishedId) : null;
    if (stats) top.appendChild(this._el('div', 'font-size:15px; color:#80532f; white-space:nowrap;', `${countText(stats.likes, 'like')} · ${countText(stats.plays, 'play')} · ${difficultyText(stats)}`));
    card.appendChild(top);

    const cleared = this._isCleared(draft);
    const outdated = draft.publishedId && draft.publishedFingerprint !== JSON.stringify(packLevel(draft.level));
    const status = !cleared ? 'Not cleared yet: test it and reach the toaster to publish.'
      : draft.publishedId
        ? `Level ID ${draft.publishedId} · ${stats?.hidden ? 'hidden after player reports.' : outdated ? 'you have changes that are not uploaded.' : 'published.'}`
        : `${this._clearText(draft)} · ready to publish.`;
    card.appendChild(this._el('div', `font-size:14px; margin:2px 0 10px; color:${cleared ? '#3c7a37' : '#a3561f'};`, status));

    const buttons = this._el('div', 'display:flex; flex-wrap:wrap; gap:6px;');
    const edit = this._smallButton('Edit');
    edit.onclick = () => this._openEditor(draft);
    buttons.appendChild(edit);

    const exportFile = this._smallButton('Export file');
    exportFile.title = `Save this level as a ${LEVEL_FILE_EXTENSION} file you can share or import again.`;
    exportFile.onclick = () => this._runAction(exportFile, () => this._exportLevelFile(draft));
    buttons.appendChild(exportFile);

    const exportStory = this._smallButton('Export as json');
    exportStory.title = 'Save this level as a .json file (the format of a story level in a mod).';
    exportStory.onclick = () => this._runAction(exportStory, () => this._exportStoryFile(draft));
    buttons.appendChild(exportStory);

    if (draft.publishedId) {
      const share = this._smallButton('Copy ID');
      share.onclick = () => this._copy(draft.publishedId, share);
      buttons.appendChild(share);
      if (outdated) {
        const update = this._smallButton('Upload changes', !cleared);
        update.title = cleared ? '' : 'Clear the changed level first.';
        update.onclick = () => this._runAction(update, () => this._publish(draft));
        buttons.appendChild(update);
      }
      const unpublish = this._smallButton('Unpublish');
      this._confirming(unpublish, 'Unpublish? Likes are lost', () => this._runAction(unpublish, async () => {
        await this._unpublish(draft);
        return 'Level unpublished. Its slot is free again.';
      }));
      buttons.appendChild(unpublish);
    } else {
      const full = used !== null && used >= slots;
      const offline = this.published === null;
      const publish = this._smallButton('Publish', !cleared || full || offline);
      publish.title = !cleared ? 'Clear the level first.' : full ? `All ${slots} publish slots are used. Unlock another one above.` : offline ? 'The online server is unreachable.' : '';
      publish.onclick = () => this._runAction(publish, () => this._publish(draft));
      buttons.appendChild(publish);
    }

    const remove = this._smallButton('Delete');
    remove.style.marginLeft = 'auto';
    remove.style.background = '#8e3b26';
    this._confirming(remove, draft.publishedId ? 'Delete + unpublish?' : 'Delete for good?', () => this._runAction(remove, async () => {
      if (draft.publishedId) await this._unpublish(draft);
      this.drafts = this.drafts.filter((entry) => entry.id !== draft.id);
      this._saveDrafts();
      return 'Level deleted.';
    }));
    buttons.appendChild(remove);
    card.appendChild(buttons);

    // Replace a story level: a small form under the buttons.
    const replaceRow = this._el('div', 'display:none; align-items:center; gap:6px; flex-wrap:wrap; margin-top:8px; font-size:15px;');
    const replaceStory = this._smallButton('Replace story level', !cleared);
    replaceStory.title = cleared ? 'Put this level into the story in place of another one.' : 'Clear the level first.';
    replaceStory.onclick = () => {
      replaceRow.style.display = replaceRow.style.display === 'none' ? 'flex' : 'none';
      if (replaceRow.style.display === 'flex') numberInput.focus();
    };
    buttons.insertBefore(replaceStory, remove);

    const numberInput = document.createElement('input');
    numberInput.type = 'number';
    numberInput.min = '1';
    numberInput.max = String(ORIGINAL_LEVELS.length);
    numberInput.placeholder = 'Level';
    numberInput.style.cssText = 'width:90px; min-height:34px; box-sizing:border-box; padding:4px 8px; border:2px solid #c8843c; border-radius:8px; background:#fff8e8; color:#332014; font:16px \'Lonos\',system-ui,sans-serif;';
    const confirmReplace = this._smallButton('Replace');
    confirmReplace.style.background = '#8e3b26';
    confirmReplace.onclick = () => this._runAction(confirmReplace, () => this._replaceStoryLevel(draft, numberInput.value));
    numberInput.onkeydown = (event) => { if (event.key === 'Enter') confirmReplace.click(); };
    const cancelReplace = this._smallButton('Cancel');
    cancelReplace.onclick = () => { replaceRow.style.display = 'none'; };
    replaceRow.append(this._el('span', '', 'Replace story level number'), numberInput, confirmReplace, cancelReplace);
    card.appendChild(replaceRow);
    return card;
  }

  // ---------------------------------------------------------------- story levels

  // Puts a cleared draft into story slot `number` (1-based) inside a mod the
  // player picks, an existing one or a new one (electron/mods.cjs
  // saveStoryLevel): the mod is turned on; turning it off under Mods brings the
  // original level back. Another mod for the same level is turned off first
  // and stays in the list.
  async _replaceStoryLevel(draft, number) {
    const index = Number.parseInt(number, 10) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= ORIGINAL_LEVELS.length) {
      throw new Error(`Enter a story level number from 1 to ${ORIGINAL_LEVELS.length}.`);
    }
    if (!canReplaceStoryLevel(index)) {
      throw new Error(`${ORIGINAL_LEVELS[index].name} is a boss arena or saw-wave room and can't be replaced.`);
    }
    if (!this._isCleared(draft)) throw new Error('Clear the level first: reach the toaster in a test.');
    // The best test clear becomes the target time.
    const packed = { ...packLevel(draft.level), t: Math.round(draft.clear.time * 100) / 100 };
    storyLevelFromPacked(index, packed); // throws before anything is saved if the level can't load
    // The player picks the mod the level goes into (an existing one or a new one).
    const name = draft.level.name;
    await this._showSaveToMod(index, {
      packed,
      name,
      newModName: `Level ${index + 1} - ${name}`,
      onSaved: (result, message) => {
        applyStoryOverrides();
        if (this.screen === 'builder') this._renderBuilder(message, !result.active);
      },
    });
    return '';
  }

  // Under the drafts: which story levels mods replace right now, and the way
  // to the Mods window, where they are turned on and off.
  _storyOverridesSection() {
    const overrides = Object.entries(getStoryOverrides()).sort(([a], [b]) => Number(a) - Number(b));
    if (!overrides.length) return null;
    const section = this._el('div', 'margin-bottom:16px;');
    section.appendChild(this._el('div', 'font-size:22px; text-align:center; margin:4px 0 10px;', 'Replaced story levels'));
    const card = this._card();
    for (const [key, entry] of overrides) {
      // "Level 23 ← " is translated (mod-scripts/developer-tools/translations.js), the level's name is not.
      card.appendChild(this._el('div', 'font-size:17px;', `Level ${Number(key) + 1} ← ${entry.name || entry.packed?.n || '?'}`));
    }
    card.appendChild(this._el('div', 'font-size:14px; color:#80532f; margin:6px 0 8px;', 'Each one is a mod. Turn it off under Mods to get the original level back.'));
    const mods = this._smallButton('Mods');
    mods.onclick = () => window.open('mods.html?kind=mods', 'toast-mods');
    card.appendChild(mods);
    section.appendChild(card);
    return section;
  }

  // Older versions kept replaced story levels in the save. Turns each of them
  // into a mod once (the one in use turned on, its backups off), then removes
  // them from the save. Runs at startup; without the desktop game it waits.
  async _migrateLegacyStoryOverrides() {
    const legacy = readLegacyOverrides();
    const entries = Object.entries(legacy);
    if (!entries.length) return;
    try {
      for (const [key, entry] of entries) {
        const index = Number(key);
        if (!Number.isInteger(index) || !entry?.packed) continue;
        for (const backup of Array.isArray(entry.backups) ? entry.backups : []) {
          if (backup?.packed) await createStoryLevelMod({ index, packed: backup.packed, name: backup.name, active: false });
        }
        const result = await createStoryLevelMod({ index, packed: entry.packed, name: entry.name });
        if (canReplaceStoryLevel(index)) addStoryOverride(index, { packed: entry.packed, name: entry.name, mod: result.id });
      }
      clearLegacyOverrides();
      applyStoryOverrides();
    } catch (error) {
      console.warn('Replaced story levels could not be turned into mods yet:', error);
    }
  }

  // ---------------------------------------------------------------- level files

  // Saves the draft as a small text file: a header line and its TF1- level
  // code (the same format the server stores). Electron shows a Save dialog.
  async _exportLevelFile(draft) {
    const code = await encodeLevelCode(packLevel(draft.level));
    const name = draft.level.name || 'My Level';
    // Code first: import takes the first TF1- code in the file, and a level
    // name could contain "TF1-" too.
    const text = `${code}\n\nToast Flipper level: ${name}\n`;
    const fileName = `${this._fileBaseName(name)}${LEVEL_FILE_EXTENSION}`;
    this._downloadText(fileName, text);
    return `Exported "${name}" as ${fileName}.`;
  }

  // "Export as json": the whole level as JSON, in the format of a story level
  // in a mod (src/story-levels/level-NNN.json: { name, level }). The best test
  // clear becomes the target time when there is one.
  async _exportStoryFile(draft) {
    const packed = packLevel(draft.level);
    const level = unpackLevel(packed);
    level.targetTime = Math.round((this._isCleared(draft) ? draft.clear.time : packed.t) * 100) / 100;
    const text = `${JSON.stringify({ name: packed.n, exportedAt: new Date().toISOString(), level }, null, 2)}\n`;
    const fileName = `${this._fileBaseName(packed.n)}.json`;
    this._downloadText(fileName, text, 'application/json');
    return `Exported "${packed.n}" as ${fileName}.`;
  }

  _fileBaseName(name) {
    return String(name || '').replace(/[^\w\- ]+/g, '').trim() || 'level';
  }

  // Electron shows a Save dialog for this download.
  _downloadText(fileName, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // Reads a level file (or any text holding a TF1- code) into a new draft.
  // The code is checked like a downloaded level (community-rules.js).
  async _importLevelFile(file) {
    if (file.size > MAX_LEVEL_FILE_BYTES) throw new Error('That file is too big to be a level file.');
    const { packed } = await decodeLevelCode(await file.text());
    const draft = this._addDraft(unpackLevel(packed));
    return `Imported "${draft.level.name}". Test it and reach the toaster to publish it.`;
  }

  // Disables the button while the action runs, then re-renders with its result.
  async _runAction(button, action) {
    button.disabled = true;
    button.textContent = '…';
    try {
      const message = await action();
      this._renderBuilder(message || '');
    } catch (error) {
      this._renderBuilder(error.message, true);
    }
  }

  // ---------------------------------------------------------------- browse screen

  async openBrowser(notice = '', isError = false) {
    this.levelBack = null; // where a level page's Back goes instead of here
    this.screen = 'browse';
    await communityReady;
    if (this.screen !== 'browse') return;
    const body = this._openPanel(this.browse.creator ? 'Player profile' : 'Community Levels');
    // Community levels are for verified Steam owners only (the worker refuses
    // to send a level to anyone else), so without a login there is nothing here.
    if (!localBrowse() && !getIdentity().credentials) {
      body.appendChild(this._notice(COMMUNITY_LOGIN_MESSAGE, true));
      body.appendChild(this._backButton('Back', () => this.close()));
      return;
    }
    if (notice) body.appendChild(this._notice(notice, isError));

    const { browse } = this;
    const show = (changes) => {
      this.browse = { ...this.browse, page: changes.sort === 'random' ? Math.floor(Math.random() * RANDOM_PAGES) : 0, ...changes };
      this.openBrowser();
    };
    if (browse.creator) {
      body.appendChild(this._creatorCard(browse.creator));
    } else {
      const searchRow = this._el('div', 'display:grid; grid-template-columns:1fr auto auto; gap:8px; margin-bottom:12px;');
      const input = this._idInput(browse.sort === 'players' ? 'Player name' : 'Level, creator or level ID');
      input.maxLength = 32;
      input.oninput = null;
      input.style.letterSpacing = '0';
      input.style.textTransform = 'none';
      input.style.textAlign = 'left';
      input.value = browse.q;
      input.setAttribute('aria-label', 'Search');
      const search = this.ui._actionButton('Search');
      search.onclick = () => show({ q: input.value.trim() });
      input.onkeydown = (event) => { if (event.key === 'Enter') show({ q: input.value.trim() }); };
      const active = FILTERS.filter(([key]) => browse[key]).length;
      const filters = this.ui._actionButton('');
      filters.textContent = active ? `Filters (${active})` : 'Filters';
      if (!this.filtersOpen && !active) filters.style.background = '#a7744a';
      filters.onclick = () => {
        this.filtersOpen = !this.filtersOpen;
        this.openBrowser();
      };
      searchRow.append(input, search, filters);
      body.appendChild(searchRow);
      if (this.filtersOpen) body.appendChild(this._filterRows(show));
    }

    // A profile lists the player's levels newest first, without the tabs.
    if (!browse.creator) {
      // MOD: no player search without Mano-Loader's "Community levels" switch.
      const sorts = localBrowse() ? SORTS.filter(([sort]) => sort !== 'players') : SORTS;
      const tabs = this._el('div', `display:grid; grid-template-columns:repeat(${sorts.length}, 1fr); gap:8px; margin-bottom:12px;`);
      for (const [sort, label] of sorts) {
        const tab = this._smallButton(label);
        tab.style.minHeight = '40px';
        if (browse.sort !== sort) tab.style.background = '#a7744a';
        // Pressing Random again draws other levels.
        tab.onclick = () => show({ sort });
        tabs.appendChild(tab);
      }
      body.appendChild(tabs);
    }

    if (browse.sort === 'top' && !browse.creator) {
      const periods = this._el('div', 'display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin:-4px 0 12px;');
      for (const [period, label] of [['day', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All time']]) {
        const button = this._smallButton(label);
        button.style.minHeight = '34px';
        button.style.fontSize = '14px';
        if (browse.period !== period) button.style.background = '#a7744a';
        button.onclick = () => show({ period });
        periods.appendChild(button);
      }
      body.appendChild(periods);
    }

    const list = this._el('div', 'display:flex; flex-direction:column; gap:8px; min-height:120px; margin-bottom:12px;');
    list.appendChild(this._notice(browse.sort === 'players' ? 'Loading…' : 'Loading levels…'));
    body.appendChild(list);
    const pager = this._el('div', 'display:grid; grid-template-columns:1fr auto 1fr; gap:8px; align-items:center; margin-bottom:14px;');
    body.appendChild(pager);
    body.appendChild(this._backButton('Back', () => {
      // A profile goes back to the list (or search) it was opened from.
      if (browse.creator?.back) {
        this.browse = { ...(browse.creator.from || this.browse), creator: null };
        browse.creator.back();
      } else if (browse.creator) {
        this.browse = { ...(browse.creator.from || this.browse), creator: null };
        this.openBrowser();
      } else this.close();
    }));

    const { sort, page } = browse;
    const period = browse.creator ? 'all' : browse.period;
    const stale = () => this.screen !== 'browse' || this.browse !== browse || !list.isConnected;
    if (sort === 'players' && !browse.creator) {
      await this._fillPlayerList(list, browse.q, undefined, stale);
      return;
    }
    let data;
    try {
      if (localBrowse()) {
        const q = (browse.q || '').toLowerCase();
        const local = readLocalLevels().filter((level) => !q
          || String(level.name || '').toLowerCase().includes(q) || String(level.id || '').toLowerCase().includes(q));
        if (sort === 'top') local.sort((a, b) => (b.likes || 0) - (a.likes || 0));
        else local.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const perPage = 10;
        data = { levels: local.slice(page * perPage, (page + 1) * perPage), hasMore: local.length > (page + 1) * perPage };
      } else {
        const query = this._browseQuery();
        if (browse.creator?.player || browse.creator?.pid) {
          // Their levels are found through one of them.
          const { level } = await this._creatorProfile(browse.creator);
          if (stale()) return;
          if (!level) {
            list.replaceChildren(this._notice('No published levels yet.'));
            return;
          }
          query.set('creator', level);
        }
        data = browse.records && !browse.creator
          ? await serverPost(`/levels/records?${query}`)
          : await serverRequest(`/levels?${query}`);
      }
    } catch (error) {
      if (stale()) return;
      list.replaceChildren(this._notice(`${error.message} You can still play levels from a code.`, true));
      return;
    }
    if (stale()) return;

    list.replaceChildren();
    if (!data.levels?.length) {
      const periodEmpty = sort === 'top' && period !== 'all' && !page;
      const filtered = browse.q || FILTERS.some(([key]) => browse[key]);
      list.appendChild(this._notice(sort !== 'random' && page ? 'No more levels.'
        : browse.records && !browse.q ? 'No records here yet. Be the fastest on a level to see it here.'
        : filtered ? 'No levels found. Try other words or fewer filters.'
        : periodEmpty ? 'No level got a like in this time yet. Try a longer time span.'
          : 'No levels published yet. Build one in the Level Builder!'));
    }
    for (const level of data.levels || []) {
      // A server without the filters sends everything.
      if (browse.creator && level.author !== browse.creator.name) continue;
      list.appendChild(this._levelRow(level));
    }
    if (sort === 'random') {
      const again = this._smallButton('Other levels');
      again.style.gridColumn = '1 / -1';
      again.onclick = () => show({ page: (page + 1) % RANDOM_PAGES });
      pager.append(again);
      return;
    }

    if (browse.creator && page === 0 && !data.hasMore) return; // one page: no pager
    const previous = this._smallButton('Previous', page === 0);
    previous.onclick = () => {
      this.browse = { ...this.browse, page: Math.max(0, page - 1) };
      this.openBrowser();
    };
    const next = this._smallButton('Next page', !data.hasMore);
    next.onclick = () => {
      this.browse = { ...this.browse, page: page + 1 };
      this.openBrowser();
    };
    pager.append(previous, this._el('div', 'font-size:16px; text-align:center;', `Page ${page + 1}`), next);
  }

  // The query of the list on screen. A profile ignores the search and filters.
  _browseQuery() {
    const { sort, period, page, q, creator, difficulty, length, uploaded, tags } = this.browse;
    const query = new URLSearchParams({ sort, page });
    if (creator) {
      query.set('creator', creator.id);
      return query;
    }
    if (sort === 'top') query.set('period', period);
    const [minTime, maxTime] = length.split('-').map(Number);
    for (const [key, value] of Object.entries({ q, difficulty, minTime, maxTime, uploaded, tags })) if (value) query.set(key, value);
    return query;
  }

  _filterRows(show) {
    const box = this._card();
    box.style.cssText += 'display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px 14px; margin-bottom:12px;';
    for (const [key, label, options] of FILTERS) {
      const row = this._el('label', 'display:grid; grid-template-columns:86px 1fr; align-items:center; gap:8px; font-size:15px;');
      row.appendChild(this._el('span', '', label));
      const select = this._el('select', 'min-width:0; min-height:36px; padding:4px 8px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font-family:\'Lonos\',system-ui,sans-serif; font-size:15px;');
      for (const [value, text] of options) {
        const option = this._el('option', '', text);
        option.value = value;
        select.appendChild(option);
      }
      select.value = this.browse[key];
      select.onchange = () => show({ [key]: select.value });
      row.appendChild(select);
      box.appendChild(row);
    }
    if (FILTERS.some(([key]) => this.browse[key])) {
      const clear = this._smallButton('Clear filters');
      clear.onclick = () => show({ ...NO_FILTERS });
      box.appendChild(clear);
    }
    return box;
  }

  // ---------------------------------------------------------------- creator profile

  // player: the name of someone on the level's board, instead of its creator.
  openCreator(levelId, name, player = '') {
    // Remembers the list behind it, for Back.
    const from = this.browse.creator ? this.browse.creator.from : this.browse;
    this.browse = { ...this.browse, sort: 'new', page: 0, creator: { id: levelId, name, player, from } };
    this.openBrowser();
  }

  // Multiplayer → My profile: what other players see of the player (picture,
  // title, favourite toast, story places, crumbs, skins), their own levels and
  // their Challenge Run highscores (kept in the save, so they follow the cloud save).
  openProfile(notice = '', isError = false) {
    this.screen = 'profile';
    const body = this._openPanel('My profile');
    const { name, avatar, credentials } = getIdentity();
    const local = { ...localProfile(this.game), name: name || this.game.username, avatar };
    const card = this._el('div');
    card.appendChild(this._profileCard(local, credentials ? 'Loading…' : 'Not logged in to Steam'));
    if (notice) body.appendChild(this._notice(notice, isError));
    // MOD: "Find players" needs the server (Mano-Loader's "Community levels" switch).
    const findPlayers = !localBrowse();
    const actions = this._el('div', `display:grid; grid-template-columns:repeat(${findPlayers ? 3 : 2}, 1fr); gap:8px; margin-bottom:12px;`);
    const edit = this.ui._actionButton('Edit profile');
    edit.onclick = () => this.openProfileEditor();
    const find = this.ui._actionButton('Find players');
    find.onclick = () => this.openPlayerSearch();
    const run = this.ui._actionButton('Challenge Run');
    run.onclick = () => this.openChallenge();
    actions.append(...(findPlayers ? [edit, find, run] : [edit, run]));
    const best = this._el('div');
    best.appendChild(this.challenge.bestCard());
    const list = this._el('div', 'display:flex; flex-direction:column; gap:8px; margin-bottom:12px;');
    const records = this._el('div');
    body.append(card, actions, best, records, list, this._backButton('Back', () => this.close()));
    if (!credentials) return;
    this.levelBack = () => this.openProfile();
    const shown = () => this.screen === 'profile' && card.isConnected;
    // MOD: the profile is never sent (POST /profile/set stays blocked offline).
    if (LOCAL_ONLY) card.replaceChildren(this._profileCard(local));
    else pushProfile(this.game).then((profile) => {
      if (shown()) card.replaceChildren(this._profileCard({ ...profile, avatar: profile.avatar || avatar }));
    }).catch((error) => {
      if (shown()) card.replaceChildren(this._profileCard(local, error.message));
    });
    // Highscores made on another device.
    this.challenge._send('state').then(() => best.replaceChildren(this.challenge.bestCard())).catch(() => {});
    serverPost('/levels/records?sort=plays').then(({ levels = [], hasMore }) => {
      records.replaceChildren(this._recordList(levels));
      if (!hasMore) return;
      const all = this._smallButton('Show all');
      all.style.cssText += ' display:block; margin:0 auto 12px;';
      all.onclick = () => {
        this.browse = { ...this.browse, ...NO_FILTERS, sort: 'plays', page: 0, q: '', creator: null, records: 'mine' };
        this.openBrowser();
      };
      records.appendChild(all);
    }).catch(() => {}); // the rest of the profile still shows the error
    this._refreshPublished().then(() => {
      const levels = [...(this.published?.levels.values() || [])];
      list.replaceChildren(this._el('div', 'font-size:20px; text-align:center;', 'Published levels'));
      if (this.publishedError) list.appendChild(this._notice(this.publishedError, true));
      else if (!levels.length) list.appendChild(this._notice('No published levels yet.'));
      for (const level of levels) list.appendChild(this._levelRow({ ...level, author: name }));
      this.ui._fitPanelToWindow?.(this.panel);
    });
  }

  // My profile → Edit profile: picture, favourite toast and title (bought
  // here with crumbs, or earned: profile-titles.js). Every choice is saved at once; the
  // profile is sent to the server when My profile opens again.
  openProfileEditor(notice = '', isError = false) {
    const scroll = this.screen === 'profileEdit' ? this.panelBody.scrollTop : 0;
    this.screen = 'profileEdit';
    const body = this._openPanel('Edit profile');
    const again = (text = '', error = false) => this.openProfileEditor(text, error);
    const profile = localProfile(this.game);
    const skins = ownedSkins(this.game);
    const { avatar } = getIdentity();
    body.appendChild(this._notice(`You have ${this.game.crumbs} crumbs.`));
    if (notice) body.appendChild(this._notice(notice, isError));

    const heading = (text) => this._el('div', 'font-size:22px; text-align:center; margin:6px 0 8px;', text);
    const tileGrid = () => this._el('div', 'display:grid; grid-template-columns:repeat(auto-fill, minmax(78px, 1fr)); gap:8px; margin-bottom:14px;');
    const tile = (content, label, selected, onPick) => {
      const button = this._el('button', `display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-height:78px; padding:6px 4px;
        border-radius:12px; cursor:pointer; font-family:'Lonos',system-ui,sans-serif; font-size:12px; color:#332014;
        background:${selected ? '#ffe2a6' : 'rgba(255,248,232,0.9)'}; border:3px solid ${selected ? '#d9801f' : 'rgba(200,132,60,0.45)'};`);
      button.type = 'button';
      button.title = label;
      button.append(content, this._el('span', 'max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', label));
      button.onclick = onPick;
      return button;
    };

    body.appendChild(heading('Profile picture'));
    const pictures = tileGrid();
    // The account's picture (Steam's first), or the favourite toast for
    // players who'd rather not show theirs. Without one it is the toast.
    if (avatar) {
      pictures.appendChild(tile(this.ui.playerAvatar(avatar, 44), 'Account picture', profile.picture !== 'toast', () => {
        setProfileChoice({ picture: 'avatar' });
        again();
      }));
    }
    const favourite = this._skinItem(profile.toast) || this._skinItem('classicToast');
    pictures.appendChild(tile(this.ui._toastPreview(favourite, 64), 'Favourite toast', !avatar || profile.picture === 'toast', () => {
      setProfileChoice({ picture: 'toast' });
      again();
    }));
    body.appendChild(pictures);

    body.appendChild(heading('Favourite toast'));
    const toasts = tileGrid();
    for (const item of skins) {
      toasts.appendChild(tile(this.ui._toastPreview(item, 64), item.name, profile.toast === item.id, () => {
        setProfileChoice({ toast: item.id });
        again();
      }));
    }
    body.appendChild(toasts);

    body.appendChild(heading('Title'));
    const titles = this._el('div', 'display:flex; flex-direction:column; gap:6px; margin-bottom:14px;');
    const owned = ownedTitles();
    const titleRow = (label, price, button) => {
      const row = this._card();
      row.style.cssText += 'display:grid; grid-template-columns:1fr auto auto; gap:10px; align-items:center; padding:6px 12px;';
      row.append(label, this._el('div', 'font-size:14px; color:#80532f; white-space:nowrap;', price), button);
      return row;
    };
    const none = this._smallButton(profile.title ? 'Select' : 'Selected', !profile.title);
    none.onclick = () => {
      setProfileChoice({ title: '' });
      again();
    };
    titles.appendChild(titleRow(this._el('div', 'font-size:18px; color:#80532f;', 'No title'), '', none));
    const selectButton = (title) => {
      const selected = profile.title === title.id;
      const button = this._smallButton(selected ? 'Selected' : 'Select', selected);
      button.onclick = () => {
        setProfileChoice({ title: title.id });
        again();
      };
      return button;
    };
    // Sold ones, plus retired ones the player bought back when they were sold.
    for (const title of TITLES.filter((entry) => isForSale(entry) || (entry.retired && owned.has(entry.id)))) {
      const has = owned.has(title.id);
      const price = has ? 'Owned' : `${title.price.toLocaleString('en-US')} crumbs`;
      let button;
      if (has) {
        button = selectButton(title);
      } else {
        const affordable = this.game.crumbs >= title.price;
        button = this._smallButton('Buy', !affordable);
        if (affordable) {
          this._confirming(button, 'Really buy?', async () => {
            button.disabled = true;
            const problem = LOCAL_ONLY ? buyTitleLocally(this.game, title.id) : await buyTitle(this.game, title.id);
            again(problem || `Title unlocked: ${title.name}!`, Boolean(problem));
          });
        }
      }
      titles.appendChild(titleRow(this._titleLabel(title.id, 18), price, button));
    }
    body.appendChild(titles);

    // Earned titles: the worker grants them from its own numbers (likes and
    // plays on the player's levels, published levels, records, 1st places),
    // last reported when My profile opened.
    body.appendChild(heading('Earned titles'));
    const earnedList = this._el('div', 'display:flex; flex-direction:column; gap:6px; margin-bottom:14px;');
    const { ids: earned, stats } = earnedTitleInfo();
    for (const title of TITLES.filter((entry) => entry.earn)) {
      const label = this._el('div', 'min-width:0;');
      label.append(this._titleLabel(title.id, 18), this._el('div', 'font-size:13px; color:#80532f;', titleRequirement(title)));
      if (earned.has(title.id)) {
        earnedList.appendChild(titleRow(label, 'Earned', selectButton(title)));
        continue;
      }
      const have = Math.min(Number(stats?.[title.earn.stat]) || 0, title.earn.at);
      const progress = stats ? `${have.toLocaleString('en-US')} / ${title.earn.at.toLocaleString('en-US')}` : '';
      earnedList.appendChild(titleRow(label, progress, this._smallButton('Locked', true)));
    }
    body.appendChild(earnedList);
    body.appendChild(this._backButton('Done', () => this.openProfile()));
    this.panelBody.scrollTop = scroll;
  }

  // Multiplayer → My profile → Find players: names starting with what was typed.
  async openPlayerSearch(q = this.playerQuery || '') {
    this.screen = 'players';
    this.playerQuery = q;
    const body = this._openPanel('Find players');
    const searchRow = this._el('div', 'display:grid; grid-template-columns:1fr auto; gap:8px; margin-bottom:12px;');
    const input = this._idInput('Player name');
    input.maxLength = 32;
    input.oninput = null;
    input.style.letterSpacing = '0';
    input.style.textTransform = 'none';
    input.style.textAlign = 'left';
    input.value = q;
    input.setAttribute('aria-label', 'Player name');
    const search = this.ui._actionButton('Search');
    search.onclick = () => this.openPlayerSearch(input.value.trim());
    input.onkeydown = (event) => { if (event.key === 'Enter') this.openPlayerSearch(input.value.trim()); };
    searchRow.append(input, search);
    const list = this._el('div', 'display:flex; flex-direction:column; gap:8px; min-height:80px; margin-bottom:12px;');
    body.append(searchRow, list, this._backButton('Back', () => this.openProfile()));
    if (!q) setTimeout(() => input.focus(), 0);
    await this._fillPlayerList(list, q, () => this.openPlayerSearch(q), () => this.screen !== 'players' || !list.isConnected);
  }

  // Fills list with the players whose name starts with q (GET /players).
  // back: what a profile's Back returns to (default: the list it came from).
  async _fillPlayerList(list, q, back, stale) {
    if (q.length < 2) {
      list.replaceChildren(this._notice('Type at least 2 letters of a name.'));
      return;
    }
    list.replaceChildren(this._notice('Loading…'));
    let players;
    try {
      ({ players = [] } = await serverRequest(`/players?${new URLSearchParams({ q })}`));
    } catch (error) {
      if (!stale()) list.replaceChildren(this._notice(error.message, true));
      return;
    }
    if (stale()) return;
    list.replaceChildren();
    if (!players.length) list.appendChild(this._notice('No players found.'));
    for (const player of players) list.appendChild(this._playerRow(player, back));
  }

  // One found player: picture, name and title; opens their profile.
  _playerRow(player, back) {
    const row = this._card();
    row.style.cssText += 'display:grid; grid-template-columns:auto 1fr auto; gap:12px; align-items:center; cursor:pointer;';
    const text = this._el('div', 'min-width:0;');
    const name = this._el('div', 'font-size:19px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', player.name);
    name.setAttribute('translate', 'no');
    text.appendChild(name);
    if (player.title) text.appendChild(this._titleLabel(player.title, 15));
    row.append(this._profilePicture(player, 44), text, this._smallButton('Open'));
    row.onclick = () => this.openPlayer(player, back);
    return row;
  }

  // A player found by search: { id (public), name }. back: what Back returns to.
  openPlayer(player, back) {
    this.browse = { ...this.browse, sort: 'new', page: 0, creator: { pid: player.id, name: player.name, from: this.browse, back } };
    this.openBrowser();
  }

  // The levels a player holds the record on.
  _recordList(levels) {
    const list = this._el('div', 'display:flex; flex-direction:column; gap:8px; margin-bottom:12px;');
    list.appendChild(this._el('div', 'font-size:20px; text-align:center;', 'Records held'));
    if (!levels.length) list.appendChild(this._notice('No records yet.'));
    for (const level of levels) list.appendChild(this._levelRow(level));
    return list;
  }

  // The worker's profile (fullProfile there), loaded once per opened profile:
  // by public id (player search), by one of their levels, or by a name on a
  // level's board.
  _creatorProfile(creator) {
    const path = creator.pid
      ? `/player?${new URLSearchParams({ id: creator.pid })}`
      : `/creator?${new URLSearchParams({ level: creator.id, ...(creator.player ? { player: creator.player } : {}) })}`;
    creator.loading ||= serverRequest(path).then((profile) => {
      creator.profile = profile;
      return profile;
    });
    return creator.loading;
  }

  _creatorCard(creator) {
    const box = this._el('div');
    box.append(this._profileCard({ name: creator.name }, 'Loading…'), this.challenge.bestCard({}));
    this._creatorProfile(creator).then((profile) => {
      box.replaceChildren(this._profileCard(profile, '', giftsOpen() && profile.id ? this._giftButton(profile) : null));
      box.appendChild(this.challenge.bestCard(profile.challenge));
      if (profile.records?.length) box.appendChild(this._recordList(profile.records));
      box.appendChild(this._el('div', 'font-size:20px; text-align:center; margin-bottom:8px;', 'Published levels'));
    }).catch((error) => {
      box.replaceChildren(this._profileCard({ name: creator.name }, error.message));
    });
    return box;
  }

  // Winter Event: send this player a gift (gift-client.js), from the
  // pixel-art gift (the Gift Trail's sprite) right after their name. The
  // first press asks to confirm in note (under the name), a second one within
  // 3.5 s sends. → { button, note } for _profileCard.
  _giftButton(profile) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = 'Send a gift';
    button.setAttribute('aria-label', 'Send a gift');
    button.style.cssText = 'flex:0 0 auto; padding:2px; border:none; background:none; cursor:pointer; line-height:0; transition:transform 0.1s;';
    const art = document.createElement('img');
    art.src = 'assets/trailskin/gifttrail.png';
    art.alt = '';
    art.draggable = false;
    art.style.cssText = 'width:32px; height:32px; image-rendering:pixelated; pointer-events:none;';
    button.appendChild(art);
    button.onpointerenter = () => { if (!button.disabled) button.style.transform = 'scale(1.15)'; };
    button.onpointerleave = () => { button.style.transform = ''; };
    const note = this._el('div', 'font-size:14px; margin-top:2px;');
    note.style.display = 'none';
    const say = (text, color = '#4d6b86') => {
      note.textContent = text;
      note.style.color = color;
      note.style.display = text ? '' : 'none';
    };
    let timer = null;
    button.onclick = async (event) => {
      event.stopPropagation();
      if (button.disabled) return;
      if (!timer) {
        say(`Send for ${GIFT_PRICE.toLocaleString('en-US')} crumbs?`, '#2f6e3a');
        timer = setTimeout(() => { timer = null; say(''); }, 3500);
        return;
      }
      clearTimeout(timer);
      timer = null;
      button.disabled = true;
      button.style.opacity = '0.5';
      say('…');
      try {
        say(await sendGift({ to: profile.id, name: profile.name }), '#2f6e3a');
      } catch (error) {
        say(error.message, '#b23b2a');
      }
      button.disabled = false;
      button.style.opacity = '';
    };
    return { button, note };
  }

  // A profile's card: picture, name, title, favourite toast, then tiles with
  // the story places, crumbs and skins, and their levels' totals. note: a line
  // shown instead of what isn't loaded yet.
  // gift: { button, note } from _giftButton, shown after the name.
  _profileCard(profile, note = '', gift = null) {
    const card = this._card();
    card.style.cssText += 'margin-bottom:12px;';
    const top = this._el('div', 'display:grid; grid-template-columns:auto 1fr auto; gap:14px; align-items:center;');
    const text = this._el('div', 'min-width:0;');
    const name = this._el('div', 'font-size:26px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', profile.name || '');
    name.setAttribute('translate', 'no');
    if (gift) {
      const line = this._el('div', 'display:flex; align-items:center; gap:8px; min-width:0;');
      name.style.minWidth = '0'; // a long name is cut, the gift stays
      line.append(name, gift.button);
      text.appendChild(line);
    } else {
      text.appendChild(name);
    }
    if (profile.title) text.appendChild(this._titleLabel(profile.title, 18));
    if (gift) text.appendChild(gift.note);
    if (profile.levels > 0) {
      text.appendChild(this._el('div', 'font-size:15px; color:#80532f; margin-top:2px;',
        [countText(profile.levels, 'level'), countText(profile.likes, 'like'), countText(profile.plays, 'play'), countText(profile.clears, 'clear')].join(' · ')));
    }
    if (note) text.appendChild(this._el('div', 'font-size:15px; color:#80532f; margin-top:2px;', note));
    top.append(this._profilePicture(profile, 76), text);
    const toast = this._skinItem(profile.toast);
    if (toast) {
      const favourite = this._el('div', 'display:flex; flex-direction:column; align-items:center; gap:2px; font-size:12px; color:#80532f; text-align:center;');
      favourite.append(this._el('span', '', 'Favourite toast'), this.ui._toastPreview(toast, 104), this._el('span', 'font-size:14px; color:#332014;', toast.name));
      top.appendChild(favourite);
    }
    card.appendChild(top);

    const places = profile.places || {};
    const tileRow = (tiles) => {
      const row = this._el('div', `display:grid; grid-template-columns:repeat(${tiles.length}, 1fr); gap:6px;`);
      for (const [label, value, color] of tiles) {
        const tile = this._el('div', `display:flex; flex-direction:column; align-items:center; padding:5px 2px; border-radius:10px; background:#fff3dc; border:2px solid ${color};`);
        const number = this._el('div', `font-size:20px; color:${color};`, value != null && Number.isFinite(Number(value)) ? Number(value).toLocaleString('en-US') : '–');
        number.setAttribute('translate', 'no');
        tile.append(number, this._el('div', 'font-size:12px; color:#80532f;', label));
        row.appendChild(tile);
      }
      return row;
    };
    const caption = (text) => this._el('div', 'font-size:12px; color:#a07850; text-align:center; margin:3px 0 0;', text);
    const stats = this._el('div', 'display:grid; grid-template-columns:3fr 2fr; gap:10px; margin-top:10px; align-items:start;');
    const placesBox = this._el('div');
    placesBox.append(tileRow([
      ['1st', places.first, '#d99a00'],
      ['Top 3', places.top3, '#8c96a3'],
      ['Top 10', places.top10, '#b86f30'],
    ]), caption('Places on all leaderboards'));
    stats.appendChild(placesBox);
    // Crumbs and skins are only known once the player's game sent them (or
    // their wallet is on the server); until then the places use the whole row.
    if (profile.crumbs != null || profile.skins != null) {
      const collection = this._el('div');
      collection.append(tileRow([['Crumbs', profile.crumbs, '#80532f'], ['Skins', profile.skins, '#8e3fd6']]), caption('Collection'));
      stats.appendChild(collection);
    } else stats.style.gridTemplateColumns = '1fr';
    card.appendChild(stats);
    return card;
  }

  _skinItem(id) {
    return id ? (this.ui.shopCatalog || []).find((item) => item.id === id && item.imageKey) || null : null;
  }

  // The profile picture: the account's platform picture (Steam's first), or
  // the favourite toast when the player chose it or has no picture.
  _profilePicture(profile, size) {
    const box = this._el('div', `box-sizing:border-box; width:${size}px; height:${size}px; flex:none; border-radius:12px; overflow:hidden;
      display:flex; align-items:center; justify-content:center; background:#f3dcb2; border:2px solid #c8843c;`);
    const skin = profile.picture === 'toast' || !profile.avatar ? this._skinItem(profile.toast) : null;
    if (profile.picture !== 'toast' && profile.avatar) box.appendChild(this.ui.playerAvatar(profile.avatar, size - 4));
    else box.appendChild(this.ui._toastPreview(skin || this._skinItem('classicToast'), Math.round(size * 0.86)));
    return box;
  }

  // A title in its rarity colour; Toast King in gold with a glow.
  _titleLabel(id, size) {
    const title = titleById(id);
    const label = this._el('div', `font-size:${size}px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;`, title?.name || '');
    styleTitle(label, title);
    return label;
  }

  // "by <creator> <title> · <rest>" under a level: the creator's title in its
  // colour right after the name. Three pieces, so i18n.js still translates
  // "by <name>" and the rest on their own.
  _byLine(level, rest, css) {
    const line = this._el('div', css);
    const by = this._el('span', '', `by ${level.author}`);
    const tag = titleTag(level.authorTitle, '1em');
    line.append(by);
    if (tag) line.append(' ', tag);
    line.append(this._el('span', '', ` · ${rest}`));
    return line;
  }

  _levelRow(level) {
    const row = this._card();
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1fr auto';
    row.style.alignItems = 'center';
    row.style.gap = '10px';
    row.style.cursor = 'pointer';
    const text = this._el('div', 'min-width:0;');
    const name = this._el('div', 'font-size:19px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', level.name);
    name.setAttribute('translate', 'no');
    text.appendChild(name);
    const cleared = this.cleared.has(level.id) ? ' · Cleared' : '';
    text.appendChild(this._byLine(level, `${countText(level.likes, 'like')}${level.recentLikes ? ` (+${level.recentLikes})` : ''} · ${countText(level.plays, 'play')}${cleared}`, 'font-size:14px; color:#80532f;'));
    const time = level.creatorTime > 0 ? ` · Creator time: ${formatTime(level.creatorTime)}` : '';
    text.appendChild(this._el('div', 'font-size:14px; color:#80532f;', `${difficultyText(level)}${time}`));
    if (level.tags) text.appendChild(this._el('div', 'font-size:14px; color:#b0392c;', tagText(level.tags)));
    const open = this._smallButton('Open');
    row.append(text, open);
    row.onclick = () => this._showLevel({ id: level.id });
    return row;
  }

  // ---------------------------------------------------------------- level screen

  // level: { id }, or the details already loaded (after a like).
  async _showLevel(level, notice = '', isError = false) {
    this.screen = 'level';
    const body = this._openPanel('Community Level');
    let details = level;
    if (!level.code) {
      body.appendChild(this._notice('Loading…'));
      try {
        if (localBrowse()) {
          details = findLocalLevel(level.id);
          if (!details) throw new Error(`No local level with the ID ${level.id}.`);
        } else {
          details = await serverPost('/levels/get', { id: level.id });
        }
      } catch (error) {
        if (this.screen === 'level') this.openBrowser(error.message, true);
        return;
      }
      if (this.screen !== 'level') return;
      body.replaceChildren();
    }
    let decoded;
    try {
      decoded = await decodeLevelCode(details.code);
    } catch (error) {
      this.openBrowser(error.message, true);
      return;
    }

    const name = this._el('div', 'font-size:28px; text-align:center;', decoded.packed.n);
    name.setAttribute('translate', 'no');
    body.appendChild(name);
    const meta = this._byLine(details, `${countText(details.likes, 'like')} · ${countText(details.plays, 'play')} · ID ${details.id}`,
      'font-size:16px; text-align:center; color:#80532f; margin:4px 0 4px;');
    body.appendChild(meta);
    const tags = tagText(packedTags(decoded.packed));
    if (tags) body.appendChild(this._el('div', 'font-size:16px; text-align:center; color:#b0392c; margin:0 0 4px;', tags));
    const timeText = details.creatorTime > 0 ? `Creator time: ${formatTime(details.creatorTime)} · ` : '';
    body.appendChild(this._el('div', 'font-size:16px; text-align:center; color:#80532f; margin:0 0 16px;',
      `${timeText}${difficultyText(details)}`));
    if (notice) body.appendChild(this._notice(notice, isError));
    const openRewards = details.mine || LOCAL_ONLY ? [] : this._openRewards(details);
    if (openRewards.length) body.appendChild(this._notice(openRewards.join(' · ')));

    const play = this.ui._actionButton('Play');
    play.style.cssText += ' display:block; width:100%; margin-bottom:10px; font-size:20px;';
    play.onclick = () => this._play(details, decoded.packed);
    body.appendChild(play);

    const buttons = this._el('div', 'display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:16px;');
    if (!details.mine && !LOCAL_ONLY) {
      const canLike = this.cleared.has(details.id);
      const like = this._smallButton(details.liked ? 'Liked' : 'Like', !canLike);
      like.title = canLike ? '' : 'Clear the level to like it.';
      like.onclick = async () => {
        like.disabled = true;
        try {
          const result = await serverPost('/levels/like', { id: details.id, liked: !details.liked });
          this._showLevel({ ...details, liked: result.liked, likes: result.likes });
        } catch (error) {
          this._showLevel(details, error.message, true);
        }
      };
      buttons.appendChild(like);
    }
    const copy = this._smallButton('Copy ID');
    copy.onclick = () => this._copy(details.id, copy);
    buttons.appendChild(copy);
    // MOD: creator profiles come from the server.
    if (!localBrowse()) {
      const creator = this._smallButton('Creator profile');
      creator.onclick = () => this.openCreator(details.id, details.author);
      buttons.appendChild(creator);
    }
    if (!details.mine && !LOCAL_ONLY) {
      const report = this._smallButton('Report');
      report.style.background = '#8e3b26';
      this._confirming(report, 'Report as offensive?', async () => {
        try {
          await serverPost('/levels/report', { id: details.id });
          this._showLevel(details, 'Thanks, the level was reported.');
        } catch (error) {
          this._showLevel(details, error.message, true);
        }
      });
      buttons.appendChild(report);
    }
    body.appendChild(buttons);
    if (!details.mine && !LOCAL_ONLY && !this.cleared.has(details.id)) {
      body.appendChild(this._notice('Reach the toaster once to like this level.'));
    }
    const board = this._el('div', 'margin-bottom:14px;');
    body.appendChild(board);
    body.appendChild(this._backButton('Back', () => (this.levelBack ? this.levelBack() : this.openBrowser())));
    this._fillTopTimes(board, details.id);
  }

  // Unclaimed crumb rewards on this level at its current difficulty.
  _openRewards(details) {
    const difficulty = levelDifficulty(details.attempts, details.clears);
    const open = [];
    if (!isClaimed(`cclear:${details.id}`)) {
      open.push(`First clear +${scaledReward(COMMUNITY_REWARDS.firstClear, difficulty)} crumbs`);
    }
    if (details.creatorTime > 0 && !isClaimed(`ccreator:${details.id}`)) {
      open.push(`Beat the creator time +${scaledReward(COMMUNITY_REWARDS.beatTarget, difficulty)} crumbs`);
    }
    return open;
  }

  // Called with the server's answer to a clear: its clear rate sets the
  // difficulty the rewards are scaled by. Each pays once per level; rank tiers
  // are counted by claimRankReward. → [{ amount, message }]
  _claimClearRewards(details, time, result) {
    const difficulty = levelDifficulty(result?.attempts, result?.clears);
    const creatorTime = Number(result?.creatorTime) || details.creatorTime;
    const rewards = [];
    if (claimOnce(`cclear:${details.id}`)) {
      const amount = scaledReward(COMMUNITY_REWARDS.firstClear, difficulty);
      rewards.push({ amount, message: `First clear +${amount} crumbs` });
    }
    if (creatorTime > 0 && time <= creatorTime && claimOnce(`ccreator:${details.id}`)) {
      const amount = scaledReward(COMMUNITY_REWARDS.beatTarget, difficulty);
      rewards.push({ amount, message: `Beat the creator time +${amount} crumbs` });
    }
    rewards.push(claimRankReward(`c${details.id}`, result?.rank, result?.players,
      COMMUNITY_RANK_SCALE * difficulty.rewardScale));
    return rewards.filter((reward) => reward.amount > 0);
  }

  async _fillTopTimes(board, id) {
    if (localBrowse()) return;
    let entries;
    try {
      entries = await this.game.onlineLeaderboard.getCommunityLeaderboard(id);
    } catch {
      return;
    }
    if (this.screen !== 'level' || !board.isConnected) return;
    board.appendChild(this._el('div', 'font-size:18px; text-align:center; margin-bottom:6px;', 'Top times'));
    if (!entries.length) {
      board.appendChild(this._notice('No times yet. Be the first!'));
      return;
    }
    const me = getIdentity().name;
    const card = this._card();
    card.style.padding = '6px 10px';
    entries.slice(0, 5).forEach((entry, index) => {
      const row = this._el('div', `display:grid; grid-template-columns:34px 28px 1fr auto; gap:8px; align-items:center; padding:4px 0; font-size:16px;${entry.username === me ? ' font-weight:bold; color:#b56a1d;' : ''}`);
      const name = this._el('span', 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;', entry.username);
      name.setAttribute('translate', 'no');
      row.style.cursor = 'pointer';
      row.title = 'Open profile';
      row.onclick = () => this.openCreator(id, entry.username, entry.username);
      row.append(this._el('span', '', `${index + 1}.`), this.ui.playerAvatar(entry.avatar, 28), withTitle(name, entry.title), this._el('span', '', formatTime(entry.time)));
      card.appendChild(row);
    });
    board.appendChild(card);
  }

  // override: a challenge run's label and hooks (challenge-run.js).
  _play(details, packed, override = {}) {
    this.overlay.style.display = 'none';
    const level = toCommunityLevel(unpackLevel(packed));
    // The result screen's target and toast quality are measured against the creator.
    if (details.creatorTime > 0) level.targetTime = details.creatorTime;
    const online = this.game.onlineLeaderboard;
    let submission = null;
    // The result screen's Like button; kept across retries of this play.
    const like = {
      liked: Boolean(details.liked),
      toggle: async () => {
        const result = await serverPost('/levels/like', { id: details.id, liked: !like.liked });
        return Boolean(result.liked);
      },
    };
    // The board pops up with the Like button after the first clear of this
    // play; retries after that just show the result.
    let boardShown = false;
    // Counts this player toward the clear rate (once per level, server-side).
    if (!LOCAL_ONLY) serverPost('/levels/start', { id: details.id }).catch(() => {});
    this.game._playCustomLevel(level, {
      label: `${localBrowse() ? 'Local' : 'Community'} · ${packed.n}`,
      // MOD: with Mano-Loader's "Community levels" switch the level keeps its
      // board, so other players' ghosts can be loaded (read only: nothing is
      // sent, see onWin).
      ...(localBrowse() ? {} : { board: `c${details.id}` }),
      onWin: (time, addLateReward, ghostFrames, addNote) => {
        this._markCleared(details.id);
        const note = override.onCleared?.(time, ghostFrames, addNote);
        if (LOCAL_ONLY) return note ? `Level cleared! · ${note}` : 'Level cleared!';
        if (!details.mine) {
          this.game._unlockAchievement('COMMUNITY_CLEAR');
          // Community levels are where a one-flip clear is realistic. Not on
          // your own levels, which could be built just for it.
          if (this.game._isOneFlipClear()) this.game._unlockAchievement('ONE_FLIP_CLEAR');
        }
        // Rewards depend on the clear rate, so they are added when the server
        // answers (and stay unclaimed if it can't be reached).
        submission = online.submitCommunity({ id: details.id, time, ghostFrames });
        // A top time whose run failed its check (ghost-code.js) isn't saved.
        submission.catch((error) => { if (error?.status === 422) addNote?.(error.message); });
        submission.then((result) => {
          // A #1 time here can unlock the community cursor (podium-cursors.js).
          void refreshPodium();
          if (details.mine) return;
          for (const { amount, message } of this._claimClearRewards(details, time, result)) {
            addLateReward(amount, message);
          }
        }).catch(() => {});
        if (!details.mine) this.ui.setWinLike(like);
        // Winter Event: a gift for the level's creator.
        if (!details.mine) this.ui.setWinGift({ level: details.id, name: details.author });
        return note ? `Level cleared! · ${note}` : 'Level cleared!';
      },
      showBoardAfterWin: () => {
        if (boardShown || details.mine) return false;
        boardShown = true;
        return true;
      },
      getLeaderboard: async () => {
        if (localBrowse()) return [];
        await submission?.catch(() => {});
        return online.getCommunityLeaderboard(details.id);
      },
      onExit: () => this._showLevel({ id: details.id }),
      ...override,
    });
  }

  // MOD (Developer Tools): the Multiplayer menu (race-mode.js _showHome, not part
  // of this mod) gets a "Dev Level Builder" button right below "Level Builder",
  // built like the game's own buttons, that opens the developer level editor.
  // _showHome builds the menu anew each time (open, Cancel, an error), so the
  // button is added after every call.
  _hookMultiplayerMenu() {
    const race = this.game.race;
    // MOD: only with Mano-Loader and the game offline (mano-loader-check.js).
    if (!race || race._modDevBuilderHooked || !DEV_TOOLS_ALLOWED) return;
    const name = typeof race._showHome === 'function' ? '_showHome' : 'open';
    if (typeof race[name] !== 'function') return;
    const original = race[name].bind(race);
    race[name] = (...args) => {
      const result = original(...args);
      try { this._addDevBuilderButton(); } catch (error) { console.warn('Dev Level Builder button:', error); }
      return result;
    };
    race._modDevBuilderHooked = true;
  }

  _addDevBuilderButton() {
    const race = this.game.race;
    const labels = new Set(['Level Builder', t('Level Builder')]);
    // The text node with the label (the button may hold an icon too).
    const labelIn = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (labels.has(node.data.trim())) return node;
      }
      return null;
    };
    const root = race?.panelBody || race?.overlay || document;
    const builder = [...root.querySelectorAll('button, [role="button"]')]
      .find((button) => !button.dataset.modDevBuilder && labelIn(button));
    if (!builder || builder.nextElementSibling?.dataset?.modDevBuilder) return;
    document.querySelectorAll('[data-mod-dev-builder]').forEach((old) => old.remove());
    let button;
    if (typeof this.ui._actionButton === 'function' && builder.textContent.trim() === labelIn(builder).data.trim()) {
      button = this.ui._actionButton('Dev Level Builder');
      button.style.cssText = builder.style.cssText;
    } else {
      button = builder.cloneNode(true);
      button.removeAttribute('id');
      labelIn(button).data = 'Dev Level Builder';
    }
    button.dataset.modDevBuilder = '1';
    button.disabled = false;
    button.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (race) race.phase = 'idle';
      this.openDevLevelBuilder();
    };
    builder.after(button);
    this._widenCommunityButton(builder, button);
  }

  // The Community Levels button as wide as Level Builder and Dev Level Builder
  // together: in a grid it takes a whole row, otherwise it gets their width.
  _widenCommunityButton(builder, devButton) {
    const labels = new Set(['Community Levels', t('Community Levels')]);
    const community = [...builder.parentElement.children].find((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (labels.has(node.data.trim())) return true;
      }
      return false;
    });
    if (!community) return;
    const parent = getComputedStyle(builder.parentElement);
    if (parent.display.includes('grid')) {
      community.style.gridColumn = '1 / -1';
      return;
    }
    const fit = () => {
      const a = builder.getBoundingClientRect();
      const b = devButton.getBoundingClientRect();
      if (!a.width || !b.width) return;
      const sameRow = Math.abs(a.top - b.top) < 2;
      const width = sameRow ? Math.max(a.right, b.right) - Math.min(a.left, b.left) : Math.max(a.width, b.width);
      community.style.boxSizing = 'border-box';
      community.style.flex = '0 0 auto';
      community.style.width = `${Math.round(width)}px`;
      community.style.maxWidth = 'none';
    };
    fit();
    requestAnimationFrame(fit);
    if (!this._communityResizeHooked) {
      this._communityResizeHooked = true;
      window.addEventListener('resize', () => {
        const dev = document.querySelector('[data-mod-dev-builder]');
        const lb = dev?.previousElementSibling;
        if (dev && lb && dev.isConnected) this._widenCommunityButton(lb, dev);
      });
    }
  }

  // MOD (Developer Tools): the game's developer level editor (level-editor.js).
  // game.js _showLevelEditor opens it only in a dev build (IS_DEV); these are
  // the same steps without that check. Closing it goes back to the main menu
  // (game.js _closeLevelEditor), a playtest returns to the editor.
  openDevLevelBuilder() {
    const game = this.game;
    if (!game.levelEditor || !game.canvas) return false;
    this.screen = null;
    this.overlay.style.display = 'none';
    game.settingsOpen = false;
    game.levelSelectOpen = false;
    game.leaderboardOpen = false;
    game.gameUI.setSettingsOpen?.(false);
    game.gameUI.hideLevelSelect?.();
    game.gameUI.hideLeaderboard?.();
    game.gameUI.hideWin?.();
    game._hideShop?.();
    game.gameUI._hideScreensExcept?.(null); // the Multiplayer menu too
    game.audioManager?.stopLevelMusic?.();
    game.state = 'EDITOR';
    game.canvas.style.display = 'none';
    this._hookEditorSave();
    game.levelEditor.open(game.levelIndex >= 0 ? game.levelIndex : 0);
    return true;
  }

  // "Save" in the Dev Level Builder calls game._applyEditorLevel (the level is
  // used in this session). Afterwards the player picks the mod the level is
  // saved into, so it stays after a restart (like "Replace story level").
  // "Save" in the Dev Level Builder: the player picks the mod the level is
  // saved into. Only then (with that mod on) does the level replace the story
  // level in the game; without a mod it stays in the editor only. Playtest
  // never changes a story level and asks for no mod.
  _hookEditorSave() {
    const game = this.game;
    const editor = game.levelEditor;
    if (game._modLevelSaveHooked || typeof game._applyEditorLevel !== 'function' || !editor) return;
    const apply = game._applyEditorLevel.bind(game);
    // The editor writes saved levels into its own list: give it a copy, so
    // nothing reaches the game's LEVELS by that way.
    if (Array.isArray(editor.levels)) editor.levels = [...editor.levels];
    let playtesting = false;
    if (typeof editor._save === 'function') {
      const save = editor._save.bind(editor);
      editor._save = (...args) => {
        const result = save(...args);
        moveEditorDraftsAside(); // never laid over a story level at the next start
        if (editor.currentIndex >= 0 && !playtesting) editor._message?.('Only in the editor for now. Pick a mod to keep the level in the game.');
        return result;
      };
    }
    if (typeof editor._playtest === 'function') {
      const playtest = editor._playtest.bind(editor);
      editor._playtest = (...args) => {
        playtesting = true;
        try { return playtest(...args); } finally { playtesting = false; }
      };
    }
    game._applyEditorLevel = (level, index) => {
      if (playtesting || !Number.isInteger(index) || !level) return undefined;
      try {
        this._showSaveToMod(index, {
          level,
          name: level.name,
          newModName: 'My Story Levels',
          onSaved: (result) => {
            if (!result.active) return; // in a mod that is off: not in the game yet
            apply(level, index);
            level.storyOverride = true; // the object in LEVELS: no global times for it
          },
        });
      } catch (error) {
        console.warn('Dev Level Builder: the mod picker could not open.', error);
      }
      return undefined;
    };
    game._modLevelSaveHooked = true;
  }

  // The mod picker, for the Dev Level Builder ({ level }: the whole level) and
  // for "Replace story level" in the Level Builder ({ packed }: level-code.js).
  // onSaved(result, message) runs after the level is in the mod.
  async _showSaveToMod(index, { level = null, packed = null, name = '', newModName = 'My Story Levels', onSaved } = {}) {
    if (!Number.isInteger(index) || index < 0 || index >= ORIGINAL_LEVELS.length || !(level || packed)) return;
    this.saveDialog?.remove();
    const shade = this._el('div', `
      position:fixed; inset:0; z-index:100000; display:flex; align-items:center; justify-content:center;
      background:rgba(5,12,17,0.72); font-family:'Lonos',system-ui,sans-serif; pointer-events:auto;
    `);
    shade.setAttribute('role', 'dialog');
    this.saveDialog = shade;
    const box = this._el('div', `
      width:min(440px, calc(100vw - 32px)); max-height:calc(100vh - 32px); overflow:auto; box-sizing:border-box;
      padding:18px; border-radius:14px; background:#fff4df; color:#4a2c14; box-shadow:0 12px 40px rgba(0,0,0,0.45);
      display:flex; flex-direction:column; gap:10px;
    `);
    // While the dialog is open, keys belong to it: the editor would close on
    // Esc and delete the selected object on Delete.
    const keys = (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    };
    const guard = (event) => {
      if (!shade.isConnected) { window.removeEventListener('keydown', guard, true); return; }
      if (!shade.contains(event.target)) keys(event); // keys inside the dialog stop at it (below)
    };
    shade.addEventListener('keydown', keys);
    const close = () => {
      window.removeEventListener('keydown', guard, true);
      shade.remove();
      if (this.saveDialog === shade) this.saveDialog = null;
    };
    window.addEventListener('keydown', guard, true);
    const message = this._el('div', 'font-size:15px; min-height:0;');
    const say = (text, isError = false) => {
      message.textContent = text;
      message.style.color = isError ? '#b3261e' : '#2f6b2a';
    };
    const button = (label, primary) => {
      const element = this._el('button', `
        font:inherit; font-size:16px; padding:8px 14px; border-radius:10px; cursor:pointer;
        border:2px solid #80532f; background:${primary ? '#f0a43a' : '#fff'}; color:#4a2c14;
      `, label);
      element.type = 'button';
      return element;
    };
    box.appendChild(this._el('div', 'font-size:22px; text-align:center;', `Save Level ${index + 1} to a mod`));
    shade.appendChild(box);
    document.body.appendChild(shade);

    if (!canReplaceStoryLevel(index)) {
      box.appendChild(this._el('div', 'font-size:15px;', `${ORIGINAL_LEVELS[index].name} is a boss arena or saw-wave room and can't be replaced.`));
      box.appendChild(this._el('div', 'font-size:14px; color:#80532f;', 'The change is only used in this session.'));
      const ok = button('OK', true);
      ok.onclick = close;
      box.appendChild(ok);
      ok.focus();
      return;
    }

    box.appendChild(this._el('div', 'font-size:15px;', 'Pick the mod the level is saved into. The mod is turned on; turn it off under Mods to get the original level back.'));
    const select = this._el('select', 'font:inherit; font-size:16px; padding:6px; border-radius:8px; border:2px solid #80532f; background:#fff; color:#4a2c14;');
    const nameInput = this._el('input', 'font:inherit; font-size:16px; padding:6px 8px; border-radius:8px; border:2px solid #80532f; display:none;');
    nameInput.maxLength = 60;
    nameInput.placeholder = 'Name of the new mod';
    nameInput.value = newModName;
    const legend = this._el('div', 'font-size:13px; color:#80532f;', '● = on');
    const buttons = this._el('div', 'display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; margin-top:4px;');
    const save = button('Save to mod', true);
    const skip = button('Not now', false);
    skip.onclick = close;
    buttons.append(skip, save);
    box.append(select, nameInput, legend, message, buttons);
    const showName = () => { nameInput.style.display = select.value === NEW_MOD_VALUE ? '' : 'none'; };
    select.onchange = showName;

    let items = [];
    try {
      items = (await modRequest('__mods/list?kind=mods')).value?.items || [];
    } catch (error) {
      say(error.message, true);
      save.disabled = true;
    }
    let last = '';
    try { last = localStorage.getItem(LAST_LEVEL_MOD_KEY) || ''; } catch { /* no storage */ }
    for (const item of items) {
      const option = this._el('option', '', `${item.active ? '● ' : ''}${item.name}`);
      option.value = item.id;
      select.appendChild(option);
    }
    const fresh = this._el('option', '', '+ New mod…');
    fresh.value = NEW_MOD_VALUE;
    select.appendChild(fresh);
    select.value = items.some((item) => item.id === last) ? last : NEW_MOD_VALUE;
    showName();
    select.focus();
    nameInput.onkeydown = (event) => { if (event.key === 'Enter') save.click(); };

    save.onclick = async () => {
      const isNew = select.value === NEW_MOD_VALUE;
      if (isNew && !nameInput.value.trim()) { say('Enter a name for the new mod.', true); return; }
      save.disabled = true;
      skip.disabled = true;
      say('Saving…');
      try {
        const result = await modRequest('__mods/save-story-level', {
          index,
          ...(level ? { level } : { packed }),
          name,
          ...(isNew ? { newMod: nameInput.value } : { mod: select.value }),
        });
        try { localStorage.setItem(LAST_LEVEL_MOD_KEY, result.id); } catch { /* no storage */ }
        if (result.active) addStoryOverride(index, { ...(level ? { level } : { packed }), name, mod: result.id });
        const lines = [`Level ${index + 1} was saved to the mod "${result.name}".`];
        if (result.created) lines.push(`Mod "${result.id}" was created and turned on.`);
        for (const id of result.turnedOff || []) lines.push(`Mod "${id}" was turned off.`);
        if (!result.active) lines.push(`The mod could not be turned on: ${result.error}`);
        else if (!result.created && !result.wasOn) lines.push('Restart the game so the rest of the mod works too.');
        say(lines.join(' '), !result.active);
        onSaved?.(result, lines.join(' '));
        skip.textContent = 'Close';
        skip.disabled = false;
        buttons.replaceChildren(skip);
      } catch (error) {
        say(error.message, true);
        save.disabled = false;
        skip.disabled = false;
      }
    };
  }

  // ---------------------------------------------------------------- panel

  close() {
    this.screen = null;
    this.overlay.style.display = 'none';
    this.game.race.open();
  }

  _buildOverlay() {
    this.overlay = this._el('div', `
      position:absolute; inset:0; display:none; align-items:center; justify-content:center;
      pointer-events:auto; z-index:85; background:rgba(0,0,0,0.52);
    `);
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.ui.uiWrap.appendChild(this.overlay);
    this.ui.communityOverlay = this.overlay;

    this.panel = this._el('div', `
      position:relative; box-sizing:border-box; width:min(700px, calc(100vw - 28px));
      max-height:calc(100vh - 28px); overflow:hidden; display:flex; flex-direction:column; padding:42px 42px 34px; color:#332014;
      font-family:'Lonos',system-ui,sans-serif; filter:drop-shadow(0 14px 28px rgba(0,0,0,0.45));
    `);
    this.overlay.appendChild(this.panel);
    this.ui._addNineSliceFrame(this.panel, 42);
    this.panelTitle = this._el('div', 'font-size:36px; font-weight:900; text-align:center; margin-bottom:18px; color:#332014; text-shadow:2px 2px 0 #fff;');
    // Only the body scrolls: the frame art is an inset:0 layer of the panel,
    // so a scrolling panel slid its content out past the frame.
    this.panelBody = this._el('div', 'flex:1 1 auto; min-height:0; overflow:auto;');
    this.panel.append(this.panelTitle, this.panelBody);
    this.ui._fitPanelToWindow(this.panel);
  }

  _openPanel(title) {
    this.ui._hideScreensExcept('community');
    this.ui._setHudVisible(false);
    this.ui.hideTutorialNotes?.();
    this.game.audioManager.startLevelMusic('menu');
    this.game.state = 'MENU';
    this.game.canvas.style.display = 'none';
    this.overlay.style.display = 'flex';
    this.overlay.setAttribute('aria-label', title);
    this.panelTitle.textContent = title;
    this.panelBody.replaceChildren();
    this.panelBody.scrollTop = 0;
    return this.panelBody;
  }

  _el(tag, css = '', text = '') {
    const element = document.createElement(tag);
    if (css) element.style.cssText = css;
    if (text) element.textContent = text;
    return element;
  }

  _card() {
    return this._el('div', 'padding:12px 14px; border:2px solid rgba(200,132,60,0.55); border-radius:12px; background:rgba(255,248,232,0.9);');
  }

  _idInput(placeholder) {
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = placeholder;
    input.maxLength = 7;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.style.cssText = 'box-sizing:border-box; width:100%; min-width:0; min-height:44px; padding:8px 10px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font-family:\'Lonos\',system-ui,sans-serif; font-size:18px; letter-spacing:3px; text-transform:uppercase; text-align:center;';
    input.oninput = () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    return input;
  }

  _smallButton(text, disabled = false) {
    const button = this.ui._actionButton(text);
    button.style.minHeight = '36px';
    button.style.padding = '4px 12px';
    button.style.fontSize = '15px';
    button.disabled = disabled;
    if (disabled) {
      button.style.opacity = '0.5';
      button.style.cursor = 'default';
    }
    return button;
  }

  // First click asks, second click within a few seconds runs the action.
  _confirming(button, question, action) {
    const label = button.textContent;
    let timer = null;
    button.onclick = (event) => {
      event.stopPropagation();
      if (timer) {
        clearTimeout(timer);
        timer = null;
        action();
        return;
      }
      button.textContent = question;
      timer = setTimeout(() => {
        timer = null;
        button.textContent = label;
      }, 3500);
    };
  }

  _copy(text, button) {
    const label = button.textContent;
    const show = (message) => {
      button.textContent = message;
      setTimeout(() => { button.textContent = label; }, 1800);
    };
    if (!navigator.clipboard) {
      show('Copy failed');
      return;
    }
    navigator.clipboard.writeText(text).then(() => show('Copied!'), () => show('Copy failed'));
  }

  _notice(text, isError = false) {
    return this._el('div', `font-size:15px; line-height:1.3; margin:0 0 12px; text-align:center; color:${isError ? '#a3331f' : '#80532f'};`, text);
  }

  _backButton(text, onClick) {
    const button = this.ui._actionButton(text);
    button.style.cssText += ' display:block; width:min(200px, 100%); margin:4px auto 0; background:#5c3a21; border-color:#8e5b34;';
    button.onclick = onClick;
    return button;
  }
}

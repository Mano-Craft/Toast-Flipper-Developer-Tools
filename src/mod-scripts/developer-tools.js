// Developer Tools (mod by Mano-Craft): the parts of the mod that are a script.
//   - "Mods" / "Texture Packs" buttons bottom right in the main menu
//   - the notice in the main menu while the game is online
//   - the cheats (only offline): crumbs in the shop, Super Hard in the
//     difficulty picker, unlocking story levels in the level select,
//     unlocking / locking skins, trails and cursors in the collection
//   - the translations of everything Developer Tools adds (also in the
//     mods window)
//
// A mod script (src/mod-scripts/): only Mano-Loader adds it to the game page,
// so none of this runs in a game without Mano-Loader. It changes no game file
// for these parts; it adds its buttons to the menus the game has built and
// reaches the running game by wrapping Game.prototype._loop, which the game
// calls every frame.
//
// The game modules are imported only once the game has started (main.js
// loads the save first), so the script never reads the save too early.
import { MOD_RAW, MOD_PATTERNS } from './developer-tools/translations.js';

const CHEAT_CRUMBS_MAX = 1_000_000_000; // per click
const CONFIRM_MS = 3500; // "Sure? Click again" waits this long for the second click
const START_POLL_MS = 50;
const LANGUAGE_ORDER = ['fr', 'it', 'de', 'es', 'zh', 'ja', 'ko', 'pt'];
const OFFLINE_NOTICE = 'Developer Tools only works offline. Its cheats are off.';

// ---------------------------------------------------------------- start

function gameStarted() {
  return Boolean(document.querySelector('#game-container canvas'));
}

async function waitForGameStart() {
  while (!gameStarted()) await new Promise((resolve) => setTimeout(resolve, START_POLL_MS));
}

// The running Game: the first frame after the script started hands it over.
function captureGame(Game) {
  return new Promise((resolve) => {
    let captured = false;
    const originalLoop = Game.prototype._loop;
    Game.prototype._loop = function devToolsLoop(now) {
      if (!captured) {
        captured = true;
        resolve(this);
      }
      return originalLoop.call(this, now);
    };
  });
}

async function start() {
  await waitForGameStart();
  const [{ Game }, i18n, podium, { LEVELS }, check] = await Promise.all([
    import('../game.js'),
    import('../i18n.js'),
    import('../podium-cursors.js'),
    import('../levels.js'),
    import('../mano-loader-check.js'),
  ]);
  startTranslations(i18n);
  const game = await captureGame(Game);
  const ui = game.gameUI;
  if (!ui) return;
  addModButtons(ui);
  if (!check.DEV_TOOLS_ALLOWED) {
    addOfflineNotice(ui);
    return;
  }
  const cheats = new Cheats(game, ui, podium, LEVELS);
  cheats.install();
}

start().catch((error) => console.error('[Developer Tools] could not start:', error));

// ---------------------------------------------------------------- main menu

function addModButtons(ui) {
  if (!ui.mainMenu) return;
  const modButtons = document.createElement('div');
  modButtons.style.cssText = 'position:absolute; right:2%; bottom:3%; z-index:2; display:flex; gap:10px; pointer-events:auto;';
  for (const [label, kind] of [['Mods', 'mods'], ['Texture Packs', 'textures']]) {
    const button = ui._actionButton(label);
    button.style.cssText += ' font-size:18px; padding:8px 16px; box-shadow:0 3px 0 rgba(0,0,0,0.45);';
    button.onpointerdown = (event) => event.stopPropagation();
    // mods.html opens over the game (Mano-Loader's electron/main.cjs).
    button.onclick = (event) => {
      event.stopPropagation();
      window.open(`mods.html?kind=${kind}`, 'toast-mods');
    };
    modButtons.appendChild(button);
  }
  ui.mainMenu.appendChild(modButtons);
}

function addOfflineNotice(ui) {
  if (!ui.mainMenu) return;
  const off = document.createElement('div');
  off.style.cssText = 'position:absolute; right:2%; bottom:calc(3% + 52px); z-index:2; max-width:46%; text-align:right; color:#fff; font:400 16px \'Lonos\',system-ui,sans-serif; text-shadow:2px 2px 0 rgba(0,0,0,0.7); pointer-events:none;';
  off.textContent = OFFLINE_NOTICE;
  ui.mainMenu.appendChild(off);
}

// ---------------------------------------------------------------- cheats

class Cheats {
  constructor(game, ui, podium, levels) {
    this.game = game;
    this.ui = ui;
    this.podium = podium;
    this.levels = levels;
    this.levelUnlockNotice = null;
    this.difficultyPickerOptions = null;
  }

  install() {
    this._installSuperHard();
    this._installShop();
    this._installCollection();
    this._installLevelSelect();
  }

  // ---- difficulty picker: unlock / lock Super Hard ----
  _installSuperHard() {
    const ui = this.ui;
    const panel = ui.difficultySuperHard?.button?.parentElement;
    if (!panel || typeof ui.showDifficultyPicker !== 'function') return;
    const back = [...panel.children].filter((child) => child.tagName === 'BUTTON').pop();
    this.superHardUnlockBtn = ui._actionButton('🔓 Unlock Super Hard');
    this.superHardUnlockBtn.style.cssText += ' display:block; width:100%; margin-bottom:14px;';
    this.superHardUnlockBtn.onclick = () => this.unlockSuperHard();
    this.superHardLockBtn = ui._actionButton('🔒 Lock Super Hard');
    this.superHardLockBtn.style.cssText += ' display:block; width:100%; margin-bottom:14px; background:#8e3b26;';
    this._confirm(this.superHardLockBtn, () => this.lockSuperHard());
    panel.insertBefore(this.superHardUnlockBtn, back || null);
    panel.insertBefore(this.superHardLockBtn, back || null);

    const showDifficultyPicker = ui.showDifficultyPicker;
    const cheats = this;
    ui.showDifficultyPicker = function devToolsDifficultyPicker(options) {
      const result = showDifficultyPicker.call(this, options);
      // Kept so the buttons can show the picker again, (un)locked.
      cheats.difficultyPickerOptions = options;
      const unlocked = Boolean(options?.superHardUnlocked);
      cheats.superHardUnlockBtn.style.display = unlocked ? 'none' : 'block';
      cheats.superHardLockBtn.style.display = unlocked ? 'block' : 'none';
      return result;
    };
  }

  // Unlocks Super Hard through the game's own _unlockSuperHard (the same call
  // as beating the story on Hard), without its announcement.
  unlockSuperHard() {
    const game = this.game;
    if (typeof game._unlockSuperHard === 'function') game._unlockSuperHard(false);
    game.superHardUnlocked = true;
    try {
      localStorage.setItem('toast_toss_super_hard_unlocked', 'true');
    } catch { /* kept for this session */ }
    const options = this.difficultyPickerOptions;
    if (options) this.ui.showDifficultyPicker({ ...options, superHardUnlocked: true });
  }

  // Locks Super Hard again and switches the story back to Hard. game.js
  // unlocks Super Hard on every start when the last level counts as cleared,
  // so that clear is taken off the list too (its best time stays).
  lockSuperHard() {
    const game = this.game;
    game.superHardUnlocked = false;
    game.storyDifficulty = 'hard';
    const lastLevelKey = `level_${this.levels.length - 1}`;
    if (game.completedLevels instanceof Set) game.completedLevels.delete(lastLevelKey);
    try {
      localStorage.setItem('toast_toss_super_hard_unlocked', 'false');
      localStorage.setItem('toast_toss_story_difficulty', 'hard');
      const completed = JSON.parse(localStorage.getItem('toast_toss_completed_levels') || '[]');
      if (Array.isArray(completed)) {
        localStorage.setItem('toast_toss_completed_levels', JSON.stringify(completed.filter((key) => String(key) !== lastLevelKey)));
      }
    } catch { /* kept for this session */ }
    const options = this.difficultyPickerOptions;
    if (options) this.ui.showDifficultyPicker({ ...options, superHardUnlocked: false });
  }

  // ---- shop: "+ Crumbs" / "Reset crumbs" ----
  _installShop() {
    const ui = this.ui;
    if (!ui.shopPanel) return;
    const cheatRow = document.createElement('div');
    cheatRow.style.cssText = 'display:flex; justify-content:center; align-items:center; gap:8px; flex-wrap:wrap; margin:0 auto 16px;';
    const amountInput = document.createElement('input');
    amountInput.type = 'number';
    amountInput.min = '1';
    amountInput.max = String(CHEAT_CRUMBS_MAX);
    amountInput.step = '1';
    amountInput.value = '1000';
    amountInput.setAttribute('aria-label', 'Crumbs to add');
    amountInput.style.cssText = 'width:140px; min-height:44px; box-sizing:border-box; padding:6px 10px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font:18px \'Lonos\',system-ui,sans-serif; text-align:center;';
    const addButton = ui._actionButton('+ Crumbs');
    addButton.onclick = () => this.addCrumbs(amountInput.value);
    amountInput.onkeydown = (event) => { if (event.key === 'Enter') this.addCrumbs(amountInput.value); };
    const resetCrumbs = ui._actionButton('Reset crumbs');
    resetCrumbs.style.background = '#8e3b26';
    this._confirm(resetCrumbs, () => this.resetCrumbs());
    cheatRow.append(amountInput, addButton, resetCrumbs);
    // Under the Collection button, where the game has its own buttons.
    const after = ui.shopCollectionBtn?.parentElement === ui.shopPanel ? ui.shopCollectionBtn.nextSibling : null;
    ui.shopPanel.insertBefore(cheatRow, after);
  }

  // Goes through the game's own _addCrumbs, so the balance is saved like any
  // other reward.
  addCrumbs(value) {
    const game = this.game;
    const ui = this.ui;
    if (typeof game._addCrumbs !== 'function') {
      ui.shopNotice.textContent = 'The crumbs button is not connected (community-levels.js missing?).';
      return;
    }
    const amount = Math.floor(Number(value));
    if (!Number.isFinite(amount) || amount < 1) {
      ui.shopNotice.textContent = 'Enter a number of crumbs.';
      return;
    }
    const added = Math.min(amount, CHEAT_CRUMBS_MAX);
    game._addCrumbs(added);
    ui.shopBalance.textContent = `Crumbs: ${ui._formatCurrency(game.crumbs)}`;
    ui.shopNotice.textContent = `+${ui._formatCurrency(added)} crumbs`;
  }

  // Crumbs back to 0, saved the way game.js saves them.
  resetCrumbs() {
    const game = this.game;
    const ui = this.ui;
    game.crumbs = 0;
    try {
      localStorage.setItem('toast_toss_crumbs', '0');
    } catch { /* kept for this session */ }
    ui.setCurrency?.(0);
    ui.shopBalance.textContent = `Crumbs: ${ui._formatCurrency(0)}`;
    ui.shopNotice.textContent = 'Crumbs reset to 0.';
  }

  // ---- collection: unlock / lock skins, trails and cursors ----
  _installCollection() {
    const ui = this.ui;
    const cheats = this;
    const { CURSORS, getPodium, isCursorUnlocked, isCursorCheatOnly } = this.podium;
    if (typeof ui._renderCollectionItems !== 'function') return;

    const renderCard = ui._renderCollectionCard;
    ui._renderCollectionCard = function devToolsCollectionCard(item, rarityColor) {
      const result = renderCard.call(this, item, rarityColor);
      const card = this.collectionGrid.lastElementChild;
      const isDefault = item.id === 'classicToast' || item.defaultTrail;
      const owned = isDefault || Boolean(this.collectionOwned?.[item.id]);
      if (card?.tagName === 'ARTICLE') {
        if (!owned) card.appendChild(cheats._unlockButton(() => cheats.unlockCosmetics([item.id])));
        else if (!isDefault) card.appendChild(cheats._lockButton(() => cheats.lockCosmetics([item.id])));
      }
      return result;
    };

    const renderCursors = ui._renderCursorCards;
    ui._renderCursorCards = function devToolsCursorCards() {
      const result = renderCursors.call(this);
      // The game adds one card per cursor, in CURSORS order, at the end.
      const cards = [...this.collectionGrid.children].filter((child) => child.tagName === 'ARTICLE').slice(-CURSORS.length);
      if (cards.length === CURSORS.length) {
        const podiumNow = getPodium();
        CURSORS.forEach((cursor, index) => {
          if (!isCursorUnlocked(cursor, podiumNow)) cards[index].appendChild(cheats._unlockButton(() => cheats.unlockCursors([cursor.id])));
          if (typeof isCursorCheatOnly === 'function' && isCursorCheatOnly(cursor, podiumNow)) {
            cards[index].appendChild(cheats._lockButton(() => cheats.lockCursors([cursor.id])));
          }
        });
      }
      return result;
    };

    const renderItems = ui._renderCollectionItems;
    ui._renderCollectionItems = function devToolsCollectionItems() {
      const result = renderItems.call(this);
      if (this.collectionTab === 'cursor') {
        const locked = CURSORS.filter((cursor) => !isCursorUnlocked(cursor)).map((cursor) => cursor.id);
        const lockable = typeof isCursorCheatOnly === 'function'
          ? CURSORS.filter((cursor) => isCursorCheatOnly(cursor)).map((cursor) => cursor.id) : [];
        cheats._allRow(locked.length, () => cheats.unlockCursors(locked), lockable.length, () => cheats.lockCursors(lockable));
      } else {
        // Counted over the whole tab: secret items the game still hides are
        // included, so "Unlock all" reveals them too.
        const isTrailTab = this.collectionTab === 'trail';
        const tabItems = (this.shopCatalog || []).filter((item) => (isTrailTab ? item.category === 'trail' : Boolean(item.imageKey)));
        const isDefault = (item) => item.id === 'classicToast' || item.defaultTrail;
        const locked = tabItems.filter((item) => !(isDefault(item) || this.collectionOwned?.[item.id])).map((item) => item.id);
        const lockable = tabItems.filter((item) => !isDefault(item) && this.collectionOwned?.[item.id]).map((item) => item.id);
        cheats._allRow(locked.length, () => cheats.unlockCosmetics(locked), lockable.length, () => cheats.lockCosmetics(lockable));
      }
      return result;
    };
  }

  _unlockButton(onClick) {
    const unlock = this.ui._actionButton('🔓 Unlock');
    unlock.style.cssText += ' width:100%; margin-top:6px; background:#3c7a37; border-color:#9fe08a;';
    unlock.onclick = onClick;
    return unlock;
  }

  _lockButton(onClick) {
    const lock = this.ui._actionButton('🔒 Lock');
    lock.style.cssText += ' width:100%; margin-top:6px; background:#8e3b26; border-color:#e08a6a;';
    lock.onclick = onClick;
    return lock;
  }

  // "Unlock all" / "Lock all" across the top of a collection tab, each only
  // while there is something to do. Lock all asks first.
  _allRow(lockedCount, onUnlock, lockableCount, onLock) {
    if (!lockedCount && !lockableCount) return;
    const ui = this.ui;
    const row = document.createElement('div');
    row.style.cssText = 'grid-column:1 / -1; display:flex; justify-content:center; gap:10px; flex-wrap:wrap;';
    if (lockedCount) {
      const unlockAll = ui._actionButton(`🔓 Unlock all on this tab (${lockedCount})`);
      unlockAll.style.cssText += ' background:#3c7a37; border-color:#9fe08a;';
      unlockAll.onclick = onUnlock;
      row.appendChild(unlockAll);
    }
    if (lockableCount) {
      const lockAll = ui._actionButton(`🔒 Lock all on this tab (${lockableCount})`);
      lockAll.style.cssText += ' background:#8e3b26; border-color:#e08a6a;';
      this._confirm(lockAll, onLock);
      row.appendChild(lockAll);
    }
    ui.collectionGrid.prepend(row);
  }

  _collectionDone(notice) {
    this.ui.collectionNotice = notice;
    this.ui._renderCollectionItems();
  }

  // Gives skins / trails the way game.js does when a pack or code grants them
  // (shopOwned + _saveShopOwned → toast_toss_shop_owned).
  unlockCosmetics(ids) {
    const game = this.game;
    const ui = this.ui;
    if (!game.shopOwned || typeof game._saveShopOwned !== 'function') {
      this._collectionDone('The unlock button is not connected (community-levels.js missing?).');
      return;
    }
    for (const id of ids) game.shopOwned[id] = true;
    game._saveShopOwned();
    ui.collectionOwned = game.shopOwned;
    const item = ids.length === 1 ? ui.shopCatalog.find((entry) => entry.id === ids[0]) : null;
    this._collectionDone(item ? `${item.name} unlocked!` : `${ids.length} items unlocked!`);
  }

  // Takes skins / trails away again. One that is equipped is swapped for the
  // classic toast / default trail first, through the game's own equip.
  lockCosmetics(ids) {
    const game = this.game;
    const ui = this.ui;
    if (!game.shopOwned || typeof game._saveShopOwned !== 'function') {
      this._collectionDone('The lock button is not connected (community-levels.js missing?).');
      return;
    }
    const removing = new Set(ids);
    if (removing.has(game.selectedSkin)) ui.onCollectionEquip?.('classicToast');
    if (removing.has(game.selectedTrail)) {
      const defaultTrail = ui.shopCatalog.find((item) => item.defaultTrail);
      if (defaultTrail) ui.onCollectionEquip?.(defaultTrail.id);
    }
    for (const id of removing) {
      if (id !== 'classicToast') delete game.shopOwned[id];
    }
    game._saveShopOwned();
    ui.collectionOwned = game.shopOwned;
    if (game.selectedSkin) ui.selectedSkin = game.selectedSkin;
    if (game.selectedTrail) ui.selectedTrail = game.selectedTrail;
    const item = ids.length === 1 ? ui.shopCatalog.find((entry) => entry.id === ids[0]) : null;
    this._collectionDone(item ? `${item.name} locked.` : `${ids.length} items locked.`);
  }

  // Cursors unlocked by hand (podium-cursors.js of Developer Tools).
  unlockCursors(ids) {
    const { CURSORS, unlockCursorCheat } = this.podium;
    if (typeof unlockCursorCheat !== 'function') {
      this._collectionDone('The unlock button is not connected (community-levels.js missing?).');
      return;
    }
    unlockCursorCheat(ids);
    const cursor = ids.length === 1 ? CURSORS.find((entry) => entry.id === ids[0]) : null;
    this._collectionDone(cursor ? `${cursor.name} unlocked!` : `${ids.length} cursors unlocked!`);
  }

  // Locks cursors that were unlocked by hand (podium places stay).
  lockCursors(ids) {
    const { CURSORS, lockCursorCheat } = this.podium;
    if (typeof lockCursorCheat !== 'function') {
      this._collectionDone('The lock button is not connected (community-levels.js missing?).');
      return;
    }
    lockCursorCheat(ids);
    const cursor = ids.length === 1 ? CURSORS.find((entry) => entry.id === ids[0]) : null;
    this._collectionDone(cursor ? `${cursor.name} locked.` : `${ids.length} cursors locked.`);
  }

  // ---- level select: unlock story levels ----
  _installLevelSelect() {
    const ui = this.ui;
    if (!ui.levelMenu || typeof ui.showLevelSelect !== 'function') return;
    const levelCount = this.levels.length;
    const unlockRow = document.createElement('div');
    unlockRow.style.cssText = 'display:flex; justify-content:center; align-items:center; gap:8px; flex-wrap:wrap; margin:8px auto 0; flex-shrink:0; font-size:16px; color:#332014;';
    const levelInput = document.createElement('input');
    levelInput.type = 'number';
    levelInput.min = '1';
    levelInput.max = String(levelCount);
    levelInput.step = '1';
    levelInput.placeholder = 'Level';
    levelInput.setAttribute('aria-label', 'Unlock up to level');
    levelInput.style.cssText = 'width:90px; min-height:44px; box-sizing:border-box; padding:6px 8px; border:2px solid #c8843c; border-radius:10px; background:#fff8e8; color:#332014; font:18px \'Lonos\',system-ui,sans-serif; text-align:center;';
    const upToButton = ui._actionButton('🔓 Unlock up to');
    upToButton.onclick = () => this.unlockLevels(levelInput.value);
    levelInput.onkeydown = (event) => { if (event.key === 'Enter') this.unlockLevels(levelInput.value); };
    const allButton = ui._actionButton('🔓 Unlock all');
    allButton.onclick = () => this.unlockLevels(levelCount);
    this.levelUnlockNotice = document.createElement('div');
    this.levelUnlockNotice.style.cssText = 'flex-basis:100%; text-align:center; min-height:18px; font-size:14px; color:#b56a1d;';
    const resetButton = ui._actionButton('🔒 Reset');
    resetButton.title = 'Lock every level but Level 1 again (for the difficulty you are playing).';
    resetButton.style.background = '#8e3b26';
    this._confirm(resetButton, () => this.resetLevels());
    unlockRow.append(upToButton, levelInput, allButton, resetButton, this.levelUnlockNotice);
    // Above the Back button, outside the scrolling level grid.
    const before = ui.levelMenuClose?.parentElement === ui.levelMenu ? ui.levelMenuClose : null;
    ui.levelMenu.insertBefore(unlockRow, before);

    const showLevelSelect = ui.showLevelSelect;
    const notice = this.levelUnlockNotice;
    ui.showLevelSelect = function devToolsLevelSelect(...args) {
      notice.textContent = '';
      return showLevelSelect.apply(this, args);
    };
  }

  _sayLevels(text) {
    if (this.levelUnlockNotice) this.levelUnlockNotice.textContent = text;
  }

  _isSuperHardStory() {
    return typeof this.game._isSuperHardStory === 'function' && this.game._isSuperHardStory();
  }

  // Opens story levels 1..number for the difficulty being played. Only ever
  // raises the progress, stored in the keys game.js uses (toast_toss_unlocked
  // for Hard, toast_toss_super_hard_level for Super Hard).
  unlockLevels(number) {
    const game = this.game;
    if (typeof game._showLevelSelect !== 'function') {
      this._sayLevels('The unlock button is not connected (community-levels.js missing?).');
      return;
    }
    const levelCount = this.levels.length;
    const level = Math.floor(Number(number));
    if (!Number.isFinite(level) || level < 1) {
      this._sayLevels(`Enter a level from 1 to ${levelCount}.`);
      return;
    }
    const target = Math.min(level, levelCount) - 1;
    const superHard = this._isSuperHardStory();
    const field = superHard ? 'superHardMaxLevel' : 'maxUnlockedLevel';
    const key = superHard ? 'toast_toss_super_hard_level' : 'toast_toss_unlocked';
    const current = Number(game[field]) || 0;
    if (target <= current) {
      this._sayLevels(`Levels up to ${current + 1} are already open.`);
      return;
    }
    game[field] = target;
    try {
      localStorage.setItem(key, String(target));
    } catch { /* the game saves it again with the next cleared level */ }
    game._showLevelSelect();
    this._sayLevels(`${superHard ? 'Super Hard' : 'Hard'}: levels 1–${target + 1} unlocked.`);
  }

  // Locks every story level but Level 1 again, for the difficulty being
  // played. Cleared levels and best times stay; they don't unlock anything.
  resetLevels() {
    const game = this.game;
    if (typeof game._showLevelSelect !== 'function') {
      this._sayLevels('The unlock button is not connected (community-levels.js missing?).');
      return;
    }
    const superHard = this._isSuperHardStory();
    game[superHard ? 'superHardMaxLevel' : 'maxUnlockedLevel'] = 0;
    try {
      localStorage.setItem(superHard ? 'toast_toss_super_hard_level' : 'toast_toss_unlocked', '0');
    } catch { /* kept for this session */ }
    game._showLevelSelect();
    this._sayLevels(`${superHard ? 'Super Hard' : 'Hard'}: only Level 1 is open now.`);
  }

  // First click asks, a second click within a few seconds runs the action.
  _confirm(button, action) {
    const label = button.textContent;
    let timer = null;
    button.onclick = (event) => {
      event.stopPropagation();
      if (timer) {
        clearTimeout(timer);
        timer = null;
        button.textContent = label;
        action();
        return;
      }
      button.textContent = 'Sure? Click again';
      timer = setTimeout(() => {
        timer = null;
        button.textContent = label;
      }, CONFIRM_MS);
    };
  }
}

// ---------------------------------------------------------------- translations
// The game translates its own lines (i18n.js); this translates the lines
// Developer Tools adds, the same way: text and a few attributes, watched with
// a MutationObserver, again for every change of language. A line the game
// already translates is left to the game.

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function startTranslations(i18n) {
  const { getLanguage, t: gameTranslate } = i18n;
  const textOriginals = new Map(); // Text node -> { orig, shown }
  const attrOriginals = new Map(); // Element -> { attr: { orig, shown } }
  const index = () => LANGUAGE_ORDER.indexOf(getLanguage());

  // "{2}" is a captured part as it is, "{2t}" the same part translated.
  function fill(form, match) {
    let unknown = false;
    const out = form.replace(/\{(\d+)(t?)\}/g, (_, n, translated) => {
      const part = match[Number(n)];
      if (!translated) return part;
      const result = translate(part, true);
      if (result === part && !Object.prototype.hasOwnProperty.call(MOD_RAW, part)) unknown = true;
      return result;
    });
    return unknown ? null : out; // an unknown part: the whole line stays as it is
  }

  // part: a piece of a longer line, which the game's words may fill in.
  function translate(text, part = false) {
    const i = index();
    if (i < 0 || !text) return text;
    if (!part && gameTranslate(text) !== text) return text; // the game's own line
    const row = Object.prototype.hasOwnProperty.call(MOD_RAW, text) ? MOD_RAW[text] : null;
    if (row) return row[i];
    for (const [re, forms] of MOD_PATTERNS) {
      const match = text.match(re);
      if (match) {
        const out = fill(forms[i], match);
        if (out != null) return out;
      }
    }
    if (part) return gameTranslate(text);
    return text;
  }

  function translated(text) {
    const trimmed = text.trim();
    return trimmed ? text.replace(trimmed, translate(trimmed)) : text;
  }

  function skip(element) {
    return !element || /^(SCRIPT|STYLE)$/.test(element.tagName) || element.closest('[translate="no"]');
  }

  function processText(node) {
    if (skip(node.parentElement)) return;
    const record = textOriginals.get(node);
    if (record && record.shown === node.data) return; // our own write
    const shown = translated(node.data);
    if (shown === node.data) {
      textOriginals.delete(node);
      return;
    }
    textOriginals.set(node, { orig: node.data, shown });
    node.data = shown;
  }

  function processAttr(element, attr) {
    const value = element.getAttribute(attr);
    if (value == null) return;
    const records = attrOriginals.get(element) || {};
    if (records[attr] && records[attr].shown === value) return;
    const shown = translate(value);
    if (shown === value) {
      delete records[attr];
      return;
    }
    records[attr] = { orig: value, shown };
    attrOriginals.set(element, records);
    element.setAttribute(attr, shown);
  }

  function processTree(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      processText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || skip(root)) return;
    if (root.tagName === 'IFRAME') watchFrame(root);
    for (const attr of ATTRS) if (root.hasAttribute(attr)) processAttr(root, attr);
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) processText(node);
      else if (node.tagName === 'IFRAME') watchFrame(node);
      else for (const attr of ATTRS) if (node.hasAttribute(attr)) processAttr(node, attr);
    }
  }

  // A new language: every line from its English original again.
  function retranslateAll() {
    // A copy: processText() adds the lines to the maps again.
    const texts = [...textOriginals];
    const attrs = [...attrOriginals];
    textOriginals.clear();
    attrOriginals.clear();
    for (const [node, record] of texts) {
      if (!node.isConnected) continue;
      node.data = record.orig;
      processText(node);
    }
    for (const [element, records] of attrs) {
      if (!element.isConnected) continue;
      for (const [attr, record] of Object.entries(records)) {
        element.setAttribute(attr, record.orig);
        processAttr(element, attr);
      }
    }
    for (const body of watchedBodies) if (body.isConnected) processTree(body);
  }

  const watchedBodies = new Set();
  function watch(doc) {
    if (!doc?.body || watchedBodies.has(doc.body)) return;
    watchedBodies.add(doc.body);
    processTree(doc.body);
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData') processText(m.target);
        else if (m.type === 'attributes') processAttr(m.target, m.attributeName);
        else m.addedNodes.forEach(processTree);
      }
    }).observe(doc.body, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  // The mods window (Mano-Loader's mods.html) opens in an iframe on the page.
  const watchedFrames = new WeakSet();
  function watchFrame(frame) {
    if (watchedFrames.has(frame)) return;
    watchedFrames.add(frame);
    const attach = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        if (doc.body) watch(doc);
        else doc.addEventListener('DOMContentLoaded', () => watch(doc), { once: true });
      } catch { /* another origin: not ours to translate */ }
    };
    frame.addEventListener('load', attach);
    attach();
  }

  watch(document);
  // The game's setLanguage() sets <html lang>; the language is read again then.
  new MutationObserver(() => retranslateAll())
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
}

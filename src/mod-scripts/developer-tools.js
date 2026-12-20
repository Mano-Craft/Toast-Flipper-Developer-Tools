// Developer Tools (mod by Mano-Craft): the parts of the mod that are a script.
//   - "Mods" / "Texture Packs" buttons bottom right in the main menu
//   - the notice in the main menu while the game is online
//   - the cheats (only offline): crumbs in the shop, Super Hard in the
//     difficulty picker, unlocking story levels in the level select,
//     unlocking / locking skins, trails, toasters and cursors in the
//     collection
//   - the Winter Event gift in the shop (only offline, all year): bought with
//     this save's crumbs and opened like the game's own gift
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
    this._installWinterGift().catch((error) => console.warn('[Developer Tools] winter gift:', error));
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

  // ---- shop: the Winter Event gift, offline ----
  // Online, gifts go through the server while the event runs (gift-client.js),
  // and since Toast Flipper 1.0.6 the game's Shop card only sends gifts to
  // other players. Offline there are none, so Developer Tools has its own card
  // to buy one for yourself (the look of the game's card from 1.0.5) and opens
  // it with the game's own opening (ui/gift-ui.js showGiftOpening). The
  // crumbs come from this save and the gift holds one of the winter items
  // (GIFT_ITEMS) the player doesn't own.
  async _installWinterGift() {
    const ui = this.ui;
    let giftUi;
    let winter;
    try {
      [giftUi, winter] = await Promise.all([import('../ui/gift-ui.js'), import('../winter-event.js')]);
    } catch {
      return; // a game version without the Winter Event
    }
    if (typeof giftUi.showGiftOpening !== 'function' || !Array.isArray(winter.GIFT_ITEMS)) return;
    this.winter = winter;
    this.giftUi = giftUi;
    const shopCard = this._giftShopCard(() => this.buyWinterGift());
    shopCard.card.dataset.devToolsGift = '1';
    const cheats = this;
    // gift-client.js sets onShopShown after the wallet sync, maybe after this
    // runs: the wrapper keeps whatever the game sets and calls it first.
    let gameHook = ui.onShopShown;
    Object.defineProperty(ui, 'onShopShown', {
      configurable: true,
      get() {
        return function devToolsShopShown(container) {
          const result = gameHook?.call(this, container);
          // The game's own card (online during the event) stays the only one.
          const gameCard = [...container.children].some((child) => child !== shopCard.card
            && child.querySelector?.('img[src$="giftsilhouette.png"]'));
          if (!gameCard) {
            shopCard.update({ left: cheats._winterGiftsLeft().length });
            container.appendChild(shopCard.card);
          }
          return result;
        };
      },
      set(value) { gameHook = value; },
    });
  }

  // The gift card for the Shop. → { card, update({ left }) }
  _giftShopCard(onBuy) {
    const ui = this.ui;
    const price = this.winter.GIFT_PRICE;
    const card = document.createElement('section');
    card.style.cssText = 'box-sizing:border-box; display:flex; align-items:center; gap:18px; padding:12px 16px; border:2px solid rgba(110,150,190,0.6); border-radius:14px; background:linear-gradient(145deg,rgba(236,243,250,0.95),rgba(205,220,234,0.95));';
    const icon = document.createElement('img');
    icon.src = 'assets/ui/giftsilhouette.png';
    icon.alt = '';
    icon.draggable = false;
    icon.style.cssText = 'flex:0 0 auto; width:92px; height:92px; object-fit:contain;';
    const info = document.createElement('div');
    info.style.cssText = 'min-width:0; flex:1; text-align:left;';
    const heading = document.createElement('div');
    heading.textContent = 'Winter Gift';
    heading.style.cssText = 'color:#2d4256; font-size:22px; font-weight:bold; margin-bottom:4px;';
    const text = document.createElement('div');
    text.textContent = 'A winter skin you don\'t have yet';
    text.style.cssText = 'color:#4d6b86; font-size:13px; margin-bottom:6px;';
    const button = ui._actionButton('');
    button.style.cssText += ' width:100%; background:#5d7f9f;';
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      try { await onBuy(); } finally { button.disabled = false; }
    };
    info.append(heading, text, button);
    card.append(icon, info);
    return {
      card,
      update({ left }) {
        const full = left <= 0;
        button.textContent = full ? 'You have every winter gift' : `Buy · ${price.toLocaleString('en-US')} crumbs`;
        button.disabled = full;
        button.style.opacity = full ? '0.6' : '';
      },
    };
  }

  _winterGiftsLeft() {
    const owned = this.game.shopOwned || {};
    return (this.winter?.GIFT_ITEMS || []).filter((id) => !owned[id]);
  }

  // Buys a gift with this save's crumbs and opens it. The item is saved
  // before the opening starts, so closing the game halfway loses nothing.
  async buyWinterGift() {
    const game = this.game;
    const ui = this.ui;
    const price = this.winter.GIFT_PRICE;
    const showShop = (notice = '') => ui.showShop(game.shopOwned, game.crumbs, notice, game.selectedSkin, game.selectedTrail);
    const left = this._winterGiftsLeft();
    if (!left.length) return;
    if (!game.shopOwned || typeof game._saveShopOwned !== 'function') {
      showShop('The gift is not connected (community-levels.js missing?).');
      return;
    }
    if (!(game.crumbs >= price)) {
      showShop(`You need ${price.toLocaleString('en-US')} crumbs for a gift.`);
      return;
    }
    const item = left[Math.floor(Math.random() * left.length)];
    game.crumbs -= price;
    try {
      localStorage.setItem('toast_toss_crumbs', String(game.crumbs));
    } catch { /* kept for this session */ }
    ui.setCurrency?.(game.crumbs);
    game.shopOwned[item] = true;
    game._saveShopOwned();
    ui.collectionOwned = game.shopOwned;
    const audio = game.audioManager;
    this.giftUi.showGiftOpening(ui, {
      self: true,
      sounds: {
        tap: (units) => { audio?.unlock?.(); audio?.playToastPackUpgrade?.(units); },
        reveal: () => audio?.playToastPackReward?.(4),
      },
      open: async () => item,
      onCollection: () => ui.showCollection(game.shopOwned, game.selectedSkin, game.selectedTrail),
      onDone: () => (typeof game._showShop === 'function' ? game._showShop() : showShop()),
      doneLabel: 'Back to Shop',
    });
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
      const isDefault = cheats._isDefaultItem(item);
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
        const tab = this.collectionTab;
        const tabItems = (this.shopCatalog || []).filter((item) => (tab === 'trail' || tab === 'toaster'
          ? item.category === tab : Boolean(item.imageKey)));
        const isDefault = (item) => cheats._isDefaultItem(item);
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

  // Takes skins / trails / toasters away again. One that is equipped is
  // swapped for the default one first, through the game's own equip.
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
    // Toasters (since Toast Flipper 1.0.5): back to the standard toaster.
    if (game.selectedToaster && removing.has(game.selectedToaster)) {
      const defaultToaster = ui.shopCatalog.find((item) => item.defaultToaster);
      if (defaultToaster) ui.onCollectionEquip?.(defaultToaster.id);
    }
    for (const id of removing) {
      const item = ui.shopCatalog.find((entry) => entry.id === id);
      if (!item || !this._isDefaultItem(item)) delete game.shopOwned[id];
    }
    game._saveShopOwned();
    ui.collectionOwned = game.shopOwned;
    if (game.selectedSkin) ui.selectedSkin = game.selectedSkin;
    if (game.selectedTrail) ui.selectedTrail = game.selectedTrail;
    if (game.selectedToaster) ui.selectedToaster = game.selectedToaster;
    const item = ids.length === 1 ? ui.shopCatalog.find((entry) => entry.id === ids[0]) : null;
    this._collectionDone(item ? `${item.name} locked.` : `${ids.length} items locked.`);
  }

  // Items every player has: the classic toast, the default trails and (since
  // Toast Flipper 1.0.5) the standard toaster.
  _isDefaultItem(item) {
    return item.id === 'classicToast' || Boolean(item.defaultTrail) || Boolean(item.defaultToaster);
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

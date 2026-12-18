// MOD (Developer Tools): Developer Tools only works through Mano-Loader with
// the game offline. Mano-Loader answers app://game/__mods/list; the plain game
// has no such route. Offline, Mano-Loader blocks every server that keeps
// crumbs, items or times, and the game uses its own save folder, so nothing
// made with the cheats reaches the online save or the server wallet.
// Without Mano-Loader, or while the game is online, the cheats, the Dev Level
// Builder and the Mods / Texture Packs buttons stay hidden.
// Read once at startup (top-level await, so every module that imports it sees
// the answer before it builds its screens).

const ANSWER_MS = 4000;

async function check() {
  try {
    const answer = await Promise.race([
      fetch('__mods/list?kind=mods', { cache: 'no-store' }).then((response) => response.json()),
      new Promise((resolve) => setTimeout(() => resolve(null), ANSWER_MS)),
    ]);
    const value = answer?.ok ? answer.value : null;
    if (!value || !Array.isArray(value.offlineNow)) return { loader: false, offline: false };
    const offline = value.offlineNow.length > 0 || value.offlineSwitch === true;
    return { loader: true, offline };
  } catch {
    return { loader: false, offline: false };
  }
}

export const MANO_LOADER = await check();
// True only with Mano-Loader and the game offline.
export const DEV_TOOLS_ALLOWED = MANO_LOADER.loader && MANO_LOADER.offline;
if (!DEV_TOOLS_ALLOWED) {
  console.warn(`[Developer Tools] off: ${MANO_LOADER.loader ? 'the game is online' : 'Mano-Loader is missing'}`);
}

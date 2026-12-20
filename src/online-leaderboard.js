import { ONLINE_SERVER_URL } from './online-leaderboard-config.js';
import { getIdentity } from './identity.js';
import { IS_ANDROID, IS_IOS } from './platform.js';
import { decodeGhost, encodeGhost } from './ghost-code.js';
import { isStoryOverridden } from './story-overrides.js';

// iOS signs in with Game Center (platform-login.js), Android with Google Play
// Games, the desktop game with Steam.
export const LOGIN_REQUIRED_MESSAGE = IS_IOS
  ? 'Sign in to Game Center to post times, publish and like levels.'
  : IS_ANDROID ? 'Sign in to Google Play Games to post times, publish and like levels.'
  : 'Start the game through Steam to post times, publish and like levels.';
export const COMMUNITY_LOGIN_MESSAGE = IS_IOS
  ? 'Sign in to Game Center to play community levels.'
  : IS_ANDROID ? 'Sign in to Google Play Games to play community levels.'
  : 'Start the game through Steam to play community levels.';

const REQUEST_TIMEOUT_MS = 8000;
const SKIN_ID = /^[A-Za-z0-9_-]{1,40}$/;
const STEAM_AVATAR_URL = /^https:\/\/avatars\.(?:[a-z0-9-]+\.)*(?:steamstatic|steampowered)\.com\/[^\s"'<>]+$/i;

// Shared fetch for every route of the leaderboard worker. Errors carry the
// server's message so the UI can show it as is.
// The server wallet (wallet-client.js) listens for balances in answers:
// submits and likes carry { wallet: { crumbs } } for moved accounts.
let walletListener = null;
export function onServerWallet(listener) {
  walletListener = listener;
}

export async function serverRequest(path, options = {}) {
  if (!ONLINE_SERVER_URL) throw new Error('The online server is not configured.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${ONLINE_SERVER_URL}${path}`, { ...options, signal: controller.signal });
  } catch {
    throw new Error('The online server is unreachable.');
  } finally {
    clearTimeout(timer);
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The online server returned an invalid response (${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(payload?.error || `Online request failed (${response.status}).`);
    error.status = response.status; // 422: a top run whose ghost failed its check
    error.data = payload; // e.g. the cloud save's revision on a 409 (cloud-save.js)
    throw error;
  }
  if (walletListener && Number.isFinite(payload?.wallet?.crumbs)) {
    try { walletListener(payload.wallet); } catch { /* the answer still counts */ }
  }
  return payload;
}

// POST with the player's credentials merged into the body. Without a login
// (release builds have no guests) it fails right away, unless loginOptional:
// then the request goes out anonymously (e.g. opening a community level).
export async function serverPost(path, body = {}, { loginOptional = false } = {}) {
  const credentials = getIdentity().credentials;
  if (!credentials && !loginOptional) throw new Error(LOGIN_REQUIRED_MESSAGE);
  return serverRequest(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...credentials, ...body }),
  });
}

export class OnlineLeaderboard {
  // getSkin: → the equipped skin id, sent with every time so its ghost wears it.
  // onSubmitted: called after the server accepted a time (story or community).
  constructor({ getSkin = () => null, onSubmitted = () => {} } = {}) {
    this.enabled = Boolean(ONLINE_SERVER_URL);
    this.getSkin = getSkin;
    this.onSubmitted = onSubmitted;
  }

  _accepted(result) {
    try {
      this.onSubmitted(result);
    } catch {
      // A listener's error doesn't fail the submit.
    }
    return result;
  }

  // The server names the player from their id; the client never sends a name.
  // ghostFrames: the run's GhostRecorder frames. The server needs them for a
  // top time (ghost-code.js); they're a few KB, so every run sends them.
  async submit({ levelIndex, time, ghostFrames }) {
    // A story level replaced from the Level Builder is not the level the
    // global board is for: its times stay on this device.
    if (!this.enabled || isStoryOverridden(levelIndex)) return null;
    return this._accepted(await serverPost('/submit', { level: levelIndex, time, ...this._skinField(), ...await ghostField(ghostFrames) }));
  }

  // board: 's<level index>' or 'c<level id>'; id from a board entry's ghost.
  // → { frames, skin }: skin is the id the run was posted with (null on older ghosts).
  async getGhost(board, id) {
    const data = await serverRequest(`/ghost?board=${encodeURIComponent(board)}&id=${encodeURIComponent(id)}`);
    const skin = typeof data.skin === 'string' && SKIN_ID.test(data.skin) ? data.skin : null;
    return { frames: await decodeGhost(data.code), skin };
  }

  _skinField() {
    const skin = this.getSkin();
    return typeof skin === 'string' && SKIN_ID.test(skin) ? { skin } : {};
  }

  async getLeaderboard(levelIndex) {
    // The board's times and ghosts were run on the original layout.
    if (isStoryOverridden(levelIndex)) return [];
    return cleanEntries(await serverRequest(`/leaderboard?level=${Number(levelIndex)}`));
  }

  // Community levels, by their 7-character id.
  // ghostCode: an already encoded ghost (the builder's saved test clear).
  async submitCommunity({ id, time, ghostFrames, ghostCode }) {
    if (!this.enabled) return null;
    const ghost = ghostCode ? { ghost: ghostCode } : await ghostField(ghostFrames);
    return this._accepted(await serverPost('/levels/submit', { id, time, ...this._skinField(), ...ghost }));
  }

  async getCommunityLeaderboard(id) {
    return cleanEntries(await serverRequest(`/levels/leaderboard?id=${encodeURIComponent(id)}`));
  }

  // Endless mode: the furthest distance (metres) per player. The server
  // rebuilds the run's course from its seed and checks the ghost against it,
  // so every run is sent with both.
  async submitEndless({ distance, seed, ghostFrames }) {
    if (!this.enabled) return null;
    return serverPost('/endless/submit', { distance, seed, ...await ghostField(ghostFrames) });
  }

  async getEndlessLeaderboard() {
    const data = await serverRequest('/endless/leaderboard');
    const entries = Array.isArray(data?.entries) ? data.entries : [];
    return entries.map((entry) => ({
      username: String(entry.username || 'Player').slice(0, 32),
      title: typeof entry.title === 'string' ? entry.title : null,
      avatar: STEAM_AVATAR_URL.test(entry.avatar || '') ? entry.avatar : null,
      distance: Math.floor(Number(entry.distance)),
    })).filter((entry) => entry.distance > 0);
  }
}

async function ghostField(frames) {
  return frames?.length ? { ghost: await encodeGhost(frames) } : {};
}

function cleanEntries(data) {
  const entries = Array.isArray(data?.entries) ? data.entries : [];
  return entries.map((entry) => ({
    username: String(entry.username || 'Player').slice(0, 32),
    title: typeof entry.title === 'string' ? entry.title : null,
    avatar: STEAM_AVATAR_URL.test(entry.avatar || '') ? entry.avatar : null,
    time: Number(entry.time),
    ghost: /^[0-9a-f]{16}$/.test(entry.ghost || '') ? entry.ghost : null,
  })).filter((entry) => Number.isFinite(entry.time) && entry.time > 0);
}

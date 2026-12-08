/**
 * State management for Bakra Archive (أرشيف البكرة)
 * Manages curated & live catalogs, filters, non-repeating random pool,
 * session playback history, saved reels (localStorage), and visual effects.
 */

export const STORAGE_KEY_SAVED = 'bakra_saved_films_v1';
export const STORAGE_KEY_EFFECTS = 'bakra_visual_effects_v1';
export const STORAGE_KEY_CAPTIONS = 'bakra_caption_mode_v1';

const VALID_CAPTION_MODES = ['off', 'ar', 'en', 'both'];
const DEFAULT_CAPTION_MODE = 'both';

const MAX_HISTORY_ITEMS = 50;

const DEFAULT_FILTERS = Object.freeze({
  decade: 'all',
  category: 'all',
  bwOnly: false,
});

const DEFAULT_VISUAL_EFFECTS = Object.freeze({
  bw: false,
  crt: true,
  sepia: false,
  theater: false,
});

function safeReadStorage(key, fallback) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or sandboxed iframe errors gracefully
  }
}

const VALID_ERAS = new Set(['classic', '1970s', '1980s', '1990s', '2000s+']);

export function deriveEra(film) {
  if (film && typeof film.era === 'string' && VALID_ERAS.has(film.era)) {
    return film.era;
  }
  if (film && typeof film.year === 'number' && Number.isFinite(film.year)) {
    if (film.year <= 1969) return 'classic';
    if (film.year <= 1979) return '1970s';
    if (film.year <= 1989) return '1980s';
    if (film.year <= 1999) return '1990s';
    return '2000s+';
  }
  if (film && typeof film.decade === 'string' && film.decade) {
    if (VALID_ERAS.has(film.decade)) return film.decade;
    const match = film.decade.match(/^(\d{4})s$/);
    if (match) {
      const y = Number(match[1]);
      if (y <= 1969) return 'classic';
      if (y <= 1979) return '1970s';
      if (y <= 1989) return '1980s';
      if (y <= 1999) return '1990s';
      return '2000s+';
    }
  }
  return '';
}

function sanitizeFilmForStorage(film) {
  if (!film || typeof film !== 'object' || !film.id) return null;
  const year = typeof film.year === 'number' && Number.isFinite(film.year) ? film.year : null;
  const source = film.source === 'youtube' ? 'youtube' : 'archive';
  const youtubeId = film.youtubeId ? String(film.youtubeId) : null;
  const era = deriveEra(film);
  return {
    id: String(film.id),
    source,
    youtubeId,
    title: String(film.title || film.id),
    arTitle: String(film.arTitle || film.title || film.id),
    year,
    era,
    decade: String(film.decade || (year ? `${Math.floor(year / 10) * 10}s` : '')),
    category: String(film.category || 'psychology'),
    collection: String(film.collection || 'prelinger'),
    runtime: String(film.runtime || 'غير محدد'),
    isBW: Boolean(film.isBW),
    hasTranscript: Boolean(film.hasTranscript),
    arTakeaway: String(film.arTakeaway || ''),
    enTakeaway: String(film.enTakeaway || ''),
    description: String(film.description || ''),
    arSummary: String(film.arSummary || ''),
  };
}

function loadSavedFilmsFromStorage() {
  const stored = safeReadStorage(STORAGE_KEY_SAVED, []);
  if (!Array.isArray(stored)) return [];
  const seen = new Set();
  const valid = [];
  for (const item of stored) {
    const clean = sanitizeFilmForStorage(item);
    if (clean && !seen.has(clean.id)) {
      seen.add(clean.id);
      valid.push(clean);
    }
  }
  return valid;
}

function loadVisualEffectsFromStorage() {
  const stored = safeReadStorage(STORAGE_KEY_EFFECTS, null);
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_VISUAL_EFFECTS };
  }
  return {
    bw: Boolean(stored.bw),
    crt: typeof stored.crt === 'boolean' ? stored.crt : DEFAULT_VISUAL_EFFECTS.crt,
    sepia: Boolean(stored.sepia),
    theater: Boolean(stored.theater),
  };
}

function loadCaptionModeFromStorage() {
  const stored = safeReadStorage(STORAGE_KEY_CAPTIONS, DEFAULT_CAPTION_MODE);
  return VALID_CAPTION_MODES.includes(stored) ? stored : DEFAULT_CAPTION_MODE;
}

export const state = {
  curatedFilms: [],
  liveFilms: [],
  liveCache: new Map(),
  sourceMode: 'curated', // 'curated' | 'live'
  filters: { ...DEFAULT_FILTERS },
  seenIds: new Set(),
  history: [],
  historyIndex: -1,
  savedFilms: loadSavedFilmsFromStorage(),
  visualEffects: loadVisualEffectsFromStorage(),
  captionMode: loadCaptionModeFromStorage(),
  isLoadingLive: false,
};

/* ---------- Catalog & Source Mode ---------- */

export function setCuratedFilms(films) {
  state.curatedFilms = Array.isArray(films) ? films.slice() : [];
}

export function setLiveFilms(films) {
  state.liveFilms = Array.isArray(films) ? films.slice() : [];
}

export function setSourceMode(mode) {
  if (mode === 'curated' || mode === 'live') {
    state.sourceMode = mode;
  }
}

export function getLiveCacheKey(decade = state.filters.decade, category = state.filters.category) {
  return `${decade || 'all'}|${category || 'all'}`;
}

export function getCachedLiveFilms(decade, category) {
  const key = getLiveCacheKey(decade, category);
  return state.liveCache.has(key) ? state.liveCache.get(key) : null;
}

export function cacheLiveFilms(decade, category, films) {
  const key = getLiveCacheKey(decade, category);
  state.liveCache.set(key, Array.isArray(films) ? films.slice() : []);
}

export function getActiveCatalog() {
  return state.sourceMode === 'live' ? state.liveFilms : state.curatedFilms;
}

/* ---------- Filtering ---------- */

export function deriveDecade(film) {
  if (film && film.decade) return film.decade;
  if (film && typeof film.year === 'number' && Number.isFinite(film.year)) {
    const decadeStart = Math.floor(film.year / 10) * 10;
    return `${decadeStart}s`;
  }
  return '';
}

export function matchesFilters(film, filters = state.filters) {
  if (!film) return false;
  if (filters.decade && filters.decade !== 'all') {
    const target = filters.decade;
    const filmEra = deriveEra(film);
    if (VALID_ERAS.has(target)) {
      if (filmEra !== target) return false;
    } else if (deriveDecade(film) !== target) {
      return false;
    }
  }
  if (filters.category && filters.category !== 'all') {
    if (film.category !== filters.category) return false;
  }
  if (filters.bwOnly && !film.isBW) {
    return false;
  }
  return true;
}

export function getFilteredFilms() {
  return getActiveCatalog().filter((film) => matchesFilters(film, state.filters));
}

export function setFilter(key, value) {
  if (key === 'decade' || key === 'category') {
    state.filters[key] = value || 'all';
  } else if (key === 'bwOnly') {
    state.filters.bwOnly = Boolean(value);
  }
}

export function resetFilters() {
  state.filters = { ...DEFAULT_FILTERS };
}

export function hasActiveFilters() {
  return (
    state.filters.decade !== 'all' ||
    state.filters.category !== 'all' ||
    Boolean(state.filters.bwOnly)
  );
}

/* ---------- Non-Repeating Random Picker ---------- */

export function markFilmSeen(id) {
  if (id) {
    state.seenIds.add(String(id));
  }
}

export function pickRandomFilm(excludeId = null) {
  const pool = getFilteredFilms();
  if (pool.length === 0) {
    return null;
  }

  let candidates = pool.filter((film) => !state.seenIds.has(film.id));

  // If every film in the current filtered pool has been watched, reset those IDs cleanly
  if (candidates.length === 0) {
    for (const film of pool) {
      state.seenIds.delete(film.id);
    }
    candidates = pool.slice();
  }

  // Avoid immediately repeating the currently playing reel when alternatives exist
  if (excludeId && candidates.length > 1) {
    const withoutCurrent = candidates.filter((film) => film.id !== excludeId);
    if (withoutCurrent.length > 0) {
      candidates = withoutCurrent;
    }
  }

  const randomIndex = Math.floor(Math.random() * candidates.length);
  const chosen = candidates[randomIndex];
  if (chosen) {
    state.seenIds.add(chosen.id);
  }
  return chosen || null;
}

/* ---------- Session History Navigation ---------- */

export function getCurrentFilm() {
  if (state.historyIndex < 0 || state.historyIndex >= state.history.length) {
    return null;
  }
  return state.history[state.historyIndex];
}

export function pushHistory(film) {
  if (!film || !film.id) return;

  const current = getCurrentFilm();
  if (current && current.id === film.id) {
    // Update metadata in place if the same film is reloaded
    state.history[state.historyIndex] = film;
    return;
  }

  // Drop forward branch if user navigated back and then picked a new film
  if (state.historyIndex < state.history.length - 1) {
    state.history = state.history.slice(0, state.historyIndex + 1);
  }

  state.history.push(film);

  if (state.history.length > MAX_HISTORY_ITEMS) {
    const overflow = state.history.length - MAX_HISTORY_ITEMS;
    state.history = state.history.slice(overflow);
  }

  state.historyIndex = state.history.length - 1;
}

export function canGoBack() {
  return state.historyIndex > 0;
}

export function canGoForward() {
  return state.historyIndex >= 0 && state.historyIndex < state.history.length - 1;
}

export function goBack() {
  if (!canGoBack()) return null;
  state.historyIndex -= 1;
  return getCurrentFilm();
}

export function goForward() {
  if (!canGoForward()) return null;
  state.historyIndex += 1;
  return getCurrentFilm();
}

export function jumpToHistoryIndex(index) {
  if (typeof index !== 'number' || index < 0 || index >= state.history.length) {
    return null;
  }
  state.historyIndex = index;
  return getCurrentFilm();
}

/* ---------- Saved Reels (localStorage) ---------- */

function persistSavedFilms() {
  safeWriteStorage(STORAGE_KEY_SAVED, state.savedFilms);
}

export function getSavedFilms() {
  return state.savedFilms.slice();
}

export function isFilmSaved(id) {
  if (!id) return false;
  return state.savedFilms.some((film) => film.id === id);
}

export function addSavedFilm(film) {
  const clean = sanitizeFilmForStorage(film);
  if (!clean) return false;
  if (isFilmSaved(clean.id)) return false;
  state.savedFilms.unshift(clean);
  persistSavedFilms();
  return true;
}

export function removeSavedFilm(id) {
  if (!id) return false;
  const before = state.savedFilms.length;
  state.savedFilms = state.savedFilms.filter((film) => film.id !== id);
  if (state.savedFilms.length !== before) {
    persistSavedFilms();
    return true;
  }
  return false;
}

export function toggleSavedFilm(film) {
  if (!film || !film.id) return false;
  if (isFilmSaved(film.id)) {
    removeSavedFilm(film.id);
    return false;
  }
  addSavedFilm(film);
  return true;
}

export function clearSavedFilms() {
  if (state.savedFilms.length === 0) return false;
  state.savedFilms = [];
  persistSavedFilms();
  return true;
}

/* ---------- Visual Effects (localStorage) ---------- */

function persistVisualEffects() {
  safeWriteStorage(STORAGE_KEY_EFFECTS, state.visualEffects);
}

export function getVisualEffects() {
  return { ...state.visualEffects };
}

export function setVisualEffect(effectKey, value) {
  if (!(effectKey in DEFAULT_VISUAL_EFFECTS)) return false;
  state.visualEffects[effectKey] = Boolean(value);
  persistVisualEffects();
  return state.visualEffects[effectKey];
}

export function toggleVisualEffect(effectKey) {
  if (!(effectKey in DEFAULT_VISUAL_EFFECTS)) return false;
  const next = !state.visualEffects[effectKey];
  return setVisualEffect(effectKey, next);
}

/* ---------- Live Captions Mode (localStorage) ---------- */

export function getCaptionMode() {
  return state.captionMode;
}

export function setCaptionMode(mode) {
  if (!VALID_CAPTION_MODES.includes(mode)) return state.captionMode;
  state.captionMode = mode;
  safeWriteStorage(STORAGE_KEY_CAPTIONS, mode);
  return state.captionMode;
}

export function cycleCaptionMode() {
  const order = ['both', 'ar', 'en', 'off'];
  const idx = order.indexOf(state.captionMode);
  const next = order[(idx + 1) % order.length];
  return setCaptionMode(next);
}

export function findFilmById(id) {
  if (!id) return null;
  const normalized = String(id).trim();
  const pools = [state.curatedFilms, state.liveFilms, state.savedFilms, state.history];
  for (const pool of pools) {
    const exact = pool.find((film) => film && film.id === normalized);
    if (exact) return exact;
  }
  const lower = normalized.toLowerCase();
  for (const pool of pools) {
    const match = pool.find((film) => film && film.id && film.id.toLowerCase() === lower);
    if (match) return match;
  }
  return null;
}

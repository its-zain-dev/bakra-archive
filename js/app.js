/**
 * Main application controller for Bakra Archive (أرشيف البكرة)
 * Handles hybrid Internet Archive (<video> + live captions + iframe fallback)
 * and YouTube playback, bilingual AR/EN RTL/LTR UI, CRT static transitions,
 * era & topic filtering, Live Archive discovery, saved reels drawer,
 * session history, share links, projector effects, and directional keyboard shortcuts.
 */

import {
  loadCuratedFilms,
  fetchLiveArchiveFilms,
  fetchFilmMediaInfo,
  getEmbedUrl,
  getYouTubeEmbedUrl,
  getFilmThumbnailUrl,
  getFilmSourceUrl,
  CATEGORIES,
  COLLECTIONS,
} from './archive-api.js';

import {
  getLang,
  isEnglish,
  setLang,
  t,
  formatReelCount,
  applyDocumentLanguage,
} from './i18n.js';

import { LiveCaptionController } from './captions.js';

import {
  state,
  setCuratedFilms,
  setLiveFilms,
  setSourceMode,
  getCachedLiveFilms,
  cacheLiveFilms,
  getFilteredFilms,
  matchesFilters,
  setFilter,
  resetFilters,
  hasActiveFilters,
  markFilmSeen,
  pickRandomFilm,
  getCurrentFilm,
  pushHistory,
  canGoBack,
  canGoForward,
  goBack,
  goForward,
  jumpToHistoryIndex,
  getSavedFilms,
  isFilmSaved,
  removeSavedFilm,
  toggleSavedFilm,
  clearSavedFilms,
  getVisualEffects,
  setVisualEffect,
  toggleVisualEffect,
  getCaptionMode,
  setCaptionMode,
  cycleCaptionMode,
  findFilmById,
  deriveEra,
} from './state.js';

const STATIC_FLASH_MS = 320;
const TOAST_DURATION_MS = 3000;
const MAX_VISIBLE_TOASTS = 3;

let staticFlashTimer = null;
let liveRequestToken = 0;
let playRequestToken = 0;
let mediaAbortController = null;
let activeVideoToken = 0;
let activeVideoFilm = null;
let lastCaptionStatus = { state: 'idle', count: 0 };
let lastPlaceholderKeys = null;

/** @type {Record<string, HTMLElement | null>} */
const dom = {};

const captionController = new LiveCaptionController({
  onCueChange: renderCaptionCue,
  onStatusChange: renderCaptionStatus,
});

/* ---------- DOM Caching & Helpers ---------- */

function cacheDomElements() {
  const ids = [
    'brand-logo',
    'lang-toggle',
    'btn-open-saved',
    'saved-count',
    'btn-open-about',
    'source-mode-toggle',
    'player-stage',
    'tv-bezel',
    'video-player',
    'video-iframe',
    'live-captions-overlay',
    'caption-line-ar',
    'caption-line-en',
    'player-placeholder',
    'tv-static-overlay',
    'reel-year-stamp',
    'reel-collection-badge',
    'btn-random-film',
    'btn-prev-film',
    'btn-next-film',
    'btn-save-film',
    'btn-share-film',
    'btn-theater-mode',
    'caption-mode-toggle',
    'caption-status',
    'toggle-bw',
    'toggle-crt',
    'toggle-sepia',
    'filter-decade',
    'filter-category',
    'filter-bw-only',
    'catalog-counter',
    'film-ar-title',
    'film-en-title',
    'film-meta-year',
    'film-meta-runtime',
    'film-meta-category',
    'film-meta-collection',
    'film-meta-bw',
    'film-takeaway-box',
    'film-takeaway-text',
    'film-ar-summary',
    'film-notes-label',
    'film-en-description',
    'film-archive-link',
    'film-archive-link-text',
    'session-history-strip',
    'saved-drawer',
    'btn-close-saved',
    'saved-list',
    'saved-empty-state',
    'btn-clear-saved',
    'about-modal',
    'btn-close-about',
    'toast-container',
  ];

  for (const id of ids) {
    dom[id] = document.getElementById(id);
  }
}

function getCategoryLabel(categoryKey) {
  if (!categoryKey) return t('defaultCategoryLabel');
  const entry = CATEGORIES && CATEGORIES[categoryKey];
  if (entry) {
    return isEnglish() ? entry.en || entry.ar : entry.ar || entry.en;
  }
  return String(categoryKey);
}

function getCollectionLabel(collectionKey) {
  if (!collectionKey) return t('defaultCollectionLabel');
  const entry = COLLECTIONS && COLLECTIONS[collectionKey];
  if (entry) {
    return isEnglish() ? entry.en || entry.ar : entry.ar || entry.en;
  }
  return String(collectionKey);
}

function getPrimaryTitle(film) {
  if (!film) return t('fallbackArchiveTitle');
  if (isEnglish()) {
    return film.title || film.arTitle || film.id || t('fallbackArchiveTitle');
  }
  return film.arTitle || film.title || film.id || t('fallbackArchiveTitle');
}

function getSecondaryTitle(film) {
  if (!film) return '';
  if (isEnglish()) {
    return film.arTitle && film.arTitle !== film.title ? film.arTitle : '';
  }
  return film.title || film.id || '';
}

function formatRuntimeValue(runtime) {
  if (!runtime || runtime === 'غير محدد' || runtime === 'Unknown') {
    return t('metaUnknown');
  }
  return String(runtime);
}

function isArchiveHost(hostname) {
  return hostname === 'archive.org' || hostname.endsWith('.archive.org');
}

function isYouTubeEmbedHost(hostname) {
  return (
    hostname === 'www.youtube.com' ||
    hostname === 'youtube.com' ||
    hostname === 'www.youtube-nocookie.com' ||
    hostname === 'youtube-nocookie.com'
  );
}

function isSafeEmbedUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return isArchiveHost(parsed.hostname) || isYouTubeEmbedHost(parsed.hostname);
  } catch {
    return false;
  }
}

function isSafeExternalUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return (
      isArchiveHost(parsed.hostname) ||
      isYouTubeEmbedHost(parsed.hostname) ||
      parsed.hostname === 'youtu.be'
    );
  } catch {
    return false;
  }
}

function isSafeMediaUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && isArchiveHost(parsed.hostname);
  } catch {
    return false;
  }
}

function sanitizeArchiveIdentifier(rawId) {
  if (typeof rawId !== 'string') return '';
  const trimmed = rawId.trim();
  // Archive.org & yt_<id> identifiers allow alphanumerics, underscores, hyphens, dots
  if (!trimmed || trimmed.length > 160 || !/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return '';
  }
  return trimmed;
}

/* ---------- Live Captions Rendering ---------- */

function renderCaptionCue({ en, ar, visible }) {
  const overlay = dom['live-captions-overlay'];
  const arEl = dom['caption-line-ar'];
  const enEl = dom['caption-line-en'];
  if (!overlay || !arEl || !enEl) return;

  if (!visible || (!ar && !en)) {
    overlay.hidden = true;
    arEl.textContent = '';
    arEl.hidden = true;
    enEl.textContent = '';
    enEl.hidden = true;
    return;
  }

  if (ar) {
    arEl.textContent = ar;
    arEl.hidden = false;
  } else {
    arEl.textContent = '';
    arEl.hidden = true;
  }

  if (en) {
    enEl.textContent = en;
    enEl.hidden = false;
  } else {
    enEl.textContent = '';
    enEl.hidden = true;
  }

  overlay.hidden = false;
}

function renderCaptionStatus(statusPayload = lastCaptionStatus) {
  lastCaptionStatus = statusPayload || { state: 'idle', count: 0 };
  const badge = dom['caption-status'];
  if (!badge) return;

  const { state: st, count = 0 } = lastCaptionStatus;
  badge.classList.remove('is-ready', 'is-loading', 'is-empty');

  switch (st) {
    case 'loading':
      badge.textContent = t('ccStatusLoading');
      badge.classList.add('is-loading');
      break;
    case 'translating':
      badge.textContent = t('ccStatusTranslating');
      badge.classList.add('is-loading');
      break;
    case 'ready':
      badge.textContent = t('ccStatusReady', { count });
      badge.classList.add('is-ready');
      break;
    case 'en-only':
      badge.textContent = t('ccStatusEnOnly', { count });
      badge.classList.add('is-ready');
      break;
    case 'youtube':
      badge.textContent = t('ccStatusYouTube');
      badge.classList.add('is-ready');
      break;
    case 'youtube-off':
      badge.textContent = t('ccStatusYouTubeOff');
      badge.classList.add('is-empty');
      break;
    case 'embed':
      badge.textContent = t('ccStatusEmbedFallback');
      badge.classList.add('is-empty');
      break;
    case 'unavailable':
      badge.textContent = t('ccStatusUnavailable');
      badge.classList.add('is-empty');
      break;
    case 'off':
      badge.textContent = t('ccStatusOff');
      badge.classList.add('is-empty');
      break;
    default:
      badge.textContent = t('ccStatusIdle');
      break;
  }
}

function syncCaptionModeUI() {
  const mode = getCaptionMode();
  const container = dom['caption-mode-toggle'];
  if (!container) return;

  const buttons = container.querySelectorAll('[data-cc]');
  buttons.forEach((btn) => {
    const isActive = btn.getAttribute('data-cc') === mode;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function applyCaptionMode(mode, { announce = true } = {}) {
  const prevMode = getCaptionMode();
  const nextMode = setCaptionMode(mode);
  syncCaptionModeUI();

  const current = getCurrentFilm();
  if (current && current.source === 'youtube' && current.youtubeId) {
    captionController.setYouTubeMode(nextMode);
    if (nextMode !== prevMode) {
      const iframe = dom['video-iframe'];
      const ytUrl = getYouTubeEmbedUrl(current.youtubeId, {
        captionMode: nextMode,
        lang: getLang(),
      });
      if (iframe && !iframe.hidden && isSafeEmbedUrl(ytUrl)) {
        iframe.setAttribute('src', ytUrl);
      }
    }
  } else {
    captionController.setMode(nextMode);
  }

  if (announce) {
    const toastKeyMap = {
      off: 'toastCcModeOff',
      ar: 'toastCcModeAr',
      en: 'toastCcModeEn',
      both: 'toastCcModeBoth',
    };
    showToast(t(toastKeyMap[nextMode] || 'toastCcModeBoth'), 'info');
  }
}

/* ---------- Bilingual Language Switcher ---------- */

function syncLanguageUI() {
  const lang = getLang();
  const container = dom['lang-toggle'];
  if (!container) return;

  const buttons = container.querySelectorAll('[data-lang]');
  buttons.forEach((btn) => {
    const isActive = btn.getAttribute('data-lang') === lang;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function handleLanguageChange(nextLang) {
  const normalized = nextLang === 'en' ? 'en' : 'ar';
  if (normalized === getLang()) return;

  setLang(normalized);
  syncLanguageUI();

  const current = getCurrentFilm();
  if (current) {
    renderMetadataCard(current);
  }

  updateCatalogCounter();
  updateSaveButtonState();
  renderSessionHistoryStrip();
  renderSavedDrawer();
  renderCaptionStatus(lastCaptionStatus);

  const placeholder = dom['player-placeholder'];
  if (placeholder && !placeholder.hidden && lastPlaceholderKeys) {
    showPlayerPlaceholder(lastPlaceholderKeys);
  }

  showToast(t('toastLangSwitched'), 'info');
}

/* ---------- Toast Notifications ---------- */

function showToast(message, variant = 'info') {
  const container = dom['toast-container'];
  if (!container || !message) return;

  while (container.children.length >= MAX_VISIBLE_TOASTS) {
    container.firstElementChild?.remove();
  }

  const toast = document.createElement('div');
  let variantClasses = '';
  if (variant === 'success') {
    variantClasses = ' toast-success is-success';
  } else if (variant === 'error' || variant === 'warning') {
    variantClasses = ' toast-error is-error';
  }
  toast.className = `toast${variantClasses}`;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = String(message);

  container.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => {
      toast.remove();
    }, 240);
  }, TOAST_DURATION_MS);
}

/* ---------- Placeholder & CRT Static Overlay ---------- */

function triggerStaticFlash() {
  const overlay = dom['tv-static-overlay'];
  if (!overlay) return;

  if (staticFlashTimer !== null) {
    window.clearTimeout(staticFlashTimer);
    staticFlashTimer = null;
  }

  overlay.classList.remove('is-active');
  // Force reflow so rapid consecutive switches replay cleanly
  void overlay.offsetWidth;
  overlay.classList.add('is-active');

  staticFlashTimer = window.setTimeout(() => {
    overlay.classList.remove('is-active');
    staticFlashTimer = null;
  }, STATIC_FLASH_MS);
}

function showPlayerPlaceholder({
  titleKey = null,
  subtitleKey = null,
  title = '',
  subtitle = '',
  showResetFilters = false,
}) {
  const placeholder = dom['player-placeholder'];
  if (!placeholder) return;

  lastPlaceholderKeys = { titleKey, subtitleKey, title, subtitle, showResetFilters };

  const resolvedTitle = titleKey ? t(titleKey) : title;
  const resolvedSub = subtitleKey ? t(subtitleKey) : subtitle;

  placeholder.replaceChildren();
  placeholder.hidden = false;
  placeholder.classList.remove('is-hidden');

  const heading = document.createElement('p');
  heading.className = 'placeholder-title';
  heading.textContent = resolvedTitle;
  placeholder.appendChild(heading);

  if (resolvedSub) {
    const desc = document.createElement('p');
    desc.className = 'placeholder-subtitle';
    desc.textContent = resolvedSub;
    placeholder.appendChild(desc);
  }

  if (showResetFilters) {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = t('resetFiltersBtn');
    resetBtn.addEventListener('click', handleResetFiltersAndPlay);
    placeholder.appendChild(resetBtn);
  }
}

function hidePlayerPlaceholder() {
  lastPlaceholderKeys = null;
  const placeholder = dom['player-placeholder'];
  if (!placeholder) return;
  placeholder.classList.add('is-hidden');
  placeholder.hidden = true;
}

/* ---------- URL Query Parameter Handling ---------- */

function readFilmIdFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return sanitizeArchiveIdentifier(params.get('film') || '');
  } catch {
    return '';
  }
}

function updateUrlForFilm(filmId) {
  if (!filmId) return;
  try {
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('film', filmId);
    window.history.replaceState({ filmId }, '', url.toString());
  } catch {
    // Ignore history API restrictions in sandboxed/file contexts
  }
}

function buildShareUrl(film) {
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const url = new URL(window.location.href);
      url.searchParams.set('film', film.id);
      return url.toString();
    }
  } catch {
    // Fall through to source URL
  }
  return getFilmSourceUrl(film);
}

/* ---------- Direct Film Lookup (for ?film=<id>) ---------- */

async function resolveDirectArchiveFilm(id) {
  const cleanId = sanitizeArchiveIdentifier(id);
  if (!cleanId) return null;

  // Support direct ?film=yt_<11-char-id> deep links
  const ytMatch = cleanId.match(/^yt_([A-Za-z0-9_-]{11})$/);
  if (ytMatch) {
    return {
      id: cleanId,
      source: 'youtube',
      youtubeId: ytMatch[1],
      title: `YouTube Screening (${ytMatch[1]})`,
      arTitle: `عرض مباشر من يوتيوب (${ytMatch[1]})`,
      year: null,
      era: '2000s+',
      decade: '',
      category: 'ideas',
      collection: 'youtube-deep',
      runtime: 'غير محدد',
      isBW: false,
      hasTranscript: false,
      arTakeaway: '',
      enTakeaway: '',
      description: 'Direct YouTube screening loaded via shared link.',
      arSummary: 'عرض مُحمّل مباشرةً عبر رابط مشاركة من يوتيوب.',
    };
  }

  const fallbackFilm = {
    id: cleanId,
    source: 'archive',
    youtubeId: null,
    title: cleanId,
    arTitle: `${t('fallbackArchiveTitle')}: ${cleanId}`,
    year: null,
    era: '',
    decade: '',
    category: 'ideas',
    collection: 'prelinger',
    runtime: 'غير محدد',
    isBW: false,
    hasTranscript: false,
    arTakeaway: '',
    enTakeaway: '',
    description: 'Archival film loaded directly via Internet Archive identifier.',
    arSummary: 'عرض نادر مُحمّل مباشرةً عبر معرّفه في أرشيف الإنترنت المفتوح.',
  };

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`https://archive.org/metadata/${encodeURIComponent(cleanId)}`, {
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!response.ok) return fallbackFilm;
    const data = await response.json();
    const meta = data && data.metadata;
    if (!meta || typeof meta !== 'object') return fallbackFilm;

    const rawTitle = Array.isArray(meta.title) ? meta.title[0] : meta.title;
    const rawDesc = Array.isArray(meta.description) ? meta.description[0] : meta.description;
    const rawYear = Array.isArray(meta.year) ? meta.year[0] : meta.year || meta.date;
    const parsedYear = rawYear ? Number.parseInt(String(rawYear).slice(0, 4), 10) : NaN;
    const year = Number.isFinite(parsedYear) && parsedYear >= 1890 && parsedYear <= 2030 ? parsedYear : null;
    const decade = year ? `${Math.floor(year / 10) * 10}s` : '';
    const era = deriveEra({ year, decade });

    const rawCollections = Array.isArray(meta.collection) ? meta.collection : [meta.collection];
    const knownCollection =
      rawCollections.find((col) => col && COLLECTIONS && COLLECTIONS[col]) ||
      rawCollections[0] ||
      'prelinger';

    const cleanDesc = rawDesc
      ? String(rawDesc).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 360)
      : fallbackFilm.description;

    return {
      ...fallbackFilm,
      title: rawTitle ? String(rawTitle).trim() : fallbackFilm.title,
      arTitle: rawTitle ? String(rawTitle).trim() : fallbackFilm.arTitle,
      year,
      era,
      decade,
      collection: String(knownCollection),
      runtime: meta.runtime ? String(meta.runtime) : 'غير محدد',
      isBW: Boolean(year && year < 1965),
      description: cleanDesc,
    };
  } catch {
    return fallbackFilm;
  }
}

/* ---------- Core Playback & Rendering ---------- */

function renderMetadataCard(film) {
  if (!film) return;
  const enMode = isEnglish();

  if (dom['reel-year-stamp']) {
    dom['reel-year-stamp'].textContent = film.year ? String(film.year) : 'ARCHIVE';
  }

  if (dom['reel-collection-badge']) {
    const colEntry = COLLECTIONS && COLLECTIONS[film.collection];
    dom['reel-collection-badge'].textContent =
      (colEntry && (colEntry.en || colEntry.ar)) || String(film.collection || 'Archive Vault');
  }

  // Primary & Secondary titles adapted to UI language
  const primaryTitleEl = dom['film-ar-title'];
  const secondaryTitleEl = dom['film-en-title'];
  if (primaryTitleEl) {
    primaryTitleEl.textContent = getPrimaryTitle(film);
    primaryTitleEl.setAttribute('dir', enMode ? 'ltr' : 'rtl');
  }
  if (secondaryTitleEl) {
    const secTitle = getSecondaryTitle(film);
    secondaryTitleEl.textContent = secTitle;
    secondaryTitleEl.setAttribute('dir', enMode ? 'rtl' : 'ltr');
    secondaryTitleEl.hidden = !secTitle;
  }

  // Metadata ledger
  if (dom['film-meta-year']) {
    dom['film-meta-year'].textContent = film.year ? String(film.year) : t('metaUnknown');
  }
  if (dom['film-meta-runtime']) {
    dom['film-meta-runtime'].textContent = formatRuntimeValue(film.runtime);
  }
  if (dom['film-meta-category']) {
    dom['film-meta-category'].textContent = getCategoryLabel(film.category);
  }
  if (dom['film-meta-collection']) {
    dom['film-meta-collection'].textContent = getCollectionLabel(film.collection);
  }
  if (dom['film-meta-bw']) {
    dom['film-meta-bw'].textContent = film.isBW ? t('metaBw') : t('metaColor');
  }

  // Key Takeaway Callout
  const takeawayBox = dom['film-takeaway-box'];
  const takeawayText = dom['film-takeaway-text'];
  if (takeawayBox && takeawayText) {
    const primaryTakeaway = enMode
      ? film.enTakeaway || film.arTakeaway || ''
      : film.arTakeaway || film.enTakeaway || '';
    if (primaryTakeaway.trim()) {
      takeawayText.textContent = primaryTakeaway.trim();
      const takeawayDir = enMode
        ? film.enTakeaway
          ? 'ltr'
          : 'rtl'
        : film.arTakeaway
          ? 'rtl'
          : 'ltr';
      takeawayText.setAttribute('dir', takeawayDir);
      takeawayBox.hidden = false;
    } else {
      takeawayText.textContent = '';
      takeawayBox.hidden = true;
    }
  }

  // Main Summary + Secondary Language Archival Notes
  const summaryEl = dom['film-ar-summary'];
  const notesLabelEl = dom['film-notes-label'];
  const notesDescEl = dom['film-en-description'];

  if (enMode) {
    if (summaryEl) {
      summaryEl.textContent = film.description || film.arSummary || t('fallbackArchiveDesc');
      summaryEl.setAttribute('dir', film.description ? 'ltr' : 'rtl');
    }
    if (notesLabelEl) {
      notesLabelEl.textContent = t('cardArNotesLabel');
      notesLabelEl.setAttribute('dir', 'rtl');
    }
    if (notesDescEl) {
      notesDescEl.textContent = film.arSummary || t('fallbackArchiveDesc');
      notesDescEl.setAttribute('dir', 'rtl');
    }
  } else {
    if (summaryEl) {
      summaryEl.textContent = film.arSummary || film.description || t('fallbackArchiveDesc');
      summaryEl.setAttribute('dir', film.arSummary ? 'rtl' : 'ltr');
    }
    if (notesLabelEl) {
      notesLabelEl.textContent = t('cardEnNotesLabel');
      notesLabelEl.setAttribute('dir', 'ltr');
    }
    if (notesDescEl) {
      notesDescEl.textContent = film.description || t('fallbackArchiveDesc');
      notesDescEl.setAttribute('dir', 'ltr');
    }
  }

  // External Source Link (Internet Archive or YouTube)
  const archiveLink = dom['film-archive-link'];
  const archiveLinkText = dom['film-archive-link-text'];
  if (archiveLink) {
    const sourceUrl = getFilmSourceUrl(film);
    if (isSafeExternalUrl(sourceUrl)) {
      archiveLink.setAttribute('href', sourceUrl);
    }
  }
  if (archiveLinkText) {
    archiveLinkText.textContent =
      film.source === 'youtube' ? t('youtubeSourceLink') : t('archiveSourceLink');
  }
}

function updateSaveButtonState() {
  const btn = dom['btn-save-film'];
  if (!btn) return;
  const current = getCurrentFilm();
  const saved = Boolean(current && isFilmSaved(current.id));
  btn.classList.toggle('is-saved', saved);
  btn.setAttribute('aria-pressed', String(saved));
  btn.setAttribute('title', saved ? t('btnUnsaveTitle') : t('btnSaveTitle'));

  const labelEl = btn.querySelector('.save-btn-label, [data-save-label], .btn-label');
  if (labelEl) {
    labelEl.textContent = saved ? t('btnSaved') : t('btnSave');
  }
}

function updateHistoryControls() {
  const prevBtn = dom['btn-prev-film'];
  const nextBtn = dom['btn-next-film'];
  if (prevBtn) {
    prevBtn.disabled = !canGoBack();
  }
  if (nextBtn) {
    nextBtn.disabled = !canGoForward();
  }
}

function renderSessionHistoryStrip() {
  const strip = dom['session-history-strip'];
  if (!strip) return;

  strip.replaceChildren();

  // Keep empty so CSS :empty::after placeholder renders cleanly
  if (state.history.length === 0) {
    return;
  }

  // Render newest first so the viewer sees their most recent watched reels immediately
  for (let i = state.history.length - 1; i >= 0; i -= 1) {
    const film = state.history[i];
    const isActive = i === state.historyIndex;

    const itemBtn = document.createElement('button');
    itemBtn.type = 'button';
    itemBtn.className = isActive ? 'history-item is-current is-active' : 'history-item';
    itemBtn.setAttribute('role', 'listitem');
    itemBtn.dataset.historyIndex = String(i);
    if (isActive) {
      itemBtn.setAttribute('aria-current', 'true');
    }

    const img = document.createElement('img');
    img.className = 'history-thumb';
    img.src = getFilmThumbnailUrl(film);
    img.alt = getPrimaryTitle(film);
    img.loading = 'lazy';
    img.decoding = 'async';

    const metaWrap = document.createElement('span');
    metaWrap.className = 'history-meta';

    const titleEl = document.createElement('span');
    titleEl.className = 'history-title';
    titleEl.textContent = getPrimaryTitle(film);
    metaWrap.appendChild(titleEl);

    if (film.year) {
      const yearBadge = document.createElement('span');
      yearBadge.className = 'history-year';
      yearBadge.setAttribute('dir', 'ltr');
      yearBadge.textContent = String(film.year);
      metaWrap.appendChild(yearBadge);
    }

    itemBtn.appendChild(img);
    itemBtn.appendChild(metaWrap);

    itemBtn.addEventListener('click', () => {
      const targetFilm = jumpToHistoryIndex(i);
      if (targetFilm) {
        playFilm(targetFilm, { pushToHistory: false, updateUrl: true, flashStatic: true });
      }
    });

    strip.appendChild(itemBtn);
  }
}

function stopActiveMedia() {
  if (mediaAbortController) {
    mediaAbortController.abort();
    mediaAbortController = null;
  }

  activeVideoToken = 0;
  activeVideoFilm = null;

  const video = dom['video-player'];
  if (video) {
    try {
      video.pause();
    } catch {
      // Ignore pause errors on unloaded media
    }
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    video.hidden = true;
  }

  const iframe = dom['video-iframe'];
  if (iframe) {
    iframe.setAttribute('src', 'about:blank');
    iframe.hidden = true;
  }

  captionController.resetInternal();
  renderCaptionCue({ en: '', ar: '', visible: false });
}

function activateArchiveIframeFallback(film, token) {
  if (token !== playRequestToken) return;

  const video = dom['video-player'];
  if (video) {
    try {
      video.pause();
    } catch {
      // Ignore pause errors
    }
    video.removeAttribute('src');
    video.load();
    video.hidden = true;
  }

  const iframe = dom['video-iframe'];
  if (iframe) {
    const embedUrl = getEmbedUrl(film.id);
    if (isSafeEmbedUrl(embedUrl)) {
      iframe.setAttribute('src', embedUrl);
      iframe.setAttribute('title', getPrimaryTitle(film));
      iframe.hidden = false;
    }
  }

  captionController.setEmbedFallback();
}

async function playFilm(film, { pushToHistory = true, updateUrl = true, flashStatic = true } = {}) {
  if (!film || !film.id) return;

  const token = ++playRequestToken;

  if (flashStatic) {
    triggerStaticFlash();
  }

  hidePlayerPlaceholder();
  stopActiveMedia();

  markFilmSeen(film.id);
  if (pushToHistory) {
    pushHistory(film);
  }

  renderMetadataCard(film);
  updateSaveButtonState();
  updateHistoryControls();
  renderSessionHistoryStrip();

  if (updateUrl) {
    updateUrlForFilm(film.id);
  }

  const video = dom['video-player'];
  const iframe = dom['video-iframe'];

  // Branch 1: YouTube Embed Screening
  if (film.source === 'youtube' && film.youtubeId) {
    if (video) video.hidden = true;
    if (iframe) {
      const ytUrl = getYouTubeEmbedUrl(film.youtubeId, {
        captionMode: getCaptionMode(),
        lang: getLang(),
      });
      if (isSafeEmbedUrl(ytUrl)) {
        iframe.setAttribute('src', ytUrl);
        iframe.setAttribute('title', getPrimaryTitle(film));
        iframe.hidden = false;
      }
    }
    captionController.setYouTubeMode(getCaptionMode());
    return;
  }

  // Branch 2: Internet Archive Hybrid Playback (Native <video> + Live Captions, iframe fallback)
  mediaAbortController = new AbortController();
  const { signal } = mediaAbortController;
  renderCaptionStatus({ state: 'loading', count: 0 });

  let mediaInfo = null;
  try {
    mediaInfo = await fetchFilmMediaInfo(film.id, signal);
  } catch {
    if (token !== playRequestToken || signal.aborted) return;
    mediaInfo = null;
  }

  if (token !== playRequestToken || signal.aborted) return;

  if (video && mediaInfo && mediaInfo.mp4Url && isSafeMediaUrl(mediaInfo.mp4Url)) {
    if (iframe) {
      iframe.setAttribute('src', 'about:blank');
      iframe.hidden = true;
    }

    activeVideoToken = token;
    activeVideoFilm = film;

    const poster = mediaInfo.posterUrl || getFilmThumbnailUrl(film);
    if (poster) {
      video.setAttribute('poster', poster);
    }
    video.hidden = false;
    video.src = mediaInfo.mp4Url;
    video.play().catch(() => {
      // Autoplay may be blocked by browser policy; controls remain ready
    });

    captionController.setMode(getCaptionMode());
    captionController.loadForFilm(film.id, mediaInfo.subtitleUrls || []);
  } else {
    activateArchiveIframeFallback(film, token);
  }
}

function playNextRandomFilm({ announceEmpty = true } = {}) {
  const current = getCurrentFilm();
  const nextFilm = pickRandomFilm(current ? current.id : null);

  if (!nextFilm) {
    if (announceEmpty) {
      showPlayerPlaceholder({
        titleKey: 'emptyFilterTitle',
        subtitleKey: 'emptyFilterSub',
        showResetFilters: true,
      });
      showToast(t('toastNoMatches'), 'warning');
    }
    return false;
  }

  playFilm(nextFilm, { pushToHistory: true, updateUrl: true, flashStatic: true });
  return true;
}

/* ---------- Filters & Catalog Counter ---------- */

function syncFilterButtonsUI() {
  const decadeContainer = dom['filter-decade'];
  if (decadeContainer) {
    const buttons = decadeContainer.querySelectorAll('[data-era], [data-decade]');
    buttons.forEach((btn) => {
      const val = btn.getAttribute('data-era') || btn.getAttribute('data-decade');
      const isActive = val === state.filters.decade;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  const categoryContainer = dom['filter-category'];
  if (categoryContainer) {
    const buttons = categoryContainer.querySelectorAll('[data-category]');
    buttons.forEach((btn) => {
      const isActive = btn.getAttribute('data-category') === state.filters.category;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  const bwControl = dom['filter-bw-only'];
  if (bwControl) {
    if (bwControl.tagName === 'INPUT') {
      bwControl.checked = state.filters.bwOnly;
      const wrapper = bwControl.closest('label');
      if (wrapper) {
        wrapper.classList.toggle('is-active', state.filters.bwOnly);
      }
    } else {
      bwControl.classList.toggle('is-active', state.filters.bwOnly);
      bwControl.setAttribute('aria-pressed', String(state.filters.bwOnly));
    }
  }
}

function updateCatalogCounter() {
  const counter = dom['catalog-counter'];
  if (!counter) return;

  if (state.isLoadingLive) {
    counter.textContent = t('catalogFetchingLive');
    return;
  }

  const count = getFilteredFilms().length;
  counter.textContent = formatReelCount(count);
}

async function applyFilterChange({ refetchLiveIfNeeded = false } = {}) {
  syncFilterButtonsUI();

  if (state.sourceMode === 'live' && refetchLiveIfNeeded) {
    const ok = await loadLiveCatalogForCurrentFilters({ silentFallback: false });
    if (!ok) return;
  }

  updateCatalogCounter();

  const matching = getFilteredFilms();
  if (matching.length === 0) {
    showPlayerPlaceholder({
      titleKey: 'emptyFilterTitle',
      subtitleKey: 'emptyFilterSub',
      showResetFilters: true,
    });
    return;
  }

  const current = getCurrentFilm();
  if (!current || !matchesFilters(current, state.filters)) {
    playNextRandomFilm({ announceEmpty: false });
  } else {
    hidePlayerPlaceholder();
  }
}

function handleResetFiltersAndPlay() {
  resetFilters();
  applyFilterChange({ refetchLiveIfNeeded: state.sourceMode === 'live' });
  showToast(t('toastFiltersReset'), 'info');
}

/* ---------- Source Mode (Curated vs Live Archive.org) ---------- */

function syncSourceModeUI() {
  const toggleContainer = dom['source-mode-toggle'];
  if (!toggleContainer) return;

  const buttons = toggleContainer.querySelectorAll('[data-source]');
  buttons.forEach((btn) => {
    const mode = btn.getAttribute('data-source');
    const isActive = mode === state.sourceMode;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

async function loadLiveCatalogForCurrentFilters({ silentFallback = false } = {}) {
  const { decade: era, category } = state.filters;
  const cached = getCachedLiveFilms(era, category);

  if (cached && cached.length > 0) {
    setLiveFilms(cached);
    updateCatalogCounter();
    return true;
  }

  const token = ++liveRequestToken;
  state.isLoadingLive = true;
  updateCatalogCounter();

  if (!silentFallback) {
    showToast(t('toastLiveSearching'), 'info');
  }

  try {
    const films = await fetchLiveArchiveFilms({
      era,
      category,
      rows: 30,
    });

    // Ignore stale response if user switched back to curated or changed filters
    if (token !== liveRequestToken || state.sourceMode !== 'live') {
      state.isLoadingLive = false;
      updateCatalogCounter();
      return false;
    }

    state.isLoadingLive = false;

    if (!Array.isArray(films) || films.length === 0) {
      setLiveFilms([]);
      updateCatalogCounter();
      showToast(t('toastLiveEmpty'), 'warning');
      showPlayerPlaceholder({
        titleKey: 'emptyLiveTitle',
        subtitleKey: 'emptyLiveSub',
        showResetFilters: true,
      });
      return true;
    }

    cacheLiveFilms(era, category, films);
    setLiveFilms(films);
    updateCatalogCounter();
    showToast(t('toastLiveFound', { count: films.length }), 'success');
    return true;
  } catch {
    if (token !== liveRequestToken) return false;
    state.isLoadingLive = false;
    setSourceMode('curated');
    syncSourceModeUI();
    updateCatalogCounter();
    showToast(t('toastLiveError'), 'warning');
    return false;
  }
}

async function switchSourceMode(nextMode) {
  if (nextMode !== 'curated' && nextMode !== 'live') return;
  if (nextMode === state.sourceMode && !state.isLoadingLive) return;

  setSourceMode(nextMode);
  syncSourceModeUI();

  if (nextMode === 'curated') {
    liveRequestToken += 1;
    state.isLoadingLive = false;
    updateCatalogCounter();
    const current = getCurrentFilm();
    if (!current || !matchesFilters(current, state.filters)) {
      playNextRandomFilm({ announceEmpty: true });
    } else {
      hidePlayerPlaceholder();
    }
    showToast(t('toastSwitchedCurated'), 'info');
    return;
  }

  const ok = await loadLiveCatalogForCurrentFilters({ silentFallback: false });
  if (ok && state.sourceMode === 'live') {
    const matching = getFilteredFilms();
    if (matching.length > 0) {
      playNextRandomFilm({ announceEmpty: false });
    }
  }
}

/* ---------- Visual Effects & Theater Mode ---------- */

function applyVisualEffectsUI() {
  const effects = getVisualEffects();
  const bezel = dom['tv-bezel'];
  const stage = dom['player-stage'];

  if (bezel) {
    bezel.classList.toggle('filter-bw', effects.bw);
    bezel.classList.toggle('filter-crt', effects.crt);
    bezel.classList.toggle('filter-sepia', effects.sepia);
  }

  if (stage) {
    stage.classList.toggle('theater-mode', effects.theater);
  }
  document.body.classList.toggle('theater-mode', effects.theater);

  const toggleMap = [
    ['toggle-bw', effects.bw],
    ['toggle-crt', effects.crt],
    ['toggle-sepia', effects.sepia],
    ['btn-theater-mode', effects.theater],
  ];

  for (const [id, isOn] of toggleMap) {
    const btn = dom[id];
    if (btn) {
      btn.classList.toggle('is-active', isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    }
  }
}

function handleToggleEffect(effectKey, toastKeyOn, toastKeyOff) {
  const isOn = toggleVisualEffect(effectKey);
  applyVisualEffectsUI();
  if (toastKeyOn && toastKeyOff) {
    showToast(isOn ? t(toastKeyOn) : t(toastKeyOff), 'info');
  }
}

/* ---------- Saved Reels Drawer ---------- */

function renderSavedDrawer() {
  const saved = getSavedFilms();
  const countEl = dom['saved-count'];
  const listEl = dom['saved-list'];
  const emptyEl = dom['saved-empty-state'];
  const clearBtn = dom['btn-clear-saved'];

  if (countEl) {
    countEl.textContent = String(saved.length);
    countEl.classList.toggle('has-items', saved.length > 0);
  }

  if (clearBtn) {
    clearBtn.disabled = saved.length === 0;
    clearBtn.hidden = saved.length === 0;
  }

  if (emptyEl) {
    emptyEl.hidden = saved.length > 0;
    emptyEl.classList.toggle('is-hidden', saved.length > 0);
  }

  if (!listEl) return;
  listEl.replaceChildren();

  const enMode = isEnglish();

  for (const film of saved) {
    const item = document.createElement('li');
    item.className = 'saved-item';
    item.dataset.filmId = film.id;

    const img = document.createElement('img');
    img.className = 'saved-thumb';
    img.src = getFilmThumbnailUrl(film);
    img.alt = getPrimaryTitle(film);
    img.loading = 'lazy';
    img.decoding = 'async';

    const info = document.createElement('div');
    info.className = 'saved-info';

    const primaryTitle = document.createElement('h3');
    primaryTitle.className = 'saved-title-ar';
    primaryTitle.textContent = getPrimaryTitle(film);

    const secondaryTitle = document.createElement('p');
    secondaryTitle.className = 'saved-title-en';
    secondaryTitle.setAttribute('dir', enMode ? 'rtl' : 'ltr');
    secondaryTitle.textContent = getSecondaryTitle(film);

    const meta = document.createElement('span');
    meta.className = 'saved-meta';
    const yearText = film.year ? String(film.year) : t('archiveBadgeFallback');
    meta.textContent = `${yearText} · ${getCategoryLabel(film.category)}`;

    const actions = document.createElement('div');
    actions.className = 'saved-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'saved-play-btn';
    playBtn.textContent = t('drawerPlay');
    playBtn.addEventListener('click', () => {
      playFilm(film, { pushToHistory: true, updateUrl: true, flashStatic: true });
      closeSavedDrawer();
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'saved-remove-btn';
    removeBtn.textContent = t('drawerRemove');
    removeBtn.setAttribute('aria-label', `${t('drawerRemove')} ${getPrimaryTitle(film)}`);
    removeBtn.addEventListener('click', () => {
      removeSavedFilm(film.id);
      renderSavedDrawer();
      updateSaveButtonState();
      showToast(t('toastRemoved'), 'info');
    });

    actions.appendChild(playBtn);
    actions.appendChild(removeBtn);

    info.appendChild(primaryTitle);
    if (secondaryTitle.textContent) {
      info.appendChild(secondaryTitle);
    }
    info.appendChild(meta);
    info.appendChild(actions);

    item.appendChild(img);
    item.appendChild(info);
    listEl.appendChild(item);
  }
}

function isSavedDrawerOpen() {
  return Boolean(dom['saved-drawer'] && dom['saved-drawer'].classList.contains('is-open'));
}

function openSavedDrawer() {
  const drawer = dom['saved-drawer'];
  if (!drawer) return;
  closeAboutModal();
  renderSavedDrawer();
  drawer.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
  dom['btn-open-saved']?.setAttribute('aria-expanded', 'true');
  document.body.classList.add('drawer-open');
}

function closeSavedDrawer() {
  const drawer = dom['saved-drawer'];
  if (!drawer) return;
  drawer.classList.remove('is-open');
  drawer.setAttribute('aria-hidden', 'true');
  dom['btn-open-saved']?.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('drawer-open');
}

/* ---------- About / Shortcuts Modal ---------- */

function isAboutModalOpen() {
  return Boolean(dom['about-modal'] && dom['about-modal'].classList.contains('is-open'));
}

function openAboutModal() {
  const modal = dom['about-modal'];
  if (!modal) return;
  closeSavedDrawer();
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function closeAboutModal() {
  const modal = dom['about-modal'];
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

/* ---------- Save & Share Actions ---------- */

function handleToggleSaveCurrentFilm() {
  const current = getCurrentFilm();
  if (!current) {
    showToast(t('toastNoCurrentReel'), 'warning');
    return;
  }

  const nowSaved = toggleSavedFilm(current);
  updateSaveButtonState();
  renderSavedDrawer();
  showToast(nowSaved ? t('toastSaved') : t('toastRemoved'), 'success');
}

async function copyTextWithFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

async function handleShareCurrentFilm() {
  const current = getCurrentFilm();
  if (!current) {
    showToast(t('toastNoCurrentReel'), 'warning');
    return;
  }

  const shareUrl = buildShareUrl(current);
  const copied = await copyTextWithFallback(shareUrl);
  if (copied) {
    showToast(t('toastCopiedLink'), 'success');
  } else {
    showToast(t('toastCopyFallback'), 'warning');
  }
}

/* ---------- History Navigation Actions ---------- */

function handlePrevFilm() {
  const prev = goBack();
  if (prev) {
    playFilm(prev, { pushToHistory: false, updateUrl: true, flashStatic: true });
  }
}

function handleNextFilm() {
  const next = goForward();
  if (next) {
    playFilm(next, { pushToHistory: false, updateUrl: true, flashStatic: true });
  }
}

/* ---------- Keyboard Shortcuts ---------- */

function isTypingTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(target.isContentEditable);
}

function handleKeydown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.code === 'Escape' || event.key === 'Escape') {
    if (isAboutModalOpen()) {
      closeAboutModal();
      return;
    }
    if (isSavedDrawerOpen()) {
      closeSavedDrawer();
      return;
    }
    if (getVisualEffects().theater) {
      setVisualEffect('theater', false);
      applyVisualEffectsUI();
      showToast(t('toastTheaterOff'), 'info');
    }
    return;
  }

  // Disable playback shortcuts when typing or while drawer/modal is open
  if (isTypingTarget(event.target) || isAboutModalOpen() || isSavedDrawerOpen()) {
    return;
  }

  const targetEl = event.target instanceof HTMLElement ? event.target : null;
  const videoFocused = Boolean(dom['video-player'] && targetEl === dom['video-player']);

  switch (event.code) {
    case 'Space':
      // Let native HTML5 <video> handle Space (play/pause) when video itself is focused
      if (videoFocused) return;
      // Avoid double-triggering focused buttons
      if (targetEl && targetEl.tagName === 'BUTTON') return;
      event.preventDefault();
      playNextRandomFilm({ announceEmpty: true });
      break;
    case 'KeyR':
      event.preventDefault();
      playNextRandomFilm({ announceEmpty: true });
      break;
    case 'KeyV':
      event.preventDefault();
      applyCaptionMode(cycleCaptionMode(), { announce: true });
      break;
    case 'ArrowRight':
      if (videoFocused) return;
      if (isEnglish()) {
        // LTR: Right moves forward (Next)
        if (canGoForward()) {
          event.preventDefault();
          handleNextFilm();
        }
      } else {
        // RTL: Right moves backward (Previous)
        if (canGoBack()) {
          event.preventDefault();
          handlePrevFilm();
        }
      }
      break;
    case 'ArrowLeft':
      if (videoFocused) return;
      if (isEnglish()) {
        // LTR: Left moves backward (Previous)
        if (canGoBack()) {
          event.preventDefault();
          handlePrevFilm();
        }
      } else {
        // RTL: Left moves forward (Next)
        if (canGoForward()) {
          event.preventDefault();
          handleNextFilm();
        }
      }
      break;
    case 'KeyS':
      event.preventDefault();
      handleToggleSaveCurrentFilm();
      break;
    case 'KeyB':
      event.preventDefault();
      handleToggleEffect('bw', 'toastBwOn', 'toastBwOff');
      break;
    case 'KeyC':
      event.preventDefault();
      handleToggleEffect('crt', 'toastCrtOn', 'toastCrtOff');
      break;
    case 'KeyT':
      event.preventDefault();
      handleToggleEffect('theater', 'toastTheaterOn', 'toastTheaterOff');
      break;
    default:
      break;
  }
}

/* ---------- Event Listeners ---------- */

function bindEvents() {
  // Native HTML5 <video> captions sync & seamless iframe error fallback
  const video = dom['video-player'];
  if (video) {
    const syncVideoCaptions = () => {
      if (!video.hidden) {
        captionController.syncTime(video.currentTime);
      }
    };
    video.addEventListener('timeupdate', syncVideoCaptions);
    video.addEventListener('seeked', syncVideoCaptions);
    video.addEventListener('error', () => {
      if (!video.hidden && activeVideoFilm && activeVideoToken === playRequestToken) {
        activateArchiveIframeFallback(activeVideoFilm, activeVideoToken);
      }
    });
  }

  // Brand logo resets filters and loads a fresh random reel
  if (dom['brand-logo']) {
    dom['brand-logo'].addEventListener('click', (event) => {
      event.preventDefault();
      const hadFilters = hasActiveFilters();
      resetFilters();
      if (state.sourceMode !== 'curated') {
        setSourceMode('curated');
        syncSourceModeUI();
      }
      syncFilterButtonsUI();
      updateCatalogCounter();
      playNextRandomFilm({ announceEmpty: true });
      if (hadFilters) {
        showToast(t('toastHomeReset'), 'info');
      }
    });
  }

  // Language switcher (AR / EN)
  dom['lang-toggle']?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-lang]') : null;
    if (!btn) return;
    const lang = btn.getAttribute('data-lang');
    if (lang) {
      handleLanguageChange(lang);
    }
  });

  // Live Captions mode switcher
  dom['caption-mode-toggle']?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-cc]') : null;
    if (!btn) return;
    const mode = btn.getAttribute('data-cc');
    if (mode && mode !== getCaptionMode()) {
      applyCaptionMode(mode, { announce: true });
    }
  });

  // Header controls
  dom['btn-open-saved']?.addEventListener('click', openSavedDrawer);
  dom['btn-close-saved']?.addEventListener('click', closeSavedDrawer);
  dom['btn-open-about']?.addEventListener('click', openAboutModal);
  dom['btn-close-about']?.addEventListener('click', closeAboutModal);

  dom['btn-clear-saved']?.addEventListener('click', () => {
    if (clearSavedFilms()) {
      renderSavedDrawer();
      updateSaveButtonState();
      showToast(t('toastClearedSaved'), 'info');
    }
  });

  // Close overlays when clicking backdrop
  dom['saved-drawer']?.addEventListener('click', (event) => {
    if (event.target === dom['saved-drawer']) {
      closeSavedDrawer();
    }
  });
  dom['about-modal']?.addEventListener('click', (event) => {
    if (event.target === dom['about-modal']) {
      closeAboutModal();
    }
  });

  // Source mode toggle (curated vs live Archive.org)
  dom['source-mode-toggle']?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-source]') : null;
    if (!btn) return;
    const mode = btn.getAttribute('data-source');
    if (mode) {
      switchSourceMode(mode);
    }
  });

  // Primary player controls
  dom['btn-random-film']?.addEventListener('click', () => {
    playNextRandomFilm({ announceEmpty: true });
  });
  dom['btn-prev-film']?.addEventListener('click', handlePrevFilm);
  dom['btn-next-film']?.addEventListener('click', handleNextFilm);
  dom['btn-save-film']?.addEventListener('click', handleToggleSaveCurrentFilm);
  dom['btn-share-film']?.addEventListener('click', handleShareCurrentFilm);
  dom['btn-theater-mode']?.addEventListener('click', () => {
    handleToggleEffect('theater', 'toastTheaterOn', 'toastTheaterOff');
  });

  // Visual projector effects
  dom['toggle-bw']?.addEventListener('click', () => {
    handleToggleEffect('bw', 'toastBwOn', 'toastBwOff');
  });
  dom['toggle-crt']?.addEventListener('click', () => {
    handleToggleEffect('crt', 'toastCrtOn', 'toastCrtOff');
  });
  dom['toggle-sepia']?.addEventListener('click', () => {
    handleToggleEffect('sepia', 'toastSepiaOn', 'toastSepiaOff');
  });

  // Era / Decade filter
  dom['filter-decade']?.addEventListener('click', (event) => {
    const btn =
      event.target instanceof Element ? event.target.closest('[data-era], [data-decade]') : null;
    if (!btn) return;
    const era = btn.getAttribute('data-era') || btn.getAttribute('data-decade') || 'all';
    if (era === state.filters.decade) return;
    setFilter('decade', era);
    applyFilterChange({ refetchLiveIfNeeded: true });
  });

  // Category filter
  dom['filter-category']?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-category]') : null;
    if (!btn) return;
    const category = btn.getAttribute('data-category') || 'all';
    if (category === state.filters.category) return;
    setFilter('category', category);
    applyFilterChange({ refetchLiveIfNeeded: true });
  });

  // B&W only filter (supports both checkbox input and toggle button)
  const bwFilterEl = dom['filter-bw-only'];
  if (bwFilterEl) {
    if (bwFilterEl.tagName === 'INPUT') {
      bwFilterEl.addEventListener('change', () => {
        setFilter('bwOnly', bwFilterEl.checked);
        applyFilterChange({ refetchLiveIfNeeded: false });
      });
    } else {
      bwFilterEl.addEventListener('click', () => {
        setFilter('bwOnly', !state.filters.bwOnly);
        applyFilterChange({ refetchLiveIfNeeded: false });
      });
    }
  }

  // Global keyboard shortcuts
  document.addEventListener('keydown', handleKeydown);
}

/* ---------- App Bootstrap ---------- */

async function init() {
  cacheDomElements();
  applyDocumentLanguage();
  syncLanguageUI();
  syncCaptionModeUI();
  captionController.setMode(getCaptionMode());
  renderCaptionStatus({ state: 'idle', count: 0 });
  applyVisualEffectsUI();
  syncSourceModeUI();
  syncFilterButtonsUI();
  renderSavedDrawer();
  updateHistoryControls();
  renderSessionHistoryStrip();
  bindEvents();

  showPlayerPlaceholder({
    titleKey: 'placeholderInitTitle',
    subtitleKey: 'placeholderInitSub',
  });

  try {
    const curated = await loadCuratedFilms();
    setCuratedFilms(curated);
    updateCatalogCounter();
  } catch {
    setCuratedFilms([]);
    updateCatalogCounter();
    showPlayerPlaceholder({
      titleKey: 'loadErrorTitle',
      subtitleKey: 'loadErrorSub',
    });
    showToast(t('toastLoadCatalogErr'), 'warning');
  }

  const requestedFilmId = readFilmIdFromUrl();
  if (requestedFilmId) {
    const existing = findFilmById(requestedFilmId);
    if (existing) {
      playFilm(existing, { pushToHistory: true, updateUrl: true, flashStatic: true });
      return;
    }

    const directFilm = await resolveDirectArchiveFilm(requestedFilmId);
    if (directFilm) {
      playFilm(directFilm, { pushToHistory: true, updateUrl: true, flashStatic: true });
      return;
    }
  }

  if (getFilteredFilms().length > 0) {
    playNextRandomFilm({ announceEmpty: false });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}

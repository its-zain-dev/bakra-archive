/**
 * Main application controller for Bakra Archive (أرشيف البكرة)
 * Handles Archive.org playback, CRT static reel transitions, filtering,
 * Live Archive discovery, saved reels drawer, session history, share links,
 * visual projector effects, and RTL-aware keyboard shortcuts.
 */

import {
  loadCuratedFilms,
  fetchLiveArchiveFilms,
  getEmbedUrl,
  getDetailsUrl,
  getThumbnailUrl,
  CATEGORIES,
  COLLECTIONS,
} from './archive-api.js';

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
  findFilmById,
} from './state.js';

const STATIC_FLASH_MS = 320;
const TOAST_DURATION_MS = 3000;
const MAX_VISIBLE_TOASTS = 3;

let staticFlashTimer = null;
let liveRequestToken = 0;

/** @type {Record<string, HTMLElement | null>} */
const dom = {};

/* ---------- DOM Caching & Helpers ---------- */

function cacheDomElements() {
  const ids = [
    'brand-logo',
    'btn-open-saved',
    'saved-count',
    'btn-open-about',
    'source-mode-toggle',
    'player-stage',
    'tv-bezel',
    'video-iframe',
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
    'film-ar-summary',
    'film-en-description',
    'film-archive-link',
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
  if (!categoryKey) return 'وثائقي تعليمي';
  const entry = CATEGORIES && CATEGORIES[categoryKey];
  if (entry && entry.ar) return entry.ar;
  return String(categoryKey);
}

function getCollectionLabel(collectionKey) {
  if (!collectionKey) return 'أرشيف الإنترنت';
  const entry = COLLECTIONS && COLLECTIONS[collectionKey];
  if (entry && entry.ar) return entry.ar;
  if (entry && entry.en) return entry.en;
  return String(collectionKey);
}

function formatArabicReelCount(count) {
  if (count === 0) return 'لا توجد بكرات مطابقة';
  if (count === 1) return 'بكرة واحدة متاحة';
  if (count === 2) return 'بكرتان متاحتان';
  if (count >= 3 && count <= 10) return `${count} بكرات متاحة`;
  return `${count} بكرة متاحة`;
}

function isSafeArchiveUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('archive.org');
  } catch {
    return false;
  }
}

function sanitizeArchiveIdentifier(rawId) {
  if (typeof rawId !== 'string') return '';
  const trimmed = rawId.trim();
  // Archive.org identifiers allow alphanumerics, underscores, hyphens, dots
  if (!trimmed || trimmed.length > 160 || !/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return '';
  }
  return trimmed;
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

function showPlayerPlaceholder({ title, subtitle = '', showResetFilters = false }) {
  const placeholder = dom['player-placeholder'];
  if (!placeholder) return;

  placeholder.replaceChildren();
  placeholder.hidden = false;
  placeholder.classList.remove('is-hidden');

  const heading = document.createElement('p');
  heading.className = 'placeholder-title';
  heading.textContent = title;
  placeholder.appendChild(heading);

  if (subtitle) {
    const desc = document.createElement('p');
    desc.className = 'placeholder-subtitle';
    desc.textContent = subtitle;
    placeholder.appendChild(desc);
  }

  if (showResetFilters) {
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = 'إعادة ضبط الفلاتر';
    resetBtn.addEventListener('click', handleResetFiltersAndPlay);
    placeholder.appendChild(resetBtn);
  }
}

function hidePlayerPlaceholder() {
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

function buildShareUrl(filmId) {
  try {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const url = new URL(window.location.href);
      url.searchParams.set('film', filmId);
      return url.toString();
    }
  } catch {
    // Fall through to Archive.org details URL
  }
  return getDetailsUrl(filmId);
}

/* ---------- Direct Archive.org Film Lookup (for ?film=<id>) ---------- */

async function resolveDirectArchiveFilm(id) {
  const cleanId = sanitizeArchiveIdentifier(id);
  if (!cleanId) return null;

  const fallbackFilm = {
    id: cleanId,
    title: cleanId,
    arTitle: `بكرة أرشيفية: ${cleanId}`,
    year: null,
    decade: '',
    category: 'science',
    collection: 'prelinger',
    runtime: 'غير محدد',
    isBW: false,
    description: 'Archival film loaded directly via Internet Archive identifier.',
    arSummary: 'بكرة نادرة مُحمّلة مباشرةً عبر معرّفها في أرشيف الإنترنت المفتوح.',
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

    const rawCollections = Array.isArray(meta.collection) ? meta.collection : [meta.collection];
    const knownCollection = rawCollections.find((col) => col && COLLECTIONS && COLLECTIONS[col]) || rawCollections[0] || 'prelinger';

    const cleanDesc = rawDesc
      ? String(rawDesc).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 360)
      : fallbackFilm.description;

    return {
      ...fallbackFilm,
      title: rawTitle ? String(rawTitle).trim() : fallbackFilm.title,
      arTitle: rawTitle ? String(rawTitle).trim() : fallbackFilm.arTitle,
      year,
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

  if (dom['reel-year-stamp']) {
    dom['reel-year-stamp'].textContent = film.year ? String(film.year) : 'ARCHIVE';
  }
  if (dom['reel-collection-badge']) {
    const colEntry = COLLECTIONS && COLLECTIONS[film.collection];
    dom['reel-collection-badge'].textContent =
      (colEntry && (colEntry.en || colEntry.ar)) || String(film.collection || 'Internet Archive');
  }
  if (dom['film-ar-title']) {
    dom['film-ar-title'].textContent = film.arTitle || film.title || 'بكرة تعليمية نادرة';
  }
  if (dom['film-en-title']) {
    dom['film-en-title'].textContent = film.title || film.id;
  }
  if (dom['film-meta-year']) {
    dom['film-meta-year'].textContent = film.year ? String(film.year) : 'غير محدد';
  }
  if (dom['film-meta-runtime']) {
    dom['film-meta-runtime'].textContent = film.runtime || 'غير محدد';
  }
  if (dom['film-meta-category']) {
    dom['film-meta-category'].textContent = getCategoryLabel(film.category);
  }
  if (dom['film-meta-collection']) {
    dom['film-meta-collection'].textContent = getCollectionLabel(film.collection);
  }
  if (dom['film-meta-bw']) {
    dom['film-meta-bw'].textContent = film.isBW ? 'أبيض وأسود' : 'ملوّن';
  }
  if (dom['film-ar-summary']) {
    dom['film-ar-summary'].textContent =
      film.arSummary || 'فيلم تعليمي وثائقي نادر من محفوظات الأرشيف المفتوح.';
  }
  if (dom['film-en-description']) {
    dom['film-en-description'].textContent =
      film.description || 'Vintage educational film preserved on the Internet Archive.';
  }

  const archiveLink = dom['film-archive-link'];
  if (archiveLink) {
    const detailsUrl = getDetailsUrl(film.id);
    if (isSafeArchiveUrl(detailsUrl)) {
      archiveLink.setAttribute('href', detailsUrl);
    }
  }
}

function updateSaveButtonState() {
  const btn = dom['btn-save-film'];
  if (!btn) return;
  const current = getCurrentFilm();
  const saved = Boolean(current && isFilmSaved(current.id));
  btn.classList.toggle('is-saved', saved);
  btn.setAttribute('aria-pressed', String(saved));
  btn.setAttribute('title', saved ? 'إزالة من البكرات المحفوظة (S)' : 'حفظ البكرة في قائمتك (S)');

  const labelEl = btn.querySelector('.save-btn-label, [data-save-label], .btn-label');
  if (labelEl) {
    labelEl.textContent = saved ? 'محفوظة' : 'حفظ';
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
    img.src = getThumbnailUrl(film.id);
    img.alt = film.arTitle || film.title || film.id;
    img.loading = 'lazy';
    img.decoding = 'async';

    const metaWrap = document.createElement('span');
    metaWrap.className = 'history-meta';

    const titleEl = document.createElement('span');
    titleEl.className = 'history-title';
    titleEl.textContent = film.arTitle || film.title || film.id;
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

function playFilm(film, { pushToHistory = true, updateUrl = true, flashStatic = true } = {}) {
  if (!film || !film.id) return;

  if (flashStatic) {
    triggerStaticFlash();
  }

  hidePlayerPlaceholder();

  const iframe = dom['video-iframe'];
  if (iframe) {
    const embedUrl = getEmbedUrl(film.id);
    if (isSafeArchiveUrl(embedUrl)) {
      iframe.setAttribute('src', embedUrl);
      iframe.setAttribute('title', film.arTitle || film.title || 'مشغّل بكرة أرشيفية');
    }
  }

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
}

function playNextRandomFilm({ announceEmpty = true } = {}) {
  const current = getCurrentFilm();
  const nextFilm = pickRandomFilm(current ? current.id : null);

  if (!nextFilm) {
    if (announceEmpty) {
      showPlayerPlaceholder({
        title: 'لا توجد بكرات تطابق معايير التصفية الحالية',
        subtitle: 'جرّب تغيير العقد أو التصنيف أو إيقاف فلتر الأبيض والأسود لاستكشاف المزيد من الأرشيف.',
        showResetFilters: true,
      });
      showToast('لا توجد بكرات مطابقة للفلاتر الحالية.', 'warning');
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
    const buttons = decadeContainer.querySelectorAll('[data-decade]');
    buttons.forEach((btn) => {
      const isActive = btn.getAttribute('data-decade') === state.filters.decade;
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
    counter.textContent = 'جارٍ جلب البكرات من الأرشيف...';
    return;
  }

  const count = getFilteredFilms().length;
  counter.textContent = formatArabicReelCount(count);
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
      title: 'لا توجد بكرات مطابقة للتصفية الحالية',
      subtitle: 'يمكنك إعادة ضبط الفلاتر لعرض جميع البكرات التعليمية النادرة.',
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
  showToast('تمت إعادة ضبط جميع الفلاتر.', 'info');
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
  const { decade, category } = state.filters;
  const cached = getCachedLiveFilms(decade, category);

  if (cached && cached.length > 0) {
    setLiveFilms(cached);
    updateCatalogCounter();
    return true;
  }

  const token = ++liveRequestToken;
  state.isLoadingLive = true;
  updateCatalogCounter();

  if (!silentFallback) {
    showToast('جارٍ البحث المباشر في أرشيف الإنترنت...', 'info');
  }

  try {
    const films = await fetchLiveArchiveFilms({
      decade,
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
      showToast('لم يُعثر على نتائج مباشرة لهذا الفلتر — يمكنك تجربة فلتر أوسع أو العودة للمختارات.', 'warning');
      showPlayerPlaceholder({
        title: 'لا توجد نتائج مباشرة لهذا التصنيف في أرشيف الإنترنت',
        subtitle: 'جرّب إعادة ضبط الفلاتر أو التبديل إلى «مختارات موثقة».',
        showResetFilters: true,
      });
      return true;
    }

    cacheLiveFilms(decade, category, films);
    setLiveFilms(films);
    updateCatalogCounter();
    showToast(`تم العثور على ${films.length} بكرة مباشرة من أرشيف الإنترنت!`, 'success');
    return true;
  } catch {
    if (token !== liveRequestToken) return false;
    state.isLoadingLive = false;
    setSourceMode('curated');
    syncSourceModeUI();
    updateCatalogCounter();
    showToast('تعذّر الاتصال المباشر بأرشيف الإنترنت — تم الرجوع إلى المختارات الموثقة.', 'warning');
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
    showToast('تم التبديل إلى قائمة المختارات الموثقة.', 'info');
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

function handleToggleEffect(effectKey, labels) {
  const isOn = toggleVisualEffect(effectKey);
  applyVisualEffectsUI();
  if (labels) {
    showToast(isOn ? labels.on : labels.off, 'info');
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

  for (const film of saved) {
    const item = document.createElement('li');
    item.className = 'saved-item';
    item.dataset.filmId = film.id;

    const img = document.createElement('img');
    img.className = 'saved-thumb';
    img.src = getThumbnailUrl(film.id);
    img.alt = film.arTitle || film.title || film.id;
    img.loading = 'lazy';
    img.decoding = 'async';

    const info = document.createElement('div');
    info.className = 'saved-info';

    const arTitle = document.createElement('h3');
    arTitle.className = 'saved-title-ar';
    arTitle.textContent = film.arTitle || film.title || film.id;

    const enTitle = document.createElement('p');
    enTitle.className = 'saved-title-en';
    enTitle.setAttribute('dir', 'ltr');
    enTitle.textContent = film.title || film.id;

    const meta = document.createElement('span');
    meta.className = 'saved-meta';
    const yearText = film.year ? String(film.year) : 'أرشيف';
    meta.textContent = `${yearText} · ${getCategoryLabel(film.category)}`;

    const actions = document.createElement('div');
    actions.className = 'saved-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'saved-play-btn';
    playBtn.textContent = 'تشغيل البكرة';
    playBtn.addEventListener('click', () => {
      playFilm(film, { pushToHistory: true, updateUrl: true, flashStatic: true });
      closeSavedDrawer();
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'saved-remove-btn';
    removeBtn.textContent = 'إزالة';
    removeBtn.setAttribute('aria-label', `إزالة ${film.arTitle || film.title} من المحفوظات`);
    removeBtn.addEventListener('click', () => {
      removeSavedFilm(film.id);
      renderSavedDrawer();
      updateSaveButtonState();
      showToast('تمت إزالة البكرة من المحفوظات.', 'info');
    });

    actions.appendChild(playBtn);
    actions.appendChild(removeBtn);

    info.appendChild(arTitle);
    info.appendChild(enTitle);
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
    showToast('لا توجد بكرة قيد التشغيل حالياً.', 'warning');
    return;
  }

  const nowSaved = toggleSavedFilm(current);
  updateSaveButtonState();
  renderSavedDrawer();
  showToast(nowSaved ? 'تم حفظ البكرة في قائمتك!' : 'تمت إزالة البكرة من المحفوظات.', 'success');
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
    showToast('لا توجد بكرة لمشاركتها حالياً.', 'warning');
    return;
  }

  const shareUrl = buildShareUrl(current.id);
  const copied = await copyTextWithFallback(shareUrl);
  if (copied) {
    showToast('تم نسخ رابط البكرة!', 'success');
  } else {
    showToast('تعذّر النسخ تلقائياً — يمكنك نسخ الرابط من شريط العنوان.', 'warning');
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
      showToast('تم الخروج من وضع المسرح.', 'info');
    }
    return;
  }

  // Disable playback shortcuts when typing or while drawer/modal is open
  if (isTypingTarget(event.target) || isAboutModalOpen() || isSavedDrawerOpen()) {
    return;
  }

  switch (event.code) {
    case 'Space':
      event.preventDefault();
      playNextRandomFilm({ announceEmpty: true });
      break;
    case 'KeyR':
      event.preventDefault();
      playNextRandomFilm({ announceEmpty: true });
      break;
    case 'ArrowRight':
      // RTL aware: Right moves backward in session history (السابق)
      if (canGoBack()) {
        event.preventDefault();
        handlePrevFilm();
      }
      break;
    case 'ArrowLeft':
      // RTL aware: Left moves forward in session history (التالي)
      if (canGoForward()) {
        event.preventDefault();
        handleNextFilm();
      }
      break;
    case 'KeyS':
      event.preventDefault();
      handleToggleSaveCurrentFilm();
      break;
    case 'KeyB':
      event.preventDefault();
      handleToggleEffect('bw', {
        on: 'تم تفعيل فلتر الأبيض والأسود.',
        off: 'تم إيقاف فلتر الأبيض والأسود.',
      });
      break;
    case 'KeyC':
      event.preventDefault();
      handleToggleEffect('crt', {
        on: 'تم تفعيل خطوط شاشة CRT.',
        off: 'تم إيقاف خطوط شاشة CRT.',
      });
      break;
    case 'KeyT':
      event.preventDefault();
      handleToggleEffect('theater', {
        on: 'تم تفعيل وضع المسرح.',
        off: 'تم الخروج من وضع المسرح.',
      });
      break;
    default:
      break;
  }
}

/* ---------- Event Listeners ---------- */

function bindEvents() {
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
        showToast('تمت العودة للرئيسية وإعادة ضبط الفلاتر.', 'info');
      }
    });
  }

  // Header controls
  dom['btn-open-saved']?.addEventListener('click', openSavedDrawer);
  dom['btn-close-saved']?.addEventListener('click', closeSavedDrawer);
  dom['btn-open-about']?.addEventListener('click', openAboutModal);
  dom['btn-close-about']?.addEventListener('click', closeAboutModal);

  dom['btn-clear-saved']?.addEventListener('click', () => {
    if (clearSavedFilms()) {
      renderSavedDrawer();
      updateSaveButtonState();
      showToast('تم مسح جميع البكرات المحفوظة.', 'info');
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
    handleToggleEffect('theater', {
      on: 'تم تفعيل وضع المسرح.',
      off: 'تم الخروج من وضع المسرح.',
    });
  });

  // Visual projector effects
  dom['toggle-bw']?.addEventListener('click', () => {
    handleToggleEffect('bw', {
      on: 'تم تفعيل فلتر الأبيض والأسود.',
      off: 'تم إيقاف فلتر الأبيض والأسود.',
    });
  });
  dom['toggle-crt']?.addEventListener('click', () => {
    handleToggleEffect('crt', {
      on: 'تم تفعيل خطوط شاشة CRT.',
      off: 'تم إيقاف خطوط شاشة CRT.',
    });
  });
  dom['toggle-sepia']?.addEventListener('click', () => {
    handleToggleEffect('sepia', {
      on: 'تم تفعيل طابع السيبيا العتيق.',
      off: 'تم إيقاف طابع السيبيا.',
    });
  });

  // Decade filter
  dom['filter-decade']?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-decade]') : null;
    if (!btn) return;
    const decade = btn.getAttribute('data-decade') || 'all';
    if (decade === state.filters.decade) return;
    setFilter('decade', decade);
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
  applyVisualEffectsUI();
  syncSourceModeUI();
  syncFilterButtonsUI();
  renderSavedDrawer();
  updateHistoryControls();
  renderSessionHistoryStrip();
  bindEvents();

  showPlayerPlaceholder({
    title: 'جارٍ تحضير بكرة العرض الأرشيفية...',
    subtitle: 'لحظة واحدة بينما نجهّز جهاز العرض.',
  });

  try {
    const curated = await loadCuratedFilms();
    setCuratedFilms(curated);
    updateCatalogCounter();
  } catch {
    setCuratedFilms([]);
    updateCatalogCounter();
    showPlayerPlaceholder({
      title: 'تعذّر تحميل أرشيف البكرات الموثقة',
      subtitle: 'تأكد من تشغيل الموقع عبر خادم محلي أو جرّب وضع الاستكشاف المباشر.',
    });
    showToast('حدث خطأ أثناء تحميل قائمة البكرات.', 'warning');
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

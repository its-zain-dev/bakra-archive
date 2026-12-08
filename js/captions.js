/**
 * captions.js — Live Synced Captions (EN & AR) Engine for Bakra Archive
 *
 * Fetches WebVTT / SubRip (.vtt / .srt) transcripts from Internet Archive's
 * CORS endpoint (https://cors.archive.org/cors/{id}/{file}), parses timed cues,
 * syncs them in real time to HTML5 <video>.currentTime, and translates upcoming
 * cues live to Arabic via a lookahead batched pipeline with localStorage caching.
 */

const SUB_CACHE_KEY = 'bakra_ar_subs_cache_v1';
const MAX_CACHED_FILMS = 20;
const TRANSLATE_BATCH_SIZE = 12;
const LOOKAHEAD_CUES = 18;

const memoryArCache = new Map();
let nativeTranslatorPromise = null;
let nativeTranslatorUnavailable = false;

/* ---------- Persistent Arabic Translation Cache (LRU) ---------- */

function readPersistentCache() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(SUB_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistentCache(cacheObj) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const keys = Object.keys(cacheObj);
    if (keys.length > MAX_CACHED_FILMS) {
      keys
        .sort((a, b) => (cacheObj[a]?.ts || 0) - (cacheObj[b]?.ts || 0))
        .slice(0, keys.length - MAX_CACHED_FILMS)
        .forEach((oldKey) => delete cacheObj[oldKey]);
    }
    window.localStorage.setItem(SUB_CACHE_KEY, JSON.stringify(cacheObj));
  } catch {
    // Ignore quota errors
  }
}

function getCachedFilmTranslations(filmId) {
  if (memoryArCache.has(filmId)) {
    return memoryArCache.get(filmId);
  }
  const all = readPersistentCache();
  const entry = all[filmId];
  const map = new Map();
  if (entry && entry.cues && typeof entry.cues === 'object') {
    for (const [idx, text] of Object.entries(entry.cues)) {
      if (typeof text === 'string' && text.trim()) {
        map.set(Number(idx), text);
      }
    }
  }
  memoryArCache.set(filmId, map);
  return map;
}

function saveFilmTranslations(filmId, map) {
  memoryArCache.set(filmId, map);
  const all = readPersistentCache();
  const obj = {};
  for (const [idx, text] of map.entries()) {
    obj[String(idx)] = text;
  }
  all[filmId] = { ts: Date.now(), cues: obj };
  writePersistentCache(all);
}

/* ---------- WebVTT & SRT Parser ---------- */

function parseTimestamp(raw) {
  if (!raw) return NaN;
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return h * 3600 + m * 60 + s;
    }
  } else if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (Number.isFinite(m) && Number.isFinite(s)) {
      return m * 60 + s;
    }
  }
  return NaN;
}

function cleanCueText(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, '') // Strip VTT styling / karaoke tags (<c>, <i>, <00:01.000>)
    .replace(/\{\\[^}]+\}/g, '') // Strip ASS/SSA style tags
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse a WebVTT or SubRip (.srt) transcript into clean timed cue objects.
 * @param {string} rawText
 * @returns {Array<{ index: number, start: number, end: number, en: string, ar: string }>}
 */
export function parseSubtitles(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const blocks = normalized.split(/\n{2,}/);
  const rawCues = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // Skip WEBVTT header, NOTE, STYLE, REGION blocks
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/i.test(lines[0])) continue;

    let timeLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timeLineIndex === -1) continue;

    const timeLine = lines[timeLineIndex];
    const match = timeLine.match(
      /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/
    );
    if (!match) continue;

    const start = parseTimestamp(match[1]);
    const end = parseTimestamp(match[2]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

    const textLines = lines.slice(timeLineIndex + 1);
    const text = cleanCueText(textLines.join(' '));
    if (!text) continue;

    // Deduplicate identical consecutive ASR cues
    const prev = rawCues[rawCues.length - 1];
    if (prev && prev.en.toLowerCase() === text.toLowerCase() && start - prev.end < 0.8) {
      prev.end = Math.max(prev.end, end);
      continue;
    }

    rawCues.push({
      index: rawCues.length,
      start,
      end,
      en: text,
      ar: '',
    });
  }

  return rawCues;
}

/* ---------- Live Multi-Provider Arabic Translation Pipeline ---------- */

async function tryNativeBrowserTranslator(texts) {
  if (nativeTranslatorUnavailable) return null;
  try {
    if (typeof self === 'undefined' || !('Translator' in self) || typeof self.Translator?.create !== 'function') {
      nativeTranslatorUnavailable = true;
      return null;
    }
    if (!nativeTranslatorPromise) {
      const avail =
        typeof self.Translator.availability === 'function'
          ? await self.Translator.availability({ sourceLanguage: 'en', targetLanguage: 'ar' })
          : 'available';
      if (avail !== 'available' && avail !== 'readily') {
        nativeTranslatorUnavailable = true;
        return null;
      }
      nativeTranslatorPromise = self.Translator.create({
        sourceLanguage: 'en',
        targetLanguage: 'ar',
      });
    }
    const translator = await nativeTranslatorPromise;
    const results = [];
    for (const text of texts) {
      results.push(await translator.translate(text));
    }
    return results;
  } catch {
    nativeTranslatorUnavailable = true;
    return null;
  }
}

async function tryClients5GoogleTranslate(texts, signal) {
  const params = new URLSearchParams({
    client: 'dict-chrome-ex',
    sl: 'en',
    tl: 'ar',
  });
  for (const text of texts) {
    params.append('q', text);
  }
  const url = `https://clients5.google.com/translate_a/t?${params.toString()}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`clients5 HTTP ${res.status}`);
  const data = await res.json();

  if (Array.isArray(data)) {
    // Handles both ["translated", ...] and [["translated", "en"], ...]
    const mapped = data.map((item) => {
      if (typeof item === 'string') return item;
      if (Array.isArray(item) && typeof item[0] === 'string') return item[0];
      return '';
    });
    if (mapped.length === texts.length && mapped.some(Boolean)) {
      return mapped;
    }
  }
  throw new Error('Unexpected clients5 response format');
}

async function tryGtxGoogleTranslate(texts, signal) {
  const delimiter = '\n§§§\n';
  const joined = texts.join(delimiter);
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=' +
    encodeURIComponent(joined);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`gtx HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Unexpected gtx format');
  }
  const full = data[0].map((seg) => (Array.isArray(seg) ? seg[0] || '' : '')).join('');
  const split = full.split(/\s*§§§\s*/);
  if (split.length === texts.length) {
    return split.map((s) => s.trim());
  }
  throw new Error('gtx delimiter split mismatch');
}

async function tryMyMemoryTranslate(texts, signal) {
  const out = [];
  for (const text of texts) {
    const url =
      'https://api.mymemory.translated.net/get?langpair=en|ar&q=' + encodeURIComponent(text);
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText || '';
    if (!translated || /MYMEMORY WARNING/i.test(translated)) {
      throw new Error('MyMemory quota exceeded');
    }
    out.push(translated.trim());
  }
  return out;
}

/**
 * Translate a batch of English subtitle lines to Arabic using the fallback chain.
 * @param {string[]} texts
 * @param {AbortSignal} [signal]
 * @returns {Promise<string[] | null>}
 */
export async function translateBatchToArabic(texts, signal) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const nativeResult = await tryNativeBrowserTranslator(texts);
  if (nativeResult && nativeResult.length === texts.length) {
    return nativeResult;
  }

  try {
    return await tryClients5GoogleTranslate(texts, signal);
  } catch (err) {
    if (signal?.aborted) return null;
  }

  try {
    return await tryGtxGoogleTranslate(texts, signal);
  } catch (err) {
    if (signal?.aborted) return null;
  }

  try {
    return await tryMyMemoryTranslate(texts, signal);
  } catch {
    return null;
  }
}

/* ---------- Live Caption Sync Controller ---------- */

export class LiveCaptionController {
  /**
   * @param {object} options
   * @param {(payload: { en: string, ar: string, visible: boolean }) => void} options.onCueChange
   * @param {(status: { state: string, count?: number }) => void} options.onStatusChange
   */
  constructor({ onCueChange, onStatusChange }) {
    this.onCueChange = onCueChange;
    this.onStatusChange = onStatusChange;
    this.mode = 'both'; // 'off' | 'ar' | 'en' | 'both'
    this.filmId = null;
    this.cues = [];
    this.activeCueIndex = -1;
    this.lastTime = 0;
    this.loadToken = 0;
    this.abortController = null;
    this.translatingIndices = new Set();
    this.translationFailed = false;
    this.statusState = 'idle'; // 'idle' | 'loading' | 'ready' | 'translating' | 'unavailable' | 'embed'
  }

  setMode(mode) {
    if (!['off', 'ar', 'en', 'both'].includes(mode)) return;
    this.mode = mode;

    if (this.statusState === 'youtube' || this.statusState === 'youtube-off') {
      this.emitCue('', '', false);
      this.emitStatus(this.mode === 'off' ? 'youtube-off' : 'youtube', 0);
      return;
    }

    if (this.mode === 'off') {
      this.emitCue('', '', false);
      if (
        this.statusState === 'ready' ||
        this.statusState === 'translating' ||
        this.statusState === 'en-only'
      ) {
        this.emitStatus('off', this.cues.length);
      }
      return;
    }

    if (this.cues.length > 0) {
      this.syncTime(this.lastTime, { forceRender: true });
      if (this.mode === 'ar' || this.mode === 'both') {
        this.emitStatus(this.translationFailed ? 'en-only' : 'ready', this.cues.length);
        const startIdx = Math.max(
          0,
          this.activeCueIndex >= 0 ? this.activeCueIndex : this.findNearestCueIndex(this.lastTime)
        );
        this.prefetchArabicFrom(startIdx);
      } else {
        this.emitStatus('en-only', this.cues.length);
      }
    }
  }

  setEmbedFallback() {
    this.resetInternal();
    this.statusState = 'embed';
    this.emitCue('', '', false);
    this.emitStatus('embed', 0);
  }

  setYouTubeMode(mode = this.mode) {
    this.resetInternal();
    if (['off', 'ar', 'en', 'both'].includes(mode)) {
      this.mode = mode;
    }
    this.emitCue('', '', false);
    this.emitStatus(this.mode === 'off' ? 'youtube-off' : 'youtube', 0);
  }

  resetInternal() {
    this.loadToken += 1;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.filmId = null;
    this.cues = [];
    this.activeCueIndex = -1;
    this.lastTime = 0;
    this.translatingIndices.clear();
    this.translationFailed = false;
  }

  emitCue(en, ar, visible) {
    if (typeof this.onCueChange === 'function') {
      this.onCueChange({ en, ar, visible });
    }
  }

  emitStatus(state, count = 0) {
    this.statusState = state;
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange({ state, count });
    }
  }

  /**
   * Load and parse captions for a film from Archive.org CORS subtitle URL(s).
   * @param {string} filmId
   * @param {string[]} subtitleUrls - ordered candidate subtitle URLs
   */
  async loadForFilm(filmId, subtitleUrls = []) {
    this.resetInternal();
    this.filmId = filmId;
    const token = this.loadToken;
    this.abortController = new AbortController();
    const { signal } = this.abortController;

    this.emitCue('', '', false);

    if (!Array.isArray(subtitleUrls) || subtitleUrls.length === 0) {
      this.emitStatus('unavailable', 0);
      return false;
    }

    this.emitStatus('loading', 0);

    let parsed = [];
    for (const url of subtitleUrls) {
      if (token !== this.loadToken || signal.aborted) return false;
      try {
        const res = await fetch(url, { signal });
        if (!res.ok) continue;
        const text = await res.text();
        if (!text || text.trim().length < 20) continue;
        const cues = parseSubtitles(text);
        if (cues.length > 0) {
          parsed = cues;
          break;
        }
      } catch {
        if (signal.aborted) return false;
      }
    }

    if (token !== this.loadToken || signal.aborted) return false;

    if (parsed.length === 0) {
      this.emitStatus('unavailable', 0);
      return false;
    }

    // Hydrate any cached Arabic translations for this film immediately
    const cachedMap = getCachedFilmTranslations(filmId);
    for (const cue of parsed) {
      if (cachedMap.has(cue.index)) {
        cue.ar = cachedMap.get(cue.index);
      }
    }

    this.cues = parsed;

    if (this.mode === 'off') {
      this.emitStatus('off', parsed.length);
    } else if (this.mode === 'en') {
      this.emitStatus('en-only', parsed.length);
    } else {
      this.emitStatus('ready', parsed.length);
      this.prefetchArabicFrom(0);
    }

    this.syncTime(this.lastTime, { forceRender: true });
    return true;
  }

  findActiveCueIndex(seconds) {
    const cues = this.cues;
    if (cues.length === 0) return -1;

    // Fast path: check current or immediate next cue first
    if (this.activeCueIndex >= 0 && this.activeCueIndex < cues.length) {
      const cur = cues[this.activeCueIndex];
      if (seconds >= cur.start && seconds <= cur.end) return this.activeCueIndex;
      const next = cues[this.activeCueIndex + 1];
      if (next && seconds >= next.start && seconds <= next.end) return this.activeCueIndex + 1;
    }

    // Binary search for matching cue
    let lo = 0;
    let hi = cues.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = cues[mid];
      if (seconds < c.start) {
        hi = mid - 1;
      } else if (seconds > c.end) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return -1;
  }

  findNearestCueIndex(seconds) {
    const cues = this.cues;
    if (cues.length === 0) return 0;
    let lo = 0;
    let hi = cues.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].end < seconds) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  syncTime(seconds, { forceRender = false } = {}) {
    this.lastTime = Number.isFinite(seconds) ? seconds : 0;

    if (this.mode === 'off' || this.cues.length === 0) {
      if (forceRender) this.emitCue('', '', false);
      return;
    }

    const idx = this.findActiveCueIndex(this.lastTime);

    if ((this.mode === 'ar' || this.mode === 'both') && !this.translationFailed) {
      const anchor = idx >= 0 ? idx : this.findNearestCueIndex(this.lastTime);
      this.prefetchArabicFrom(anchor);
    }

    if (!forceRender && idx === this.activeCueIndex) {
      return;
    }

    this.activeCueIndex = idx;

    if (idx === -1) {
      this.emitCue('', '', false);
      return;
    }

    const cue = this.cues[idx];
    const showEn = this.mode === 'en' || this.mode === 'both';
    const showAr = this.mode === 'ar' || this.mode === 'both';

    const enText = showEn ? cue.en : '';
    const arText = showAr ? cue.ar || (this.mode === 'ar' ? cue.en : '') : '';
    this.emitCue(enText, arText, Boolean(enText || arText));
  }

  async prefetchArabicFrom(startIndex) {
    if (this.cues.length === 0 || !this.filmId) return;
    if (this.mode !== 'ar' && this.mode !== 'both') return;

    const token = this.loadToken;
    const filmId = this.filmId;
    const signal = this.abortController?.signal;

    const endIndex = Math.min(this.cues.length, startIndex + LOOKAHEAD_CUES);
    const pending = [];

    for (let i = startIndex; i < endIndex; i += 1) {
      const cue = this.cues[i];
      if (!cue.ar && !this.translatingIndices.has(i)) {
        pending.push(cue);
        if (pending.length >= TRANSLATE_BATCH_SIZE) break;
      }
    }

    if (pending.length === 0) return;

    for (const cue of pending) {
      this.translatingIndices.add(cue.index);
    }

    if (this.statusState !== 'translating' && !this.cues[startIndex]?.ar) {
      this.emitStatus('translating', this.cues.length);
    }

    const translated = await translateBatchToArabic(
      pending.map((c) => c.en),
      signal
    );

    if (token !== this.loadToken || signal?.aborted) return;

    if (!translated) {
      for (const cue of pending) {
        this.translatingIndices.delete(cue.index);
      }
      this.translationFailed = true;
      this.emitStatus('en-only', this.cues.length);
      return;
    }

    const cachedMap = getCachedFilmTranslations(filmId);
    let updatedActive = false;

    for (let i = 0; i < pending.length; i += 1) {
      const cue = pending[i];
      const arText = String(translated[i] || '').trim();
      this.translatingIndices.delete(cue.index);
      if (arText) {
        cue.ar = arText;
        cachedMap.set(cue.index, arText);
        if (cue.index === this.activeCueIndex) {
          updatedActive = true;
        }
      }
    }

    saveFilmTranslations(filmId, cachedMap);

    if (this.mode === 'ar' || this.mode === 'both') {
      this.emitStatus('ready', this.cues.length);
    }

    if (updatedActive) {
      this.syncTime(this.lastTime, { forceRender: true });
    }
  }
}

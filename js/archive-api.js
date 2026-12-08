/**
 * archive-api.js — Hybrid Internet Archive & Curated Knowledge Vault Data Layer
 *
 * Provides curated local catalog loading (with standalone preload support),
 * Internet Archive media/subtitle resolution, YouTube embed/thumbnail helpers,
 * and live browser discovery against Internet Archive Advanced Search API
 * (https://archive.org/advancedsearch.php?output=json).
 */

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';

export const CATEGORIES = {
  psychology: { ar: 'علم النفس والسلوك', en: 'Psychology & Behavior' },
  society: { ar: 'المجتمع والإعلام', en: 'Society & Influence' },
  philosophy: { ar: 'الفلسفة والوعي', en: 'Philosophy & Mind' },
  ideas: { ar: 'أفكار غير مطروقة', en: 'Unconventional Ideas' },
  science: { ar: 'ألغاز العلوم', en: 'Hidden Science' },
  tech: { ar: 'تاريخ التقنية والأفكار', en: 'Visionary Tech' }
};

export const COLLECTIONS = {
  'bbc-archive': { ar: 'أرشيف بي بي سي', en: 'BBC Archive' },
  'bbc-horizon': { ar: 'سلسلة هورايزن (BBC)', en: 'BBC Horizon' },
  stanford: { ar: 'محاضرات ستانفورد', en: 'Stanford Lectures' },
  'mit-archive': { ar: 'أرشيف معهد MIT', en: 'MIT Archive' },
  'bell-labs': { ar: 'مختبرات بيل', en: 'Bell Labs' },
  'feynman-vault': { ar: 'محاضرات فاينمان', en: 'Feynman Vault' },
  'eames-office': { ar: 'استوديو إيمز', en: 'Eames Office' },
  'psych-vault': { ar: 'خزينة علم النفس', en: 'Psychology Vault' },
  'media-studies': { ar: 'دراسات الإعلام والمجتمع', en: 'Media & Society Studies' },
  'philosophy-vault': { ar: 'خزينة الفلسفة والوعي', en: 'Philosophy Vault' },
  'open-mind-pbs': { ar: 'برنامج العقل المفتوح (PBS)', en: 'The Open Mind (PBS)' },
  'ted-archive': { ar: 'أرشيف محاضرات TED', en: 'TED Archive' },
  'urban-sociology': { ar: 'علم الاجتماع العمراني', en: 'Urban Sociology' },
  prelinger: { ar: 'أرشيف بريلنجر', en: 'Prelinger Archives' },
  avgeeks: { ar: 'أرشيف A/V Geeks', en: 'A/V Geeks' },
  fedflix: { ar: 'أرشيف FedFlix الحكومي', en: 'FedFlix / NARA' },
  computerchronicles: { ar: 'سجلات الحاسوب', en: 'Computer Chronicles' },
  nasa: { ar: 'أرشيف ناسا الفضائي', en: 'NASA Archives' },
  'youtube-deep': { ar: 'نوادر يوتيوب العميقة', en: 'YouTube Deep Gems' },
  nfb: { ar: 'المجلس الوطني للأفلام (NFB)', en: 'National Film Board' },
  lectures: { ar: 'محاضرات جامعية نادرة', en: 'University Lectures' }
};

const ERA_RANGES = {
  classic: [1920, 1969],
  '1970s': [1970, 1979],
  '1980s': [1980, 1989],
  '1990s': [1990, 1999],
  '2000s+': [2000, 2026],
  // Legacy decade aliases for backwards compatibility
  '1920s': [1920, 1929],
  '1930s': [1930, 1939],
  '1940s': [1940, 1949],
  '1950s': [1950, 1959],
  '1960s': [1960, 1969]
};

const CATEGORY_SOLR_TERMS = {
  psychology:
    '(subject:(psychology OR "social psychology" OR neuroscience OR cognition OR perception OR psychotherapy) OR title:(psychology OR obedience OR conformity OR perception OR milgram OR zimbardo OR jung OR skinner OR memory OR cognition OR unconscious))',
  society:
    '(subject:(sociology OR propaganda OR "media studies" OR economics OR urbanism OR communication) OR title:(sociology OR propaganda OR mcluhan OR persuasion OR chomsky OR foucault OR bernays OR media OR society OR crowd))',
  philosophy:
    '(subject:(philosophy OR ethics OR logic OR consciousness OR epistemology) OR title:(philosophy OR consciousness OR ethics OR paradox OR "alan watts" OR "bertrand russell" OR "hannah arendt" OR popper OR existentialism))',
  ideas:
    '(subject:(cybernetics OR "systems theory" OR "game theory" OR architecture OR design OR complexity) OR title:(cybernetics OR "systems thinking" OR "game theory" OR eames OR "buckminster fuller" OR "james burke" OR emergence OR complexity))',
  science:
    '(subject:(physics OR quantum OR chaos OR fractals OR neurobiology OR evolution OR astronomy) OR title:(feynman OR sagan OR bronowski OR fractal OR chaos OR quantum OR illusion OR relativity OR entropy OR cymatics))',
  tech:
    '(subject:("computer science" OR "information theory" OR "artificial intelligence" OR computing OR electronics) OR title:(engelbart OR shannon OR "alan kay" OR "information theory" OR hypertext OR arpanet OR "bell labs" OR sketchpad OR "artificial intelligence"))'
};

const BROAD_MIND_EXPANDING_TERMS =
  '(subject:(psychology OR philosophy OR sociology OR cybernetics OR neuroscience OR "information theory") OR title:(lecture OR interview OR psychology OR philosophy OR consciousness OR perception OR feynman OR mcluhan OR chomsky OR eames))';

const EXCLUDE_TITLE_RE =
  /\b(commercial|commercials|spot|spots|advertisement|promo|trailer|home movie|amateur film|outtakes|countdown leader|screen ads|playlets|music video|unboxing|gameplay|vlog|podcast clip|tiktok|shorts|safety|hygiene|traffic|accident|driver education|shake hands with danger|etiquette|manners)\b/i;

let cachedFilms = null;
let inflightLoad = null;
let curatedById = new Map();

/**
 * Derive era bucket from a numeric year.
 * <=1969 -> 'classic', 1970-79 -> '1970s', 1980-89 -> '1980s',
 * 1990-99 -> '1990s', >=2000 -> '2000s+'.
 *
 * @param {number|string} year
 * @returns {'classic'|'1970s'|'1980s'|'1990s'|'2000s+'|null}
 */
export function yearToEra(year) {
  const y = Number(year);
  if (!Number.isFinite(y) || y < 1900 || y > 2030) return null;
  if (y <= 1969) return 'classic';
  if (y <= 1979) return '1970s';
  if (y <= 1989) return '1980s';
  if (y <= 1999) return '1990s';
  return '2000s+';
}

/**
 * Build Internet Archive embed player URL.
 * @param {string} id
 * @returns {string}
 */
export function getEmbedUrl(id) {
  return `https://archive.org/embed/${encodeURIComponent(id)}?autoplay=1`;
}

/**
 * Build YouTube privacy-friendly embed URL with caption preferences.
 *
 * @param {string} youtubeId
 * @param {object} [options]
 * @param {'both'|'ar'|'en'|'off'} [options.captionMode='both']
 * @param {'ar'|'en'} [options.lang='ar']
 * @returns {string}
 */
export function getYouTubeEmbedUrl(youtubeId, { captionMode = 'both', lang = 'ar' } = {}) {
  const base = `https://www.youtube.com/embed/${encodeURIComponent(String(youtubeId || '').trim())}?autoplay=1&rel=0&modestbranding=1`;
  if (captionMode === 'off') {
    return `${base}&cc_load_policy=0`;
  }
  if (captionMode === 'en') {
    return `${base}&cc_load_policy=1&cc_lang_pref=en&hl=en`;
  }
  if (captionMode === 'ar' || captionMode === 'both') {
    return `${base}&cc_load_policy=1&cc_lang_pref=ar&hl=ar`;
  }
  const fallbackLang = lang === 'en' ? 'en' : 'ar';
  return `${base}&cc_load_policy=1&cc_lang_pref=${fallbackLang}&hl=${fallbackLang}`;
}

/**
 * Build Internet Archive item details page URL.
 * @param {string} id
 * @returns {string}
 */
export function getDetailsUrl(id) {
  return `https://archive.org/details/${encodeURIComponent(id)}`;
}

/**
 * Build Internet Archive item thumbnail URL.
 * @param {string} id
 * @returns {string}
 */
export function getThumbnailUrl(id) {
  return `https://archive.org/services/img/${encodeURIComponent(id)}`;
}

/**
 * Resolve the thumbnail URL for any film (YouTube or Internet Archive).
 * @param {object} film
 * @returns {string}
 */
export function getFilmThumbnailUrl(film) {
  if (film && film.source === 'youtube' && film.youtubeId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(film.youtubeId)}/hqdefault.jpg`;
  }
  return getThumbnailUrl(film?.id || '');
}

/**
 * Resolve the external source page URL for any film (YouTube or Internet Archive).
 * @param {object} film
 * @returns {string}
 */
export function getFilmSourceUrl(film) {
  if (film && film.source === 'youtube' && film.youtubeId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(film.youtubeId)}`;
  }
  return getDetailsUrl(film?.id || '');
}

const mediaInfoCache = new Map();

function encodeArchivePath(fileName) {
  return String(fileName)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Resolve playable direct MP4 URL(s) and CORS-accessible subtitle URL(s)
 * (.vtt / .srt) from Internet Archive item metadata.
 *
 * @param {string} id
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ mp4Url: string | null, subtitleUrls: string[], posterUrl: string }>}
 */
export async function fetchFilmMediaInfo(id, signal) {
  const cleanId = String(id || '').trim();
  const posterUrl = getThumbnailUrl(cleanId);
  if (!cleanId) {
    return { mp4Url: null, subtitleUrls: [], posterUrl };
  }

  if (mediaInfoCache.has(cleanId)) {
    return mediaInfoCache.get(cleanId);
  }

  try {
    const res = await fetch(
      `https://archive.org/metadata/${encodeURIComponent(cleanId)}/files`,
      { signal }
    );
    if (!res.ok) {
      return { mp4Url: null, subtitleUrls: [], posterUrl };
    }
    const payload = await res.json();
    const files = Array.isArray(payload?.result) ? payload.result : [];

    // Pick best browser-compatible MP4 derivative (prefer standard H.264 MP4)
    const mp4Files = files.filter((f) => {
      if (!f || !f.name) return false;
      const lower = f.name.toLowerCase();
      if (!lower.endsWith('.mp4')) return false;
      if (lower.includes('_thumbs') || lower.includes('preview')) return false;
      const size = Number(f.size || 0);
      return size === 0 || size > 50000;
    });

    mp4Files.sort((a, b) => {
      const score = (f) => {
        const fmt = String(f.format || '').toLowerCase();
        const name = String(f.name || '').toLowerCase();
        let s = 0;
        if (fmt.includes('h.264') && !fmt.includes('ia')) s += 40;
        if (fmt.includes('mpeg4')) s += 30;
        if (name.endsWith('.ia.mp4')) s += 15;
        if (name.includes('512kb')) s += 10;
        return s;
      };
      return score(b) - score(a);
    });

    const chosenMp4 = mp4Files[0];
    const mp4Url = chosenMp4
      ? `https://archive.org/download/${encodeURIComponent(cleanId)}/${encodeArchivePath(chosenMp4.name)}`
      : null;

    // Collect subtitle tracks (.vtt preferred over .srt; non-ASR curated preferred over ASR)
    const subFiles = files.filter((f) => {
      if (!f || !f.name) return false;
      const lower = f.name.toLowerCase();
      if (!/\.(vtt|srt)$/i.test(lower)) return false;
      const size = Number(f.size || 0);
      return size === 0 || size >= 25;
    });

    subFiles.sort((a, b) => {
      const score = (f) => {
        const name = String(f.name || '').toLowerCase();
        let s = 0;
        if (!name.includes('.asr.')) s += 30;
        if (name.endsWith('.vtt')) s += 20;
        if (name.endsWith('.srt')) s += 10;
        if (/\ben\b|\.en\.|_en\./.test(name)) s += 15;
        // Prefer larger non-empty caption files over near-empty ones
        const size = Number(f.size || 0);
        if (size > 200) s += 10;
        return s;
      };
      return score(b) - score(a);
    });

    const subtitleUrls = subFiles.map(
      (f) => `https://cors.archive.org/cors/${encodeURIComponent(cleanId)}/${encodeArchivePath(f.name)}`
    );

    const info = { mp4Url, subtitleUrls, posterUrl };
    mediaInfoCache.set(cleanId, info);
    return info;
  } catch {
    return { mp4Url: null, subtitleUrls: [], posterUrl };
  }
}

/**
 * Load the curated film & lecture catalog.
 * Reads `window.__PRELOADED_FILMS__` if present for standalone single-file bundles,
 * otherwise fetches `./data/films.json` and caches the result in memory.
 *
 * @returns {Promise<Array<object>>}
 */
export async function loadCuratedFilms() {
  if (cachedFilms) {
    return cachedFilms;
  }

  if (
    typeof window !== 'undefined' &&
    Array.isArray(window.__PRELOADED_FILMS__) &&
    window.__PRELOADED_FILMS__.length > 0
  ) {
    cachedFilms = window.__PRELOADED_FILMS__;
    curatedById = new Map(cachedFilms.map((film) => [film.id, film]));
    return cachedFilms;
  }

  if (!inflightLoad) {
    inflightLoad = fetch('./data/films.json')
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load curated films catalog (HTTP ${res.status})`);
        }
        return res.json();
      })
      .then((data) => {
        if (!Array.isArray(data)) {
          throw new Error('Curated films catalog is not a valid JSON array');
        }
        cachedFilms = data;
        curatedById = new Map(cachedFilms.map((film) => [film.id, film]));
        return cachedFilms;
      })
      .catch((err) => {
        inflightLoad = null;
        throw err;
      });
  }

  return inflightLoad;
}

function cleanText(raw, fallback = '') {
  if (!raw) return fallback;
  const text = (Array.isArray(raw) ? raw.join(' ') : String(raw))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/Â(?=["'“”\w\s])/g, '"')
    .replace(/To license this film[\s\S]*$/i, '')
    .replace(/Help us get more films like this online![\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return fallback;
  if (text.length <= 280) return text;
  const cut = text.slice(0, 277);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut).trim() + '...';
}

function normalizeRuntime(rawRuntime) {
  if (!rawRuntime) return 'غير محدد';
  const raw = String(Array.isArray(rawRuntime) ? rawRuntime[0] : rawRuntime).trim();

  const primeMatch = raw.match(/(?:(\d+)\s*h\s*)?(\d+)\s*['’]\s*(\d+)/i);
  if (primeMatch) {
    const h = Number(primeMatch[1] || 0);
    const m = Number(primeMatch[2]);
    const s = Number(primeMatch[3]);
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  const colonMatch = raw.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    if (colonMatch[3] !== undefined) {
      const h = Number(colonMatch[1]);
      const m = Number(colonMatch[2]);
      const s = Number(colonMatch[3]);
      if (h > 6) return 'غير محدد';
      const pad = (n) => String(n).padStart(2, '0');
      return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }
    const m = Number(colonMatch[1]);
    const s = Number(colonMatch[2]);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(m)}:${pad(s)}`;
  }

  const secsNum = Number(raw);
  if (Number.isFinite(secsNum) && secsNum >= 30 && secsNum <= 21600) {
    const total = Math.round(secsNum);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  return 'غير محدد';
}

function detectCollection(collections, titleText = '') {
  const list = (Array.isArray(collections) ? collections : [collections]).map((c) =>
    String(c || '').toLowerCase()
  );
  const titleLower = String(titleText || '').toLowerCase();

  if (list.some((c) => c.includes('stanford')) || titleLower.includes('stanford')) return 'stanford';
  if (list.some((c) => c.includes('mit')) || titleLower.includes('mit ')) return 'mit-archive';
  if (list.some((c) => c.includes('bell')) || titleLower.includes('bell labs')) return 'bell-labs';
  if (titleLower.includes('feynman')) return 'feynman-vault';
  if (titleLower.includes('eames')) return 'eames-office';
  if (list.some((c) => c.includes('bbc')) || titleLower.includes('bbc')) return 'bbc-archive';
  if (list.some((c) => c.includes('nfb')) || titleLower.includes('national film board')) return 'nfb';
  if (list.includes('computerchronicles')) return 'computerchronicles';
  if (list.includes('nasa') || list.some((c) => c.startsWith('nasa'))) return 'nasa';
  if (list.includes('avgeeks')) return 'avgeeks';
  if (list.includes('fedflix') || list.includes('usgovfilms')) return 'fedflix';
  if (list.includes('prelinger')) return 'prelinger';
  if (list.some((c) => c.includes('lecture') || c.includes('education') || c.includes('university'))) return 'lectures';
  return 'lectures';
}

function classifyCategory(title, description, subject, collection, requestedCategory) {
  if (requestedCategory && requestedCategory !== 'all' && CATEGORIES[requestedCategory]) {
    return requestedCategory;
  }
  const text = `${title} ${description} ${Array.isArray(subject) ? subject.join(' ') : subject || ''}`.toLowerCase();
  if (
    /\b(psychology|behavior|behaviour|cognitive|bias|obedience|conformity|milgram|zimbardo|skinner|jung|freud|dream|memory|addiction|placebo|neuropsych|perception|experiment)\b/.test(
      text
    )
  ) {
    return 'psychology';
  }
  if (
    /\b(philosophy|consciousness|epistemology|ethics|paradox|existential|logic|alan watts|bertrand russell|hannah arendt|popper|meaning|free will|mind|language)\b/.test(
      text
    )
  ) {
    return 'philosophy';
  }
  if (
    /\b(sociology|propaganda|media|mcluhan|persuasion|crowd|public relations|bernays|foucault|chomsky|urban|society|economics|social)\b/.test(
      text
    )
  ) {
    return 'society';
  }
  if (
    collection === 'computerchronicles' ||
    collection === 'bell-labs' ||
    /\b(computer|engelbart|shannon|alan kay|information theory|hypertext|arpanet|artificial intelligence|sketchpad|software|computing|synthesizer|cybernetic machine)\b/.test(
      text
    )
  ) {
    return 'tech';
  }
  if (
    /\b(cybernetics|systems thinking|game theory|emergence|complexity|buckminster fuller|eames|james burke|design|biomimicry|architecture|creativity|strategy)\b/.test(
      text
    )
  ) {
    return 'ideas';
  }
  if (
    collection === 'feynman-vault' ||
    collection === 'nasa' ||
    /\b(feynman|sagan|bronowski|fractal|chaos|quantum|illusion|acoustic|physics|relativity|biology|neurobiology|entropy|atom|science|math)\b/.test(
      text
    )
  ) {
    return 'science';
  }
  return 'ideas';
}

function buildArabicFallbackSummary(year, category, collection) {
  const catAr = CATEGORIES[category]?.ar || 'الأفكار والمعرفة';
  const colAr = COLLECTIONS[collection]?.ar || 'أرشيف الإنترنت';
  return `مادة معرفية نادرة من عام ${year} ضمن ${colAr}، تطرح منظوراً غير تقليدي في مجال ${catAr} بأسلوب فكري أصيل.`;
}

function buildFallbackTakeaways(rawTitle, description, category) {
  const catAr = CATEGORIES[category]?.ar || 'المعرفة العميقة';
  const catEn = CATEGORIES[category]?.en || 'Deep Knowledge';
  const firstSentence = String(description || '')
    .split(/(?<=[.!?])\s+/)
    .find((s) => s.length >= 25 && s.length <= 180);

  return {
    arTakeaway: `منظور غير مألوف في ${catAr} يكشف آليات خفية خلف «${rawTitle}» وتأثيرها العميق على فهمنا للعالم.`,
    enTakeaway: firstSentence || `An eye-opening archival exploration in ${catEn} challenging conventional assumptions around "${rawTitle}".`
  };
}

function mapArchiveDocToFilm(doc, requestedCategory) {
  const id = String(doc.identifier || '').trim();
  if (!id) return null;

  // Reuse handcrafted editorial metadata when a live item is already in our curated catalog
  if (curatedById.has(id)) {
    const curated = curatedById.get(id);
    if (requestedCategory && requestedCategory !== 'all' && curated.category !== requestedCategory) {
      return null;
    }
    return curated;
  }

  const rawTitle = String(doc.title || '').replace(/\.(wmv|mp4|avi|mov|mkv)$/i, '').trim();
  if (!rawTitle || EXCLUDE_TITLE_RE.test(rawTitle)) return null;

  const year = Number(doc.year);
  const era = yearToEra(year);
  if (!era) return null;

  const fmts = Array.isArray(doc.format) ? doc.format : [doc.format || ''];
  const hasPlayableVideo =
    fmts.length === 0 || fmts.some((f) => /mp4|mpeg4|h\.264|ogg video|webm|matroska/i.test(String(f)));
  if (!hasPlayableVideo) return null;

  const hasTranscript = fmts.some((f) => /vtt|srt|subrip|closed caption|subtitle/i.test(String(f)));
  const collection = detectCollection(doc.collection, rawTitle);
  const description = cleanText(doc.description, `Archival lecture or documentary (${year}): ${rawTitle}.`);
  const category = classifyCategory(rawTitle, description, doc.subject, collection, requestedCategory);
  const runtime = normalizeRuntime(doc.runtime);
  const isBW = year < 1965;
  const { arTakeaway, enTakeaway } = buildFallbackTakeaways(rawTitle, description, category);

  return {
    id,
    source: 'archive',
    youtubeId: null,
    title: rawTitle,
    arTitle: `${CATEGORIES[category]?.ar || 'مادة معرفية'} — ${rawTitle}`,
    year,
    era,
    category,
    collection,
    runtime,
    isBW,
    hasTranscript,
    arTakeaway,
    enTakeaway,
    description,
    arSummary: buildArabicFallbackSummary(year, category, collection)
  };
}

/**
 * Query Internet Archive Advanced Search API live in the browser for fascinating
 * lectures, psychology, philosophy, sociology, media studies, interviews, and deep
 * science, returning items normalized to the v2 Film schema.
 *
 * @param {object} [options]
 * @param {string} [options.era]      - "all" | "classic" | "1970s" | "1980s" | "1990s" | "2000s+"
 * @param {string} [options.decade]   - Alias for era (backwards compatibility)
 * @param {string} [options.category] - "all" | "psychology" | "society" | "philosophy" | "ideas" | "science" | "tech"
 * @param {string} [options.query]    - Optional free-text search string
 * @param {number} [options.rows=30]  - Max films to return
 * @returns {Promise<Array<object>>}
 */
export async function fetchLiveArchiveFilms({ era, decade, category, query, rows = 30 } = {}) {
  const activeEra = era || decade || 'all';
  const parts = [
    'mediatype:movies',
    'collection:(opensource_movies OR education OR lectures OR television OR prelinger OR avgeeks OR computerchronicles OR mit_ocw OR stanford OR ucberkeley OR FedFlix OR documentaries)'
  ];

  if (activeEra && activeEra !== 'all' && ERA_RANGES[activeEra]) {
    const [start, end] = ERA_RANGES[activeEra];
    parts.push(`year:[${start} TO ${end}]`);
  } else {
    parts.push('year:[1930 TO 2026]');
  }

  if (category && category !== 'all' && CATEGORY_SOLR_TERMS[category]) {
    parts.push(CATEGORY_SOLR_TERMS[category]);
  } else if (!query || !String(query).trim()) {
    parts.push(BROAD_MIND_EXPANDING_TERMS);
  }

  if (query && String(query).trim()) {
    const safeQuery = String(query)
      .trim()
      .replace(/[()[\]{}"\\^~*?:!]/g, ' ')
      .replace(/\s+/g, ' ');
    if (safeQuery) {
      parts.push(`(${safeQuery})`);
    }
  }

  parts.push('-title:(commercial OR commercials OR "home movie" OR trailer OR promo OR cartoon OR "music video")');

  const targetRows = Math.max(1, Math.min(100, Number(rows) || 30));
  const fetchRows = Math.min(100, Math.ceil(targetRows * 2));

  const params = new URLSearchParams({
    q: parts.join(' AND '),
    rows: String(fetchRows),
    output: 'json'
  });

  for (const field of [
    'identifier',
    'title',
    'year',
    'runtime',
    'description',
    'subject',
    'collection',
    'format'
  ]) {
    params.append('fl[]', field);
  }
  params.append('sort[]', 'downloads desc');

  const res = await fetch(`${ARCHIVE_SEARCH_URL}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Internet Archive live search failed (HTTP ${res.status})`);
  }

  const payload = await res.json();
  const docs = payload?.response?.docs || [];

  const seen = new Set();
  const films = [];
  for (const doc of docs) {
    const mapped = mapArchiveDocToFilm(doc, category);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    films.push(mapped);
    if (films.length >= targetRows) break;
  }

  return films;
}


/**
 * archive-api.js — Internet Archive Data Layer & Live Discovery Client
 *
 * Provides both curated local catalog loading (with standalone preload support)
 * and live browser querying against Internet Archive Advanced Search API
 * (https://archive.org/advancedsearch.php?output=json).
 */

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';

export const CATEGORIES = {
  science: { ar: 'العلوم والطبيعة', en: 'Science & Nature' },
  tech: { ar: 'التقنية والحوسبة', en: 'Technology & Computing' },
  space: { ar: 'الفضاء والفلك', en: 'Space & Astronomy' },
  society: { ar: 'المجتمع والتعليم', en: 'Society & Education' },
  industry: { ar: 'الصناعة والهندسة', en: 'Industry & Engineering' },
  health: { ar: 'الصحة والطب', en: 'Health & Medicine' }
};

export const COLLECTIONS = {
  prelinger: { ar: 'أرشيف بريلنجر', en: 'Prelinger Archives' },
  avgeeks: { ar: 'أرشيف A/V Geeks', en: 'A/V Geeks' },
  fedflix: { ar: 'أرشيف FedFlix الحكومي', en: 'FedFlix / NARA' },
  computerchronicles: { ar: 'سجلات الحاسوب', en: 'Computer Chronicles' },
  nasa: { ar: 'أرشيف ناسا الفضائي', en: 'NASA Archives' }
};

const DECADE_RANGES = {
  '1920s': [1920, 1929],
  '1930s': [1930, 1939],
  '1940s': [1940, 1949],
  '1950s': [1950, 1959],
  '1960s': [1960, 1969],
  '1970s': [1970, 1979],
  '1980s': [1980, 1989]
};

const CATEGORY_SOLR_TERMS = {
  science: '(science OR atom OR electricity OR physics OR chemistry OR biology OR weather OR geology OR magnet OR laser OR volcano OR earthquake)',
  tech: '(computer OR telephone OR television OR radio OR electronics OR programming OR software OR telegraph OR calculator OR radar)',
  space: '(space OR apollo OR moon OR rocket OR satellite OR nasa OR skylab OR shuttle OR astronaut OR astronomy OR planet)',
  society: '(school OR etiquette OR manners OR city OR democracy OR citizenship OR family OR safety OR library OR education)',
  industry: '(steel OR factory OR bridge OR dam OR energy OR solar OR wind OR oil OR engineering OR manufacturing OR construction)',
  health: '(health OR hygiene OR nutrition OR medicine OR hospital OR heart OR skin OR sleep OR posture OR disease OR medical)'
};

const EXCLUDE_TITLE_RE = /\b(commercial|commercials|spot|spots|advertisement|promo|trailer|home movie|amateur film|outtakes|countdown leader|screen ads|playlets)\b/i;

let cachedFilms = null;
let inflightLoad = null;
let curatedById = new Map();

/**
 * Build Internet Archive embed player URL.
 * @param {string} id
 * @returns {string}
 */
export function getEmbedUrl(id) {
  return `https://archive.org/embed/${encodeURIComponent(id)}?autoplay=1`;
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
 * Load the curated vintage educational film catalog.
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
  if (text.length <= 260) return text;
  const cut = text.slice(0, 257);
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
      if (h > 4) return 'غير محدد';
      const pad = (n) => String(n).padStart(2, '0');
      return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }
    const m = Number(colonMatch[1]);
    const s = Number(colonMatch[2]);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(m)}:${pad(s)}`;
  }

  return 'غير محدد';
}

function yearToDecade(year) {
  const y = Number(year);
  if (!Number.isFinite(y) || y < 1920 || y > 1989) return null;
  return `${Math.floor(y / 10) * 10}s`;
}

function detectCollection(collections) {
  const list = (Array.isArray(collections) ? collections : [collections]).map((c) =>
    String(c || '').toLowerCase()
  );
  if (list.includes('computerchronicles')) return 'computerchronicles';
  if (list.includes('nasa') || list.some((c) => c.startsWith('nasa'))) return 'nasa';
  if (list.includes('avgeeks')) return 'avgeeks';
  if (list.includes('fedflix') || list.includes('usgovfilms')) return 'fedflix';
  return 'prelinger';
}

function classifyCategory(title, description, subject, collection, requestedCategory) {
  if (requestedCategory && requestedCategory !== 'all' && CATEGORIES[requestedCategory]) {
    return requestedCategory;
  }
  const text = `${title} ${description} ${Array.isArray(subject) ? subject.join(' ') : subject || ''}`.toLowerCase();
  if (collection === 'computerchronicles') return 'tech';
  if (
    collection === 'nasa' ||
    /\b(apollo|gemini|mercury|skylab|shuttle|satellite|lunar|moon|mars|voyager|space|rocket|astronaut|orbit)\b/.test(text)
  ) {
    return 'space';
  }
  if (/\b(health|hygiene|nutrition|hospital|medicine|medical|doctor|skin|heart|sleep|posture|disease|cold)\b/.test(text)) {
    return 'health';
  }
  if (/\b(computer|software|programming|unix|macintosh|telephone|telegraph|television|radio|electronics|radar|calculator)\b/.test(text)) {
    return 'tech';
  }
  if (/\b(steel|bridge|dam|factory|oil|petroleum|manufacturing|atomic power|solar|wind|energy|engineer|construction)\b/.test(text)) {
    return 'industry';
  }
  if (/\b(atom|electricity|magnet|laser|weather|hurricane|earthquake|volcano|biology|plant|science|physics|chemistry|water)\b/.test(text)) {
    return 'science';
  }
  return 'society';
}

function buildArabicFallbackSummary(year, category, collection) {
  const catAr = CATEGORIES[category]?.ar || 'التعليم والمعرفة';
  const colAr = COLLECTIONS[collection]?.ar || 'أرشيف الإنترنت';
  return `بكرة تعليمية نادرة من عام ${year} ضمن ${colAr}، تتناول موضوعات ${catAr} بأسلوب سينمائي أرشيفي أصيل من حقبتها.`;
}

function mapArchiveDocToFilm(doc, requestedCategory) {
  const id = String(doc.identifier || '').trim();
  if (!id) return null;

  // Reuse handcrafted Arabic metadata when a live item is already in our curated catalog
  if (curatedById.has(id)) {
    const curated = curatedById.get(id);
    if (requestedCategory && requestedCategory !== 'all' && curated.category !== requestedCategory) {
      return null;
    }
    return curated;
  }

  const rawTitle = String(doc.title || '').replace(/\.(wmv|mp4|avi|mov)$/i, '').trim();
  if (!rawTitle || EXCLUDE_TITLE_RE.test(rawTitle)) return null;

  const year = Number(doc.year);
  const decade = yearToDecade(year);
  if (!decade) return null;

  const fmts = Array.isArray(doc.format) ? doc.format : [doc.format || ''];
  const hasPlayableVideo = fmts.length === 0 || fmts.some((f) => /mp4|mpeg4|h\.264|ogg video|webm|matroska/i.test(String(f)));
  if (!hasPlayableVideo) return null;

  const collection = detectCollection(doc.collection);
  const description = cleanText(doc.description, `Vintage educational archival film (${year}): ${rawTitle}.`);
  const category = classifyCategory(rawTitle, description, doc.subject, collection, requestedCategory);
  const runtime = normalizeRuntime(doc.runtime);
  const isBW = year < 1962;

  return {
    id,
    title: rawTitle,
    arTitle: `${CATEGORIES[category]?.ar || 'فيلم أرشيفي'} — ${rawTitle}`,
    year,
    decade,
    category,
    collection,
    runtime,
    isBW,
    description,
    arSummary: buildArabicFallbackSummary(year, category, collection)
  };
}

/**
 * Query Internet Archive Advanced Search API live in the browser and map results
 * directly into the Bakra Archive Film schema.
 *
 * @param {object} [options]
 * @param {string} [options.decade]   - "all" or "1920s".."1980s"
 * @param {string} [options.category] - "all" or "science"|"tech"|"space"|"society"|"industry"|"health"
 * @param {string} [options.query]    - Optional free-text search string
 * @param {number} [options.rows=30]  - Max films to return
 * @returns {Promise<Array<object>>}
 */
export async function fetchLiveArchiveFilms({ decade, category, query, rows = 30 } = {}) {
  const parts = [
    'collection:(prelinger OR avgeeks OR FedFlix OR computerchronicles OR nasa)',
    'mediatype:movies'
  ];

  if (decade && decade !== 'all' && DECADE_RANGES[decade]) {
    const [start, end] = DECADE_RANGES[decade];
    parts.push(`year:[${start} TO ${end}]`);
  } else {
    parts.push('year:[1920 TO 1989]');
  }

  if (category && category !== 'all' && CATEGORY_SOLR_TERMS[category]) {
    parts.push(CATEGORY_SOLR_TERMS[category]);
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

  parts.push('-title:(commercial OR commercials OR "home movie" OR trailer OR promo)');

  const targetRows = Math.max(1, Math.min(100, Number(rows) || 30));
  const fetchRows = Math.min(100, Math.ceil(targetRows * 2));

  const params = new URLSearchParams({
    q: parts.join(' AND '),
    rows: String(fetchRows),
    output: 'json'
  });

  for (const field of ['identifier', 'title', 'year', 'runtime', 'description', 'subject', 'collection', 'format']) {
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

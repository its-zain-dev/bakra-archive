#!/usr/bin/env node
/**
 * fetch-films.mjs — Bakra Archive v2 Curated Knowledge Vault Verifier & Harvester
 *
 * Validates, normalizes, deduplicates, and live-verifies the hybrid v2 catalog
 * (`../data/films.json`) spanning Internet Archive (`source: "archive"`) and
 * YouTube (`source: "youtube"`) mind-expanding lectures, experiments, and
 * archival documentaries across 6 intellectual domains:
 *   psychology | society | philosophy | ideas | science | tech
 *
 * Live verification performed:
 * - Archive.org items: verifies `https://archive.org/metadata/<id>/files` has
 *   a playable `.mp4` derivative, and probes `cors.archive.org` for non-empty
 *   `.vtt`/`.srt` tracks (>200 bytes with cue timestamps) to set `hasTranscript`.
 * - YouTube items: verifies `https://www.youtube.com/oembed` returns HTTP 200.
 *
 * Usage:
 *   node scripts/fetch-films.mjs              # Verify & refresh data/films.json in place
 *   node scripts/fetch-films.mjs --dry-run    # Verify without writing data/films.json
 *   node scripts/fetch-films.mjs --discover   # Also append freshly discovered Archive.org items
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, COLLECTIONS, yearToEra } from '../js/archive-api.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = resolve(__dirname, '../data/films.json');
const SEARCH_ENDPOINT = 'https://archive.org/advancedsearch.php';
const METADATA_ENDPOINT = 'https://archive.org/metadata';
const CORS_ARCHIVE_BASE = 'https://cors.archive.org/cors';
const YOUTUBE_OEMBED_BASE = 'https://www.youtube.com/oembed';

const VALID_ERAS = new Set(['classic', '1970s', '1980s', '1990s', '2000s+']);
const VALID_CATEGORIES = new Set(Object.keys(CATEGORIES));
const VALID_COLLECTIONS = new Set(Object.keys(COLLECTIONS));

const EXCLUDE_TITLE_RE =
  /\b(commercial|commercials|spot|spots|advertisement|promo|trailer|home movie|amateur film|outtakes|countdown leader|screen ads|playlets|music video|unboxing|gameplay|vlog|tiktok|shorts|safety|hygiene|traffic|accident|driver education|etiquette|manners)\b/i;

function encodeArchivePath(fileName) {
  return String(fileName)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function cleanDescription(raw, fallbackTitle = '') {
  if (!raw) {
    return fallbackTitle
      ? `Archival lecture or documentary: ${fallbackTitle}.`
      : 'Archival lecture or documentary from the Internet Archive.';
  }
  const text = (Array.isArray(raw) ? raw.join(' ') : String(raw))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/Â(?=["'“”\w\s])/g, '"')
    .replace(/To license this film[\s\S]*$/i, '')
    .replace(/Help us get more films like this online![\s\S]*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return `Archival lecture or documentary: ${fallbackTitle}.`;
  if (text.length <= 280) return text;
  const cut = text.slice(0, 277);
  const lastSentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastSentence > 120) return cut.slice(0, lastSentence + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut).trim() + '...';
}

function formatRuntime(rawRuntime, mp4LengthSeconds) {
  const secs = Number(mp4LengthSeconds);
  if (Number.isFinite(secs) && secs >= 30 && secs < 36000) {
    const total = Math.round(secs);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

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
  if (list.some((c) => c.includes('ted')) || titleLower.includes('ted talk')) return 'ted-archive';
  if (list.some((c) => c.includes('nfb')) || titleLower.includes('national film board')) return 'nfb';
  if (list.includes('computerchronicles')) return 'computerchronicles';
  if (list.includes('nasa') || list.some((c) => c.startsWith('nasa'))) return 'nasa';
  if (list.includes('avgeeks')) return 'avgeeks';
  if (list.includes('fedflix') || list.includes('usgovfilms')) return 'fedflix';
  if (list.includes('prelinger')) return 'prelinger';
  return 'lectures';
}

function classifyCategory(title, desc, subject, collection) {
  const text = `${title} ${desc} ${Array.isArray(subject) ? subject.join(' ') : subject || ''}`.toLowerCase();
  if (/\b(psychology|behavior|behaviour|cognitive|bias|obedience|conformity|milgram|zimbardo|skinner|jung|freud|dream|memory|addiction|placebo|perception|experiment)\b/.test(text)) {
    return 'psychology';
  }
  if (/\b(philosophy|consciousness|epistemology|ethics|paradox|existential|logic|alan watts|bertrand russell|hannah arendt|popper|free will|mind)\b/.test(text)) {
    return 'philosophy';
  }
  if (/\b(sociology|propaganda|media|mcluhan|persuasion|crowd|public relations|bernays|foucault|chomsky|urban|society|economics|social)\b/.test(text)) {
    return 'society';
  }
  if (collection === 'computerchronicles' || collection === 'bell-labs' || /\b(computer|engelbart|shannon|alan kay|information theory|hypertext|arpanet|artificial intelligence|sketchpad|software|computing)\b/.test(text)) {
    return 'tech';
  }
  if (/\b(cybernetics|systems thinking|game theory|emergence|complexity|buckminster fuller|eames|james burke|design|architecture|creativity)\b/.test(text)) {
    return 'ideas';
  }
  if (collection === 'feynman-vault' || collection === 'nasa' || /\b(feynman|sagan|bronowski|fractal|chaos|quantum|illusion|physics|relativity|biology|neurobiology|entropy|science|math)\b/.test(text)) {
    return 'science';
  }
  return 'ideas';
}

async function fetchWithRetry(url, options = {}, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'User-Agent': 'BakraArchiveCurator/2.0 (+https://archive.org)',
          ...(options.headers || {})
        }
      });
      clearTimeout(timer);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
}

async function runWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

/**
 * Verify an Archive.org item has a playable MP4 and probe CORS-accessible VTT/SRT subtitles.
 */
async function verifyArchiveItem(id) {
  const cleanId = String(id || '').trim();
  const metaUrl = `${METADATA_ENDPOINT}/${encodeURIComponent(cleanId)}/files`;
  try {
    const res = await fetchWithRetry(metaUrl);
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const payload = await res.json();
    const files = Array.isArray(payload?.result) ? payload.result : [];
    if (files.length === 0) return { ok: false, reason: 'empty files list' };

    const mp4Files = files.filter((f) => {
      if (!f || !f.name) return false;
      const lower = f.name.toLowerCase();
      if (!lower.endsWith('.mp4')) return false;
      if (lower.includes('_thumbs') || lower.includes('preview')) return false;
      const size = Number(f.size || 0);
      return size === 0 || size > 50000;
    });
    if (mp4Files.length === 0) return { ok: false, reason: 'no playable .mp4' };

    const subFiles = files.filter((f) => {
      if (!f || !f.name) return false;
      if (!/\.(vtt|srt)$/i.test(f.name)) return false;
      const size = Number(f.size || 0);
      return size === 0 || size > 200;
    });

    subFiles.sort((a, b) => {
      const score = (f) => {
        const name = String(f.name || '').toLowerCase();
        let s = 0;
        if (!name.includes('.asr.')) s += 30;
        if (name.endsWith('.vtt')) s += 20;
        if (name.endsWith('.srt')) s += 10;
        if (/\ben\b|\.en\.|_en\./.test(name)) s += 15;
        if (Number(f.size || 0) > 200) s += 10;
        return s;
      };
      return score(b) - score(a);
    });

    let hasTranscript = false;
    for (const sf of subFiles.slice(0, 3)) {
      const corsUrl = `${CORS_ARCHIVE_BASE}/${encodeURIComponent(cleanId)}/${encodeArchivePath(sf.name)}`;
      try {
        const subRes = await fetchWithRetry(corsUrl, {}, 1);
        if (subRes.ok) {
          const body = (await subRes.text()).trim();
          if (body.length > 200 && /-->/.test(body)) {
            hasTranscript = true;
            break;
          }
        }
      } catch {
        // try next subtitle file
      }
    }

    const bestMp4 = mp4Files.find((f) => f.length) || mp4Files[0];
    return { ok: true, hasTranscript, mp4Length: bestMp4?.length };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

/**
 * Verify a YouTube video ID is live and embeddable via YouTube oEmbed.
 */
async function verifyYouTubeItem(youtubeId) {
  const ytId = String(youtubeId || '').trim();
  if (!ytId) return { ok: false, reason: 'missing youtubeId' };
  const url = `${YOUTUBE_OEMBED_BASE}?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`;
  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) return { ok: false, reason: `oEmbed HTTP ${res.status}` };
    await res.json();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

/**
 * Normalize and validate a single v2 Film record.
 */
function normalizeFilm(raw, verifyResult) {
  const source = raw.source === 'youtube' ? 'youtube' : 'archive';
  const id = String(raw.id || '').trim();
  const youtubeId = source === 'youtube' ? String(raw.youtubeId || '').trim() : null;
  const year = Number(raw.year);
  const era = yearToEra(year);

  const film = {
    id,
    source,
    youtubeId,
    title: String(raw.title || '').trim(),
    arTitle: String(raw.arTitle || '').trim(),
    year,
    era,
    category: String(raw.category || '').trim(),
    collection: String(raw.collection || '').trim(),
    runtime: String(raw.runtime || '').trim() || formatRuntime(null, verifyResult?.mp4Length),
    isBW: Boolean(raw.isBW),
    hasTranscript: source === 'archive' ? Boolean(verifyResult?.hasTranscript) : false,
    arTakeaway: String(raw.arTakeaway || '').trim(),
    enTakeaway: String(raw.enTakeaway || '').trim(),
    arSummary: String(raw.arSummary || '').trim(),
    description: String(raw.description || '').trim()
  };

  if (!film.id) throw new Error('Film entry missing id');
  if (film.source === 'youtube' && !film.youtubeId) throw new Error(`Missing youtubeId for ${film.id}`);
  if (!VALID_ERAS.has(film.era)) throw new Error(`Invalid era for ${film.id}: ${film.era} (year ${film.year})`);
  if (!VALID_CATEGORIES.has(film.category)) throw new Error(`Invalid category for ${film.id}: ${film.category}`);
  if (!VALID_COLLECTIONS.has(film.collection)) throw new Error(`Invalid collection for ${film.id}: ${film.collection}`);

  const requiredStrings = ['title', 'arTitle', 'runtime', 'arTakeaway', 'enTakeaway', 'arSummary', 'description'];
  for (const field of requiredStrings) {
    if (!film[field]) throw new Error(`Empty required field "${field}" for ${film.id}`);
  }

  return film;
}

/**
 * Optional live Archive.org discovery pass for mind-expanding lectures (--discover).
 */
async function discoverExtraFilms(existingIds, targetExtra = 10) {
  const queries = [
    'mediatype:movies AND (subject:psychology OR subject:philosophy OR subject:cybernetics) AND year:[1950 TO 2024]',
    'mediatype:movies AND (title:feynman OR title:mcluhan OR title:chomsky OR title:eames) AND year:[1950 TO 2024]'
  ];
  const extras = [];
  for (const q of queries) {
    if (extras.length >= targetExtra) break;
    const params = new URLSearchParams({ q, rows: '20', output: 'json' });
    for (const f of ['identifier', 'title', 'year', 'runtime', 'description', 'subject', 'collection', 'format']) {
      params.append('fl[]', f);
    }
    params.append('sort[]', 'downloads desc');
    const res = await fetchWithRetry(`${SEARCH_ENDPOINT}?${params.toString()}`);
    if (!res.ok) continue;
    const data = await res.json();

    for (const doc of data.response?.docs || []) {
      if (extras.length >= targetExtra) break;
      const id = String(doc.identifier || '').trim();
      if (!id || existingIds.has(id)) continue;
      const title = String(doc.title || '').replace(/\.(wmv|mp4|avi|mov|mkv)$/i, '').trim();
      const year = Number(doc.year);
      const era = yearToEra(year);
      if (!title || !era || EXCLUDE_TITLE_RE.test(title)) continue;

      const check = await verifyArchiveItem(id);
      if (!check.ok) continue;

      const collection = detectCollection(doc.collection, title);
      const description = cleanDescription(doc.description, title);
      const category = classifyCategory(title, description, doc.subject, collection);
      const catMeta = CATEGORIES[category];
      const colMeta = COLLECTIONS[collection];

      existingIds.add(id);
      extras.push(
        normalizeFilm(
          {
            id,
            source: 'archive',
            youtubeId: null,
            title,
            arTitle: `${catMeta.ar} — ${title}`,
            year,
            era,
            category,
            collection,
            runtime: formatRuntime(doc.runtime, check.mp4Length),
            isBW: year < 1965,
            hasTranscript: check.hasTranscript,
            arTakeaway: `منظور معرفي غير مألوف في ${catMeta.ar} يستكشف أبعاد «${title}».`,
            enTakeaway: `An archival deep-dive in ${catMeta.en} exploring unconventional perspectives in "${title}".`,
            arSummary: `مادة أرشيفية نادرة من عام ${year} ضمن ${colMeta.ar}، تتناول موضوعاً فكرياً عميقاً في ${catMeta.ar}.`,
            description
          },
          check
        )
      );
    }
  }
  return extras;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const enableDiscover = process.argv.includes('--discover');

  const rawCatalog = JSON.parse(await readFile(CATALOG_PATH, 'utf8'));
  if (!Array.isArray(rawCatalog)) {
    throw new Error(`${CATALOG_PATH} must contain a JSON array`);
  }

  // Deduplicate by id and youtubeId
  const seenIds = new Set();
  const seenYtIds = new Set();
  const uniqueRaw = [];
  for (const item of rawCatalog) {
    const id = String(item.id || '').trim();
    const ytId = item.source === 'youtube' && item.youtubeId ? String(item.youtubeId).trim() : null;
    if (!id || seenIds.has(id) || (ytId && seenYtIds.has(ytId))) {
      console.warn(`[WARN] Duplicate or empty entry skipped: ${id}`);
      continue;
    }
    seenIds.add(id);
    if (ytId) seenYtIds.add(ytId);
    uniqueRaw.push(item);
  }

  console.log(`Verifying ${uniqueRaw.length} v2 catalog items live (concurrency=8)...`);

  const verified = await runWithConcurrency(uniqueRaw, 8, async (item) => {
    const check =
      item.source === 'youtube'
        ? await verifyYouTubeItem(item.youtubeId)
        : await verifyArchiveItem(item.id);
    return { item, check };
  });

  const catalog = [];
  let droppedCount = 0;

  for (const { item, check } of verified) {
    if (!check.ok) {
      droppedCount += 1;
      console.warn(`[DROP] ${item.source} ${item.id} (${item.title}): ${check.reason}`);
      continue;
    }
    catalog.push(normalizeFilm(item, check));
  }

  if (enableDiscover) {
    const existingIds = new Set(catalog.map((f) => f.id));
    const discovered = await discoverExtraFilms(existingIds, 10);
    catalog.push(...discovered);
    console.log(`Appended ${discovered.length} freshly discovered Archive.org items.`);
  }

  catalog.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));

  if (!dryRun) {
    await mkdir(dirname(CATALOG_PATH), { recursive: true });
    await writeFile(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
  }

  const countBy = (key) =>
    catalog.reduce((acc, item) => {
      acc[item[key]] = (acc[item[key]] || 0) + 1;
      return acc;
    }, {});

  const archiveCount = catalog.filter((f) => f.source === 'archive').length;
  const ytCount = catalog.filter((f) => f.source === 'youtube').length;
  const transcriptCount = catalog.filter((f) => f.hasTranscript).length;
  const transcriptPct = archiveCount > 0 ? ((transcriptCount / archiveCount) * 100).toFixed(1) : '0.0';

  console.log(`\n${dryRun ? '[DRY RUN] Verified' : 'Wrote'} ${catalog.length} items (dropped ${droppedCount}) -> ${CATALOG_PATH}`);
  console.log(`Sources:     archive=${archiveCount}, youtube=${ytCount}`);
  console.log(`Transcripts: ${transcriptCount}/${archiveCount} Archive items (${transcriptPct}%)`);
  console.log('By category:', JSON.stringify(countBy('category')));
  console.log('By era:     ', JSON.stringify(countBy('era')));
  console.log('By collection:', JSON.stringify(countBy('collection')));
}

main().catch((err) => {
  console.error('[ERROR] Failed to verify/build v2 catalog:', err);
  process.exit(1);
});

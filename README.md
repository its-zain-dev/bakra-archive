# أرشيف البكرة — Bakra Archive (v2)

> **منصة ثنائية اللغة (عربي RTL / إنجليزي LTR) لاستكشاف الأفكار غير المطروقة والتجارب النفسية والاجتماعية النادرة والحوارات الفلسفية العميقة وألغاز العلوم وتاريخ التقنية — مع ترجمة حية بالعربية والإنجليزية.**
>
> *A bilingual (Arabic RTL / English LTR) mind-expanding cinema web app for discovering rare psychology experiments, social & media critiques, philosophical dialogues, unconventional ideas, science mysteries, and computing history — complete with live synced Arabic & English captions.*

**الموقع المباشر / Live Site:** [https://its-zain-dev.github.io/bakra-archive/](https://its-zain-dev.github.io/bakra-archive/)

---

## نظرة عامة (بالعربية)

**أرشيف البكرة (الإصدار الثاني v2)** هو خزنة معرفية سينمائية مصممة بروح قاعات العرض الكلاسيكية وشاشات البث الأرشيفية، مخصصة لتقديم **97 عرضاً معرفياً نادراً وموثقاً** (محاضرات تاريخية، تجارب نفسية واجتماعية، حوارات فلسفية، وأفلام وثائقية فكرية من `Internet Archive` و`YouTube`) — لتخرج من كل مشاهدة بفكرة جديدة تغيّر نظرتك، مع بطاقة فهرس ثنائية اللغة تلخّص «الفكرة الجديدة التي ستخرج بها».

### أبرز مزايا الإصدار v2
- **97 عرضاً معرفياً نادراً وموثقاً مباشرةً:**
  - **67 فيلماً من Internet Archive** (تعمل مباشرةً عبر مشغّل `<video>` مع رجوع تلقائي لـ iframe عند الحاجة)، منها **28 فيلماً بنصوص صوتية CORS موثّقة** (`41.8%` من أفلام الأرشيف) تدعم الترجمة الحية.
  - **30 عرضاً مختاراً من YouTube** موثّقة وقابلة للتضمين مع دعم ترجمة YouTube المدمجة.
  - **20 عرضاً بالأبيض والأسود و77 ملوّناً**، تشمل جميع الحقب: `classic` (≤1969: 29)، `1970s` (15)، `1980s` (15)، `1990s` (7)، `2000s+` (31).
- **ستة مجالات فكرية متوازنة:**
  1. **علم النفس والسلوك (`psychology` — 16):** تجارب السلوك البشري، الدوافع اللاواعية، الإدراك، والمقابلات النفسية التاريخية.
  2. **المجتمع والإعلام (`society` — 16):** الدعاية، التشكيل الإعلامي، الديناميكيات الاجتماعية، والمدن والمجتمعات.
  3. **الفلسفة والوعي (`philosophy` — 16):** حوارات نادرة مع كبار الفلاسفة والمفكرين حول الوعي واللغة والحرية والهوية.
  4. **أفكار غير مطروقة (`ideas` — 16):** تفكير النظم، نظرية الألعاب، السبرانيطيقا، والأنماط الإبداعية غير التقليدية.
  5. **ألغاز العلوم (`science` — 17):** محاضرات ريتشارد فاينمان وكارل ساغان، الأطر المرجعية، الهندسة الطوبولوجية، وعجائب الفيزياء والإدراك.
  6. **تاريخ التقنية والأفكار (`tech` — 16):** عروض دوغلاس إنجلبارت، كلود شانون، مختبرات بيل، آلات التفكير المبكرة، وجذور الحوسبة الحديثة.
- **واجهة ثنائية اللغة بالكامل (عربي / EN):** تبديل فوري بين العربية (`RTL`) والإنجليزية (`LTR`) يشمل جميع عناصر الواجهة وبطاقة الفكرة وخلاصة المشاهدة (`arTakeaway` / `enTakeaway`) والملخصات (`arSummary` / `description`) مع حفظ التفضيل محلياً.
- **محرك الترجمة الحية (AR + EN Live Captions):**
  - يجلب ملفات `.vtt` و`.srt` مباشرة عبر `cors.archive.org` ويحلّلها بدقة زمنية متزامنة مع مشغّل `<video>`.
  - يترجم الجمل القادمة استباقياً (Lookahead Batched Translation) إلى العربية مع تخزين مؤقت دائم (`localStorage` LRU) لعدم إعادة الترجمة عند التكرار.
  - أربعة أوضاع فورية عبر شريط التحكم أو مفتاح `V`: **إيقاف (`off`)**، **عربي (`ar`)**، **إنجليزي (`en`)**، و**ثنائي اللغة (`عربي + EN`)**.
- **وضعان للاستكشاف:**
  - **مختارات عميقة (`Curated`):** تشغيل فوري من الفهرس الموثّق `data/films.json`.
  - **استكشاف مباشر من الأرشيف (`Live`):** بحث حي من المتصفح عبر واجهة `archive.org` مع تخزين مؤقت في الذاكرة.
- **تجربة عرض سينمائية وأدوات إنتاجية:** تصفية حسب الحقبة والمجال وخيار «أبيض وأسود فقط»، مؤثرات بصرية اختيارية (أبيض وأسود، خطوط شاشة CRT، سيبيا أرشيفي، وضع السينما)، شريط سجل الجلسة، قائمة «المحفوظات» المحلية، ومشاركة روابط مباشرة عبر `?film=<id>`.
- **اختصارات لوحة المفاتيح (تعمل بالعربية والإنجليزية):**
  - `Space` أو `R`: فكرة / بكرة عشوائية جديدة
  - `→` / `←`: البكرة السابقة / التالية في سجل الجلسة (متكيفة مع RTL/LTR)
  - `V`: تبديل وضع الترجمة الحية (CC)
  - `S`: حفظ أو إزالة البكرة الحالية
  - `B`: تبديل فلتر الأبيض والأسود
  - `C`: تبديل خطوط شاشة CRT
  - `T`: تبديل وضع السينما المركّز
  - `Esc`: إغلاق النوافذ الجانبية أو الخروج من وضع السينما

### التشغيل محلياً
نظراً لأن المشروع يستخدم وحدات JavaScript القياسية (`ES Modules`) بدون أدوات بناء ويقرأ ملف `data/films.json` عبر `fetch`، شغّله عبر أي خادم HTTP محلي من داخل مجلد المشروع:

```bash
# باستخدام Python 3
python3 -m http.server 8080

# أو باستخدام Node.js (npx)
npx --yes serve -l 8080 .
```

ثم افتح المتصفح على `http://localhost:8080`.

### تحديث والتحقق من الفهرس (`scripts/fetch-films.mjs`)
يتضمن المشروع سكربت Node.js (إصدار 22+) يتحقق مباشرةً من صلاحية جميع عناصر Internet Archive (ملفات `.mp4` ونصوص `.vtt`/`.srt` عبر `cors.archive.org`) وYouTube (`oEmbed`):

```bash
# التحقق المباشر بدون تعديل الملف
node scripts/fetch-films.mjs --dry-run

# التحقق وتحديث data/films.json في مكانه
node scripts/fetch-films.mjs

# التحقق مع اكتشاف وإضافة عروض جديدة من Internet Archive
node scripts/fetch-films.mjs --discover
```

---

## English Overview

**Bakra Archive v2 (أرشيف البكرة)** is a zero-build, vanilla HTML/CSS/ES-Module bilingual web app styled in a warm 16mm archival Telecine aesthetic. It curates **97 live-verified, non-mainstream mind-expanding films, psychology experiments, philosophical dialogues, and lectures** streamed from **Internet Archive** and **YouTube**, featuring a full **Arabic RTL / English LTR** UI switch and a **Live Synced AR+EN Captions Engine**.

**Live GitHub Pages Deployment:** [https://its-zain-dev.github.io/bakra-archive/](https://its-zain-dev.github.io/bakra-archive/)

### Key Highlights (v2)
- **Curated Mind-Expanding Vault (`97` live-verified videos):**
  - **Sources:** `67` Internet Archive direct MP4 items (`69.1%`) + `30` embed-verified YouTube items (`30.9%`); `20` B&W / `77` Color.
  - **6 Intellectual Domains:** `psychology` (16), `society` (16), `philosophy` (16), `ideas` (16), `science` (17), `tech` (16).
  - **5 Eras:** `classic` ≤1969 (29), `1970s` (15), `1980s` (15), `1990s` (7), `2000s+` (31).
  - Every entry includes curated bilingual titles (`arTitle` / `title`), key takeaways (`arTakeaway` / `enTakeaway`), and contextual summaries (`arSummary` / `description`).
- **Full Bilingual AR / EN Interface (`js/i18n.js`):** Instant RTL/LTR toggle covering all controls, filters, index cards, drawers, modals, toasts, and keyboard hint labels (146 paired keys in both `ar` and `en`), persisted in `localStorage`.
- **Live Synced AR+EN Captions Engine (`js/captions.js`):**
  - `28/67` Archive.org videos (`41.8%`) ship with live-verified CORS `.vtt`/`.srt` transcripts fetched via `cors.archive.org`.
  - Real-time cue synchronization against HTML5 `<video>.currentTime` with lookahead batched Arabic translation and persistent `localStorage` LRU caching.
  - Four live modes (`off`, `ar`, `en`, `both` — toggleable via UI or the `V` key), plus built-in caption control parameters for YouTube embeds.
- **Projector Console & Archival UX:** Era/category/B&W filters, optional B&W, CRT scanlines, Archival Sepia, and Theater modes, non-repeating random discovery, session history filmstrip, local saved reels drawer, and `?film=<id>` deep-link sharing.

### Project Structure

```text
vintage-edu-tv/
├── index.html               # Semantic bilingual RTL/LTR markup (58 DOM IDs, 82 data-i18n bindings)
├── styles.css               # Vanilla CSS 16mm projector, index card, bilingual & live captions styling
├── data/
│   └── films.json           # 97 live-verified mind-expanding videos (67 Archive.org + 30 YouTube)
├── js/
│   ├── i18n.js              # Arabic (RTL) / English (LTR) dictionary (146 keys) & document localization
│   ├── captions.js          # WebVTT/SRT parser, CORS fetcher, live video cue sync & batched AR translation
│   ├── archive-api.js       # Curated loader (supports window.__PRELOADED_FILMS__), media/subtitle resolver & live search
│   ├── state.js             # App state, era/topic filters, non-repeating shuffle, history, saved & caption prefs
│   └── app.js               # Main UI controller, hybrid <video>/iframe playback, CRT transitions & shortcuts
├── scripts/
│   └── fetch-films.mjs      # Node 22 ESM hybrid Archive/YouTube catalog verifier & harvester
└── README.md                # Bilingual documentation
```

### Running Locally

No build step or npm dependencies required — serve the folder over HTTP:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` (you can deep-link any item via `?film=<id>`).

### Verifying & Refreshing the Catalog

Requires Node.js 22+ with outbound network access:

```bash
node scripts/fetch-films.mjs --dry-run   # Live-verify all 97 items without modifying data/films.json
node scripts/fetch-films.mjs             # Verify & refresh data/films.json in place
node scripts/fetch-films.mjs --discover  # Also discover and append additional Archive.org items
```

### Licensing & Attribution
Archival films, thumbnails, and transcripts are streamed directly from public-domain and open collections on the [Internet Archive](https://archive.org) alongside curated educational lectures embedded from [YouTube](https://www.youtube.com).

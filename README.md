# أرشيف البكرة — Bakra Archive

> **منصة عربية لاستكشاف ومشاهدة الأفلام التعليمية والوثائقية النادرة من عشرينيات حتى ثمانينيات القرن العشرين (1920–1989).**
>
> *An Arabic-first (RTL) vintage cinema web app for discovering and watching rare public-domain 16mm educational films from the 1920s–1980s, powered by the Internet Archive.*

---

## نظرة عامة (بالعربية)

**أرشيف البكرة** هو جهاز عرض سينمائي رقمي مستوحى من بكرات 16مم وقاعات العرض التعليمية الكلاسيكية. يتيح لك التصفح العشوائي غير المكرر عبر **116 فيلماً تعليمياً نادراً وموثقاً** (مع إمكانية **الاستكشاف المباشر** من أرشيف الإنترنت)، مرفقاً ببطاقة فهرس عربية تشرح ما يعلّمه كل فيلم ومصدره الأصلي.

### أبرز المزايا
- **116 بكرة تعليمية موثّقة (1920–1988):** موزعة بتوازن عبر جميع العقود (`1920s` حتى `1980s`) وستة مجالات رئيسية: **العلوم، التقنية، الفضاء، المجتمع، الصناعة، والصحة** (53 فيلماً بالأبيض والأسود و63 فيلماً ملوّناً)، مع عناوين وملخصات عربية مكتوبة بعناية.
- **وضعان للتشغيل:**
  - **مختارات موثقة (`Curated`):** تشغيل فوري من الفهرس المحلّي الموثّق `data/films.json`.
  - **استكشاف مباشر من الأرشيف (`Live`):** استعلام مباشر من المتصفح عبر واجهة البحث المتقدم في `archive.org` مع تخزين مؤقت في الذاكرة ورجوع سلس للمختارات عند تعذّر الاتصال.
- **تصفية فورية وتجربة عرض أصيلة:** تصفية حسب العقد والمجال وخيار «أبيض وأسود فقط»، ومؤثرات بصرية اختيارية (أبيض وأسود، خطوط شاشة CRT، سيبيا أرشيفي، ووضع السينما)، وتأثير تشويش CRT عابر عند تبديل البكرات.
- **سجل الجلسة والمحفوظات والمشاركة:** شريط بكرات 16مم للعودة السريعة إلى ما شاهدته، وقائمة «المحفوظات» المخزّنة محلياً في `localStorage`، وروابط مباشرة قابلة للمشاركة عبر `?film=<archive_id>`.
- **اختصارات لوحة المفاتيح (تعمل بالعربية والإنجليزية):**
  - `Space` أو `R`: بكرة عشوائية جديدة
  - `→` / `←`: البكرة السابقة / التالية في سجل الجلسة (متوافقة مع RTL)
  - `S`: حفظ أو إزالة البكرة الحالية
  - `B`: تبديل فلتر الأبيض والأسود
  - `C`: تبديل خطوط شاشة CRT
  - `T`: تبديل وضع السينما
  - `Esc`: إغلاق النوافذ الجانبية أو الخروج من وضع السينما

### مصادر الأفلام (الملكية العامة)
تُبث جميع الأفلام مباشرةً من خوادم **[Internet Archive](https://archive.org/details/movies)** ضمن الملكية العامة والأرشيف المفتوح، من خمس مجموعات تعليمية وتاريخية معتمدة:
- **Prelinger Archives** (`prelinger` — 55 بكرة): أفلام الفصول الدراسية والتوعية الاجتماعية والعلوم الصناعية.
- **FedFlix / NARA** (`fedflix` — 26 بكرة): أفلام تعليمية ووثائقية حكومية أمريكية تاريخية.
- **A/V Geeks** (`avgeeks` — 21 بكرة): أفلام مدرسية وصحية وتربوية نادرة على شرائط 16مم.
- **Computer Chronicles** (`computerchronicles` — 8 بكرات): حلقات تاريخية عن بدايات الحاسوب الشخصي في الثمانينيات.
- **NASA Archives** (`nasa` — 6 بكرات): أفلام وثائقية رسمية حول استكشاف الفضاء وبرامج أبولو ومكوك الفضاء.

### التشغيل محلياً
نظراً لأن المشروع يستخدم وحدات JavaScript القياسية (`ES Modules`) ويقرأ ملف `data/films.json` عبر `fetch`، شغّله عبر أي خادم HTTP محلي بسيط من داخل مجلد المشروع:

```bash
# باستخدام Python 3
python3 -m http.server 8080

# أو باستخدام Node.js (npx)
npx --yes serve -l 8080 .
```

ثم افتح المتصفح على `http://localhost:8080`.

### تحديث فهرس الأفلام (`scripts/fetch-films.mjs`)
يتضمن المشروع سكربت Node.js (إصدار 22+) يتحقق من معرّفات الأفلام مباشرةً عبر واجهة Internet Archive (`advancedsearch.php` و`metadata/<id>`) ويحدّث ملف `data/films.json`:

```bash
# إعادة بناء الفهرس الموثّق (116 بكرة) مع التحقق المباشر وتحديث المدد والبيانات
node scripts/fetch-films.mjs

# بناء الفهرس مع اكتشاف وإضافة أفلام تعليمية جديدة تلقائياً من الأرشيف
node scripts/fetch-films.mjs --discover
```

---

## English Overview

**Bakra Archive (أرشيف البكرة)** is a zero-build, vanilla HTML/CSS/ES-Module web application designed in a warm 16mm archival Telecine aesthetic for exploring rare vintage educational films (`1920`–`1989`) streamed directly from the **Internet Archive**.

### Project Structure

```text
vintage-edu-tv/
├── index.html               # Semantic RTL Arabic markup (44-ID DOM contract)
├── styles.css               # Vanilla CSS 16mm projector & library index-card styling
├── data/
│   └── films.json           # 116 live-verified vintage educational films with Arabic metadata
├── js/
│   ├── archive-api.js       # Curated loader (supports window.__PRELOADED_FILMS__) & live archive.org search client
│   ├── state.js             # App state, non-repeating random pool, history stack & localStorage persistence
│   └── app.js               # UI controller, CRT static transitions, filters, drawer/modal & keyboard shortcuts
├── scripts/
│   └── fetch-films.mjs      # Node 22 ESM catalog harvester & live archive.org verifier
└── README.md                # Bilingual documentation
```

### Catalog Breakdown (`data/films.json`)
- **Total:** `116` verified public-domain educational reels (`53` B&W, `63` Color)
- **Decades:** `1920s` (7), `1930s` (14), `1940s` (20), `1950s` (23), `1960s` (20), `1970s` (14), `1980s` (18)
- **Categories:** `science` (23), `tech` (23), `space` (22), `industry` (17), `health` (16), `society` (15)
- **Collections:** `prelinger` (55), `fedflix` (26), `avgeeks` (21), `computerchronicles` (8), `nasa` (6)

### Running Locally

No bundler or dependencies required — serve the directory with any static HTTP server:

```bash
python3 -m http.server 8080
```

Visit `http://localhost:8080` (you can also deep-link to any Internet Archive item using `?film=<identifier>`, e.g. `?film=AIsforAtom1953`).

### Refreshing the Catalog

Requires Node.js 22+ with outbound access to `https://archive.org`:

```bash
node scripts/fetch-films.mjs            # Verify & rebuild curated 116-film catalog
node scripts/fetch-films.mjs --discover # Also harvest additional verified educational films
```

### Licensing & Attribution
All embedded films and thumbnails are hosted and streamed by the [Internet Archive](https://archive.org) from public-domain and open-archive collections (`prelinger`, `avgeeks`, `FedFlix`, `computerchronicles`, `nasa`).

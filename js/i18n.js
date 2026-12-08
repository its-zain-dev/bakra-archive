/**
 * i18n.js — Bilingual UI localization (Arabic RTL / English LTR)
 * for Bakra Archive (أرشيف البكرة) — Mind-Expanding Rare Knowledge & Ideas Cinema.
 */

export const STORAGE_KEY_LANG = 'bakra_ui_lang_v1';

const TRANSLATIONS = {
  ar: {
    pageTitle: 'أرشيف البكرة — سينما الأفكار النادرة وعلم النفس والمعرفة العميقة',
    pageDesc:
      'أرشيف البكرة: منصة ثنائية اللغة لاستكشاف أفلام وتجارب ومحاضرات نادرة في علم النفس والسلوك البشري والمجتمع والفلسفة والأفكار غير المطروقة، مع ترجمة حية بالعربية والإنجليزية.',
    skipToPlayer: 'الانتقال مباشرة إلى شاشة العرض',
    brandTitle: 'أرشيف البكرة',
    brandAria: 'أرشيف البكرة — العودة إلى العرض الرئيسي وإعادة ضبط الفلاتر',
    sourceCurated: 'مختارات عميقة',
    sourceLive: 'استكشاف مباشر من الأرشيف',
    navSaved: 'المحفوظات',
    navAbout: 'عن الأرشيف',
    filterDecadeLabel: 'الحقبة',
    filterAll: 'الكل',
    eraClassic: 'كلاسيك ≤1969',
    filterCategoryLabel: 'المجال',
    filterAllCategories: 'جميع المواضيع',
    catPsychology: 'علم النفس والسلوك',
    catSociety: 'المجتمع والإعلام',
    catPhilosophy: 'الفلسفة والوعي',
    catIdeas: 'أفكار غير مطروقة',
    catScience: 'ألغاز العلوم',
    catTech: 'تاريخ التقنية والأفكار',
    filterBwOnly: 'أبيض وأسود فقط',
    filterBwOnlyTitle: 'عرض أفلام الأبيض والأسود فقط',
    catalogIndexing: 'جارٍ فهرسة الأرشيف...',
    catalogFetchingLive: 'جارٍ جلب الأفلام من الأرشيف...',
    placeholderInitTitle: 'جارٍ تجهيز البكرة على جهاز العرض...',
    placeholderInitSub: 'لحظة واحدة بينما نجهّز تجربة معرفية جديدة.',
    btnRandom: 'اكتشف فكرة جديدة',
    btnRandomTitle: 'تشغيل فيلم عشوائي جديد (المسافة أو R)',
    btnPrev: 'السابقة',
    btnPrevTitle: 'البكرة السابقة في السجل (السهم الأيمن)',
    btnNext: 'التالية',
    btnNextTitle: 'البكرة التالية في السجل (السهم الأيسر)',
    btnSave: 'حفظ',
    btnSaved: 'محفوظة',
    btnSaveTitle: 'حفظ البكرة في قائمتك (S)',
    btnUnsaveTitle: 'إزالة من البكرات المحفوظة (S)',
    btnShare: 'مشاركة',
    btnShareTitle: 'نسخ رابط مباشر لهذه البكرة',
    btnTheater: 'وضع السينما',
    btnTheaterTitle: 'تبديل وضع السينما (T)',
    captionsLabel: 'الترجمة الحية (CC)',
    ccOff: 'إيقاف',
    ccAr: 'عربي',
    ccEn: 'EN',
    ccBoth: 'عربي + EN',
    ccStatusIdle: 'جاهز للترجمة الحية',
    ccStatusLoading: 'جارٍ تحميل النص...',
    ccStatusTranslating: 'جارٍ الترجمة الحية للعربية...',
    ccStatusReady: 'ترجمة حية جاهزة ({count} سطر)',
    ccStatusEnOnly: 'النص الإنجليزي جاهز ({count} سطر)',
    ccStatusUnavailable: 'لا يتوفر نص صوتي لهذا العرض',
    ccStatusEmbedFallback: 'وضع المشغّل البديل — الترجمة من داخل المشغّل',
    ccStatusYouTube: 'ترجمة YouTube المدمجة مفعّلة',
    ccStatusYouTubeOff: 'ترجمة YouTube متوقفة (V للتبديل)',
    ccStatusOff: 'الترجمة متوقفة (V للتبديل)',
    effectsLabel: 'مؤثرات العرض',
    effectBw: 'أبيض وأسود',
    effectBwTitle: 'عرض بالأبيض والأسود (B)',
    effectCrt: 'خطوط CRT',
    effectCrtTitle: 'خطوط مسح شاشة CRT الكلاسيكية (C)',
    effectSepia: 'سيبيا أرشيفي',
    effectSepiaTitle: 'لون السيبيا الدافئ للأرشيف',
    indexCardTag: 'بطاقة الفكرة والأرشيف',
    metaYear: 'سنة الإنتاج',
    metaRuntime: 'المدة',
    metaCategory: 'المجال',
    metaCollection: 'المصدر',
    metaUnknown: 'غير محدد',
    metaBw: 'أبيض وأسود',
    metaColor: 'ملوّن',
    takeawayHeading: 'الفكرة الجديدة التي ستخرج بها',
    cardSummaryHeading: 'لماذا هذا العرض مثير للاهتمام؟',
    cardEnNotesLabel: 'ORIGINAL ARCHIVAL CATALOG NOTE',
    cardArNotesLabel: 'الملخص العربي',
    archiveSourceLink: 'المصدر الأصلي على Internet Archive',
    youtubeSourceLink: 'المصدر الأصلي على YouTube',
    historyHeading: 'شريط الجلسة — البكرات التي شاهدتها مؤخراً',
    footerNotePrefix:
      'أرشيف البكرة — سينما الأفكار النادرة وعلم النفس والمعرفة العميقة عبر أرشيفات مفتوحة من',
    footerShortcutsPrefix: 'اضغط',
    footerShortcutRandom: 'لفكرة عشوائية',
    footerShortcutCaptions: 'للترجمة الحية',
    footerShortcutTheater: 'لوضع السينما',
    footerShortcutSave: 'للحفظ',
    drawerTitle: 'البكرات المحفوظة',
    drawerSubtitle: 'قائمتك الشخصية المحفوظة محلياً في المتصفح',
    drawerEmptyTitle: 'لم تحفظ أي بكرة بعد',
    drawerEmptyDesc:
      'اضغط على زر «حفظ» أسفل الشاشة أو مفتاح S لإضافة الأفكار والعروض النادرة إلى مكتبتك هنا.',
    drawerClearAll: 'مسح جميع البكرات المحفوظة',
    drawerPlay: 'تشغيل العرض',
    drawerRemove: 'إزالة',
    aboutTitle: 'عن أرشيف البكرة ورسالته',
    aboutLead:
      '«أرشيف البكرة» مساحة سينمائية ثنائية اللغة مخصصة لاكتشاف الأفكار غير المطروقة والتجارب النفسية والاجتماعية النادرة، والحوارات الفلسفية العميقة، وألغاز العلوم وتاريخ التقنية — لتخرج من كل مشاهدة بفكرة جديدة تغيّر نظرتك، مع ترجمة حية بالعربية والإنجليزية.',
    aboutCollectionsHeading: 'مصادر وأرشيفات المعرفة المعتمدة',
    aboutColBbc: 'مقابلات وحوارات تاريخية نادرة مع أبرز علماء النفس والفلاسفة والمفكرين.',
    aboutColUniv: 'محاضرات وتجارب معمّقة في السلوك البشري والإدراك وعلم النفس والعلوم.',
    aboutColVault: 'تجارب اجتماعية وتوثيقات نادرة في الإعلام والإقناع والأفكار غير التقليدية.',
    aboutColDeep: 'كنوز أرشيفية مفتوحة ومختارات فكرية موثقة من Internet Archive وYouTube.',
    aboutShortcutsHeading: 'اختصارات لوحة المفاتيح',
    shortcutRandom: 'فكرة / بكرة عشوائية جديدة',
    shortcutHistory: 'السابقة / التالية في السجل',
    shortcutCaptions: 'تبديل الترجمة الحية (CC)',
    shortcutSave: 'حفظ أو إزالة البكرة',
    shortcutBw: 'فلتر الأبيض والأسود',
    shortcutCrt: 'خطوط شاشة CRT',
    shortcutTheater: 'وضع السينما المركّز',
    shortcutEsc: 'إغلاق النوافذ / وضع السينما',
    resetFiltersBtn: 'إعادة ضبط الفلاتر',
    emptyFilterTitle: 'لا توجد عروض تطابق معايير التصفية الحالية',
    emptyFilterSub:
      'جرّب تغيير الحقبة أو المجال أو إيقاف فلتر الأبيض والأسود لاستكشاف المزيد من الأفكار.',
    emptyLiveTitle: 'لا توجد نتائج مباشرة لهذا التصنيف في أرشيف الإنترنت',
    emptyLiveSub: 'جرّب إعادة ضبط الفلاتر أو التبديل إلى «مختارات عميقة».',
    loadErrorTitle: 'تعذّر تحميل فهرس المختارات العميقة',
    loadErrorSub: 'تأكد من الاتصال بالإنترنت أو جرّب وضع الاستكشاف المباشر.',
    toastNoMatches: 'لا توجد عروض مطابقة للفلاتر الحالية.',
    toastFiltersReset: 'تمت إعادة ضبط جميع الفلاتر.',
    toastLiveSearching: 'جارٍ البحث المباشر في أرشيف الإنترنت...',
    toastLiveEmpty:
      'لم يُعثر على نتائج مباشرة لهذا الفلتر — يمكنك تجربة فلتر أوسع أو العودة للمختارات.',
    toastLiveFound: 'تم العثور على {count} عرض مباشر من أرشيف الإنترنت!',
    toastLiveError: 'تعذّر الاتصال المباشر بأرشيف الإنترنت — تم الرجوع إلى المختارات العميقة.',
    toastSwitchedCurated: 'تم التبديل إلى قائمة المختارات العميقة.',
    toastSaved: 'تم حفظ العرض في قائمتك!',
    toastRemoved: 'تمت إزالة العرض من المحفوظات.',
    toastClearedSaved: 'تم مسح جميع العروض المحفوظة.',
    toastNoCurrentReel: 'لا يوجد عرض قيد التشغيل حالياً.',
    toastCopiedLink: 'تم نسخ رابط العرض!',
    toastCopyFallback: 'تعذّر النسخ تلقائياً — يمكنك نسخ الرابط من شريط العنوان.',
    toastHomeReset: 'تمت العودة للرئيسية وإعادة ضبط الفلاتر.',
    toastBwOn: 'تم تفعيل فلتر الأبيض والأسود.',
    toastBwOff: 'تم إيقاف فلتر الأبيض والأسود.',
    toastCrtOn: 'تم تفعيل خطوط شاشة CRT.',
    toastCrtOff: 'تم إيقاف خطوط شاشة CRT.',
    toastSepiaOn: 'تم تفعيل طابع السيبيا العتيق.',
    toastSepiaOff: 'تم إيقاف طابع السيبيا.',
    toastTheaterOn: 'تم تفعيل وضع السينما.',
    toastTheaterOff: 'تم الخروج من وضع السينما.',
    toastLoadCatalogErr: 'حدث خطأ أثناء تحميل فهرس العروض.',
    toastCcModeOff: 'تم إيقاف الترجمة الحية.',
    toastCcModeAr: 'الترجمة الحية: العربية فقط.',
    toastCcModeEn: 'الترجمة الحية: الإنجليزية فقط.',
    toastCcModeBoth: 'الترجمة الحية: العربية + الإنجليزية معاً.',
    toastLangSwitched: 'تم التبديل إلى اللغة العربية.',
    fallbackArchiveTitle: 'عرض معرفي نادر',
    fallbackArchiveDesc: 'فيلم وثائقي أو محاضرة نادرة من الأرشيف المفتوح.',
    archiveBadgeFallback: 'أرشيف',
    defaultCategoryLabel: 'أفكار ومعرفة',
    defaultCollectionLabel: 'أرشيف الإنترنت',
  },
  en: {
    pageTitle: 'Bakra Archive — Mind-Expanding Rare Knowledge, Psychology & Ideas Cinema',
    pageDesc:
      'Bakra Archive: A bilingual screening room for rare psychology experiments, social dynamics, philosophy interviews, unconventional ideas, and hidden science with live Arabic & English captions.',
    skipToPlayer: 'Skip directly to the screening player',
    brandTitle: 'Bakra Archive',
    brandAria: 'Bakra Archive — Return home and reset filters',
    sourceCurated: 'Curated Vault',
    sourceLive: 'Live Archive Discovery',
    navSaved: 'Saved Reels',
    navAbout: 'About',
    filterDecadeLabel: 'Era',
    filterAll: 'All',
    eraClassic: 'Classic ≤1969',
    filterCategoryLabel: 'Topic',
    filterAllCategories: 'All Topics',
    catPsychology: 'Psychology',
    catSociety: 'Society & Media',
    catPhilosophy: 'Philosophy & Mind',
    catIdeas: 'Unconventional Ideas',
    catScience: 'Hidden Science',
    catTech: 'Visionary Tech',
    filterBwOnly: 'B&W Only',
    filterBwOnlyTitle: 'Show black & white archival reels only',
    catalogIndexing: 'Indexing mind-expanding vault...',
    catalogFetchingLive: 'Querying Internet Archive...',
    placeholderInitTitle: 'Threading reel onto the screening monitor...',
    placeholderInitSub: 'One moment while we prepare a fresh perspective.',
    btnRandom: 'Discover Random Idea',
    btnRandomTitle: 'Play a random mind-expanding film (Space or R)',
    btnPrev: 'Previous',
    btnPrevTitle: 'Previous reel in session history (Left Arrow)',
    btnNext: 'Next',
    btnNextTitle: 'Next reel in session history (Right Arrow)',
    btnSave: 'Save',
    btnSaved: 'Saved',
    btnSaveTitle: 'Save reel to your personal shelf (S)',
    btnUnsaveTitle: 'Remove reel from saved shelf (S)',
    btnShare: 'Share',
    btnShareTitle: 'Copy direct link to this reel',
    btnTheater: 'Theater Mode',
    btnTheaterTitle: 'Toggle focused theater mode (T)',
    captionsLabel: 'Live Captions (CC)',
    ccOff: 'Off',
    ccAr: 'AR',
    ccEn: 'EN',
    ccBoth: 'AR + EN',
    ccStatusIdle: 'Live captions ready',
    ccStatusLoading: 'Loading transcript...',
    ccStatusTranslating: 'Translating live to Arabic...',
    ccStatusReady: 'Live CC active ({count} lines)',
    ccStatusEnOnly: 'English CC active ({count} lines)',
    ccStatusUnavailable: 'No transcript available for this reel',
    ccStatusEmbedFallback: 'Embed player mode — use built-in CC',
    ccStatusYouTube: 'YouTube built-in CC active',
    ccStatusYouTubeOff: 'YouTube CC off (press V to toggle)',
    ccStatusOff: 'Captions off (press V to toggle)',
    effectsLabel: 'Projector Effects',
    effectBw: 'B&W',
    effectBwTitle: 'Force black & white filter (B)',
    effectCrt: 'CRT Scanlines',
    effectCrtTitle: 'Toggle vintage CRT scanlines (C)',
    effectSepia: 'Archival Sepia',
    effectSepiaTitle: 'Apply warm archival sepia tone',
    indexCardTag: 'IDEA & ARCHIVE CARD',
    metaYear: 'Release Year',
    metaRuntime: 'Runtime',
    metaCategory: 'Topic',
    metaCollection: 'Source',
    metaUnknown: 'Unknown',
    metaBw: 'Black & White',
    metaColor: 'Color',
    takeawayHeading: "Key Insight You'll Walk Away With",
    cardSummaryHeading: 'Why This Idea Matters',
    cardEnNotesLabel: 'ARCHIVAL CATALOG DESCRIPTION',
    cardArNotesLabel: 'Arabic Summary',
    archiveSourceLink: 'Original Item on Internet Archive',
    youtubeSourceLink: 'Watch Original on YouTube',
    historyHeading: 'Session Filmstrip — Recently Watched Reels',
    footerNotePrefix:
      'Bakra Archive — Mind-expanding psychology, philosophy, and rare ideas curated from open archives including',
    footerShortcutsPrefix: 'Press',
    footerShortcutRandom: 'for random idea',
    footerShortcutCaptions: 'for live captions',
    footerShortcutTheater: 'for theater mode',
    footerShortcutSave: 'to save',
    drawerTitle: 'Saved Reels',
    drawerSubtitle: 'Your personal shelf stored locally in this browser',
    drawerEmptyTitle: 'No saved reels yet',
    drawerEmptyDesc:
      'Click "Save" beneath the monitor or press S to bookmark rare talks and experiments here.',
    drawerClearAll: 'Clear All Saved Reels',
    drawerPlay: 'Play Reel',
    drawerRemove: 'Remove',
    aboutTitle: 'About Bakra Archive & Curatorial Mission',
    aboutLead:
      'Bakra Archive is a bilingual screening room curated for curious minds—bringing together rare psychology experiments, social dynamics, philosophy interviews, hidden science, and unconventional ideas so every screening leaves you with a genuinely new insight, complete with live Arabic & English captions.',
    aboutCollectionsHeading: 'Featured Knowledge Vaults & Sources',
    aboutColBbc: 'Historic face-to-face interviews with pioneering psychologists, philosophers, and thinkers.',
    aboutColUniv: 'Deep lectures and landmark experiments on human behavior, cognition, and science.',
    aboutColVault: 'Rare documentaries on media psychology, persuasion, sociology, and non-mainstream ideas.',
    aboutColDeep: 'Open archival treasures and curated deep gems from Internet Archive and YouTube.',
    aboutShortcutsHeading: 'Keyboard Shortcuts',
    shortcutRandom: 'Next random idea / reel',
    shortcutHistory: 'Previous / next in history',
    shortcutCaptions: 'Cycle live captions (CC)',
    shortcutSave: 'Save or remove reel',
    shortcutBw: 'Black & white filter',
    shortcutCrt: 'CRT scanlines overlay',
    shortcutTheater: 'Focused theater mode',
    shortcutEsc: 'Close modals / exit theater',
    resetFiltersBtn: 'Reset Filters',
    emptyFilterTitle: 'No reels match the current filters',
    emptyFilterSub: 'Try picking another era, topic, or turning off the B&W-only switch.',
    emptyLiveTitle: 'No live Internet Archive matches for this filter',
    emptyLiveSub: 'Try resetting your filters or switching back to Curated Vault.',
    loadErrorTitle: 'Could not load curated catalog',
    loadErrorSub: 'Check your connection or try Live Archive Discovery mode.',
    toastNoMatches: 'No reels match the selected filters.',
    toastFiltersReset: 'All filters have been reset.',
    toastLiveSearching: 'Searching Internet Archive live...',
    toastLiveEmpty: 'No live results found for this filter — try broader criteria or Curated Vault.',
    toastLiveFound: 'Found {count} live archival reels from Internet Archive!',
    toastLiveError: 'Could not reach Internet Archive live — switched back to Curated Vault.',
    toastSwitchedCurated: 'Switched to Curated Vault.',
    toastSaved: 'Reel saved to your shelf!',
    toastRemoved: 'Reel removed from saved shelf.',
    toastClearedSaved: 'Cleared all saved reels.',
    toastNoCurrentReel: 'No reel is currently loaded.',
    toastCopiedLink: 'Reel link copied to clipboard!',
    toastCopyFallback: 'Auto-copy unavailable — copy the URL from your address bar.',
    toastHomeReset: 'Returned home and reset all filters.',
    toastBwOn: 'Black & white filter enabled.',
    toastBwOff: 'Black & white filter disabled.',
    toastCrtOn: 'CRT scanlines enabled.',
    toastCrtOff: 'CRT scanlines disabled.',
    toastSepiaOn: 'Archival sepia tone enabled.',
    toastSepiaOff: 'Archival sepia tone disabled.',
    toastTheaterOn: 'Theater mode enabled.',
    toastTheaterOff: 'Exited theater mode.',
    toastLoadCatalogErr: 'Error loading curated film catalog.',
    toastCcModeOff: 'Live captions turned off.',
    toastCcModeAr: 'Live captions: Arabic only.',
    toastCcModeEn: 'Live captions: English only.',
    toastCcModeBoth: 'Live captions: Arabic + English dual mode.',
    toastLangSwitched: 'Switched interface to English.',
    fallbackArchiveTitle: 'Rare Knowledge Reel',
    fallbackArchiveDesc: 'Rare documentary or lecture preserved in the open archive.',
    archiveBadgeFallback: 'Archive',
    defaultCategoryLabel: 'Ideas & Knowledge',
    defaultCollectionLabel: 'Internet Archive',
  },
};

function readStoredLang() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'ar';
    const stored = window.localStorage.getItem(STORAGE_KEY_LANG);
    return stored === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

let currentLang = readStoredLang();

export function getLang() {
  return currentLang;
}

export function isEnglish() {
  return currentLang === 'en';
}

export function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'ar';
  currentLang = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY_LANG, next);
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
  applyDocumentLanguage();
  return currentLang;
}

export function t(key, params = null) {
  const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.ar;
  let str = dict[key] ?? TRANSLATIONS.ar[key] ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function formatReelCount(count) {
  if (currentLang === 'en') {
    if (count === 0) return 'No matching reels';
    if (count === 1) return '1 reel available';
    return `${count} reels available`;
  }
  if (count === 0) return 'لا توجد عروض مطابقة';
  if (count === 1) return 'عرض واحد متاح';
  if (count === 2) return 'عرضان متاحان';
  if (count >= 3 && count <= 10) return `${count} عروض متاحة`;
  return `${count} عرضاً متاحاً`;
}

export function applyDocumentLanguage() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = currentLang;
  html.dir = currentLang === 'en' ? 'ltr' : 'rtl';
  document.title = t('pageTitle');

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', t('pageDesc'));
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) {
      el.textContent = t(key);
    }
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) {
      el.setAttribute('title', t(key));
    }
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    if (key) {
      el.setAttribute('aria-label', t(key));
    }
  });
}

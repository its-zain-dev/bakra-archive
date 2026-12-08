#!/usr/bin/env node
/**
 * fetch-films.mjs — Internet Archive Vintage Educational Film Harvester & Curated Catalog Builder
 *
 * Queries the Internet Archive Advanced Search API (https://archive.org/advancedsearch.php)
 * and Metadata API (https://archive.org/metadata/<id>) across vintage educational collections
 * (prelinger, avgeeks, FedFlix, computerchronicles, nasa) for years 1920–1989, filters out
 * commercials/ads/home-movies/junk, normalizes metadata into the Bakra Archive Film schema,
 * enriches entries with curated Arabic titles & summaries, and writes ../data/films.json.
 *
 * Usage:
 *   node scripts/fetch-films.mjs              # Build verified curated catalog (116 films)
 *   node scripts/fetch-films.mjs --discover   # Also append freshly discovered educational films
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../data/films.json');
const SEARCH_ENDPOINT = 'https://archive.org/advancedsearch.php';
const METADATA_ENDPOINT = 'https://archive.org/metadata';

const VALID_DECADES = new Set(['1920s', '1930s', '1940s', '1950s', '1960s', '1970s', '1980s']);
const VALID_CATEGORIES = new Set(['science', 'tech', 'space', 'society', 'industry', 'health']);
const VALID_COLLECTIONS = new Set(['prelinger', 'avgeeks', 'fedflix', 'computerchronicles', 'nasa']);

const EXCLUDE_TITLE_RE = /\b(commercial|commercials|spot|spots|advertisement|promo|trailer|home movie|amateur film|outtakes|countdown leader|screen ads|playlets|newsreel excerpt)\b/i;

/**
 * Curated Arabic editorial entries for 116 real, verified Internet Archive educational reels
 * spanning 1920s–1980s across prelinger, avgeeks, fedflix, computerchronicles, and nasa.
 * Every identifier is fetched and verified live against archive.org when this script runs.
 */
const CURATED_FILMS = [
  // ===================== 1920s (7) =====================
  {
    id: 'Heavenly1920',
    title: 'Heavenly Bodies',
    arTitle: 'الأجرام السماوية',
    year: 1920,
    category: 'space',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'بكرة فلكية صامتة نادرة من عشرينيات القرن العشرين تشرح حركة الكواكب والنجوم وموقع الأرض في النظام الشمسي بأسلوب تعليمي بصري مبكر.'
  },
  {
    id: 'HowtoUse1927',
    title: 'How to Use the Dial Phone',
    arTitle: 'كيف تستخدم الهاتف القرصي',
    year: 1927,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم إرشادي كلاسيكي يعلّم المشاهدين خطوة بخطوة كيفية الاتصال عبر أول جيل من الهواتف ذات القرص الدوّار عند انتقال المدن من البدالات اليدوية إلى الآلية.'
  },
  {
    id: 'GeneralH1928',
    title: 'General Health Habits',
    arTitle: 'عادات الصحة العامة',
    year: 1928,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'درس مدرسي صامت من عام 1928 يشرح للطلاب أساسيات الوقاية اليومية والنظافة والتغذية والهواء النقي للحفاظ على صحة الجسد.'
  },
  {
    id: 'history_of_communication',
    title: 'Communication',
    arTitle: 'تاريخ الاتصالات البشرية',
    year: 1928,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'وثائقي تعليمي مبكر يتتبع تطور وسائل التواصل الإنساني من الإشارات البدائية والبريد إلى التلغراف والهاتف واللاسلكي.'
  },
  {
    id: '6090_Sky_A_Film_Lesson_in_Nature_Study_The_01_35_14_18',
    title: 'The Sky: A Film Lesson in Nature Study',
    arTitle: 'السماء: درس سينمائي في دراسة الطبيعة',
    year: 1928,
    category: 'space',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم دراسي نادر يقدّم لطلاب المدارس مبادئ رصد السماء والقمر والشمس والظواهر الفلكية عبر العدسات والتصوير المبكر.'
  },
  {
    id: '6109_Growing_Things_A_Film_Lesson_in_Nature_Study_01_00_43_01',
    title: 'Growing Things: A Film Lesson in Nature Study',
    arTitle: 'الكائنات النامية: درس في علم الطبيعة',
    year: 1928,
    category: 'science',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'بكرة تعليمية كلاسيكية تستعرض دورة نمو النباتات والبذور في الطبيعة باستخدام لقطات مقربة وتقنيات تعليمية مدرسية رائدة.'
  },
  {
    id: 'FindingH1929',
    title: 'Finding His Voice',
    arTitle: 'البحث عن الصوت: كيف تعمل السينما الناطقة',
    year: 1929,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم رسوم متحركة تعليمي مدهش من مختبرات بيل يشرح بطريقة مبسطة ومبتكرة كيف يُسجَّل الصوت ضوئياً على شريط الفيلم السينمائي.'
  },

  // ===================== 1930s (14) =====================
  {
    id: 'MorePowe1930',
    title: 'More Power to You',
    arTitle: 'طاقة أكبر لأجلك: ثورة الكهرباء والآلات',
    year: 1930,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'استعراض صناعي مبكر يوضح كيف ضاعفت المحركات والطاقة الميكانيكية قدرات الإنسان الإنتاجية في المصانع ووسائل النقل.'
  },
  {
    id: 'comparative_tests_on_human_chimp_infants',
    title: 'Comparative Tests on a Human and a Chimpanzee Infant',
    arTitle: 'اختبارات مقارنة بين طفل بشري وشمبانزي رضيع',
    year: 1932,
    category: 'science',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'توثيق علمي نادر لتجربة نفسية وسلوكية شهيرة من ثلاثينيات القرن الماضي تقارن بين التطور الحركي والإدراكي لطفل رضيع وشمبانزي.'
  },
  {
    id: 'AboutBan1935',
    title: 'About Bananas',
    arTitle: 'رحلة الموز: من المزارع الاستوائية إلى المائدة',
    year: 1935,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم تعليمي جغرافي واقتصادي يشرح مراحل زراعة الموز وحصاده وشحنه بحراً عبر سلاسل الإمداد الحديثة في ثلاثينيات القرن العشرين.'
  },
  {
    id: 'masterhandscomplete4kh264',
    title: 'Master Hands',
    arTitle: 'الأيدي الماهرة: سيمفونية صناعة السيارات',
    year: 1936,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'تحفة سينمائية صناعية محفوظة في السجل الوطني الأمريكي للأفلام، تصوّر بدقة مذهلة صهر الحديد وتشكيل المحركات وتجميع السيارات على خط الإنتاج.'
  },
  {
    id: 'SteelASy1936',
    title: 'Steel: A Symphony of Industry',
    arTitle: 'الفولاذ: سيمفونية الصناعة الثقيلة',
    year: 1936,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'وثائقي هندسي مهيب يأخذ المشاهد داخل أفران الصهر العملاقة ليشرح مراحل استخراج الحديد وتحويله إلى فولاذ يبني الجسور وناطحات السحاب.'
  },
  {
    id: 'PlowThatBrokethePlains1',
    title: 'The Plow That Broke the Plains',
    arTitle: 'المحراث الذي مزّق السهول',
    year: 1936,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم وثائقي تعليمي شهير للمخرج باري لورينتز يحلّل الأسباب البيئية والزراعية التي أدت إلى كارثة العواصف الترابية في السهول الكبرى.'
  },
  {
    id: 'RiverThe1937',
    title: 'The River',
    arTitle: 'النهر: قصة حوض المسيسيبي والفيضانات',
    year: 1937,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'وثائقي كلاسيكي يشرح أهمية حوض نهر المسيسيبي، وأثر إزالة الغابات على الفيضانات، ودور السدود والهندسة المائية في حماية الأراضي.'
  },
  {
    id: 'Bridging1937',
    title: 'Bridging San Francisco Bay',
    arTitle: 'تشييد جسر خليج سان فرانسيسكو',
    year: 1937,
    category: 'industry',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'توثيق هندسي فريد لمراحل بناء أحد أضخم الجسور المعلقة في العالم، من صب الأساسات تحت الماء إلى شد الكابلات الفولاذية.'
  },
  {
    id: 'Aroundth1937',
    title: 'Around the Corner',
    arTitle: 'عند المنعطف: كيف يعمل الترس التفاضلي؟',
    year: 1937,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'واحد من أشهر الأفلام التعليمية الميكانيكية في التاريخ، يشرح بعبقرية بصرية بسيطة كيف يسمح الترس التفاضلي لعجلات السيارة بالدوران بسرعتين مختلفتين.'
  },
  {
    id: 'Precisel1937',
    title: 'Precisely So',
    arTitle: 'بدقة متناهية: علم القياس الهندسي',
    year: 1937,
    category: 'science',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'رحلة تاريخية وعلمية تتتبع تطور أدوات القياس من الذراع والقدم القديمة إلى الميكرومتر والأدوات الضوئية القادرة على قياس أجزاء من المليون من البوصة.'
  },
  {
    id: 'OntheAir1937',
    title: 'On the Air',
    arTitle: 'على الهواء: أسرار البث الإذاعي',
    year: 1937,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'بكرة كلاسيكية تكشف كواليس محطات الراديو في الثلاثينيات، وكيف تتحول الأصوات إلى موجات كهرومغناطيسية تعبر القارات.'
  },
  {
    id: 'gov.archives.arc.67908',
    title: 'Space Ship Takeoff, a Technical Fantasy',
    arTitle: 'إقلاع سفينة فضاء: خيال تقني مبكر',
    year: 1937,
    category: 'space',
    collection: 'fedflix',
    isBW: true,
    arSummary: 'فيلم أرشيفي نادر للغاية من ثلاثينيات القرن الماضي يتصور هندسة إطلاق الصواريخ الفضائية ومراحل الانفصال قبل عقود من عصر الفضاء الفعلي.'
  },
  {
    id: 'CityTheP1939',
    title: 'The City',
    arTitle: 'المدينة: دروس في التخطيط العمراني الحديث',
    year: 1939,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'وثائقي معماري واجتماعي شهير يقارن بين فوضى المدن الصناعية المزدحمة ونماذج المدن الخضراء المخططة بعناية لراحة الإنسان.'
  },
  {
    id: '0529_Science_and_Agriculture_The_Soybean',
    title: 'Science and Agriculture: The Soybean',
    arTitle: 'العلم والزراعة: أسرار فول الصويا',
    year: 1939,
    category: 'science',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم تعليمي يوضح كيف حوّلت الأبحاث الكيميائية والزراعية نبات فول الصويا إلى محصول استراتيجي للغذاء والصناعة الحديثة.'
  },

  // ===================== 1940s (20) =====================
  {
    id: 'Experime1940',
    title: 'Experiments in the Revival of Organisms',
    arTitle: 'تجارب في إنعاش الكائنات الحية',
    year: 1940,
    category: 'science',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم علمي تاريخي نادر يوثق أبحاث أجهزة القلب والرئة الصناعية المبكرة ودورها في تأسيس علم الإنعاش الطبي وجراحة القلب المفتوح.'
  },
  {
    id: 'Radioand1940',
    title: 'Radio and Television',
    arTitle: 'الراديو والتلفزيون: مهن البث المبكر',
    year: 1940,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم إرشادي يعرّف الشباب بتقنيات الإذاعة والتلفزيون الوليد عام 1940، ويستعرض الوظائف الهندسية والتقنية في استوديوهات البث.'
  },
  {
    id: 'Preventi1940',
    title: 'Preventing the Spread of Disease',
    arTitle: 'الوقاية من انتشار الأمراض المعدية',
    year: 1940,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم صحي مدرسي يستخدم استعارات بصرية مبتكرة لتوضيح طرق انتقال الجراثيم وأهمية التطعيم والمياه النظيفة في حماية المجتمع.'
  },
  {
    id: 'ToNewHor1940',
    title: 'To New Horizons',
    arTitle: 'نحو آفاق جديدة: رؤية مستقبل 1960',
    year: 1940,
    category: 'society',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'توثيق نادر لمعرض «فيوتشوراما» في معرض نيويورك العالمي 1939، حيث استشرف المصممون مستقبل الطرق السريعة والمدن الذكية بعد عشرين عاماً.'
  },
  {
    id: 'long_distance',
    title: 'Long Distance',
    arTitle: 'المكالمات بعيدة المدى: شبكات الأسلاك العابرة للقارات',
    year: 1941,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'جولة تعليمية مدهشة داخل شبكات الهاتف بعيدة المدى في الأربعينيات، تشرح عمل الكابلات المحورية ومقويات الإشارة وبدالات التوجيه.'
  },
  {
    id: 'TestTube1941',
    title: 'Test Tube Tale',
    arTitle: 'حكاية أنبوب الاختبار: سحر الكيمياء الصناعية',
    year: 1941,
    category: 'science',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'بكرة علمية تعرض كيف ابتكرت مختبرات الكيمياء مواد ثورية في الحياة اليومية مثل النايلون والبلاستيك الشفاف والألياف الصناعية.'
  },
  {
    id: 'EvolutionOfTheOilIndustry',
    title: 'The Evolution of the Oil Industry',
    arTitle: 'تطور صناعة النفط والتنقيب الجيولوجي',
    year: 1942,
    category: 'industry',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'فيلم تعليمي يستعرض تاريخ التنقيب عن البترول وتكريره، مقارناً بين الآبار البدائية وأساليب المسح الجيولوجي والحفر الحديث.'
  },
  {
    id: 'electronics_at_work',
    title: 'Electronics at Work',
    arTitle: 'الإلكترونيات في العمل: وظائف الصمامات المفرغة',
    year: 1943,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'شرح هندسي ممتع من وستنجهاوس للوظائف الست الأساسية للصمامات الإلكترونية في التضخيم والتقويم والتوليد والتحكم الصناعي.'
  },
  {
    id: 'WartimeN1943',
    title: 'Wartime Nutrition',
    arTitle: 'التغذية السليمة في زمن الشح',
    year: 1943,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم توعوي يشرح مبادئ التغذية المتوازنة والفيتامينات الأساسية وكيفية إعداد وجبات صحية تحافظ على قوة العمال والأسر.'
  },
  {
    id: 'principles_of_electricity',
    title: 'Principles of Electricity',
    arTitle: 'مبادئ الكهرباء: رحلة داخل الذرة والإلكترون',
    year: 1945,
    category: 'science',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'فيلم رسوم متحركة علمي رائع من جنرال إلكتريك يبسّط بنية الذرة وحركة الإلكترونات ومفاهيم الفولت والأمبير والأوم والمغناطيسية.'
  },
  {
    id: 'Doctorin1946',
    title: 'Doctor in Industry',
    arTitle: 'طبيب في المصنع: تاريخ الطب المهني',
    year: 1946,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'دراما تعليمية توثّق نشأة طب العمل والصحة المهنية داخل المصانع، وكيف ساهمت الفحوص الوقائية في حماية العمال من الإصابات والأمراض.'
  },
  {
    id: 'gov.archives.arc.12505',
    title: 'The Drama of Steel',
    arTitle: 'ملحمة الفولاذ: من المنجم إلى الصهر',
    year: 1946,
    category: 'industry',
    collection: 'fedflix',
    isBW: true,
    arSummary: 'إنتاج أرشيفي لمكتب المناجم الأمريكي يشرح بدقة علمية رحلة خام الحديد عبر أفران الصهر المفتوحة والمحولات لإنتاج السبائك الفولاذية.'
  },
  {
    id: 'Telephon1946',
    title: 'Telephone and Telegraph',
    arTitle: 'الهاتف والتلغراف في العصر التناظري',
    year: 1946,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'توثيق تعليمي لمهن الاتصالات السلكية، يعرض أجهزة التلغراف الآلي ولوحات التوصيل الكهربائية وصيانة الخطوط الهوائية.'
  },
  {
    id: 'Despotis1946',
    title: 'Despotism',
    arTitle: 'الاستبداد: كيف نقيس حرية المجتمعات؟',
    year: 1946,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم تربوي كلاسيكي من الموسوعة البريطانية يقدّم مقياساً تحليلياً لفهم الفرق بين المجتمعات الديمقراطية والاستبدادية عبر الاحترام وتوزيع السلطة وتدفق المعلومات.'
  },
  {
    id: 'DontBeaS1947',
    title: "Don't Be a Sucker",
    arTitle: 'لا تكن ضحية للدعاية والتعصب',
    year: 1947,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم توعوي تاريخي شهير يحذر من خطورة خطاب الكراهية والتضليل الدعائي الذي يمزق تماسك المجتمعات المتنوعة.'
  },
  {
    id: 'JoanAvoi1947',
    title: 'Joan Avoids a Cold',
    arTitle: 'جوان تتجنب الزكام: دروس النظافة للأطفال',
    year: 1947,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم مدرسي لطيف يشرح للأطفال بأسلوب قصصي كيفية تجنب عدوى البرد عبر غسل اليدين والابتعاد عن العطس وارتداء الملابس المناسبة.'
  },
  {
    id: 'ShyGuy1947',
    title: 'Shy Guy',
    arTitle: 'الفتى الخجول: بناء الثقة والمهارات الاجتماعية',
    year: 1947,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم إرشادي كلاسيكي من إنتاج كورونيت يساعد المراهقين الجدد في المدرسة على تجاوز الخجل وتكوين صداقات عبر الإصغاء والتعاون.'
  },
  {
    id: 'gov.dod.dimoc.29761',
    title: 'Our Food and Our Health',
    arTitle: 'غذاؤنا وصحتنا: أثر التغذية على الأداء البشري',
    year: 1948,
    category: 'health',
    collection: 'fedflix',
    isBW: true,
    arSummary: 'فيلم تثقيفي أرشيفي يبيّن العلاقة المباشرة بين العناصر الغذائية اليومية ومستوى الطاقة والمناعة والقدرة على التركيز.'
  },
  {
    id: 'Careofth1949',
    title: 'Care of the Skin',
    arTitle: 'العناية بالبشرة: تشريح الجلد ونظافته',
    year: 1949,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'درس علمي مصوّر يستعرض طبقات الجلد ووظيفة الغدد العرقية والمسام، ويعلّم الطرق السليمة للعناية بالبشرة والوقاية من الالتهابات.'
  },
  {
    id: 'WaterInTheAir1949',
    title: 'Water in the Air',
    arTitle: 'الماء في الهواء: دورة التبخر والتكاثف',
    year: 1949,
    category: 'science',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'فيلم علمي مدرسي يشرح بتجارب بسيطة مفهوم دورة الماء في الطبيعة، وكيف يشكّل بخار الماء السحب والضباب والأمطار.'
  },

  // ===================== 1950s (23) =====================
  {
    id: 'HeartThe1950',
    title: 'The Heart',
    arTitle: 'القلب: مضخة الحياة العجيبة',
    year: 1950,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم علمي مبسّط يشرح آلية عمل القلب والدورة الدموية وضغط الدم، وكيف يحافظ الإنسان على سلامة شرايينه.'
  },
  {
    id: 'Sleepfor1950',
    title: 'Sleep for Health',
    arTitle: 'النوم من أجل الصحة والنمو',
    year: 1950,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'بكرة تربوية من الموسوعة البريطانية تشرح للأطفال أهمية النوم المنتظم في تجديد طاقة الجسم وتقوية التركيز المدرسي.'
  },
  {
    id: 'DuckandC1951',
    title: 'Duck and Cover',
    arTitle: 'انحنِ واحتمِ: الدفاع المدني في الحرب الباردة',
    year: 1951,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'أحد أشهر أفلام التوعية في القرن العشرين، يمزج بين الرسوم المتحركة والتصوير الحي لتدريب طلاب المدارس على إجراءات السلامة في عصر الحرب الباردة.'
  },
  {
    id: 'isforAto1953',
    title: 'A Is for Atom',
    arTitle: 'ألف يعني ذرّة: مبادئ الطاقة النووية السلمية',
    year: 1953,
    category: 'science',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'كلاسيكية ملوّنة شهيرة بالرسوم المتحركة من جنرال إلكتريك تشرح الانشطار النووي والنظائر المشعة وتطبيقات الطاقة الذرية في الطب والكهرباء.'
  },
  {
    id: 'HealthYo1953',
    title: 'Health: Your Posture',
    arTitle: 'صحتك وقوامك السليم',
    year: 1953,
    category: 'health',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'فيلم إرشادي مدرسي يوضّح أثر الجلوس والوقوف الصحيح على العمود الفقري والتنفس واللياقة اليومية.'
  },
  {
    id: 'Helicopt1953',
    title: 'The Helicopter',
    arTitle: 'المروحية: فيزياء الطيران العمودي',
    year: 1953,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'درس هندسي من الموسوعة البريطانية يشرح نظرية الرفع الجوي للشفرات الدوّارة واستخدامات الطائرات المروحية في الإنقاذ والنقل.'
  },
  {
    id: 'electric_eel',
    title: 'Electric Eel',
    arTitle: 'ثعبان البحر الكهربائي: معجزة الكهرباء الحيوية',
    year: 1954,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'تجربة مخبرية مذهلة من معهد مودي للعلوم تستعرض كيف يولّد ثعبان البحر الكهربائي شحنات عالية ويستخدم نبضات دقيقة كرادار طبيعي.'
  },
  {
    id: 'gov.dod.dimoc.24110',
    title: 'How Magnets Produce Electricity',
    arTitle: 'كيف تُنتج المغناطيسات الكهرباء؟',
    year: 1954,
    category: 'science',
    collection: 'fedflix',
    isBW: true,
    arSummary: 'فيلم فيزيائي تعليمي واضح يشرح مبدأ الحث الكهرومغناطيسي وتأثير المجال المغناطيسي على الإلكترونات داخل الأسلاك لتوليد التيار.'
  },
  {
    id: 'atom_goes_to_sea',
    title: 'The Atom Goes to Sea',
    arTitle: 'الذرة تبحر: هندسة الدفع النووي البحري',
    year: 1954,
    category: 'industry',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'وثائقي هندسي يشرح كيف يعمل المفاعل النووي المصغّر داخل الغواصات الحديثة لتحويل الحرارة إلى بخار ودفع ميكانيكي مستمر.'
  },
  {
    id: 'OurWeather1955',
    title: 'Our Weather',
    arTitle: 'طقسنا: كيف تتشكل الرياح والعواصف؟',
    year: 1955,
    category: 'science',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'فيلم علمي يشرح حركة الكتل الهوائية والضغط الجوي والأدوات التي يستخدمها خبراء الأرصاد لقياس الطقس والتنبؤ به.'
  },
  {
    id: 'carnivorous_plants',
    title: 'Carnivorous Plants',
    arTitle: 'النباتات آكلة الحشرات: عجائب عالم الأحياء',
    year: 1955,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'تصوير علمي مقرب نادر يستعرض آليات الصيد والهضم لدى النباتات اللاحمة مثل خناق الذباب والندى الشمسي.'
  },
  {
    id: 'our_mr_sun',
    title: 'Our Mr. Sun',
    arTitle: 'سيدنا الشمس: مصدر الحياة والطاقة',
    year: 1956,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'تحفة علمية شهيرة أخرجها فرانك كابرا لسلسلة «بيل للعلوم»، تجمع بين العلم والرسوم المتحركة لشرح التفاعلات الشمسية والكسوف والطاقة الشمسية.'
  },
  {
    id: 'OnGuard1956',
    title: 'On Guard! The Story of SAGE',
    arTitle: 'على أهبة الاستعداد: قصة حاسوب SAGE العملاق',
    year: 1956,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'توثيق تاريخي نادر لأول شبكة حواسيب ضخمة تعمل بالزمن الحقيقي مع شاشات تفاعلية وأقلام ضوئية، والتي مهدت لثورة الحوسبة الحديثة.'
  },
  {
    id: 'StoryofT1956',
    title: 'The Story of Television',
    arTitle: 'قصة التلفزيون: من البث التجريبي إلى الألوان',
    year: 1956,
    category: 'tech',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'وثائقي تقني من شركة RCA يتتبع تاريخ اختراع الكاميرا التلفزيونية وأنبوب الأشعة المهبطية وصولاً إلى ولادة البث التلفزيوني الملوّن.'
  },
  {
    id: 'Designfo1956',
    title: 'Design for Dreaming',
    arTitle: 'تصميم للأحلام: تكنولوجيا المستقبل في الخمسينيات',
    year: 1956,
    category: 'society',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'فيلم استعراضي أيقوني يوثق طموحات منتصف القرن العشرين حول المطبخ الآلي والسيارات التجريبية والطرق الموجهة إلكترونياً.'
  },
  {
    id: 'American1956',
    title: 'American Engineer',
    arTitle: 'المهندس المعاصر: من التلسكوبات إلى السدود',
    year: 1956,
    category: 'industry',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'لمحة ملهمة عن إنجازات الهندسة المدنية والكهربائية والميكانيكية في خمسينيات القرن الماضي، من التلسكوبات الراديوية إلى محطات الطاقة.'
  },
  {
    id: 'mystery_of_time',
    title: 'Mystery of Time',
    arTitle: 'لغز الزمن: سرعة الضوء والنسبية',
    year: 1957,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'فيلم علمي رائع يستخدم التصوير الفائق السرعة والتصوير المتقطع لتقريب مفاهيم النسبية وتمدد الزمن وطبيعة الكون.'
  },
  {
    id: 'EarthSatellitesExplorersOfOuterSpace1958',
    title: 'Earth Satellites: Explorers of Outer Space',
    arTitle: 'الأقمار الصناعية: رواد استكشاف الفضاء الخارجي',
    year: 1957,
    category: 'space',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'فيلم تعليمي من فجر عصر الفضاء يشرح بالرسوم التوضيحية كيفية وضع الأقمار الصناعية في المدار وفوائدها العلمية للاتصالات والطقس.'
  },
  {
    id: 'gateways_to_the_mind',
    title: 'Gateways to the Mind',
    arTitle: 'بوابات العقل: علم الحواس البشرية',
    year: 1958,
    category: 'health',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'حلقة شهيرة من سلسلة بيل العلمية تشرح كيف يستقبل الدماغ البشري إشارات البصر والسمع واللمس والذوق والشم ويفسّر العالم من حولنا.'
  },
  {
    id: 'AtomicPo1958',
    title: 'Atomic Power at Shippingport',
    arTitle: 'الطاقة الذرية في شيبينغبورت: أول محطة نووية تجارية',
    year: 1958,
    category: 'industry',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'جولة هندسية داخل أول محطة طاقة نووية تجارية لتوليد الكهرباء في الولايات المتحدة، مع شرح لنظام التبريد والتوربينات.'
  },
  {
    id: 'HealthHazardsOfPesticides',
    title: 'Health Hazards of Pesticides',
    arTitle: 'المخاطر الصحية للمبيدات الزراعية',
    year: 1958,
    category: 'health',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'تحقيق علمي مبكر في الصحة العامة يناقش مخاطر الاستخدام غير الآمن للمبيدات الكيميائية ودور المختبرات في حماية المزارعين والمستهلكين.'
  },
  {
    id: 'gov.archives.arc.68933',
    title: 'Volcano Eruptions',
    arTitle: 'ثوران البراكين: قوى باطن الأرض',
    year: 1959,
    category: 'science',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'مشاهد جيولوجية أرشيفية مهيبة توثق ثوران البراكين وتدفق الحمم البركانية وتشرح أثرها في تشكيل القشرة الأرضية.'
  },
  {
    id: 'lunchroom_manners',
    title: 'Beginning Responsibility: Lunchroom Manners',
    arTitle: 'آداب المقصف المدرسي وبداية المسؤولية',
    year: 1959,
    category: 'society',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'كلاسيكية مدرسية طريفة تستخدم الدمية «السيد بانغل» لتعليم الأطفال النظام والنظافة واللطف أثناء تناول الطعام في المدرسة.'
  },

  // ===================== 1960s (19) =====================
  {
    id: 'project_mercury_mr-1_launch',
    title: 'Project Mercury: Mercury-Redstone 1 Launch',
    arTitle: 'مشروع ميركوري: اختبارات إطلاق الصاروخ ريدستون',
    year: 1960,
    category: 'space',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'توثيق هندسي دقيق لإجراءات فحص واختبار كبسولة ميركوري وصاروخ الإطلاق قبل إرسال أول رائد فضاء أمريكي.'
  },
  {
    id: 'RaceForSpace',
    title: 'Race for Space',
    arTitle: 'السباق نحو الفضاء: صواريخ الخمسينيات والستينيات',
    year: 1960,
    category: 'space',
    collection: 'avgeeks',
    isBW: true,
    arSummary: 'وثائقي تاريخي مثير يجمع لقطات نادرة للصواريخ الأمريكية والسوفيتية، مسلطاً الضوء على بدايات السباق العلمي لغزو المدار.'
  },
  {
    id: 'way_stations_in_space',
    title: 'Way Stations in Space',
    arTitle: 'محطات عبور في الفضاء: حلم المحطات المدارية',
    year: 1961,
    category: 'space',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'فيلم تعليمي يستعرض المبادئ العلمية لبناء محطة فضائية مأهولة تدور حول الأرض وتعمل كمنصة انطلاق لاستكشاف الكون.'
  },
  {
    id: 'junior_high_schools_in_nyc',
    title: 'Junior High Schools in New York City',
    arTitle: 'المدارس الإعدادية في نيويورك عام 1961',
    year: 1961,
    category: 'society',
    collection: 'prelinger',
    isBW: true,
    arSummary: 'نافذة تاريخية حيّة على الفصول الدراسية والمختبرات وورش الفنون والعلوم في المدارس الحكومية بمدينة نيويورك مطلع الستينيات.'
  },
  {
    id: 'FirstMenIntoSpace',
    title: 'First Men Into Space',
    arTitle: 'أوائل البشر في الفضاء: تحديات البقاء في المدار',
    year: 1962,
    category: 'space',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'يشرح بالرسوم التوضيحية ولقطات الأرشيف كيف تغلّب العلماء على تحديات انعدام الجاذبية والفراغ والحرارة لحماية رواد الفضاء.'
  },
  {
    id: 'gov.archives.arc.37826',
    title: 'Scatter Radar: Space Research from the Ground',
    arTitle: 'رادار التشتت: أبحاث الفضاء من سطح الأرض',
    year: 1963,
    category: 'science',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم علمي يشرح كيف استخدم الفيزيائيون الهوائيات الضخمة وموجات الرادار لدراسة الغلاف الأيوني والفضاء القريب دون مغادرة الأرض.'
  },
  {
    id: 'OneGotFa1963',
    title: 'One Got Fat: Bicycle Safety',
    arTitle: 'قواعد قيادة الدراجة الآمنة',
    year: 1963,
    category: 'society',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'فيلم توعوي شهير وفريد بأسلوبه السريالي يعلّم الأطفال قواعد المرور العشر لقيادة الدراجات الهوائية بأمان في الشوارع.'
  },
  {
    id: 'Century21964',
    title: 'Century 21 Calling',
    arTitle: 'القرن الحادي والعشرون يتصل: مستقبل الاتصالات',
    year: 1964,
    category: 'society',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'جولة مبهجة في معرض سياتل العالمي وجناح شركة بيل، تعرض تصورات الستينيات لهواتف الأزرار والمكالمات المرئية والاتصال السريع.'
  },
  {
    id: 'Unispher1964',
    title: 'The Unisphere: Biggest World on Earth',
    arTitle: 'اليونيسفير: هندسة أضخم مجسم للكرة الأرضية',
    year: 1964,
    category: 'industry',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'توثيق هندسي مدهش لتصميم وبناء الكرة الفولاذية العملاقة لمعرض نيويورك العالمي 1964 باستخدام حسابات الحاسوب المبكرة والصلب المقاوم للصدأ.'
  },
  {
    id: 'gov.dod.dimoc.22326',
    title: 'Laser: Miracles with Light',
    arTitle: 'الليزر: معجزات الضوء المترابط',
    year: 1965,
    category: 'science',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي علمي مبكر بعد سنوات قليلة من اختراع الليزر، يشرح خصائص شعاع الضوء المترابط وتطبيقاته الثورية في الطب والاتصالات والفضاء.'
  },
  {
    id: 'gov.archives.arc.37122',
    title: 'Navajo Dam, New Mexico',
    arTitle: 'سد نافاهو: هندسة الموارد المائية والري',
    year: 1965,
    category: 'industry',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي هندسي يتابع مراحل إنشاء سد نافاهو الترابي الضخم في نيو مكسيكو ودوره في تخزين المياه وتوليد الطاقة وإحياء الأراضي الزراعية.'
  },
  {
    id: 'WeLearnA1965',
    title: 'We Learn About the Telephone',
    arTitle: 'نتعلم عن الهاتف: تاريخ التواصل وتقنيته',
    year: 1965,
    category: 'tech',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'فيلم تعليمي تفاعلي يصحب الأطفال عبر تاريخ تطور الصوت والإشارة الكهربائية ليفهموا كيف تصل الكلمات عبر الأسلاك خلال لحظات.'
  },
  {
    id: 'gov.ntis.ava16542vnb1',
    title: 'A Hurricane Called Betsy',
    arTitle: 'إعصار يُدعى بيتسي: دروس في علم الأعاصير والطوارئ',
    year: 1966,
    category: 'science',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'توثيق علمي وميداني لتتبع إعصار بيتسي المدمر عام 1965، يبرز دور الأرصاد الجوية والإنذار المبكر والاستجابة المدنية في إنقاذ الأرواح.'
  },
  {
    id: 'gov.dod.dimoc.30190',
    title: 'Alaskan Earthquake',
    arTitle: 'زلزال ألاسكا الكبير: الجيولوجيا وإعادة الإعمار',
    year: 1966,
    category: 'society',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'دراسة وثائقية مؤثرة لزلزال ألاسكا العنيف عام 1964 تشرح آثاره التكتونية والتسونامي وجهود المهندسين والمجتمع في إعادة البناء.'
  },
  {
    id: 'gov.archives.arc.1257098',
    title: 'Space Navigation',
    arTitle: 'الملاحة الفضائية: كيف نرسم المسار نحو القمر؟',
    year: 1967,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم تعليمي من ناسا يشرح مبادئ الميكانيكا المدارية، وكيف تحسب الحواسيب والنجوم المرجعية مسار المركبات الفضائية بدقة مذهلة.'
  },
  {
    id: 'Jsc-500Apollo8-goForTli.wmv',
    title: 'Apollo 8: Go for TLI',
    arTitle: 'أبولو 8: أول رحلة بشرية حول القمر',
    year: 1969,
    category: 'space',
    collection: 'nasa',
    isBW: false,
    arSummary: 'وثائقي رسمي من ناسا يروي قصة المهمة التاريخية التي غادر فيها البشر مدار الأرض لأول مرة والتقطوا صورة «شروق الأرض» الشهيرة.'
  },
  {
    id: 'gov.archives.arc.45017',
    title: 'The Eagle Has Landed: The Flight of Apollo 11',
    arTitle: 'لقد هبط النسر: رحلة أبولو 11 إلى القمر',
    year: 1969,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'الفيلم الوثائقي الرسمي الكلاسيكي الذي يوثق كل مرحلة من رحلة أبولو 11، من إطلاق ساتورن 5 حتى أول خطوة إنسانية على سطح القمر.'
  },
  {
    id: 'Apollo1116mmOnboardFilm',
    title: 'Apollo 11 16mm Onboard Film',
    arTitle: 'أبولو 11: لقطات كاميرا 16 ملم من داخل المركبة',
    year: 1969,
    category: 'space',
    collection: 'nasa',
    isBW: false,
    arSummary: 'تسجيل خام نادر بكاميرا 16 ملم صُوّر مباشرة من نافذة المركبة القمرية أثناء السير على القمر والإقلاع للالتحام في المدار.'
  },
  {
    id: 'gov.dod.dimoc.39973',
    title: 'Bridge Rectifiers',
    arTitle: 'مقوّمات الجسر: مبادئ الهندسة الكهربائية',
    year: 1969,
    category: 'tech',
    collection: 'fedflix',
    isBW: true,
    arSummary: 'درس تقني كلاسيكي في الإلكترونيات يشرح بالرسوم البيانية كيفية تحويل التيار المتردد إلى تيار مستمر باستخدام دوائر مقوم الجسر.'
  },
  {
    id: '0726_Right_to_Health_Neighborhood_Health_Centers_in_Profile_A_08_26_25_00',
    title: 'A Right to Health: Neighborhood Health Centers',
    arTitle: 'الحق في الصحة: تجربة المراكز الصحية المجتمعية',
    year: 1969,
    category: 'health',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'وثائقي اجتماعي وصحي يستعرض تجربة إنشاء عيادات الرعاية الأولية داخل الأحياء الحضرية لتوفير الطب الوقائي للجميع.'
  },

  // ===================== 1970s (14) =====================
  {
    id: '0808_Computer_Calculator_for_Math_and_Science_05_28_16_00',
    title: 'Computer Calculator for Math and Science',
    arTitle: 'الحاسبة البرمجية للرياضيات والعلوم في السبعينيات',
    year: 1970,
    category: 'tech',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'بكرة نادرة تعرض دخول أولى الحاسبات المكتبية القابلة للبرمجة (HP 9100) إلى فصول الفيزياء والرياضيات لرسم المنحنيات وحل المعادلات.'
  },
  {
    id: 'ShakeHan1970',
    title: 'Shake Hands With Danger',
    arTitle: 'مصافحة الخطر: قواعد السلامة في المعدات الثقيلة',
    year: 1970,
    category: 'industry',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'أحد أشهر أفلام السلامة الصناعية على الإطلاق، يستعرض أخطاء التشغيل الشائعة في مواقع البناء والمعدات الثقيلة وكيفية تفاديها.'
  },
  {
    id: 'gov.archives.arc.1155023',
    title: "Apollo 13: Houston, We've Got a Problem",
    arTitle: 'أبولو 13: هيوستن، لدينا مشكلة',
    year: 1970,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'توثيق رسمي مذهل لكيفية تحويل مهندسي ناسا ورواد الفضاء أعطالاً كارثية في الفضاء السحيق إلى أعظم عملية إنقاذ هندسية في التاريخ.'
  },
  {
    id: 'gov.archives.arc.1257628',
    title: 'Moonwalk One',
    arTitle: 'السير الأول على القمر: تأمل بصري وعلمي',
    year: 1970,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم وثائقي شاعري وعميق أنتجته ناسا يتأمل الأبعاد العلمية والإنسانية والتاريخية لرحلة البشر الأولى إلى القمر.'
  },
  {
    id: 'NIX-LV-1998-00046',
    title: "Apollo 15: Galileo's Gravity Experiment",
    arTitle: 'أبولو 15: تجربة غاليليو للجاذبية على القمر',
    year: 1971,
    category: 'science',
    collection: 'nasa',
    isBW: false,
    arSummary: 'اللحظة العلمية الأيقونية التي أسقط فيها رائد الفضاء ديفيد سكوت مطرقة وريشة صقر في فراغ القمر لإثبات قانون غاليليو للسقوط الحر.'
  },
  {
    id: 'gov.archives.arc.1257667',
    title: 'Earth Resources Technology Satellite (ERTS)',
    arTitle: 'القمر الصناعي لموارد الأرض: ولادة الاستشعار عن بُعد',
    year: 1973,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي علمي يعرّف بأول قمر صناعي لمراقبة الأرض (لاندسات)، وكيف غيّرت صوره الفضائية دراسة الزراعة والغابات والمياه والجيولوجيا.'
  },
  {
    id: 'Skylab-SpaceStationI',
    title: 'Skylab: Space Station I',
    arTitle: 'سكاي لاب: أول محطة فضائية علمية أمريكية',
    year: 1973,
    category: 'space',
    collection: 'nasa',
    isBW: false,
    arSummary: 'وثائقي من ناسا يستعرض تصميم وإطلاق وإصلاح المحطة المدارية «سكاي لاب» والتجارب الطبية والفلكية التي أجريت على متنها.'
  },
  {
    id: 'skylab_gyroscopes_in_space',
    title: 'Skylab: Gyroscopes in Space',
    arTitle: 'سكاي لاب: تجارب الجيروسكوب في انعدام الجاذبية',
    year: 1973,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'درس فيزيائي مذهل يُجرى مباشرة داخل محطة سكاي لاب لشرح قانون حفظ الزخم الزاوي وتطبيقات الجيروسكوب في الفضاء وعلى الأرض.'
  },
  {
    id: 'govntis.ava03671vnb1',
    title: 'Man Belongs to Earth',
    arTitle: 'الإنسان ينتمي إلى الأرض: وعي بيئي مبكر',
    year: 1974,
    category: 'society',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم بيئي بصري مؤثر أُنتج لمعرض إكسبو 74 يتناول التوازن الدقيق بين النشاط البشري والموارد الطبيعية وحماية كوكبنا.'
  },
  {
    id: 'WhentheC1975',
    title: "When the Circuit Breaks: America's Energy Crisis",
    arTitle: 'عندما تنقطع الدائرة: فهم أزمة الطاقة في السبعينيات',
    year: 1975,
    category: 'industry',
    collection: 'prelinger',
    isBW: false,
    arSummary: 'تحليل تعليمي لأزمة الطاقة العالمية في السبعينيات، يوضح شبكات الكهرباء والوقود الأحفوري والحاجة الملحّة لترشيد الطاقة وتنويع مصادرها.'
  },
  {
    id: 'gov.archives.arc.649442',
    title: "Who's Out There?",
    arTitle: 'هل هناك أحد في الخارج؟ البحث العلمي عن حياة في الكون',
    year: 1975,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي فلكي رائع من ناسا يرويه أورسون ويلز ويشارك فيه كارل ساغان حول احتمالات الحياة خارج الأرض وعلم الأحياء الفلكية.'
  },
  {
    id: 'MissionOfApollo-soyuz',
    title: 'Mission of Apollo-Soyuz',
    arTitle: 'مهمة أبولو-سويوز: أول التحام دولي في الفضاء',
    year: 1975,
    category: 'space',
    collection: 'nasa',
    isBW: false,
    arSummary: 'يوثّق التعاون العلمي والهندسي التاريخي الذي جمع مركبتي أبولو وسويوز في مدار الأرض لإجراء تجارب علمية مشتركة.'
  },
  {
    id: 'gov.archives.arc.1261444',
    title: 'Earthquake Below',
    arTitle: 'زلزال في الأعماق: رصد الصفائح التكتونية من الفضاء',
    year: 1975,
    category: 'science',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم علمي من ناسا يشرح كيف تُستخدم أشعة الليزر والأقمار الصناعية لقياس حركة الصفائح الأرضية وفهم آليات حدوث الزلازل.'
  },
  {
    id: 'gov.dod.dimoc.30530',
    title: 'Hospital Safety',
    arTitle: 'السلامة داخل المستشفيات: حماية المرضى والكوادر',
    year: 1979,
    category: 'health',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم تدريبي طبي يسلّط الضوء على المخاطر الكهربائية والكيميائية والوقائية داخل غرف المستشفيات وسبل تجنبها.'
  },

  // ===================== 1980s (18) =====================
  {
    id: 'gov.ntis.ava04039vnb1',
    title: 'Wind: An Energy Alternative',
    arTitle: 'الرياح: طاقة بديلة للمستقبل',
    year: 1980,
    category: 'industry',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي مبكر لوزارة الطاقة الأمريكية يستعرض تطور توربينات الرياح الحديثة وقدرتها على توليد كهرباء نظيفة ومستدامة.'
  },
  {
    id: 'gov.archives.arc.54900',
    title: 'Toward a Better Life: Solar Energy',
    arTitle: 'نحو حياة أفضل: تقنيات الطاقة الشمسية',
    year: 1980,
    category: 'industry',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'عرض علمي وتقني لتطبيقات الألواح الشمسية والتسخين الشمسي في المنازل والمحطات التجريبية مطلع الثمانينيات.'
  },
  {
    id: 'gov.dod.dimoc.30483',
    title: 'Nutrition: The First Years',
    arTitle: 'التغذية في السنوات الأولى من الطفولة',
    year: 1980,
    category: 'health',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'دليل صحي وتوعوي للأسر يوضح الأسس العلمية لتغذية الرضّع والأطفال الصغار لضمان نمو جسدي وذهني سليم.'
  },
  {
    id: 'gov.osha.censored.1',
    title: 'The Story of OSHA',
    arTitle: 'قصة السلامة المهنية وحماية العمال',
    year: 1980,
    category: 'health',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'وثائقي تاريخي وتثقيفي يروي كيف ساهمت معايير السلامة والصحة المهنية في تقليل حوادث المصانع والأمراض المهنية.'
  },
  {
    id: 'gov.archives.arc.1157922',
    title: 'Space Shuttle: A Remarkable Flying Machine',
    arTitle: 'مكوك الفضاء: آلة طيران مذهلة قابلة لإعادة الاستخدام',
    year: 1981,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'فيلم علمي يحتفي بالرحلة الأولى لمكوك الفضاء كولومبيا، ويشرح هندسة البلاط الحراري وإقلاعه الصاروخي وهبوطه كطائرة شراعية.'
  },
  {
    id: 'space_for_women',
    title: 'Space for Women',
    arTitle: 'الفضاء للنساء: رائدات ومهندسات في ناسا',
    year: 1981,
    category: 'society',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'وثائقي ملهم من عام 1981 يسلّط الضوء على المهندسات والعالمات ورائدات الفضاء اللواتي فتحن آفاقاً جديدة للعمل العلمي في ناسا.'
  },
  {
    id: 'our_star_the_sun',
    title: 'Journey Through the Solar System: Our Star the Sun',
    arTitle: 'رحلة عبر المجموعة الشمسية: نجمنا الشمس',
    year: 1982,
    category: 'space',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'حلقة فلكية تعليمية تستند إلى آلاف الصور الفضائية من سكاي لاب لشرح العواصف الشمسية والاندماج النووي وتأثير الشمس على الأرض.'
  },
  {
    id: 'JSC_818_Space_Shuttle_Columbia_Second_Flight.wmv',
    title: 'Space Shuttle Columbia: The Second Flight',
    arTitle: 'مكوك الفضاء كولومبيا: الرحلة الثانية والذراع الآلية',
    year: 1982,
    category: 'space',
    collection: 'nasa',
    isBW: false,
    arSummary: 'توثيق رسمي من ناسا لأول مرة يُعاد فيها إطلاق مركبة فضائية مأهولة واختبار الذراع الروبوتية الكندية وتجارب الاستشعار العلمي في المدار.'
  },
  {
    id: 'MainFram1984',
    title: 'Mainframes to Minis to Micros',
    arTitle: 'من الحواسيب العملاقة إلى الحواسيب الشخصية',
    year: 1984,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'الحلقة الافتتاحية التاريخية لبرنامج «سجلات الحاسوب» تتتبع تقلّص حجم الحواسيب من غرف كاملة إلى أجهزة شخصية فوق المكتب.'
  },
  {
    id: 'Operatin1984',
    title: 'Operating Systems',
    arTitle: 'أنظمة التشغيل: العقل المدبّر للحاسوب',
    year: 1984,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'حوار تقني نادر مع رواد البرمجيات مثل غاري كيلدال يشرح وظيفة نظام التشغيل وكيف تتنافس الأنظمة في تشكيل مستقبل البرمجة.'
  },
  {
    id: 'Programm1984',
    title: 'Programming Languages',
    arTitle: 'لغات البرمجة في ثمانينيات القرن العشرين',
    year: 1984,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'جولة معرفية في لغات البرمجة الرائدة في الثمانينيات مثل باسكال وسي وكوبول وفورث، وكيف يختار المبرمجون اللغة المناسبة لكل مهمة.'
  },
  {
    id: 'Computer1984_6',
    title: 'Computer Graphics',
    arTitle: 'رسوميات الحاسوب: فجر الفن والتصميم الرقمي',
    year: 1984,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'حلقة مذهلة تستعرض بدايات التصميم ثلاثي الأبعاد والرسم الرقمي واستخدام الحواسيب في المحاكاة العلمية والهندسية.'
  },
  {
    id: 'Decision1984',
    title: 'Decision Support Systems & Early AI',
    arTitle: 'النظم الخبيرة وبدايات الذكاء الاصطناعي',
    year: 1984,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'وثيقة تلفزيونية مبكرة من عام 1984 تستعرض كيف حاول العلماء بناء أنظمة خبيرة تساعد الأطباء والمهندسين على اتخاذ القرارات.'
  },
  {
    id: 'TheMacin1985',
    title: 'The Macintosh Computer',
    arTitle: 'حاسوب ماكنتوش: ثورة الواجهة الرسومية',
    year: 1985,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'نظرة معمقة من عام 1985 على حاسوب أبل ماكنتوش المبكر، والفأرة والواجهات الرسومية التي غيّرت علاقة البشر بالحاسوب للأبد.'
  },
  {
    id: 'UNIX1985',
    title: 'UNIX Operating System',
    arTitle: 'نظام يونكس: العمود الفقري للحوسبة الحديثة',
    year: 1985,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'تقرير تقني من عام 1985 يستضيف مهندسي مختبرات بيل لشرح فلسفة نظام التشغيل يونكس وقوته في تعدد المهام والشبكات.'
  },
  {
    id: 'gov.archives.arc.59760',
    title: 'Voyager II: Rendezvous With the Outer Planets',
    arTitle: 'فوياجر 2: اللقاء التاريخي مع الكواكب العملاقة',
    year: 1986,
    category: 'space',
    collection: 'fedflix',
    isBW: false,
    arSummary: 'توثيق علمي مدهش لإنجازات المسبار فوياجر 2 واكتشافاته الفلكية الفريدة حول حلقات الكواكب العملاقة وأقمارها الجليدية.'
  },
  {
    id: 'WeatherSystemsinMotion',
    title: 'Weather Systems in Motion',
    arTitle: 'حركة المنظومات الجوية وتشكّل العواصف',
    year: 1986,
    category: 'science',
    collection: 'avgeeks',
    isBW: false,
    arSummary: 'فيلم علمي يشرح بالخرائط المتحركة وصور الأقمار الصناعية كيف تنشأ المنخفضات والجبهات الهوائية وتتحكم بتقلبات الطقس.'
  },
  {
    id: 'CC606_spreadsheet_wars',
    title: 'Spreadsheet Wars',
    arTitle: 'حروب الجداول الإلكترونية: ثورة الحوسبة المكتبية',
    year: 1988,
    category: 'tech',
    collection: 'computerchronicles',
    isBW: false,
    arSummary: 'نظرة تاريخية شيّقة على المنافسة التكنولوجية بين أوائل برامج الجداول الحسابية وكيف حوّلت الحاسوب الشخصي إلى أداة أساسية لكل مكتب.'
  }
];

/**
 * Clean HTML tags, archive boilerplate, and excess whitespace from descriptions.
 */
function cleanDescription(raw, fallbackTitle = '') {
  if (!raw) return fallbackTitle ? `Vintage educational archival film: ${fallbackTitle}.` : 'Vintage archival educational film from the Internet Archive.';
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
    .replace(/National Archives and Records Administration\s*-?\s*ARC Identifier\s*\d+\s*\/?\s*(Local Identifier[^-\n]*-?)?/gi, '')
    .replace(/Producer:[\s\S]{0,120}$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return `Vintage educational archival film: ${fallbackTitle}.`;
  if (text.length <= 280) return text;
  const cut = text.slice(0, 277);
  const lastSentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastSentence > 120) return cut.slice(0, lastSentence + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut).trim() + '...';
}

/**
 * Format runtime strings or numeric seconds into human-readable MM:SS / HH:MM:SS or "غير محدد".
 */
function formatRuntime(rawRuntime, mp4LengthSeconds) {
  // Prefer clean numeric length from MP4 derivative if available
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

  // Handle "28' 29"" or "1h 21' 03""
  const primeMatch = raw.match(/(?:(\d+)\s*h\s*)?(\d+)\s*['’]\s*(\d+)/i);
  if (primeMatch) {
    const h = Number(primeMatch[1] || 0);
    const m = Number(primeMatch[2]);
    const s = Number(primeMatch[3]);
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  // Handle HH:MM:SS or MM:SS
  const colonMatch = raw.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    if (colonMatch[3] !== undefined) {
      const h = Number(colonMatch[1]);
      const m = Number(colonMatch[2]);
      const s = Number(colonMatch[3]);
      if (h > 4) return 'غير محدد'; // guard corrupted metadata like 17:18:03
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
  const list = (Array.isArray(collections) ? collections : [collections]).map((c) => String(c || '').toLowerCase());
  if (list.includes('computerchronicles')) return 'computerchronicles';
  if (list.includes('nasa') || list.some((c) => c.startsWith('nasa'))) return 'nasa';
  if (list.includes('avgeeks')) return 'avgeeks';
  if (list.includes('fedflix') || list.includes('usgovfilms')) return 'fedflix';
  if (list.includes('prelinger')) return 'prelinger';
  return 'prelinger';
}

function classifyCategory(title, desc, subject, collection) {
  const text = `${title} ${desc} ${Array.isArray(subject) ? subject.join(' ') : subject || ''}`.toLowerCase();
  if (collection === 'computerchronicles') return 'tech';
  if (collection === 'nasa' || /\b(apollo|gemini|mercury|skylab|shuttle|satellite|lunar|moon|mars|voyager|space|rocket|astronaut|orbit|solar system)\b/.test(text)) {
    return 'space';
  }
  if (/\b(health|hygiene|nutrition|hospital|medicine|medical|doctor|skin|heart|sleep|posture|disease|cold|pesticide|osha|diet|food)\b/.test(text)) {
    return 'health';
  }
  if (/\b(computer|software|programming|unix|macintosh|telephone|telegraph|television|radio|electronics|radar|rectifier|calculator|helicopter|differential|microprocessor|dial phone)\b/.test(text)) {
    return 'tech';
  }
  if (/\b(steel|bridge|dam|factory|oil|petroleum|manufacturing|atomic power|solar energy|wind|energy crisis|banana|engineer|submarine|unisphere|construction)\b/.test(text)) {
    return 'industry';
  }
  if (/\b(atom|electricity|magnet|laser|weather|hurricane|earthquake|volcano|biology|plant|eel|time|gravity|gyroscope|chemistry|nature|soybean|science|water cycle|organism)\b/.test(text)) {
    return 'science';
  }
  return 'society';
}

function detectIsBW(colorMeta, year, override) {
  if (typeof override === 'boolean') return override;
  const c = String(Array.isArray(colorMeta) ? colorMeta.join(' ') : colorMeta || '').toLowerCase();
  if (/\b(b&w|bw|black and white|black & white|monochrome)\b/.test(c)) return true;
  if (/\b(color|colour|technicolor|kodachrome|eastman)\b/.test(c)) return false;
  return Number(year) < 1962;
}

async function fetchJson(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'BakraArchiveCurator/1.0 (+https://archive.org)' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

async function fetchBatchDocs(ids) {
  const docsById = new Map();
  const batchSize = 35;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const q = `identifier:(${batch.map((id) => `"${id}"`).join(' OR ')})`;
    const params = new URLSearchParams({
      q,
      rows: String(batch.length + 10),
      output: 'json'
    });
    for (const f of ['identifier', 'title', 'year', 'runtime', 'description', 'subject', 'collection', 'format', 'mediatype']) {
      params.append('fl[]', f);
    }
    const data = await fetchJson(`${SEARCH_ENDPOINT}?${params.toString()}`);
    for (const doc of data.response?.docs || []) {
      docsById.set(doc.identifier, doc);
    }
  }
  return docsById;
}

async function fetchItemMetadata(id) {
  try {
    const data = await fetchJson(`${METADATA_ENDPOINT}/${encodeURIComponent(id)}`, 1);
    const files = Array.isArray(data.files) ? data.files : [];
    const videoFile = files.find(
      (f) => f.length && f.format && /(h\.264|mpeg4|mp4|ogg video|webm|matroska)/i.test(f.format)
    ) || files.find((f) => f.length && /\.mp4$/i.test(f.name || ''));
    return {
      mp4Length: videoFile?.length,
      color: data.metadata?.color,
      runtime: data.metadata?.runtime
    };
  } catch {
    return {};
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
 * Optional broad live discovery across the 5 educational collections (used with --discover).
 */
async function discoverExtraFilms(existingIds, targetExtra = 15) {
  const queries = [
    'collection:prelinger AND mediatype:movies AND year:[1920 TO 1979] AND (subject:science OR subject:education OR subject:technology OR subject:health)',
    'collection:avgeeks AND mediatype:movies AND year:[1940 TO 1989] AND (science OR space OR health OR industry OR weather)',
    'collection:FedFlix AND mediatype:movies AND year:[1940 TO 1989] AND (science OR space OR energy OR health OR engineering)',
    'collection:computerchronicles AND mediatype:movies AND year:[1983 TO 1989]',
    'collection:nasa AND mediatype:movies AND year:[1960 TO 1989]'
  ];
  const extras = [];
  for (const q of queries) {
    if (extras.length >= targetExtra) break;
    const params = new URLSearchParams({ q, rows: '20', output: 'json' });
    for (const f of ['identifier', 'title', 'year', 'runtime', 'description', 'subject', 'collection', 'format']) {
      params.append('fl[]', f);
    }
    params.append('sort[]', 'downloads desc');
    const data = await fetchJson(`${SEARCH_ENDPOINT}?${params.toString()}`);
    for (const doc of data.response?.docs || []) {
      if (extras.length >= targetExtra) break;
      if (existingIds.has(doc.identifier)) continue;
      const title = String(doc.title || '').trim();
      const year = Number(doc.year);
      const decade = yearToDecade(year);
      if (!title || !decade || EXCLUDE_TITLE_RE.test(title)) continue;
      const fmts = Array.isArray(doc.format) ? doc.format : [doc.format || ''];
      if (!fmts.some((f) => /mp4|mpeg4|h\.264|ogg video|webm/i.test(f))) continue;

      const collection = detectCollection(doc.collection);
      const description = cleanDescription(doc.description, title);
      const category = classifyCategory(title, description, doc.subject, collection);
      existingIds.add(doc.identifier);
      extras.push({
        id: doc.identifier,
        title,
        arTitle: `بكرة أرشيفية: ${title}`,
        year,
        decade,
        category,
        collection,
        runtime: formatRuntime(doc.runtime),
        isBW: detectIsBW(null, year),
        description,
        arSummary: `فيلم تعليمي أرشيفي نادر من عام ${year} محفوظ في أرشيف الإنترنت، يوثّق موضوعات معرفية وتاريخية من حقبته.`
      });
    }
  }
  return extras;
}

async function main() {
  const enableDiscover = process.argv.includes('--discover');
  console.log(`Fetching and verifying ${CURATED_FILMS.length} vintage educational films from archive.org...`);

  const ids = CURATED_FILMS.map((f) => f.id);
  const docsById = await fetchBatchDocs(ids);

  const verifiedItems = CURATED_FILMS.filter((entry) => {
    const doc = docsById.get(entry.id);
    if (!doc) {
      console.warn(`[WARN] Identifier not found on archive.org, skipping: ${entry.id}`);
      return false;
    }
    const fmts = Array.isArray(doc.format) ? doc.format : [doc.format || ''];
    const hasVideo = fmts.some((f) => /mp4|mpeg4|h\.264|ogg video|webm|matroska/i.test(f));
    if (!hasVideo) {
      console.warn(`[WARN] No web-playable video format, skipping: ${entry.id}`);
      return false;
    }
    return true;
  });

  console.log(`Verified ${verifiedItems.length}/${CURATED_FILMS.length} live on archive.org. Enriching runtime & color metadata...`);

  const enrichedMeta = await runWithConcurrency(verifiedItems, 8, (entry) => fetchItemMetadata(entry.id));

  const catalog = verifiedItems.map((entry, idx) => {
    const doc = docsById.get(entry.id);
    const meta = enrichedMeta[idx] || {};

    const rawYear = Number(doc.year);
    const year = entry.year || (Number.isFinite(rawYear) && rawYear >= 1920 && rawYear <= 1989 ? rawYear : 1960);
    const decade = yearToDecade(year);
    const title = entry.title || String(doc.title || '').replace(/\.(wmv|mp4|avi|mov)$/i, '').trim();
    const description = cleanDescription(doc.description, title);
    const collection = entry.collection || detectCollection(doc.collection);
    const category = entry.category || classifyCategory(title, description, doc.subject, collection);
    const runtime = formatRuntime(doc.runtime || meta.runtime, meta.mp4Length);
    const isBW = detectIsBW(meta.color, year, entry.isBW);

    const film = {
      id: entry.id,
      title,
      arTitle: entry.arTitle,
      year,
      decade,
      category,
      collection,
      runtime,
      isBW,
      description,
      arSummary: entry.arSummary
    };

    // Strict schema check
    if (!VALID_DECADES.has(film.decade)) throw new Error(`Invalid decade for ${film.id}: ${film.decade}`);
    if (!VALID_CATEGORIES.has(film.category)) throw new Error(`Invalid category for ${film.id}: ${film.category}`);
    if (!VALID_COLLECTIONS.has(film.collection)) throw new Error(`Invalid collection for ${film.id}: ${film.collection}`);

    return film;
  });

  if (enableDiscover) {
    const existingIds = new Set(catalog.map((f) => f.id));
    const discovered = await discoverExtraFilms(existingIds, 12);
    catalog.push(...discovered);
    console.log(`Appended ${discovered.length} newly discovered educational films.`);
  }

  // Sort chronologically, then alphabetically by title for clean archival ordering
  catalog.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

  // Print summary statistics
  const countBy = (key) =>
    catalog.reduce((acc, item) => {
      acc[item[key]] = (acc[item[key]] || 0) + 1;
      return acc;
    }, {});

  const bwCount = catalog.filter((f) => f.isBW).length;
  const withRuntime = catalog.filter((f) => f.runtime !== 'غير محدد').length;

  console.log(`\nWrote ${catalog.length} verified films to ${OUTPUT_PATH}`);
  console.log('By decade:    ', JSON.stringify(countBy('decade')));
  console.log('By category:  ', JSON.stringify(countBy('category')));
  console.log('By collection:', JSON.stringify(countBy('collection')));
  console.log(`B&W films: ${bwCount} | Color films: ${catalog.length - bwCount} | Exact runtime: ${withRuntime}/${catalog.length}`);
}

main().catch((err) => {
  console.error('[ERROR] Failed to build film catalog:', err);
  process.exit(1);
});

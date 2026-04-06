/**
 * Persian (fa) UI strings. Mirror `messages/en.ts` shape.
 */
export const messagesFa = {
  meta: {
    title: "سازنده بکینگ ترک",
    description:
      "پخش‌کنندهٔ نت آکورد با واردات iReal، گیتار و باس SoundFont، و حلقه‌های درام هم‌زمان — تمرین بکینگ ترک در مرورگر.",
  },

  transport: {
    play: "پخش",
    pause: "مکث",
    loading: "در حال بارگذاری…",
    stop: "توقف",
  },

  chart: {
    addMeasure: "+ میزان",
    measuresAria: "میزان‌های نت‌های آکورد",
    countInMetronomeAria: "مترونوم قبل از شروع",
    countInBeatsAria: "ضرب‌های قبل از شروع",
  },

  panels: {
    songLibraryAria: "کتابخانهٔ آهنگ",
    libraryTitle: "کتابخانه",
    songOptionsTitle: "گزینه‌های آهنگ",
    playbackMixAria: "پخش و میکس",
    chartSectionsNavAria: "بخش‌های نت‌ها",
    mobileSongOptions: "گزینه‌های آهنگ",
    mobileSongsExport: "آهنگ‌ها / خروجی",
    done: "تمام",
    collapseLibrary: "جمع کردن کتابخانه",
    expandLibrary: "باز کردن کتابخانه",
    collapseSongOptions: "جمع کردن گزینه‌های آهنگ",
    expandSongOptions: "باز کردن گزینه‌های آهنگ",
  },

  header: {
    appTitle: "سازنده بکینگ ترک",
    openCreditsAria: "باز کردن اعتبارات",
    switchToLightAria: "رفتن به تم روشن",
    switchToDarkAria: "رفتن به تم تیره",
    switchLocaleAria: "زبان رابط",
    localeEn: "English",
    localeFa: "فارسی",
  },

  credits: {
    title: "سازنده بکینگ ترک",
    madeWithPrefix: "ساخته‌شده با ❤️ توسط",
    githubProjectTitle: "مشاهدهٔ پروژه در GitHub",
    githubProjectAria: "مشاهدهٔ پروژه در GitHub",
    close: "بستن",
  },

  loadingBanner: {
    loading: "در حال بارگذاری…",
  },

  dialogs: {
    close: "بستن",
    cancel: "لغو",
    save: "ذخیره",
    import: "ایمپورت",
    export: "اکسپورت",
    generate: "ساخت",
    copy: "رونوشت",
    clear: "پاک کردن",
    selectAll: "انتخاب همه",
  },

  exportMp3: {
    title: "خروجی MP3",
    description: "برای نت‌های بلند، رندر ممکن است کمی طول بکشد.",
    includeMetronomeTitle:
      "همان کلیک‌های شمارش قبل از پخش زنده را پیش از صدای رندرشدهٔ نت‌ها قرار بده.",
    includeMetronomeLabel: "شامل مترونوم شمارش قبل از نت‌ها (همان طول پخش زنده)",
    working: "در حال انجام…",
    countInIncluded: "مترونوم شمارش قبل اضافه شد. ",
  },

  songTitle: {
    newTitle: "آهنگ جدید",
    saveTitle: "ذخیره در کتابخانه",
    newDescription:
      "نام قطعه‌ای را که از نت‌های فعلی به «کتابخانهٔ من» افزوده می‌شود وارد کنید.",
    saveDescription:
      "نت‌های فعلی را با عنوان و آهنگساز به «کتابخانهٔ من» اضافه کنید.",
    fieldTitle: "عنوان",
    fieldComposer: "آهنگساز",
    defaultTitle: "آهنگ من",
    defaultComposer: "نامشخص",
  },

  import: {
    title: "ایمپورت آهنگ از آدرس iReal",
    description:
      "آدرس لیست پخش iReal Pro را paste کنید (irealbook:// یا irealb://). هر قطعه در لیست به «کتابخانهٔ من» افزوده می‌شود.",
    urlLabel: "آدرس",
    urlPlaceholder: "irealbook://… یا irealb://…",
  },

  exportIreal: {
    title: "اکسپورت آدرس iReal",
    description:
      "آهنگ‌ها را انتخاب کنید، سپس لینک را کپی کنید (در iReal Pro / برنامه‌های سازگار باز می‌شود).",
    selectMyLibrary: "انتخاب کتابخانهٔ من",
    selectAll: "انتخاب همه",
    urlLabel: "آدرس",
    filterSongsLabel: "جستجوی فهرست",
  },

  overlay: {
    reload: "بارگذاری مجدد صفحه",
    initLoading: "در حال بارگذاری…",
  },

  chartControls: {
    tempo: "تمپو (BPM)",
    timeSignature: "میزان زمانی",
    timeSignatureAria: "میزان زمانی",
    key: "گام",
    keyAria: "گام",
    style: "سبک",
    styleAria: "سبک",
    selectSearchPlaceholder: "جستجو…",
    selectNoMatches: "موردی نیست.",
    songRepeats: "تکرار آهنگ",
    songRepeatsTitle: "کل نت‌های را این تعداد بار پخش کن",
    chordInstrument: "ساز آکورد",
    chordInstrumentTitle:
      "پریست SoundFont برای هارمونی / همراهی (کانال MIDI ۱)",
    chordInstrumentAria: "ساز آکورد",
    chordVolume: "بلندی آکورد",
    chordVolTitle: "سطح خروجی گیتار SoundFont",
    drumVolume: "بلندی درام",
    drumVolTitle: "سطح خروجی حلقهٔ درام",
    bassInstrument: "ساز باس",
    bassInstrumentTitle: "پریست SoundFont برای خط باس (کانال MIDI ۲)",
    bassInstrumentAria: "ساز باس",
    bassLine: "خط باس",
    bassVolTitle: "سطح خروجی باس الکتریک (جدا از بلندی آکورد)",
    bassNoteLength: "طول نت باس",
    bassLenTitle:
      "مدت ماندگاری هر نت باس به‌صورت کسری از ضرب (تا ۴۰۰٪؛ ممکن است بین ضرب‌ها در همان میزان امتداد یابد)",
    chordLength: "طول آکورد",
    chordLenTitle:
      "مدت ماندگاری هر آکورد به‌صورت کسری از ضرب (تا ۴۰۰٪؛ کوتاه = استاکاتو؛ ممکن است بین ضرب‌ها امتداد یابد)",
    embellishTitle:
      "در حالت روشن، حدود ۱۵٪ میزان‌ها (تصادفی) روی آکوردها رنگ sus2/sus4 یا add9/add6 می‌گیرند.",
    embellishLabel: "تزئین آکوردها",
    song: "آهنگ",
    songTitle: "بسته (فقط‌خواندنی) و کتابخانهٔ من (ذخیره در این مرورگر)",
    songAria: "آهنگ",
    newSongTitle: "ذخیرهٔ نت‌های فعلی به‌عنوان آهنگ جدید در کتابخانه",
    newSong: "آهنگ جدید",
    saveTitle: "به‌روزرسانی آهنگ انتخاب‌شده از نت‌های فعلی",
    save: "ذخیره",
    deleteTitle: "حذف آهنگ",
    delete: "حذف",
    importUrlTitle: "افزودن قطعات از پیوند irealbook:// یا irealb://",
    importUrl: "افزودن از آدرس",
    exportUrlTitle: "ساخت پیوند irealbook:// برای یک یا چند آهنگ",
    exportUrl: "خروجی آدرس",
    exportMp3Title:
      "رندر نت‌های فعلی به MP3؛ مترونوم شمارش قبل در پنجرهٔ خروجی اختیاری است",
    exportMp3: "خروجی MP3",
  },

  addSymbol: {
    title: "افزودن علامت",
    measureAria: "افزودن علامت به میزان {{n}}",
  },

  percentReadout: {
    percent: "{{n}}٪",
    percentOfBeat: "{{n}}٪ از ضرب",
  },

  chartHead: {
    key: "گام",
    time: "زمان",
    style: "سبک",
    song: "آهنگ",
    tempo: "تمپو",
    bpm: "BPM",
  },

  keyLabel: {
    major: "{{key}} ماژور",
    minor: "{{key}} مینور",
  },

  songSelect: {
    scratch: "— نت‌های سفارشی / موقت —",
    scratchChartTitle: "نت‌های موقت",
    composerDash: "—",
    empty: "(خالی — وارد کنید یا آهنگ جدید)",
    bundle: "پیش‌فرض",
    myLibrary: "آهنگ‌های کاربر",
  },

  status: {
    paused: "متوقف‌شده.",
    playing: "در حال پخش…",
    stopped: "متوقف شد.",
    countIn: "شمارش قبل…",
    finished: "پایان ({{bars}} میزان).",
    renderingBacking: "در حال رندر بکینگ ترک…",
    renderingAudio: "در حال رندر صدا برای MP3…",
    encodingMp3: "در حال تبدیل به MP3…",
    couldNotBuildTimeline: "نمی‌توان خط زمانی خروجی را ساخت.",
    renderFailed: "رندر ناموفق: {{message}}",
    metronomeError: "مترونوم: {{message}}",
    enterTitle: "عنوان آهنگ را وارد کنید.",
    saved: "«{{title}}» ذخیره شد.",
    created: "«{{title}}» از نت‌های فعلی ساخته شد.",
    savedNew: "آهنگ جدید «{{title}}» ذخیره شد.",
    loadedFromLibrary: "«{{title}}» ({{composer}}) از کتابخانه بارگذاری شد.",
    imported: "{{count}} قطعه به «کتابخانهٔ من» وارد شد.",
    noTunesInUrl: "در آن آدرس قطعه‌ای یافت نشد.",
    importFailed: "ورود ناموفق: {{message}}",
    exportNeedSong: "حداقل یک آهنگ برای خروجی انتخاب کنید.",
    exportDone: "{{count}} آهنگ خروجی گرفته شد. آدرس زیر را رونوشت کنید.",
    generateUrlFirst: "ابتدا آدرس را بسازید.",
    urlCopied: "آدرس در بریده‌دان رونوشت شد.",
    copyBlocked: "رونوشت مسدود شد — آدرس انتخاب شد؛ ⌘C / Ctrl+C بزنید.",
    selectOneSong: "حداقل یک آهنگ برای خروجی انتخاب کنید.",
    couldNotSaveLibrary: "ذخیرهٔ کتابخانه ممکن نشد: {{message}}",
    instrumentChangeFailed: "تغییر ساز ناموفق بود",
    loadError: "خطای بارگذاری.",
    initChartFailed: "نت راه‌اندازی نشد. صفحه را تازه کنید.",
    couldNotFinishLoading: "بارگذاری کامل نشد.\n\n{{detail}}",
    ready: "آماده.",
    usageHelp:
      "شبکهٔ آکورد از سبک پیروی می‌کند (مثلاً Gypsy = ضرب‌های چارم در ۴/۴؛ سوینگ = احساس دو ضربی).\nمیزان خالی (همهٔ جای ضرب خالی) = سکوت: فقط درام؛ هارمونی در میزان بعدی از سر گرفته می‌شود.\nدرون یک میزان، جای خالی معمولاً آکورد قبلی را حمل می‌کند؛ Jazz Ballad Swing روی خالی‌ها دوباره نمی‌زند. طول آکورد یا باس بالای ۱۰۰٪ در همهٔ سبک‌ها روی ضرب‌های بدون ضربهٔ جدید ماندگار می‌ماند.\nدرام فقط از فایل‌های همان سبک انتخاب‌شده استفاده می‌کند؛ میزان دیگر ممکن است حلقه‌های ۴/۴ همان سبک را بگیرد یا درام را قطع کند اگر چیزی نباشد.",
    readyWithHelp: "{{prev}}\n\n{{usage}}",
    readyFirstTime: "آماده.\n{{usage}}",
    mp3SavedLine:
      "«{{filename}}» ذخیره شد ({{bars}} میزان، {{repeats}} بار تکرار آهنگ).",
  },

  init: {
    loadingDrumIndex: "بارگذاری فهرست درام…",
    downloadingSoundFont: "دریافت SoundFont…",
    preparingSynth: "آماده‌سازی سینت‌سایزر…",
  },

  errors: {
    parseSong: "تحلیل «{{title}}» ممکن نشد: {{message}}",
    parseStored: "تحلیل ذخیره‌شدهٔ «{{title}}» ممکن نشد: {{message}}",
    loadedWithCaveat:
      "«{{title}}» ({{composer}}) بارگذاری شد. علامت‌های تکرار، میزان دوبل، و حروف تمرین از نت‌های iReal خوانده می‌شوند؛ پرش‌های D.C./D.S. هنوز تقریبی‌اند — میزان‌ها و میزان درام را بررسی کنید.",
  },

  drum: {
    noLoopsForStyle:
      "حلقهٔ درام برای {{style}} در {{meter}} فهرست نشده. پخش ممکن است فقط کلیپ‌های ۴/۴ همان سبک را استفاده کند، یا درام را قطع کند اگر چیزی نباشد.",
  },

  measures: {
    deleteMeasureTitle: "حذف میزان",
    chordSlotAria: "میزان {{measure}}، ضرب {{beat}} آکورد",
    removeSymbolChip: "{{label}} — برای حذف کلیک کنید",
    metronomeMeasureAria: "میزان {{n}}",
    defaultSongName: "آهنگ",
    customChart: "میزان‌های سفارشی",
    untitled: "بدون عنوان",
  },

  export: {
    generateUrl: "ایجاد",
    copyUrl: "کپی",
  },

  confirm: {
    deleteSong: "«{{title}}» از لیست حذف شود؟",
  },

  symbols: {
    repeatOneBar: "تکرار یک میزان",
    repeatTwoBars: "تکرار دو میزان",
    noChord: "بدون آکورد",
    fermata: "فرماتا",
    invisibleRoot: "ریشهٔ نامرئی",
    leftBarSingle: "خط میزان تکی چپ",
    rightBarSingle: "خط میزان تکی راست",
    leftBarDouble: "خط میزان دوبل چپ",
    rightBarDouble: "خط میزان دوبل راست",
    leftRepeat: "خط تکرار چپ",
    rightRepeat: "خط تکرار راست",
    ending1: "پایان ۱",
    ending2: "پایان ۲",
    ending3: "پایان ۳",
    endingOpen: "پایان",
    rehearseA: "تمرین A",
    rehearseB: "تمرین B",
    rehearseC: "تمرین C",
    rehearseD: "تمرین D",
    rehearseIntro: "اینترو",
    rehearseVerse: "ورس",
    rehearseCoda: "کودا",
    rehearseSegno: "سنیو",
    dcAlFine: "D.C. al Fine",
    dsAlFine: "D.S. al Fine",
    dcAlCoda: "D.C. al Coda",
    dsAlCoda: "D.S. al Coda",
    fine: "Fine",
    addPlaceholder: "+",
  },
} as const;

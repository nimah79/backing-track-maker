/**
 * English UI strings. Add locales by mirroring this shape.
 * Use `{{name}}` for interpolations passed to `t()`.
 */
export const messagesEn = {
  meta: {
    title: "Backing Track Maker",
    description:
      "Chord chart player with iReal import, SoundFont guitar and bass, and synced drum loops—practice backing tracks in the browser.",
  },

  transport: {
    play: "Play",
    pause: "Pause",
    loading: "Loading…",
    stop: "Stop",
  },

  chart: {
    addMeasure: "+ Measure",
    measuresAria: "Chord chart measures",
    countInMetronomeAria: "Count in metronome",
    countInBeatsAria: "Count in beats",
  },

  panels: {
    songLibraryAria: "Song library",
    libraryTitle: "Library",
    songOptionsTitle: "Song options",
    playbackMixAria: "Playback and mix",
    chartSectionsNavAria: "Chart sections",
    mobileSongOptions: "Song options",
    mobileSongsExport: "Songs / Export",
    done: "Done",
    collapseLibrary: "Collapse library",
    expandLibrary: "Expand library",
    collapseSongOptions: "Collapse song options",
    expandSongOptions: "Expand song options",
  },

  header: {
    appTitle: "Backing Track Maker",
    openCreditsAria: "Open credits",
    switchToLightAria: "Switch to light theme",
    switchToDarkAria: "Switch to dark theme",
    switchLocaleAria: "Interface language",
    localeEn: "English",
    localeFa: "فارسی",
  },

  credits: {
    title: "Backing Track Maker",
    madeWithPrefix: "Made with ❤️ by",
    githubProjectTitle: "View project on GitHub",
    githubProjectAria: "View project on GitHub",
    close: "Close",
  },

  loadingBanner: {
    loading: "Loading…",
  },

  dialogs: {
    close: "Close",
    cancel: "Cancel",
    save: "Save",
    import: "Import",
    export: "Export",
    generate: "Generate",
    copy: "Copy",
    clear: "Clear",
    selectAll: "Select all",
  },

  exportMp3: {
    title: "Export MP3",
    description: "Rendering can take a moment for long charts.",
    includeMetronomeTitle:
      "Prepend the same count-in clicks as when playing live before the rendered chart audio.",
    includeMetronomeLabel:
      "Include count-in metronome before the chart (same length as live play)",
    working: "Working…",
    countInIncluded: "Count-in metronome included. ",
  },

  songTitle: {
    newTitle: "New song",
    saveTitle: "Save to library",
    newDescription:
      "Name the tune that will be added to My library from the current chart.",
    saveDescription:
      "Add the current chart to My library with a title and composer.",
    fieldTitle: "Title",
    fieldComposer: "Composer",
    defaultTitle: "My chart",
    defaultComposer: "Unknown",
  },

  import: {
    title: "Import iReal URL",
    description:
      "Paste an iReal Pro playlist URL (irealbook:// or irealb://). Every tune in the playlist is added to My library.",
    urlLabel: "URL",
    urlPlaceholder: "irealbook://… or irealb://…",
  },

  exportIreal: {
    title: "Export iReal URL",
    description:
      "Choose tunes, then copy the link (opens in iReal Pro / compatible apps).",
    selectMyLibrary: "Select my library",
    selectAll: "Select all",
    urlLabel: "URL",
    filterSongsLabel: "Search list",
  },

  overlay: {
    reload: "Reload page",
    initLoading: "Loading…",
  },

  chartControls: {
    tempo: "Tempo (BPM)",
    timeSignature: "Time signature",
    timeSignatureAria: "Time signature",
    key: "Key",
    keyAria: "Key",
    style: "Style",
    styleAria: "Style",
    selectSearchPlaceholder: "Search…",
    selectNoMatches: "No matches.",
    songRepeats: "Song repeats",
    songRepeatsTitle: "Play the whole chart this many times",
    chordInstrument: "Chord instrument",
    chordInstrumentTitle:
      "SoundFont preset for harmony / comping (MIDI channel 1)",
    chordInstrumentAria: "Chord instrument",
    chordVolume: "Chord volume",
    chordVolTitle: "SoundFont guitar output level",
    drumVolume: "Drum volume",
    drumVolTitle: "Drum loop output level",
    bassInstrument: "Bass instrument",
    bassInstrumentTitle: "SoundFont preset for bass line (MIDI channel 2)",
    bassInstrumentAria: "Bass instrument",
    bassLine: "Bass line",
    bassVolTitle: "Electric bass output level (separate from chord volume)",
    bassNoteLength: "Bass note length",
    bassLenTitle:
      "How long each bass note sustains as a fraction of the beat (up to 400%; may extend across beats within the bar)",
    chordLength: "Chord length",
    chordLenTitle:
      "How long each chord rings as a fraction of the beat (up to 400%; short = staccato; may extend across beats within the bar)",
    embellishTitle:
      "When on, about 15% of measures (at random) use a sus2/sus4 voicing or add9/add6-style color on their chords.",
    embellishLabel: "Chord embellishment",
    song: "Song",
    songTitle: "Bundle (read-only) and My library (saved in this browser)",
    songAria: "Song",
    newSongTitle: "Save the current chart as a new song in your library",
    newSong: "New song",
    saveTitle: "Update the selected library song from the current chart",
    save: "Save",
    deleteTitle: "Remove the selected song from your library",
    delete: "Delete",
    importUrlTitle: "Add tunes from an irealbook:// or irealb:// link",
    importUrl: "Import URL",
    exportUrlTitle: "Build an irealbook:// link for one or more songs",
    exportUrl: "Export URL",
    exportMp3Title:
      "Render the current chart to MP3; optional count-in metronome in the export dialog",
    exportMp3: "Export MP3",
  },

  addSymbol: {
    title: "Add symbol",
    measureAria: "Add symbol to measure {{n}}",
  },

  percentReadout: {
    percent: "{{n}}%",
    percentOfBeat: "{{n}}% of beat",
  },

  chartHead: {
    key: "Key",
    time: "Time",
    style: "Style",
    song: "Song",
    tempo: "Tempo",
    bpm: "BPM",
  },

  keyLabel: {
    major: "{{key}} major",
    minor: "{{key}} minor",
  },

  songSelect: {
    scratch: "— Custom / scratch chart —",
    scratchChartTitle: "Scratch chart",
    composerDash: "—",
    empty: "(empty — import or New song)",
    bundle: "Bundle",
    myLibrary: "My library",
  },

  status: {
    paused: "Paused.",
    playing: "Playing…",
    stopped: "Stopped.",
    countIn: "Count in…",
    finished: "Finished ({{bars}} bars).",
    renderingBacking: "Rendering backing track…",
    renderingAudio: "Rendering audio for MP3…",
    encodingMp3: "Encoding MP3…",
    couldNotBuildTimeline: "Could not build export timeline.",
    renderFailed: "Render failed: {{message}}",
    metronomeError: "Metronome: {{message}}",
    enterTitle: "Enter a song title.",
    saved: "Saved “{{title}}”.",
    created: "Created “{{title}}” from the current chart.",
    savedNew: "Saved new song “{{title}}”.",
    loadedFromLibrary: "Loaded “{{title}}” ({{composer}}) from your library.",
    imported: "Imported {{count}} song(s) into My library.",
    noTunesInUrl: "No tunes found in that URL.",
    importFailed: "Import failed: {{message}}",
    exportNeedSong: "Select at least one song to export.",
    exportDone: "Exported {{count}} song(s). Copy the URL below.",
    generateUrlFirst: "Generate a URL first.",
    urlCopied: "URL copied to clipboard.",
    copyBlocked: "Copy blocked — URL selected; press ⌘C / Ctrl+C.",
    selectOneSong: "Select at least one song to export.",
    couldNotSaveLibrary: "Could not save library: {{message}}",
    instrumentChangeFailed: "Instrument change failed",
    loadError: "Load error.",
    initChartFailed: "Could not initialize the chart. Try refreshing the page.",
    couldNotFinishLoading: "Could not finish loading.\n\n{{detail}}",
    ready: "Ready.",
    usageHelp:
      "Chord grid follows the style (e.g. Gypsy = quarter beats in 4/4; swing = 2 feel).\nEmpty measure (all beat slots blank) = rest: drums only; harmony carry resumes in the next bar with chords.\nWithin a bar, empty slots usually carry the previous chord; Jazz Ballad Swing does not re-strum on blanks. Chord or bass length above 100% sustains through beats with no new strike in any style.\nDrums use only the selected style’s files; another meter may use that style’s 4/4 loops.",
    readyWithHelp: "{{prev}}\n\n{{usage}}",
    readyFirstTime: "Ready.\n{{usage}}",
    mp3SavedLine:
      "Saved “{{filename}}” ({{bars}} bars, {{repeats}} song repeat(s)).",
  },

  init: {
    loadingDrumIndex: "Loading drum index…",
    downloadingSoundFont: "Downloading SoundFont…",
    preparingSynth: "Preparing synthesizer…",
  },

  errors: {
    parseSong: "Could not parse “{{title}}”: {{message}}",
    parseStored: "Could not parse stored “{{title}}”: {{message}}",
    loadedWithCaveat:
      "Loaded “{{title}}” ({{composer}}). Repeat marks, double bars, and rehearsal letters are read from the iReal chart when present; D.C./D.S. jumps are still approximate—verify barlines and drum meter.",
  },

  drum: {
    noLoopsForStyle:
      "No drum loops indexed for {{style}} at {{meter}}. Playback may use 4/4 clips from the same style only, or mute drums if none exist.",
  },

  measures: {
    deleteMeasureTitle: "Delete measure",
    chordSlotAria: "Measure {{measure}}, beat {{beat}} chord",
    removeSymbolChip: "{{label}} — click to remove",
    metronomeMeasureAria: "Measure {{n}}",
    defaultSongName: "Song",
    customChart: "Custom chart",
    untitled: "Untitled",
  },

  export: {
    generateUrl: "Generate",
    copyUrl: "Copy",
  },

  confirm: {
    deleteSong: "Delete “{{title}}” from your library?",
  },

  symbols: {
    repeatOneBar: "Repeat One Bar",
    repeatTwoBars: "Repeat Two Bars",
    noChord: "No Chord",
    fermata: "Fermata",
    invisibleRoot: "Invisible Root",
    leftBarSingle: "Left Single Bar Line",
    rightBarSingle: "Right Single Bar Line",
    leftBarDouble: "Left Double Bar Line",
    rightBarDouble: "Right Double Bar Line",
    leftRepeat: "Left Repeat Bar Line",
    rightRepeat: "Right Repeat Bar Line",
    ending1: "Ending 1",
    ending2: "Ending 2",
    ending3: "Ending 3",
    endingOpen: "Ending",
    rehearseA: "Rehearsal A",
    rehearseB: "Rehearsal B",
    rehearseC: "Rehearsal C",
    rehearseD: "Rehearsal D",
    rehearseIntro: "Rehearsal Intro",
    rehearseVerse: "Rehearsal Verse",
    rehearseCoda: "Rehearsal Coda",
    rehearseSegno: "Rehearsal Segno",
    dcAlFine: "D.C. al Fine",
    dsAlFine: "D.S. al Fine",
    dcAlCoda: "D.C. al Coda",
    dsAlCoda: "D.S. al Coda",
    fine: "Fine",
    addPlaceholder: "+",
  },
} as const;

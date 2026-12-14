(() => {
  'use strict';

  const tracks = [
    { id: 'bach', name: '巴赫《C 大调前奏曲》', detail: 'BWV 846 · 钢琴', artist: 'Kimiko Ishizaka', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_Bach_-_Well-Tempered_Clavier,_Book_1_-_01_Prelude_No._1_in_C_major,_BWV_846.ogg' },
    { id: 'satie', name: '萨蒂《第一号吉诺佩迪》', detail: '钢琴', artist: 'Kevin MacLeod (incompetech.com)', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Gymnopedie_No._1_(ISRC_USUAN1100787).mp3' },
    { id: 'schumann', name: '舒曼《梦幻曲》', detail: 'Op. 15 No. 7 · 钢琴', artist: 'Musopen 录音', license: '公有领域', source: 'https://commons.wikimedia.org/wiki/File:Robert_Schumann_-_scenes_from_childhood,_op._15_-_vii._dreaming.ogg' },
    {
      id: 'moonlight', name: '贝多芬《月光奏鸣曲》', detail: 'Op. 27 No. 2 · 三个乐章',
      artist: 'Paul Pitman / Musopen', license: '公有领域',
      parts: ['moonlight', 'moonlight2', 'moonlight3'],
      source: "https://commons.wikimedia.org/wiki/File:Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_'moonlight',_op._27_no._2_-_i._adagio_sostenuto.ogg",
      moreSources: ['https://commons.wikimedia.org/wiki/File:Moonlight_Sonata_Allegretto.ogg', 'https://commons.wikimedia.org/wiki/File:Moonlight_Sonata_Presto.ogg']
    },
    { id: 'debussy', name: '德彪西《月光》', detail: '《贝加莫组曲》第三曲 · 钢琴', artist: 'Wikimedia Commons 钢琴独奏录音', license: '公有领域', source: 'https://commons.wikimedia.org/wiki/File:Clair_de_Lune_by_Claude_Debussy_(1905,_piano_solo).opus' },
    { id: 'twinkle', name: '莫扎特《小星星变奏曲》', detail: 'K. 265 · 主题与十二段变奏', artist: 'Simone Renzi', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Mozart_-_12_Variations_K._265_-_Simone_Renzi.mp3' },
    { id: 'mozartAdagio', name: '莫扎特《第三小提琴协奏曲》第二乐章', detail: 'K. 216 · 柔板', artist: 'Leonid Kogan / Kirill Kondrashin / 苏联国家交响乐团 · Liber Liber', license: 'CC BY-NC-SA 4.0', source: 'https://liberliber.it/autori/autori-m/wolfgang-amadeus-mozart/concerto-per-violino-e-orchestra-n-3-in-sol-maggiore-k-216/' },
    { id: 'danube', name: '约翰·施特劳斯《蓝色多瑙河》', detail: 'Op. 314 · 管乐团', artist: 'United States Marine Band', license: '公有领域', source: 'https://commons.wikimedia.org/wiki/File:%22An_der_sch%C3%B6nen,_blauen_Donau%22,_performed_by_the_US_Marine_Band.mp3' },
    { id: 'ode', name: '贝多芬《欢乐颂》', detail: '完整管乐改编版', artist: 'United States Air Force Band of the Rockies', license: '公有领域', source: 'https://commons.wikimedia.org/wiki/File:Ode_to_Joy_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3' }
  ];
  const tracksById = Object.fromEntries(tracks.map(track => [track.id, track]));
  const stages = [
    { name: '初见', points: 0 },
    { name: '愿意听琴', points: 3 },
    { name: '琴声朋友', points: 9 },
    { name: '老搭档', points: 20 }
  ];
  const previewKey = 'dew-cow:preview:v1';
  const cowKey = 'dew-cow:progress:v1';

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function percent(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.round(Math.max(0, Math.min(100, value))) : fallback;
  }

  function normalizeSettings(settings = {}) {
    const playlist = Array.isArray(settings.playlist)
      ? [...new Set(settings.playlist.filter(id => Object.hasOwn(tracksById, id)))] : [];
    return {
      master: percent(settings.master, 42),
      music: percent(settings.music, 76),
      piano: percent(settings.piano, 36),
      rain: percent(settings.rain, 0),
      wind: percent(settings.wind, 0),
      continuous: settings.continuous === true,
      playlist: playlist.length ? playlist : tracks.map(track => track.id)
    };
  }

  let progress = {};
  function readCow() {
    const stored = read(cowKey) || progress;
    return {
      seconds: Math.max(0, Number(stored.seconds) || 0),
      songs: Math.max(0, Math.floor(Number(stored.songs) || 0)),
      fed: Math.max(0, Math.floor(Number(stored.fed) || 0)),
      nextSong: Object.hasOwn(tracksById, stored.nextSong) ? stored.nextSong : ''
    };
  }

  function updateCow(change) {
    progress = change(readCow());
    write(cowKey, progress);
    return progress;
  }

  function growth(cow) {
    const points = Math.floor(cow.seconds / 60) + cow.fed;
    const level = stages.findLastIndex(stage => points >= stage.points);
    return { ...stages[level], level, points, next: stages[level + 1] };
  }

  window.CowLibrary = {
    tracks, tracksById, previewKey, cowKey, normalizeSettings, readCow, updateCow, growth,
    defaults: normalizeSettings(window.COW_SITE_SETTINGS || {}),
    preview: () => read(previewKey),
    savePreview: value => write(previewKey, value)
  };
})();

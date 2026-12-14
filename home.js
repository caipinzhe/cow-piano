(() => {
  'use strict';

  const library = window.CowLibrary;
  const preview = new URLSearchParams(location.search).has('preview');
  const savedPreview = library.preview();
  const settings = savedPreview ? library.normalizeSettings(savedPreview) : library.defaults;
  const music = document.getElementById('music');
  const play = document.getElementById('play');
  const label = document.getElementById('play-label');
  const cow = document.getElementById('cow');
  const announcement = document.getElementById('announcement');
  const player = window.CowPlayer.create(music, settings);
  const pastTrack = settings.playlist.indexOf(library.readCow().nextSong);
  let index = !preview && pastTrack >= 0 ? pastTrack : 0;
  let requested = false;
  let generation = 0;
  let listened = 0;
  let previousTime = 0;
  let previousUpdate = performance.now();
  let nextAtEnd = false;
  let holdTimer;
  let startPoint;

  function touchCow() {
    player.playNote();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cow.animate(
        [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px) rotate(1deg)' }, { transform: 'translateY(0)' }],
        { duration: 550, easing: 'ease-out' }
      );
    }
  }

  function clearHold() {
    clearTimeout(holdTimer);
    startPoint = null;
  }

  cow.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    startPoint = { x: event.clientX, y: event.clientY };
    cow.setPointerCapture(event.pointerId);
    holdTimer = setTimeout(() => {
      clearHold();
      location.assign('admin.html');
    }, 850);
  });
  cow.addEventListener('pointermove', event => {
    if (startPoint && Math.hypot(event.clientX - startPoint.x, event.clientY - startPoint.y) > 14) clearHold();
  });
  cow.addEventListener('pointercancel', clearHold);
  cow.addEventListener('contextmenu', event => event.preventDefault());
  cow.addEventListener('pointerup', event => {
    if (event.isPrimary && startPoint) {
      clearHold();
      touchCow();
    }
  });
  cow.addEventListener('keydown', event => {
    if (event.repeat) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      touchCow();
    }
    if (event.key.toLowerCase() === 'm') location.assign('admin.html');
  });

  function render(state) {
    const isActive = state === 'playing' || state === 'waiting';
    play.dataset.active = isActive;
    cow.dataset.playing = state === 'playing';
    cow.dataset.level = library.growth(library.readCow()).level;
    label.textContent = ({
      playing: '暂停', waiting: '暂停', paused: '继续听',
      ready: '给牛弹琴', error: '再试一次'
    })[state];
    play.setAttribute('aria-label', state === 'waiting' ? '取消加载' : label.textContent);
  }

  function trackTime(force = false) {
    const now = performance.now();
    const position = music.currentTime;
    const elapsed = position - previousTime;
    const clockElapsed = (now - previousUpdate) / 1000;
    previousTime = position;
    previousUpdate = now;
    if (elapsed > 0 && elapsed <= clockElapsed + 1 && !music.seeking) listened += elapsed;
    if (listened > 0 && (force || listened >= 5)) {
      const seconds = listened;
      listened = 0;
      if (!preview) library.updateCow(progress => ({ ...progress, seconds: progress.seconds + seconds }));
      cow.dataset.level = library.growth(library.readCow()).level;
    }
  }

  function selectTrack() {
    player.select(settings.playlist[index]);
    previousTime = 0;
    previousUpdate = performance.now();
  }

  function playError() {
    requested = false;
    player.pause();
    render('error');
    announcement.textContent = '曲目未能播放，请再试一次。';
  }

  function start() {
    const run = ++generation;
    if (nextAtEnd) {
      nextAtEnd = false;
      selectTrack();
      music.currentTime = 0;
    }
    if (music.error) music.load();
    requested = true;
    render('waiting');
    player.play().catch(() => {
      if (generation === run) playError();
    });
  }

  function pause() {
    generation++;
    requested = false;
    trackTime(true);
    player.pause();
    render(music.currentTime > 0 && !nextAtEnd ? 'paused' : 'ready');
  }

  play.addEventListener('click', () => {
    if (requested) pause();
    else start();
  });
  music.addEventListener('timeupdate', () => trackTime());
  music.addEventListener('waiting', () => { if (requested) render('waiting'); });
  music.addEventListener('playing', () => {
    if (!requested) { player.pause(); return; }
    render('playing');
    announcement.textContent = `正在播放 ${library.tracksById[player.currentId].name}`;
  });
  music.addEventListener('pause', () => {
    if (!music.ended && requested && music.paused) pause();
  });
  music.addEventListener('error', () => { if (requested) playError(); });
  music.addEventListener('ended', () => {
    trackTime(true);
    if (player.nextPart()) {
      previousTime = 0;
      previousUpdate = performance.now();
      start();
      return;
    }
    requested = false;
    index = (index + 1) % settings.playlist.length;
    nextAtEnd = true;
    if (!preview) {
      library.updateCow(progress => ({
        ...progress, songs: progress.songs + 1, nextSong: settings.playlist[index]
      }));
    }
    if (settings.continuous) start();
    else {
      render('ready');
      announcement.textContent = '这一首已经听完。';
    }
  });
  window.addEventListener('pagehide', pause);
  window.addEventListener('storage', event => {
    if (event.key === library.cowKey) cow.dataset.level = library.growth(library.readCow()).level;
  });

  selectTrack();
  render('ready');
})();

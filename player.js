(() => {
  'use strict';

  const { tracksById } = window.CowLibrary;
  // Measured whole-recording RMS (dBFS). Use per-movement trims to soften jumps.
  const recordingLevel = {
    bach: -34, satie: -23, schumann: -33, moonlight: -35, moonlight2: -30,
    moonlight3: -24, debussy: -21, twinkle: -23, mozartAdagio: -21, danube: -22, ode: -21
  };
  const notePatterns = {
    bach: [0, 4, 7, 12, 7, 4], satie: [2, 6, 9, 6, 4, 2],
    schumann: [0, 5, 9, 12, 9, 5], moonlight: [-4, 1, 4, 8, 4, 1],
    debussy: [1, 5, 8, 5, 3, 1], twinkle: [0, 0, 7, 7, 9, 9, 7],
    mozartAdagio: [2, 6, 9, 6, 4, 2], danube: [2, 6, 9, 9, 6, 2],
    ode: [4, 4, 5, 7, 7, 5, 4, 2]
  };

  // Looped, filtered noise keeps the ambience local and avoids streaming a second recording.
  function makeAmbience(context, master, type) {
    const buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let low = 0;
    for (let index = 0; index < samples.length; index++) {
      const noise = Math.random() * 2 - 1;
      low = low * .985 + noise * .015;
      samples[index] = type === 'rain' ? noise * .52 + low * 2 : low * 3;
    }
    for (let index = 0; index < 192; index++) {
      const blend = index / 192;
      samples[samples.length - 192 + index] =
        samples[samples.length - 192 + index] * (1 - blend) + samples[0] * blend;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = type === 'rain' ? 1250 : 360;
    filter.Q.value = .12;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return gain;
  }

  function create(audio, initialSettings) {
    let settings = initialSettings;
    let active = false;
    let graph;
    let currentId;
    let part = 0;
    let trim = 1;
    let sample;
    let noteIndex = 0;
    let noteSource;
    let suspendTimer;

    function initializeMix() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (graph || !AudioContext) return;
      const context = new AudioContext();
      const master = context.createGain();
      const music = context.createGain();
      const rain = makeAmbience(context, master, 'rain');
      const wind = makeAmbience(context, master, 'wind');
      master.gain.value = 0;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 2;
      limiter.ratio.value = 12;
      master.connect(limiter).connect(context.destination);
      context.createMediaElementSource(audio).connect(music).connect(master);
      graph = { context, master, music, rain, wind, limiter };
    }

    function wake() {
      clearTimeout(suspendTimer);
      try { initializeMix(); } catch { return; }
      const context = graph?.context;
      if (context && context.state !== 'running') context.resume().catch(() => {});
    }

    function rest() {
      clearTimeout(suspendTimer);
      if (!graph || !audio.paused) return;
      suspendTimer = setTimeout(() => {
        if (audio.paused) graph.context.suspend().catch(() => {});
      }, 1800);
    }

    async function playNote() {
      if (!settings.piano || !settings.master) return;
      wake();
      if (!graph) return;
      const { context, limiter } = graph;
      try {
        sample ??= fetch('assets/piano.mp3').then(response => response.arrayBuffer())
          .then(data => context.decodeAudioData(data));
        const buffer = await sample;
        const pattern = notePatterns[currentId];
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 2 ** (pattern[noteIndex++ % pattern.length] / 12);
        const envelope = context.createGain();
        const now = context.currentTime;
        envelope.gain.value = settings.piano * settings.master / 10000;
        envelope.gain.setTargetAtTime(0, now + .42, .15);
        if (noteSource) noteSource.gain.setTargetAtTime(0, now, .04);
        noteSource = envelope;
        source.connect(envelope).connect(limiter);
        source.start();
        source.stop(now + 1.45);
        source.onended = () => envelope.disconnect();
      } catch {
        sample = null;
      } finally {
        rest();
      }
    }

    function applyMix() {
      const masterLevel = settings.master / 100;
      const musicLevel = settings.music / 100 * trim;
      if (!graph) {
        audio.volume = Math.min(1, masterLevel * musicLevel);
        audio.muted = !masterLevel || !musicLevel;
        return;
      }
      audio.muted = false;
      audio.volume = 1;
      const now = graph.context.currentTime;
      graph.master.gain.setTargetAtTime(active ? masterLevel : 0, now, .09);
      graph.music.gain.setTargetAtTime(musicLevel, now, .06);
      graph.rain.gain.setTargetAtTime(settings.rain / 100 * .23, now, .1);
      graph.wind.gain.setTargetAtTime(settings.wind / 100 * .31, now, .1);
    }

    function select(id, position = 0) {
      if (id === currentId && part === position) return;
      pause();
      currentId = id;
      part = position;
      const track = tracksById[id];
      const recording = track.parts?.[part] || track.id;
      trim = 10 ** ((-28 - recordingLevel[recording]) / 20);
      noteIndex = 0;
      audio.src = `assets/${recording}.mp3`;
    }

    function nextPart() {
      if (!tracksById[currentId].parts?.[part + 1]) return false;
      select(currentId, part + 1);
      return true;
    }

    function play() {
      wake();
      applyMix();
      return audio.play();
    }

    function pause() {
      audio.pause();
      active = false;
      applyMix();
      rest();
    }

    audio.addEventListener('playing', () => {
      active = true;
      applyMix();
    });
    for (const event of ['pause', 'waiting', 'ended', 'error']) {
      audio.addEventListener(event, () => {
        active = false;
        applyMix();
        rest();
      });
    }

    return {
      select, play, pause, nextPart, playNote,
      configure(value) { settings = value; applyMix(); },
      get currentId() { return currentId; }
    };
  }

  window.CowPlayer = { create };
})();

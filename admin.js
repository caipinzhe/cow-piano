(() => {
  'use strict';

  const library = window.CowLibrary;
  const byId = id => document.getElementById(id);
  const form = byId('settings');
  const sample = byId('sample');
  const trackList = byId('track-list');
  const listen = byId('listen');
  const settingStatus = byId('setting-status');
  const copyStatus = byId('publish-status');
  const deskCow = byId('desk-cow');
  const feed = byId('feed');
  const ranges = [...form.querySelectorAll('input[type="range"]')];
  const player = window.CowPlayer.create(sample, library.defaults);
  let order = [];

  const licenseUrls = {
    'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/',
    'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC BY-NC-SA 4.0': 'https://creativecommons.org/licenses/by-nc-sa/4.0/'
  };

  function makeLink(href, label) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
  }

  function renderCredits() {
    for (const track of library.tracks) {
      const item = document.createElement('li');
      item.append(makeLink(track.source, track.name), ` · ${track.artist} · `);
      item.append(licenseUrls[track.license]
        ? makeLink(licenseUrls[track.license], track.license) : track.license);
      track.moreSources?.forEach((source, index) => {
        item.append(' · ', makeLink(source, `第 ${index + 2} 乐章`));
      });
      byId('credits').append(item);
    }
  }

  function readForm() {
    const values = Object.fromEntries(ranges.map(input => [input.name, input.valueAsNumber]));
    return {
      ...values,
      continuous: form.elements.continuous.checked,
      playlist: order.filter(item => item.enabled).map(item => item.id)
    };
  }

  function showMix() {
    for (const input of ranges) input.previousElementSibling.value = `${input.value}%`;
    const settings = readForm();
    if (!settings.playlist.length) player.pause();
    listen.disabled = !settings.playlist.length;
    player.configure(settings);
  }

  function moveTrack(index, offset) {
    const target = index + offset;
    const item = order[index];
    [order[index], order[target]] = [order[target], order[index]];
    renderTracks();
    const row = trackList.children[target];
    const button = row.querySelector(`[data-offset="${offset}"]:not(:disabled)`);
    (button || row.querySelector('input')).focus();
    settingStatus.textContent = `${library.tracksById[item.id].name}已移到第 ${target + 1} 位。`;
  }

  function renderTracks() {
    trackList.replaceChildren();
    order.forEach((item, index) => {
      const track = library.tracksById[item.id];
      const row = document.createElement('div');
      row.className = 'track-row';
      const label = document.createElement('label');
      label.className = 'checkbox-row';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = item.enabled;
      checkbox.addEventListener('change', () => {
        item.enabled = checkbox.checked;
        showMix();
      });
      const text = document.createElement('span');
      const detail = document.createElement('small');
      detail.textContent = track.detail;
      text.append(track.name, detail);
      label.append(checkbox, text);
      row.append(label);
      for (const offset of [-1, 1]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'order-button';
        button.dataset.offset = offset;
        button.textContent = offset < 0 ? '↑' : '↓';
        button.disabled = index + offset < 0 || index + offset >= order.length;
        button.setAttribute('aria-label', `${offset < 0 ? '上移' : '下移'}${track.name}`);
        button.addEventListener('click', () => moveTrack(index, offset));
        row.append(button);
      }
      trackList.append(row);
    });
    showMix();
  }

  function load(settings) {
    for (const input of ranges) input.value = settings[input.name];
    form.elements.continuous.checked = settings.continuous;
    order = [
      ...settings.playlist.map(id => ({ id, enabled: true })),
      ...library.tracks.filter(track => !settings.playlist.includes(track.id))
        .map(({ id }) => ({ id, enabled: false }))
    ];
    renderTracks();
  }

  function validate(settings, status) {
    if (settings.playlist.length) return true;
    status.textContent = '请至少选一首曲目。';
    trackList.querySelector('input')?.focus();
    return false;
  }

  function renderCow() {
    const progress = library.readCow();
    const growth = library.growth(progress);
    const minutes = Math.floor(progress.seconds / 60);
    const treats = Math.max(0, progress.songs - progress.fed);
    byId('stage').textContent = growth.name;
    byId('time').textContent = `${minutes} 分 ${Math.floor(progress.seconds % 60)} 秒`;
    byId('songs').textContent = `${progress.songs} 首`;
    byId('treats').textContent = `${treats} 把`;
    byId('growth-label').textContent = growth.next
      ? `亲密度 ${growth.points} / ${growth.next.points}` : `亲密度 ${growth.points}`;
    byId('growth').max = growth.next?.points || Math.max(growth.points, 1);
    byId('growth').value = growth.points;
    deskCow.dataset.level = growth.level;
    feed.disabled = !treats;
  }

  ranges.forEach(input => input.addEventListener('input', showMix));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const settings = readForm();
    if (!validate(settings, settingStatus)) return;
    if (library.savePreview(settings)) {
      library.updateCow(progress => ({ ...progress, nextSong: '' }));
      settingStatus.textContent = '已保存。回到首页即可使用新设置。';
    } else settingStatus.textContent = '浏览器无法保存设置，请复制发布配置。';
  });
  byId('restore').addEventListener('click', () => {
    player.pause();
    load(library.defaults);
    library.savePreview(null);
    settingStatus.textContent = '已载入当前站点的默认设置。';
  });

  listen.addEventListener('click', () => {
    if (!sample.paused) { player.pause(); return; }
    const settings = readForm();
    if (!validate(settings, settingStatus)) return;
    player.configure(settings);
    player.select(settings.playlist[0], 0);
    if (sample.error) sample.load();
    listen.textContent = '暂停试听';
    if (sample.ended) sample.currentTime = 0;
    player.play().catch(error => {
      listen.textContent = '试听第一首';
      if (error.name !== 'AbortError') settingStatus.textContent = '录音未能播放，请重试。';
    });
  });
  for (const event of ['pause', 'error']) {
    sample.addEventListener(event, () => { if (sample.paused) listen.textContent = '试听第一首'; });
  }
  sample.addEventListener('ended', () => {
    if (player.nextPart()) {
      listen.textContent = '暂停试听';
      player.play().catch(() => { listen.textContent = '试听第一首'; });
    } else listen.textContent = '试听第一首';
  });
  byId('copy-config').addEventListener('click', async () => {
    const settings = readForm();
    if (!validate(settings, copyStatus)) return;
    const output = byId('config');
    output.value = `window.COW_SITE_SETTINGS = ${JSON.stringify(settings, null, 2)};\n`;
    try {
      await navigator.clipboard.writeText(output.value);
      copyStatus.textContent = '配置已复制。';
    } catch {
      output.hidden = false;
      output.select();
      copyStatus.textContent = '请手动复制选中的配置。';
    }
  });
  feed.addEventListener('click', () => {
    library.updateCow(progress => ({
      ...progress, fed: Math.min(progress.songs, progress.fed + 1)
    }));
    renderCow();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      deskCow.querySelector('img').animate(
        [{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(0)' }],
        { duration: 900, easing: 'ease-in-out' }
      );
    }
  });
  window.addEventListener('storage', event => { if (event.key === library.cowKey) renderCow(); });
  window.addEventListener('pageshow', renderCow);
  window.addEventListener('pagehide', player.pause);

  load(library.normalizeSettings(library.preview() || library.defaults));
  renderCredits();
  renderCow();
})();

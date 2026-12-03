(() => {
  const route = Portal.parse(location.href);
  if (!route) return;
  const $ = (s) => document.querySelector(s);
  const list = (s) => [...document.querySelectorAll(s)];
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const send = (m) => chrome.runtime.sendMessage(m);
  const account = (async () => {
    const user = clean($('.header-user-button')?.textContent);
    if (!user) return null;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user));
    return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
  })();

  function completionIds(root, selector = 'a[href]') {
    const ids = new Set();
    for (const link of root.querySelectorAll(selector)) {
      if (link.origin !== Portal.origin) continue;
      const certificate = /^\/bilgilerim\/certegt\/([\da-f-]{36})\/?$/i.exec(link.pathname);
      if (certificate) ids.add(certificate[1].toLowerCase());
    }
    return ids;
  }
  const replayLabel = (text) => clean(text).toLocaleLowerCase('tr').includes('eğitime tekrar katıl');
  async function catalog() {
    const courses = [];
    const completed = completionIds(document, route.program ? '.ProgEgitimListe a[href]' : 'a[href]');
    const nextPages = new Set();
    for (const a of list('a[href]')) {
      if (a.getAttribute('href').startsWith('#')) continue;
      const r = Portal.parse(a.href);
      if (r?.type === 'catalog' && r.page === route.page + 1) nextPages.add(r.url);
      const card = route.program ? a.closest('.ProgEgitimListe') : a.closest('.EgitimListe,li,article');
      if (route.program && !card) continue;
      if (!r?.id || r.topic) continue;
      if (!a.getClientRects().length) continue;
      const cardText = clean(card?.textContent || a.textContent).toLocaleLowerCase('tr');
      if (
        replayLabel(cardText) ||
        /tamamlanma tarihi\s*:?\s*\d{1,2}[.\/-]\d{1,2}[.\/-]\d{4}/.test(cardText)
      )
        completed.add(r.id);
      const existing = courses.find((c) => c.id === r.id);
      if (existing) {
        if (Portal.parse(existing.url).type === 'detay' && r.type !== 'detay') existing.url = a.href;
        continue;
      }
      const field = card?.querySelector('.EgitimListeText,[data-course-title],h3');
      const title = clean(field?.title || field?.textContent || a.title || a.textContent);
      courses.push({ id: r.id, url: a.href, title: title || 'Eğitim ' + (courses.length + 1) });
    }
    return { courses, completed: [...completed], nextPages: [...nextPages], url: route.url, account: await account };
  }

  let token,
    timer,
    busy = false,
    pending,
    excluded = [],
    selectionVersion = 0,
    lastSignature,
    lastReply;
  let currentVideo,
    playback,
    pauseInputAt = -Infinity,
    endedKey,
    endedAt = 0;
  let lockedSince = 0;
  const age = () => Date.now() - boot;
  const boot = Date.now();
  function topics() {
    const links = list('a.konu-item');
    if (!links.length) return [];
    return links.map((a, i) => {
      const number =
        clean(a.querySelector('.konu-number')?.textContent).match(/\d+/)?.[0] || String(i + 1);
      const href = a.getAttribute('href')?.trim();
      const target = href && href !== '#' && Portal.parse(a.href);
      return {
        key: 'konu-' + number,
        title: clean(a.querySelector(':scope > div:first-child > div')?.textContent) || 'Konu ' + number,
        url: target?.id === route.id && target.topic ? a.href : null,
        active: !!a.closest('td.active') || !!(target?.topic && target.topic === route.topic),
        portalDone: !!a.querySelector(
          '.konu-item-checkbox .fa-check,.konu-item-checkbox .fa-check-circle,input:checked',
        ),
      };
    });
  }

  function onEnd(event) {
    if (!token || !event.isTrusted || event.target !== currentVideo || !currentVideo?.ended) return;
    const rows = topics();
    endedKey = rows.find((l) => l.active)?.key || (!rows.length ? 'video' : null);
    endedAt = Date.now();
    void tick();
  }
  function rememberPauseInput(event) {
    if (!token || !currentVideo || currentVideo.paused || !event.isTrusted) return;
    if (event.type === 'keydown' && ![' ', 'k', 'K', 'Enter', 'MediaPlayPause'].includes(event.key))
      return;
    const control = event.target.closest?.('video,.vjs-play-control,.vjs-tech');
    if (
      control === currentVideo ||
      (control && currentVideo.closest('.video-js')?.contains(control)) ||
      (event.type === 'keydown' && event.target === document.body)
    )
      pauseInputAt = performance.now();
  }
  document.addEventListener('pointerdown', rememberPauseInput, true);
  document.addEventListener('keydown', rememberPauseInput, true);
  function onPause() {
    if (playback && performance.now() - pauseInputAt < 1500) playback.userPaused = true;
  }
  function onPlaying() {
    pauseInputAt = -Infinity;
    if (playback) {
      playback.userPaused = false;
      playback.blocked = false;
    }
  }
  function attach(video) {
    if (video === currentVideo) return;
    currentVideo?.removeEventListener('pause', onPause);
    currentVideo?.removeEventListener('playing', onPlaying);
    currentVideo = video;
    playback = null;
    pauseInputAt = -Infinity;
    video?.addEventListener('pause', onPause);
    video?.addEventListener('playing', onPlaying);
  }
  document.addEventListener('ended', onEnd, true);
  function videoStatus(video, active) {
    if (video.error) return 'Video yüklenemedi. Oynatıcıyı kontrol edin.';
    if (video.ended) return 'Video bitti. Ders sırası güncelleniyor…';
    const source = video.currentSrc || video.src || video.querySelector('source[src]')?.src;
    if (!source && !video.srcObject) return 'Video kaynağı yükleniyor…';
    const key = active + ':' + (source || '');
    if (playback?.key !== key) playback = new PlaybackWatch(key);
    playback.observe(video.currentTime);
    if (playback.userPaused && video.paused) return 'Video duraklatıldı. Sürdürmek için Oynat’a basın.';
    const buffering = video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    const needsPlay =
      video.paused &&
      (!buffering || playback.attempts === 0 || video.networkState !== HTMLMediaElement.NETWORK_LOADING);
    if (
      !video.seeking &&
      pending?.includes(active) &&
      endedKey !== active &&
      (needsPlay || (!buffering && playback.stalled))
    )
      playback.startMedia(video);
    if (playback.blocked) return 'Chrome otomatik oynatmayı engelledi. Videodaki Oynat düğmesine basın.';
    if (video.seeking || buffering) return 'Video verisi bekleniyor…';
    if ((video.paused || playback.stalled) && playback.attempts >= 3)
      return 'Video ilerlemiyor. Oynatıcıdaki Oynat düğmesine basın.';
    return playback.isPlaying(video) ? 'Video oynatılıyor.' : 'Video başlatılıyor…';
  }
  function videoPage() {
    const video = $('#CbikoPl_html5_api, #CbikoPl video') || $('video:not(#remoteVideo)');
    attach(video);
    let rows = topics();
    if (!rows.length && video && age() > 3000)
      rows = [{ key: 'video', title: clean($('h2')?.textContent) || 'Eğitim videosu', active: true }];
    const active = rows.find((r) => r.active)?.key;
    if (excluded.includes(active)) {
      video?.pause();
      playback = null;
      PlayerPrompts.reset();
      const next = rows.find((r) => r.key === pending?.[0]);
      if (next?.url) {
        location.assign(next.url);
        return;
      }
      return { lessons: rows, active, mediaPlaying: false, allowExit: true,
        note: 'Video sıradan çıkarıldı. Sıradaki seçili konu henüz açılamıyor. Çıkarılanlar bölümünden videoyu geri ekleyebilirsiniz.' };
    }
    const prompt = PlayerPrompts.handle(token);
    if (prompt || PlayerPrompts.hasChoices()) {
      playback = null;
      return {
        lessons: rows,
        active,
        ended: endedKey,
        mediaPlaying: false,
        note: prompt || 'Oynatıcı bir yanıt bekliyor.',
        allowExit: false,
      };
    }
    let note = 'Video oynatıcısı yükleniyor…';
    const target = pending?.[0];
    if (active && target && target !== active) {
      const next = rows.find((r) => r.key === target);
      if (next?.url && (!endedAt || Date.now() - endedAt > 1400)) {
        location.assign(next.url);
        return;
      }
      note = 'Portalın sıradaki konuyu açması bekleniyor.';
      if (!next?.url && endedKey && !lockedSince) lockedSince = Date.now();
      if (lockedSince && Date.now() - lockedSince > 5500) {
        // Re-read server-rendered links once after the normal player saves completion.
        location.reload();
        return;
      }
      if (!next?.url && !endedKey && age() > 9000)
        note = 'Sıradaki konu portalda kilitli. Mevcut videoyu oynatıcıdan tekrar başlatabilirsiniz.';
    } else if (video && active) note = videoStatus(video, active);
    return {
      lessons: rows,
      active,
      ended: endedKey,
      mediaPlaying: playback?.isPlaying(video) ?? false,
      note,
      allowExit: !endedAt || Date.now() - endedAt > 1400,
    };
  }

  let story,
    storySeen = 0;
  function frame() {
    return $('#ScoFrame') || $('iframe[src*="/SCORM/" i]');
  }
  function toStory(command) {
    const f = frame();
    if (!f) return;
    const origin = new URL(f.src, location.href).origin;
    if (
      origin !== Portal.origin &&
      !/^https:\/\/[a-z0-9.-]+\.uzaktanegitimkapisi\.gov\.tr$/.test(origin)
    )
      return;
    f.contentWindow?.postMessage({ channel: 'ders-sirasi-v1', command, token, pending, excluded }, origin);
  }
  window.addEventListener('message', (event) => {
    if (
      !token ||
      !frame() ||
      event.source !== frame().contentWindow ||
      event.origin !== new URL(frame().src, location.href).origin
    )
      return;
    if (event.data?.channel !== 'ders-sirasi-story' || event.data.token !== token) return;
    story = event.data.report;
    storySeen = Date.now();
  });
  function scormPage() {
    toStory('tick');
    if (story && Date.now() - storySeen < 4500) return story;
    if (!frame()) {
      const link = list('a[href]').find((a) => {
        const r = Portal.parse(a.href);
        return (
          r?.type === 'scormv2' &&
          r.id === route.id &&
          route.type === 'scorm' &&
          a.getClientRects().length
        );
      });
      if (link) {
        location.assign(link.href);
        return;
      }
    }
    return {
      note:
        age() > 10000
          ? 'SCORM oynatıcısı bekleniyor. Sayfadaki başlatma veya devam düğmesini kontrol edin.'
          : 'SCORM oynatıcısı yükleniyor…',
    };
  }

  async function tick() {
    if (busy || !token) return;
    const runToken = token;
    const version = selectionVersion;
    busy = true;
    try {
      const state =
        route.type === 'detay' ? detailPage() : route.type === 'video' ? videoPage() : scormPage();
      if (!state) return;
      const lessons = state.lessons?.map(({ key, title, portalDone, visited }) => ({
        key,
        title,
        portalDone,
        visited,
      }));
      const signature = JSON.stringify(lessons);
      const report = { type: 'report', token, account: await account, ...state, lessons };
      if (signature === lastSignature) delete report.lessons;
      // Recheck the lease even when playback and the inventory have not changed.
      const status = JSON.stringify([
        signature,
        state.ended,
        state.note,
        state.active,
        state.mediaPlaying,
        state.allowExit,
        state.unavailable,
      ]);
      if (lastReply?.status === status && Date.now() - lastReply.time < 5000) return;
      const reply = await send(report);
      if (runToken !== token || version !== selectionVersion) return;
      if (!reply?.token) {
        stop(false);
        return;
      }
      lastSignature = signature;
      lastReply = { status, time: Date.now() };
      pending = reply.pending;
      excluded = reply.excluded || [];
    } catch {
      if (runToken === token) stop(false);
    } finally {
      busy = false;
    }
  }

  function stop(pause) {
    PlayerPrompts.reset();
    if (pause) {
      currentVideo?.pause();
      if (token) toStory('stop');
    }
    clearInterval(timer);
    token = null;
    attach(null);
  }
  let includeDetails = false;
  function detailPage() {
    if (
      completionIds(document).has(route.id) ||
      list('a[href]').some((a) => Portal.parse(a.href)?.id === route.id && replayLabel(a.textContent))
    )
      return { courseDone: true, note: 'Tamamlanmış eğitim atlanıyor.' };
    if (!includeDetails) return { note: 'Devam etmek için eğitim sayfasından oynatıcıyı açın.' };
    for (const a of list('a[href]')) {
      const target = Portal.parse(a.href);
      if (target?.id !== route.id || target.type === 'detay' || !a.getClientRects().length) continue;
      if (
        !/^(eğitime katıl|eğitime başla|eğitime devam et|eğitimi izle|eğitimi başlat)$/.test(
          clean(a.textContent).toLocaleLowerCase('tr'),
        )
      )
        continue;
      location.assign(a.href);
      return;
    }
    return {
      note: 'Oynatma bağlantısı aranıyor…',
      unavailable: document.readyState === 'complete' && age() > 6000,
    };
  }
  function start(settings) {
    clearInterval(timer);
    token = settings.token;
    includeDetails = !!settings.includeDetails;
    pending = settings.pending;
    excluded = settings.excluded || [];
    lastReply = lastSignature = story = null;
    playback = null;
    timer = setInterval(tick, 650);
    void tick();
  }
  chrome.runtime.onMessage.addListener((m, _sender, reply) => {
    if (m.type === 'account') {
      account.then(reply);
      return true;
    }
    if (m.type === 'resume') {
      start(m);
      reply({});
      return;
    }
    if (m.type === 'selection' && m.token === token) {
      selectionVersion++;
      pending = m.pending;
      excluded = m.excluded;
      lastReply = story = null;
      reply({});
      void tick();
      return;
    }
    if (m.type === 'catalog' && route.type === 'catalog') {
      catalog().then(reply);
      return true;
    }
    if (m.type === 'stop') {
      stop(true);
      reply({});
    }
  });
  async function init() {
    const reply = await send({
      type: 'hello',
      account: await account,
      catalog: route.type === 'catalog' ? await catalog() : null,
    });
    if (!reply?.token) return;
    start(reply);
  }
  init().catch(() => {});
})();

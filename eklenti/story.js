(() => {
  if (window === window.top || !/\/scorm\//i.test(location.pathname)) return;
  const parentOrigin = 'https://uzaktanegitimkapisi.gov.tr';
  const $ = (s) => document.querySelector(s);
  const visible = (el) =>
    el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    el.getBoundingClientRect().width > 0;
  const enabled = (el) =>
    visible(el) && !el.matches(':disabled,[aria-disabled="true"],.disabled,.cs-disabled');
  const nodes = () => [...document.querySelectorAll('[data-slide-title]:not(.is-scene)')];
  const key = (n) => n?.getAttribute('data-ref') || n?.getAttribute('data-slide-title');
  const activeNode = (items) =>
    items.find(
      (n) =>
        n.matches('.cs-selected,[aria-current="true"]') ||
        n.parentElement.matches('[aria-selected="true"]'),
    );
  function displayedSlide() {
    const slides = [...document.querySelectorAll('#slide-window .slide[class*="cs-"]')].filter(visible);
    return slides.length === 1 ? slides[0] : null;
  }
  function displayedNode(items, slide) {
    if (slide && items.some((n) => key(n)?.startsWith('_player.')))
      return items.find((n) => slide.classList.contains('cs-' + key(n)?.split('.').pop()));
    return activeNode(items);
  }
  const progress = () =>
    $(
      'input[data-ref="progressBar"],input[aria-label="slayt ilerlemesi" i],input[aria-label="slide progress" i]',
    );
  const submitVisible = () =>
    enabled($('#submit')) ||
    !![...document.querySelectorAll('[role="dialog"],[role="radiogroup"]')].find(visible) ||
    PlayerPrompts.hasChoices() ||
    !!PlayerPrompts.feedbackButton();
  let token,
    pending,
    excluded = [],
    lastContact,
    timer,
    playback,
    active,
    endTime = 0,
    lastClick = 0;
  let previousSample,
    endCandidate,
    lastManualInput = 0;
  const playLabel = (control) =>
    control?.getAttribute('aria-label')?.trim().toLocaleLowerCase('tr') || '';
  const offersPlay = (control) => /^(oynat|play|sürdür|resume)(?:$|\s|\()/.test(playLabel(control));
  const offersPause = (control) => /^(duraklat|pause)(?:$|\s|\()/.test(playLabel(control));
  for (const name of ['pointerdown', 'keydown']) {
    document.addEventListener(
      name,
      (event) => {
        if (!event.isTrusted) return;
        lastManualInput = Date.now();
        const shortcut =
          event.type === 'keydown' && event.ctrlKey && event.altKey && event.code === 'KeyP';
        if (
          event.type === 'keydown' &&
          !shortcut &&
          ![' ', 'Enter', 'MediaPlayPause'].includes(event.key)
        )
          return;
        const toggle = shortcut ? $('#play-pause') : event.target.closest?.('#play-pause');
        if (!playback) return;
        const video = playback.video;
        const object = video?.closest('.slide-object-video');
        const represented = event.target.closest?.('[data-represents]')?.dataset.represents;
        if (toggle) playback.userPaused = offersPause(toggle);
        else if (
          video &&
          (event.target === video ||
            object?.contains(event.target) ||
            (object?.dataset.modelId && represented?.split('.').pop() === object.dataset.modelId))
        )
          playback.userPaused = !video.paused;
        else return;
        playback.resumeToggle = null;
      },
      true,
    );
  }
  const finished = new Set();
  function finishedSlide(id) {
    if (!id || excluded.includes(id) || finished.has(id)) return;
    finished.add(id);
    endTime = Date.now();
  }
  // Storyline may preload many off-screen videos. Its slide timeline includes all media.
  function sample() {
    if (!token || Date.now() - lastContact > 12000) {
      clearInterval(timer);
      timer = null;
      return;
    }
    const items = nodes();
    const slide = displayedSlide();
    const node = displayedNode(items, slide);
    const next = key(node);
    const now = Date.now();
    // Storyline may replace the movie with an unlisted quiz on its final animation tick.
    if (endCandidate && now - endCandidate.time > 1500) endCandidate = null;
    if (
      endCandidate &&
      next !== endCandidate.key &&
      slide &&
      !slide.classList.contains(endCandidate.slideClass)
    ) {
      if (now - lastManualInput > 1500) finishedSlide(endCandidate.key);
      endCandidate = null;
    }
    if (!next) {
      if (slide) active = previousSample = null;
      return;
    }
    const bar = progress();
    const position = Number(bar?.value);
    const maximum = Number(bar?.max);
    const index = items.indexOf(node);
    const following = items[index + 1];
    const waitingForInput = submitVisible();
    const video = slideVideo();
    // A slide-length movie can remain at its first frame while Storyline reaches the end.
    const film = spansSlide(video, bar)
      ? video
      : active === next &&
          (!video || (previousSample?.film === video && previousSample.source === video.currentSrc))
        ? previousSample?.film
        : null;
    const videoPending = (!!video && !Number.isFinite(video.duration)) || (!!film && !film.ended);
    // Some packages change slides on the final animation tick, before the next poll.
    if (
      previousSample &&
      active !== next &&
      (!previousSample.videoPending || previousSample.filmNearEnd) &&
      previousSample.index + 1 === index &&
      active === key(items[index - 1]) &&
      now - lastManualInput > 1000
    ) {
      const advancedThroughLock =
        previousSample.lockedNext === next &&
        node.matches('.cs-restricted.cs-viewed') &&
        items[index - 1].matches('.cs-restricted.cs-viewed');
      if (advancedThroughLock || (previousSample.nearEnd && Date.now() - previousSample.time < 1000))
        finishedSlide(active);
    }
    if (maximum > 0 && position >= maximum && active === next && !waitingForInput && !videoPending)
      finishedSlide(next);
    if (excluded.includes(next)) {
      active = previousSample = endCandidate = null;
      return;
    }
    active = next;
    previousSample = {
      film,
      source: film?.currentSrc,
      videoPending,
      filmNearEnd:
        !!film &&
        film.currentTime > 0 &&
        film.duration - film.currentTime <= Math.min(1.5, film.duration * 0.02),
      index,
      time: Date.now(),
      lockedNext:
        !waitingForInput && following?.matches('.cs-restricted:not(.cs-viewed)') ? key(following) : null,
      nearEnd:
        bar?.dataset.ref === 'progressBar' &&
        maximum >= 1000 &&
        position / maximum >= 0.99 &&
        maximum - position <= 1500 &&
        !waitingForInput,
    };
    if (previousSample.nearEnd && previousSample.filmNearEnd && !film.paused && !film.seeking) {
      const slideClass = 'cs-' + next.split('.').pop();
      if (slide?.classList.contains(slideClass)) endCandidate = { key: next, slideClass, time: now };
    }
  }
  document.addEventListener(
    'ended',
    (event) => {
      if (
        !token ||
        !event.isTrusted ||
        !(event.target instanceof HTMLVideoElement) ||
        Date.now() - lastContact > 12000 ||
        !event.target.ended
      )
        return;
      const video = event.target;
      if (previousSample?.film === video && previousSample.source === video.currentSrc) {
        finishedSlide(active);
      } else if (!progress() && !submitVisible()) {
        const foreground = $('#slide-window, #slide')
          ? [slideVideo()]
          : [...document.querySelectorAll('video')].filter(visible);
        if (foreground.length === 1 && foreground[0] === video)
          finishedSlide(key(displayedNode(nodes(), displayedSlide())));
      }
    },
    true,
  );

  function forwardControl() {
    if (enabled($('#next'))) return $('#next');
    const candidates = document.querySelectorAll('button,[role="button"],[data-acc-text]');
    return [...candidates].find(
      (el) =>
        enabled(el) &&
        /^(ileri|sonraki|sonraki slayt|devam|next|continue)$/.test(
          (el.getAttribute('data-acc-text') || el.getAttribute('aria-label') || el.textContent)
            .trim()
            .toLocaleLowerCase('tr'),
        ),
    );
  }
  function press(button, watch) {
    if (!enabled(button) || Date.now() - lastClick < 2000 || (watch && !watch.tryStart())) return;
    lastClick = Date.now();
    if (typeof button.click === 'function') button.click();
    else button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  function watchFor(key, video = null) {
    const source = video?.currentSrc;
    if (playback?.key !== key || playback.video !== video || playback.source !== source) {
      playback = new PlaybackWatch(key);
      playback.video = video;
      playback.source = source;
    }
    return playback;
  }
  function slideVideo() {
    const stage = $('#slide-window') || $('#slide');
    if (!stage) return null;
    const bounds = stage.getBoundingClientRect();
    const videos = [...stage.querySelectorAll('video')].filter((video) => {
      if (!visible(video.closest('.slide-object-video') || video)) return false;
      const r = video.getBoundingClientRect();
      return (
        r.height > 0 &&
        r.right > bounds.left &&
        r.left < bounds.right &&
        r.bottom > bounds.top &&
        r.top < bounds.bottom
      );
    });
    return videos.length === 1 ? videos[0] : null;
  }
  function spansSlide(video, bar) {
    return (
      bar?.dataset.ref === 'progressBar' &&
      video?.duration > 0 &&
      Math.abs(Number(bar.max) / 1000 - video.duration) < 1.5
    );
  }
  function pauseSlide() {
    const toggle = $('#play-pause');
    if (enabled(toggle) && offersPause(toggle)) toggle.click();
    if ($('#slide-window, #slide')) slideVideo()?.pause();
    else {
      const videos = [...document.querySelectorAll('video')].filter(visible);
      if (videos.length === 1) videos[0].pause();
    }
  }
  function playbackNote(current) {
    const toggle = $('#play-pause');
    const bar = progress();
    const video = slideVideo();
    if (!current && !video && !bar) return 'Slayt menüsü bekleniyor. Oynatıcıdaki yönergeyi izleyin.';
    const watch = watchFor(current || video || bar, video);
    const position = bar ? Number(bar.value) : null;
    if (watch.slidePosition !== position) {
      watch.slidePosition = position;
      watch.slideChangedAt = performance.now();
    }
    const hasMovie = video && !video.ended;
    watch.observe(hasMovie ? video.currentTime : position);
    const waitingForMovie = spansSlide(video, bar) ? !video.ended : previousSample?.videoPending;
    if (
      finished.has(current) ||
      (bar && Number(bar.max) > 0 && position >= Number(bar.max) && !waitingForMovie)
    )
      return 'Slayt sona ulaştı. Oynatıcının geçişi bekleniyor.';
    if (watch.userPaused && (offersPlay(toggle) || video?.paused))
      return 'Oynatıcı duraklatıldı. Sürdürmek için Oynat’a basın.';
    if (offersPlay(toggle)) {
      // Complete our pause/resume pair even when the last retry was used to pause.
      if (watch.resumeToggle === toggle && enabled(toggle)) {
        watch.resumeToggle = null;
        toggle.click();
      } else press(toggle, watch);
      return watch.attempts >= 3
        ? 'Devam etmek için slayt oynatıcısındaki Oynat düğmesine basın.'
        : 'Slayt başlatılıyor…';
    }
    if (hasMovie) {
      if (video.error) return 'Slayttaki video yüklenemedi.';
      if (video.seeking || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA)
        return 'Video verisi bekleniyor…';
      if (watch.stalled && offersPause(toggle)) {
        // A short clip may be waiting for a later cue on a moving slide.
        const waitingForCue =
          bar &&
          !spansSlide(video, bar) &&
          video.currentTime === 0 &&
          performance.now() - watch.slideChangedAt < 6000;
        if (waitingForCue) return 'Slayttaki videonun başlangıcı bekleniyor.';
        if (enabled(toggle) && watch.tryStart()) {
          watch.resumeToggle = toggle;
          toggle.click();
          return 'Slayt oynatıcısı videoyu yeniden başlatıyor…';
        }
        if (watch.attempts >= 3)
          return 'Video ilerlemiyor. Slayt oynatıcısında Duraklat ve ardından Oynat’a basın.';
      }
      if (!watch.isPlaying(video)) return 'Slayttaki videonun ilerlemesi bekleniyor.';
      watch.resumeToggle = null;
      watch.userPaused = false;
      return 'Slayttaki video oynatılıyor.';
    }
    if (watch.moving && !watch.stalled) return 'SCORM slaytı oynatılıyor.';
    return watch.stalled ? 'Slaytın ilerlemesi bekleniyor.' : 'Slayt başlatılıyor…';
  }
  function report() {
    sample();
    const items = nodes();
    const lessons = items.map((n) => ({
      key: key(n),
      title: n.dataset.slideTitle,
      visited: n.classList.contains('cs-viewed'),
    }));
    const selected = displayedNode(items, displayedSlide());
    const current = key(selected);
    const launch = $('#mobile-start-button');
    let note = 'Oynatıcının sıradaki slaytı açması bekleniyor.';
    let mediaPlaying = false;
    const removed = excluded.includes(current);
    const prompt = !removed && PlayerPrompts.handle(token);
    if (removed) {
      PlayerPrompts.reset();
      playback = null;
      const target = pending?.find((id) => !finished.has(id));
      const destination = items.find((n) => key(n) === target);
      pauseSlide();
      if (destination && enabled(destination) && !destination.matches('.cs-restricted:not(.cs-viewed)'))
        press(destination);
      else {
        const forward = destination && items.indexOf(destination) === items.indexOf(selected) + 1 && forwardControl();
        if (forward) press(forward);
        else note = 'Slayt sıradan çıkarıldı. Sıradaki seçili slayt henüz açılamıyor. Çıkarılanlar bölümünden slaytı geri ekleyebilirsiniz.';
      }
    } else if (prompt) {
      playback = null;
      note = prompt;
    } else if (enabled(launch)) {
      const watch = watchFor(launch);
      press(launch, watch);
      note = watch.attempts >= 3 ? 'Oynatıcıdaki Kursu Başlat düğmesine basın.' : 'Kurs başlatılıyor…';
    } else if (submitVisible()) note = 'Oynatıcı bir yanıt veya seçim bekliyor.';
    else if (
      current &&
      pending &&
      pending.length &&
      !pending.includes(current) &&
      Date.now() - endTime > 1500
    ) {
      const destination = items.find((n) => key(n) === pending[0]);
      const ahead = items.indexOf(destination) > items.indexOf(selected);
      const between = ahead ? items.slice(items.indexOf(selected) + 1, items.indexOf(destination)) : [];
      const crossesExcluded = between.some((n) => excluded.includes(key(n)));
      const forward = ahead && !crossesExcluded && forwardControl();
      if (forward) press(forward);
      else if (
        destination &&
        !destination.matches('.cs-restricted:not(.cs-viewed)') &&
        enabled(destination)
      )
        press(destination);
      else note = crossesExcluded
        ? 'Sıradaki seçili slayt henüz açılamıyor. Önceki slaytı Çıkarılanlar bölümünden geri ekleyebilirsiniz.'
        : 'Oynatıcının sıradaki slaytı açması bekleniyor. Ekrandaki yönergeyi kontrol edin.';
    } else {
      note = playbackNote(current);
      mediaPlaying = playback?.video ? playback.isPlaying(playback.video) : null;
    }
    return {
      lessons,
      active: current,
      mediaPlaying,
      ended: [...finished],
      note,
      allowExit:
        !!current &&
        !prompt &&
        !previousSample?.videoPending &&
        !submitVisible() &&
        Date.now() - endTime > 1500,
    };
  }
  window.addEventListener('message', (event) => {
    if (
      event.source !== parent ||
      event.origin !== parentOrigin ||
      event.data?.channel !== 'ders-sirasi-v1'
    )
      return;
    const msg = event.data;
    if (msg.command === 'stop' && msg.token === token) {
      PlayerPrompts.reset();
      pauseSlide();
      token = null;
      clearInterval(timer);
      timer = null;
      return;
    }
    if (msg.command !== 'tick' || !msg.token) return;
    if (token !== msg.token) {
      finished.clear();
      playback = null;
      active = previousSample = endCandidate = null;
    }
    token = msg.token;
    pending = msg.pending;
    excluded = msg.excluded || [];
    lastContact = Date.now();
    if (!timer) timer = setInterval(sample, 160);
    parent.postMessage({ channel: 'ders-sirasi-story', token, report: report() }, parentOrigin);
  });
})();

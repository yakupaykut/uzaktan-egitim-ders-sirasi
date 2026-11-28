// Runs in the isolated world of the active player document (standard video or SCORM).
const PlayerPrompts = (() => {
  const dialogs =
    'dialog,[role="dialog"],[role="alertdialog"],.modal,.swal2-popup,.swal-modal,.sweet-alert,.vjs-modal-dialog,#resume-prompt,.resume-prompt,.resume-screen,.resume-dialog,.cs-dialog';
  const buttons = 'button,a[href],input[type="button"],input[type="submit"],[role="button"]';
  const radios = 'input[type="radio"],[role="radio"]';
  const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
  const lower = (value) => clean(value).toLocaleLowerCase('tr');
  const shown = (el) =>
    !!el &&
    !el.closest('[hidden],[aria-hidden="true"],[inert]') &&
    el.checkVisibility({ checkVisibilityCSS: true }) &&
    el.getClientRects().length > 0;
  const enabled = (el) =>
    shown(el) && !el.matches(':disabled,[aria-disabled="true"],.disabled,.cs-disabled');
  const all = (selector, root = document) => [...root.querySelectorAll(selector)].filter(shown);
  const namedBy = (el) =>
    clean(
      (el.getAttribute('aria-labelledby') || '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent)
        .join(' '),
    );
  const name = (el) =>
    clean(
      namedBy(el) ||
        el.getAttribute('aria-label') ||
        el.getAttribute('data-acc-text') ||
        el.labels?.[0]?.textContent ||
        el.textContent ||
        el.title ||
        el.value,
    );
  const selected = (radio) => radio.checked || radio.getAttribute('aria-checked') === 'true';
  function click(el) {
    if (typeof el.click === 'function') el.click();
    else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }

  let attempt = null;
  let lastFeedbackButton = null;
  let resumeAction = null,
    resumeTime = 0;
  function resume() {
    // Storyline also uses a full-player launch screen with two sibling buttons.
    const roots = all(dialogs + ',#preso,#CbikoPl,.video-js');
    for (const root of roots) {
      const controls = all(buttons, root);
      const resumeButton = controls.find((el) =>
        /^(devam( et)?|eğitime devam( et)?|kaldı[ğg][ıi].*devam( et)?|sürdür|resume( course)?|continue)$/i.test(
          lower(name(el)),
        ),
      );
      const restart = controls.some((el) =>
        /^(baştan (başla|başlat|oynat)|yeniden başla(t)?|restart|start over)$/i.test(lower(name(el))),
      );
      const prompt = lower(root.innerText);
      const asksResume =
        root.matches(dialogs) &&
        /kaldı[ğg][ıi]|yarım (kalan|bırak)|where you left off|would you like to resume/.test(prompt);
      const action =
        resumeButton || (asksResume && controls.find((el) => /^(evet|yes)$/.test(lower(name(el)))));
      if (!enabled(action) || (!restart && !asksResume)) continue;
      if (resumeAction !== action) {
        resumeAction = action;
        resumeTime = Date.now();
        click(action);
      }
      return true;
    }
    resumeAction = null;
    return false;
  }

  function question() {
    const options = all(radios).filter((el) => !el.parentElement.closest(radios));
    if (options.length < 2 || options.length > 12) return null;
    const groupSelector = '[role="radiogroup"],fieldset';
    const group = options[0].closest(groupSelector);
    const form = options[0].closest('form');
    if (options.some((el) => el.closest(groupSelector) !== group || el.closest('form') !== form))
      return null;
    const labels = options.map(name);
    if (labels.some((x) => !x || x.length > 350) || new Set(labels).size !== labels.length) return null;
    const scope =
      options[0].closest(
        '[role="dialog"],.quiz-question,[data-question],form,#slide,.slide-container,.slide,#preso,#CbikoPl,main',
      ) || (window !== window.top ? document.body : group?.parentElement);
    if (!scope) return null;
    const title =
      group &&
      (namedBy(group) || group.getAttribute('aria-label') || group.querySelector('legend')?.textContent);
    const isStem = (s) => s && s.length >= 8 && s.length <= 2000 && !labels.includes(s);
    let stem =
      isStem(clean(title)) &&
      !/^(soru|question|seçenekler|choices|radio group)\s*\d*$/i.test(clean(title))
        ? clean(title)
        : '';
    // Storyline can put only the radio inputs in a form, with the stem beside it on the same slide.
    const slide = scope.matches('form') ? scope.closest('.slide,.slide-container,#slide') : null;
    for (const root of [scope, slide]) {
      if (stem || !root) break;
      const candidates = all(
        'legend,h1,h2,h3,h4,p,[role="heading"],[data-acc-text],[aria-label],.acc-text,span,div,text',
        root,
      );
      // Avoid ancestors containing the full slide, its menu or the answer choices.
      for (const el of candidates) {
        if (el.closest(radios + ',button,nav,[role="tree"]') || el.querySelector(radios)) continue;
        const value = clean(
          el.getAttribute('data-acc-text') || el.getAttribute('aria-label') || el.textContent,
        );
        if (!isStem(value) || !/\?$/.test(value)) continue;
        if (!stem || value.length > stem.length) stem = value;
      }
    }
    if (!stem)
      return {
        note: 'Seçenekler bulundu, ancak soru metni okunamadı. Soruyu oynatıcıdan yanıtlayabilirsiniz.',
      };
    const submit =
      all(buttons, scope).find((el) =>
        /^(gönder|yanıtı gönder|cevabı gönder|cevapla|submit)(?:\s*\(.*\))?$/.test(lower(name(el))),
      ) ||
      (window !== window.top && document.getElementById('submit'));
    if (!shown(submit)) return { note: 'Soru okundu. Oynatıcının Gönder düğmesi bekleniyor.' };
    return { stem, labels, options, submit, signature: JSON.stringify([stem, labels]) };
  }

  function storylineLayer(control) {
    const path = control.closest('[data-represents]')?.dataset.represents || '';
    return path.slice(0, path.lastIndexOf('.') + 1);
  }

  function feedbackButton() {
    const resultTitle =
      /^(?:(?:doğru|yanlış)(?: cevap| yanıt)?|(?:cevabınız|yanıtınız) (?:doğru|yanlış)|(?:in)?correct(?: answer)?)[.!…]*$/;
    const isContinue = (el) => /^(?:devam(?: et| edin| ediniz)?|continue)$/.test(lower(name(el)));
    for (const root of document.querySelectorAll(dialogs + ',.slide-layer,[data-feedback]')) {
      const next = all(buttons, root).find(isContinue);
      if (!next || all(radios, root).length) continue;
      const titles = [
        namedBy(root),
        root.getAttribute('aria-label'),
        ...all('h1,h2,h3,h4,[role="heading"],p', root).map(name),
      ];
      if (titles.some((title) => resultTitle.test(lower(title)))) return next;
      if (attempt?.submitted && /\b(correct|incorrect)\b|doğru|yanlış/i.test(root.innerText))
        return next;
    }
    // Some Storyline slides render the feedback heading and button as siblings outside the dialog.
    // Their data-represents paths share a layer; only the last segment identifies each control.
    for (const next of all('.acc-shadow-dom > button[data-represents]').filter(isContinue)) {
      const layer = storylineLayer(next);
      if (!layer) continue;
      const headings = all('h1,h2,h3,h4,[role="heading"]', next.parentElement);
      if (
        headings.some(
          (heading) => storylineLayer(heading) === layer && resultTitle.test(lower(name(heading))),
        )
      )
        return next;
    }
    return null;
  }

  function handle(token) {
    const next = feedbackButton();
    if (next) {
      if (!enabled(next)) return 'Soru sonucundaki Devam düğmesinin etkinleşmesi bekleniyor.';
      if (lastFeedbackButton !== next) {
        lastFeedbackButton = next;
        click(next);
      }
      return 'Soru sonucunda Devam seçildi.';
    }
    lastFeedbackButton = null;
    if (resume()) {
      attempt = null;
      return Date.now() - resumeTime > 2500
        ? 'Oynatıcı onay bekliyor. Devam düğmesine basın.'
        : 'Kaldığınız yerden devam seçildi.';
    }
    const q = question();
    if (!q || q.note) {
      if (!attempt?.submitted) attempt = null;
      return q?.note || null;
    }
    if (attempt?.token !== token || attempt?.signature !== q.signature) {
      const request = { token, signature: q.signature, note: 'Gemini yanıtı bekleniyor.' };
      attempt = request;
      if (q.options.some(selected)) request.note = 'Seçiminiz hazır. Oynatıcıdan gönderebilirsiniz.';
      else
        chrome.runtime
          .sendMessage({ type: 'answerQuestion', token, stem: q.stem, options: q.labels })
          .then((reply) => {
            if (attempt !== request) return;
            if (Number.isInteger(reply?.index) && reply.index >= 0 && reply.index < q.options.length)
              request.index = reply.index;
            else
              request.note =
                reply?.error || 'Oynatıcı bir yanıt bekliyor. Gemini panelden etkinleştirilebilir.';
          })
          .catch(() => {
            request.note = 'Gemini bağlantısı kesildi. Soruyu oynatıcıdan yanıtlayabilirsiniz.';
          });
      return request.note;
    }
    if (!Number.isInteger(attempt.index) || attempt.submitted) return attempt.note;
    const target = q.options[attempt.index];
    if (!attempt.selectedAt) {
      if (q.options.some(selected) || !enabled(target)) {
        delete attempt.index;
        return (attempt.note = 'Oynatıcıdaki seçimi kontrol edin.');
      }
      attempt.selectedAt = Date.now();
      attempt.note = 'Oynatıcıda seçilen yanıt doğrulanıyor.';
      click(target);
      return attempt.note;
    }
    if (selected(target) && enabled(q.submit)) {
      attempt.submitted = true;
      attempt.note = 'Gemini yanıtı gönderildi: ' + q.labels[attempt.index];
      click(q.submit);
    } else if (Date.now() - attempt.selectedAt > 3000) {
      delete attempt.index;
      attempt.note = 'Seçim doğrulanamadı. Soruyu oynatıcıdan yanıtlayabilirsiniz.';
    }
    return attempt.note;
  }
  function reset() {
    attempt = null;
    resumeAction = null;
  }
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === 'geminiChanged') reset();
  });
  return { handle, reset, feedbackButton, hasChoices: () => all(radios).length > 0 };
})();

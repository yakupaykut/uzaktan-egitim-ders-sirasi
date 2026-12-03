const $ = (s) => document.querySelector(s);
let state,
  filter = 'all',
  task = false,
  problem = '',
  rendered,
  tabId,
  portalTab,
  catalogOpen,
  resumeHere,
  catalogInitialized = false;
const call = async (m) => {
  const reply = await chrome.runtime.sendMessage(m);
  if (reply.error) throw Error(reply.error);
  return reply;
};
function el(tag, text, cls) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (cls) item.className = cls;
  return item;
}
function editButton(course, lesson, restore) {
  const label = restore ? 'Geri ekle' : 'Çıkar';
  const button = el('button', label, 'queue-edit');
  button.type = 'button';
  const name = lesson?.title || course.title;
  button.setAttribute('aria-label', name + (restore ? ' – Sıraya geri ekle' : ' – Sıradan çıkar'));
  button.title = button.getAttribute('aria-label');
  button.onclick = async () => {
    if (task) return;
    task = button.disabled = true;
    problem = '';
    try {
      await call({
        type: 'editQueue', portalTab, account: state.account,
        catalogUrl: state.data.catalogUrl || null,
        id: course.id, lesson: lesson?.key, exclude: !restore,
      });
    } catch (err) {
      problem = err.message;
    } finally {
      task = button.disabled = false;
      await refresh();
    }
  };
  return button;
}
function renderList(courses, run, skipped) {
  const signature = JSON.stringify([courses, run?.active, run?.id, run?.mediaPlaying, filter, skipped]);
  if (signature === rendered) return;
  rendered = signature;
  const expanded = new Set([...document.querySelectorAll('details[open]')].map((d) => d.dataset.id));
  const container = $('#courses');
  const fragment = document.createDocumentFragment();
  const removed = filter === 'removed';
  for (const c of courses) {
    const unavailable = skipped.includes(c.id);
    if (unavailable && !c.lessons.length && filter !== 'all' && !removed) continue;
    const rows = c.lessons.filter((l) => removed || filter === 'all' || (filter === 'done' ? l.done : !l.done));
    if (!rows.length && (c.lessons.length || filter === 'done')) continue;
    const group = document.createElement('details');
    group.open = expanded.has(c.id) || c.id === run?.id || (removed && !c.removedCourse);
    group.dataset.id = c.id;
    group.append(
      el('summary', c.title),
      el(
        'div',
        c.removedCourse ? 'Eğitim sıradan çıkarıldı.'
          : removed ? c.lessons.length + ' bölüm sıradan çıkarıldı.'
          : unavailable
          ? 'Oynatma bağlantısı bulunamadı.'
          : c.lessons.length
            ? c.lessons.filter((l) => l.done).length + ' / ' + c.lessons.length + ' tamamlandı'
            : 'Video listesi eğitim açılınca yüklenir.',
        'meta empty',
      ),
    );
    const ul = document.createElement('ul');
    for (const l of rows) {
      const li = document.createElement('li');
      let label = 'Kalan';
      if (removed) label = 'Çıkarıldı';
      else if (l.done) label = '✓ Tamamlandı';
      else if (run?.id === c.id && run.active === l.key)
        label = run.mediaPlaying === false ? 'Bekliyor' : 'İzleniyor';
      else if (l.visited) label = 'Ziyaret edildi';
      const status = el('small', label, l.done ? 'yes' : '');
      if (label === 'Ziyaret edildi')
        status.title = 'Oynatıcı bu bölümü açılmış gösteriyor. Bitiş kaydı bekleniyor.';
      li.append(el('span', l.title), status, editButton(c, l, removed));
      ul.append(li);
    }
    group.append(ul);
    const row = el('div', '', 'course-row');
    row.append(group);
    if (!removed || c.removedCourse) row.append(editButton(c, null, removed));
    fragment.append(row);
  }
  if (!fragment.childNodes.length)
    fragment.append(
      el(
        'p',
        removed ? 'Bu listeden çıkarılan eğitim veya video yok.'
          : courses.length ? 'Bu filtrede video yok.' : 'İzleme sırasında eğitim yok.',
        'empty',
      ),
    );
  container.replaceChildren(fragment);
}
async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const route = tab?.url && Portal.parse(tab.url);
  tabId = tab?.id;
  catalogOpen = route?.type === 'catalog';
  portalTab = route ? tabId : null;
  state = await call({ type: 'view', portalTab });
  const { data, run } = state;
  $('#aiState').textContent = state.geminiEnabled ? 'Açık' : 'Kapalı';
  $('#aiForm').hidden = !!state.geminiEnabled;
  $('#aiDisable').hidden = !state.geminiEnabled;
  const courses = [], removed = [];
  const rules = Portal.exclusions(data);
  for (const id of data.queue) {
    const course = data.courses[id];
    const rule = rules[id];
    const selected = Portal.selectedLessons(course, rule);
    if (!rule?.course && (selected.length || !course.lessons.length))
      courses.push({ ...course, lessons: selected });
  }
  for (const [id, rule] of Object.entries(rules)) {
    const course = data.courses[id];
    if (!course) continue;
    if (rule.course) removed.push({ ...course, lessons: [], removedCourse: true });
    else {
      const hidden = course.lessons.filter((lesson) => rule.lessons.includes(lesson.key));
      if (hidden.length) removed.push({ ...course, lessons: hidden });
    }
  }
  const lessons = courses.flatMap((c) => c.lessons);
  const done = lessons.filter((l) => l.done).length;
  const remaining = lessons.length - done;
  const visited = lessons.filter((l) => !l.done && l.visited).length;
  const firstPending = Portal.nextCourse(data);
  const unfinished = !!(firstPending || data.nextPage);
  if (!catalogInitialized) {
    $('#catalogUrl').value = ((unfinished || removed.length) && data.catalogUrl) || '';
    catalogInitialized = true;
  }
  const skipped = courses.filter((c) => data.skipped?.includes(c.id)).map((c) => c.id);
  resumeHere = data.catalogVersion === 2 && !data.nextPage && !!route?.id && route.id === firstPending;
  const unknown = courses.filter((c) => !c.lessons.length).length;
  const partial = unknown > 0 || !!data.nextPage;
  $('#total').textContent =
    courses.length + ' eğitim · ' + lessons.length + (partial ? ' bilinen bölüm' : ' bölüm');
  $('#done').textContent = done;
  $('#left').textContent = remaining;
  const coverage = [
    visited ? 'Kalanlardan ' + visited + ' bölüm daha önce açıldı.' : '',
    unknown ? unknown + ' eğitimin bölüm sayısı henüz bilinmiyor.' : '',
    data.nextPage ? 'Katalogda okunacak başka sayfa var.' : '',
  ]
    .filter(Boolean)
    .join(' ');
  $('#coverage').textContent = coverage;
  $('#coverage').hidden = !coverage;
  $('#progress').max = lessons.length || 1;
  $('#progress').value = done;
  $('#note').textContent =
    problem ||
    run?.note ||
    (unfinished
      ? 'İzleme sıranız kaydedildi.'
      : courses.length
        ? skipped.length
          ? 'Sıra bitti. Oynatma bağlantısı bulunamayan eğitim sayısı ' + skipped.length + '.'
          : 'Sıradaki tüm bölümler tamamlandı.'
        : removed.length
          ? 'İzleme sırası boş. Çıkarılanlar bölümünden eğitim veya video geri ekleyebilirsiniz.'
          : data.pageUrl
            ? 'Listeler tarandı. Sıraya alınacak eğitim bulunamadı.'
            : 'Bir katalog bağlantısı girin veya eğitim kataloğunu açın.');
  $('#note').classList.toggle('error', !!problem);
  renderActions();
  renderList(filter === 'removed' ? removed : courses, run, skipped);
}
function renderActions() {
  if (!state) return;
  const { run, data } = state;
  const raw = $('#catalogUrl').value.trim();
  const sameSource = raw
    ? !!data.catalogUrl && Portal.catalogUrl(raw) === data.catalogUrl
    : !data.catalogUrl;
  const resume = sameSource && !!(Portal.nextCourse(data) || data.nextPage);
  const canStart = catalogOpen || !!raw || !!data.catalogUrl || (resumeHere && resume);
  $('#mainAction').textContent = run
    ? 'Sırayı durdur'
    : !canStart
      ? 'Eğitim kataloğunu aç'
      : resume
        ? 'Sıraya devam et'
        : 'Sırayla izlemeye başla';
  $('#mainAction').dataset.resume = String(resume);
  $('#mainAction').dataset.openCatalog = String(!canStart);
  $('#fresh').hidden = !!run || !resume || !(catalogOpen || raw);
  $('#joinOption').hidden = !!run || !(catalogOpen || raw);
  $('#catalogOption').hidden = !!run;
}
async function act(fresh) {
  if (task) return;
  task = true;
  problem = '';
  $('#mainAction').disabled = $('#fresh').disabled = true;
  try {
    if (state?.run) await call({ type: 'stop' });
    else if ($('#mainAction').dataset.openCatalog === 'true') {
      const tabs = await chrome.tabs.query({ url: Portal.origin + '/*', currentWindow: true });
      const catalog =
        tabs.find((t) => Portal.parse(t.url)?.recommended) ||
        tabs.find((t) => {
          const r = Portal.parse(t.url);
          return r?.type === 'catalog' && !r.program;
        });
      if (catalog) await chrome.tabs.update(catalog.id, { active: true });
      else await chrome.tabs.create({ url: Portal.recommended });
    } else
      await call({
        type: 'start',
        tab: tabId,
        catalogUrl: $('#catalogUrl').value.trim(),
        resumeHere,
        includeDetails: $('#includeDetails').checked,
        resume: !fresh && $('#mainAction').dataset.resume === 'true',
      });
  } catch (err) {
    problem = err.message;
  } finally {
    task = false;
    $('#mainAction').disabled = $('#fresh').disabled = false;
    await refresh();
  }
}
$('#catalogUrl').oninput = () => {
  catalogInitialized = true;
  renderActions();
};
$('#catalogUrl').onkeydown = (event) => {
  if (event.key === 'Enter') act(false);
};
$('#mainAction').onclick = () => act(false);
$('#fresh').onclick = () => act(true);
$('#aiForm').onsubmit = async (event) => {
  event.preventDefault();
  const key = $('#aiKey').value.trim();
  if (!key) return;
  $('#aiEnable').disabled = true;
  try {
    const allowed = await chrome.permissions.request({
      origins: ['https://generativelanguage.googleapis.com/*'],
    });
    if (!allowed) throw Error('Gemini bağlantı izni verilmedi.');
    await call({ type: 'geminiSettings', key });
    $('#aiKey').value = '';
    $('#aiMessage').textContent = 'Otomatik yanıt bu Chrome oturumu için açık.';
    await refresh();
  } catch (err) {
    $('#aiMessage').textContent = err.message;
  } finally {
    $('#aiEnable').disabled = false;
  }
};
$('#aiDisable').onclick = async () => {
  try {
    await call({ type: 'geminiSettings', key: null });
    $('#aiMessage').textContent = 'Otomatik yanıt kapatıldı.';
    await refresh();
  } catch (err) {
    $('#aiMessage').textContent = err.message;
  }
};
for (const btn of document.querySelectorAll('[data-filter]'))
  btn.onclick = () => {
    filter = btn.dataset.filter;
    for (const b of document.querySelectorAll('[data-filter]'))
      b.setAttribute('aria-pressed', b === btn);
    refresh();
  };
chrome.storage.onChanged.addListener(() => {
  if (!task) refresh();
});
refresh().catch((err) => ($('#note').textContent = err.message));

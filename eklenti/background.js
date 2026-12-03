importScripts('routes.js', 'gemini.js');

const local = chrome.storage.local;
const session = chrome.storage.session;
const historyKey = (account) => 'history.' + account;
const empty = () => ({ courses: {}, queue: [], nextPage: null, pageUrl: null });
async function load(account) {
  const data = (await local.get(historyKey(account)))[historyKey(account)] || empty();
  for (const course of Object.values(data.courses)) {
    const keys = new Set(course.lessons.map((l) => l.key));
    if (keys.size !== course.lessons.length) course.lessons = mergeLessons(course.lessons, [], []);
  }
  return data;
}
const save = (account, data) => local.set({ [historyKey(account)]: data });
const lease = async () => (await session.get('run')).run;
const isPanel = (sender) => sender.url === chrome.runtime.getURL('panel.html');
const complete = (c) => c.lessons.length > 0 && c.lessons.every((l) => l.done);
const geminiOrigin = 'https://generativelanguage.googleapis.com/*';

async function panelAccount(run, tab) {
  if (run?.account) return run.account;
  if (tab) return chrome.tabs.sendMessage(tab, { type: 'account' }, { frameId: 0 }).catch(() => null);
  return (await local.get('lastAccount')).lastAccount;
}

function selection(data, id) {
  const rule = Portal.exclusions(data)[id];
  return {
    excluded: rule?.lessons || [],
    pending: Portal.selectedLessons(data.courses[id], rule).filter((l) => !l.done).map((l) => l.key),
  };
}

function mergeLessons(saved, reported, ended) {
  const rows = new Map();
  const completions = new Set(ended);
  for (const l of [...saved, ...reported]) {
    if (!l.key) continue;
    const row = rows.get(l.key) || { key: l.key, title: l.title, done: false, visited: false };
    if (l.title) row.title = l.title;
    row.done ||= !!(l.done || l.portalDone || completions.has(l.key));
    row.visited ||= !!l.visited;
    rows.set(l.key, row);
  }
  const incoming = new Set(reported.map((l) => l.key).filter(Boolean));
  const order = [...new Set(saved.map((l) => l.key).filter(Boolean))];
  if (order.every((key) => incoming.has(key))) return Array.from(incoming, (key) => rows.get(key));
  // In a partial menu, insert new rows before their next known neighbour.
  let before = order.length;
  for (const key of [...incoming].reverse()) {
    const index = order.indexOf(key);
    if (index < 0) order.splice(before, 0, key);
    else before = index;
  }
  return order.map((key) => rows.get(key));
}

async function answerQuestion(m, sender) {
  const { run, gemini } = await session.get(['run', 'gemini']);
  if (!run || !gemini || !run.id || run.token !== m.token || sender.tab?.id !== run.tab) return {};
  const top = Portal.parse(sender.tab.url);
  if (top?.id !== run.id) return {};
  const url = new URL(sender.url);
  if (
    sender.frameId === 0
      ? top.type !== 'video'
      : !['scorm', 'scormv2'].includes(top.type) ||
        url.protocol !== 'https:' ||
        !(
          url.hostname === 'uzaktanegitimkapisi.gov.tr' ||
          url.hostname.endsWith('.uzaktanegitimkapisi.gov.tr')
        ) ||
        !/\/scorm\//i.test(url.pathname)
  )
    return {};
  if (!Gemini.valid(m.stem, m.options)) throw Error('Soru veya seçenekler okunamadı.');
  if (!(await chrome.permissions.contains({ origins: [geminiOrigin] })))
    throw Error('Gemini bağlantı iznini panelden açın.');
  const index = await Gemini.answer(gemini.key, m.stem, m.options);
  const fresh = await session.get(['run', 'gemini']);
  if (
    fresh.run?.token !== run.token ||
    fresh.run?.id !== run.id ||
    fresh.gemini?.revision !== gemini.revision
  )
    return {};
  return { index };
}

function beginCatalog(data, route, includeDetails, catalogUrl) {
  data.includeDetails = includeDetails;
  data.catalogUrl = catalogUrl;
  data.generalStart = route.recommended || route.program ? Portal.general : Portal.firstPage(route);
  data.queue = [];
  data.skipped = [];
  data.nextPage = catalogUrl || (route.recommended ? Portal.firstPage(route) : Portal.recommended);
  data.pageUrl = null;
  data.catalogVersion = 2;
}

function markCourseDone(data, id) {
  const course = (data.courses[id] ||= { id, lessons: [] });
  course.portalComplete = true;
  data.queue = data.queue.filter((key) => key !== id);
}

function addPage(data, catalog) {
  const page = Portal.parse(catalog.url);
  for (const id of catalog.completed || []) {
    if (/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) markCourseDone(data, id.toLowerCase());
  }
  for (const item of catalog.courses) {
    const route = Portal.parse(item.url);
    if (
      !route?.id ||
      route.topic ||
      (route.type === 'detay' && !page.recommended && !data.includeDetails)
    )
      continue;
    const c = (data.courses[route.id] ||= { lessons: [] });
    if (c.portalComplete || (complete(c) && !c.awaitingExit)) continue;
    if (!data.queue.includes(route.id)) {
      Object.assign(c, {
        id: route.id,
        title: item.title,
        url: route.url,
        recommended: page.recommended,
      });
      data.queue.push(c.id);
    } else if (Portal.parse(c.url)?.type === 'detay' && route.type !== 'detay') c.url = route.url;
  }
  data.pageUrl = catalog.url;
  const candidates = catalog.nextPages || [catalog.nextPage];
  data.nextPage =
    candidates.map((url) => Portal.nextPageUrl(page, url, data.catalogUrl)).find(Boolean) ||
    (page.recommended && !data.catalogUrl ? data.generalStart : null);
}

async function openTarget(run) {
  await session.set({ run });
  try {
    await chrome.tabs.update(run.tab, { url: run.target });
  } catch (err) {
    await session.remove('run');
    throw err;
  }
}

async function navigate(run, data) {
  const id = data.nextPage ? null : Portal.nextCourse(data);
  const target = data.nextPage || (id && data.courses[id].url);
  if (!target) {
    await session.remove('run');
    return;
  }
  const page = Portal.parse(target);
  const listName = data.catalogUrl ? 'Seçilen katalog' : page.recommended ? 'Size Özel' : 'Genel katalog';
  Object.assign(run, {
    id: id || null,
    target,
    note: id ? 'Eğitim açılıyor…' : listName + ' · ' + page.page + '. sayfa okunuyor…',
    includeDetails: !!(data.includeDetails || (id && data.courses[id].recommended)),
    active: null,
  });
  await openTarget(run);
}

async function startCatalog(tab, catalog, options) {
  if (!catalog?.account) throw Error('Katalogda oturum açtığınızdan emin olun.');
  const data = await load(catalog.account);
  const resume =
    options.resume && data.catalogVersion === 2 && (data.catalogUrl || null) === options.catalogUrl;
  if (!resume || !data.nextPage) {
    const savedRoute = resume && data.generalStart && Portal.parse(data.generalStart);
    beginCatalog(
      data,
      savedRoute || Portal.parse(catalog.url),
      resume ? data.includeDetails : options.includeDetails,
      options.catalogUrl,
    );
  }
  if (catalog.url === data.nextPage) addPage(data, catalog);
  await save(catalog.account, data);
  await local.set({ lastAccount: catalog.account });
  await navigate({ tab, account: catalog.account, token: crypto.randomUUID() }, data);
}

async function editQueue(m, run) {
  const account = await panelAccount(run, m.portalTab);
  if (!account || account !== m.account || run?.options)
    throw Error('Eğitim listesi değişti. Paneli yeniden açın.');
  const data = await load(account);
  const course = data.courses[m.id];
  const restoring = !m.exclude && Portal.exclusions(data)[m.id];
  if (
    !course || (!data.queue.includes(m.id) && !restoring) ||
    (data.catalogUrl || null) !== m.catalogUrl ||
    (m.lesson != null && !course.lessons.some((l) => l.key === m.lesson))
  )
    throw Error('Seçtiğiniz öğe artık bu listede bulunmuyor.');
  const scopes = (data.exclusions ||= {});
  const rules = (scopes[data.catalogUrl || 'default'] ||= {});
  const rule = (rules[m.id] ||= { course: false, lessons: [] });
  if (m.lesson == null) rule.course = m.exclude;
  else {
    const keys = new Set(rule.lessons);
    if (m.exclude) keys.add(m.lesson);
    else keys.delete(m.lesson);
    rule.lessons = [...keys];
  }
  if (!rule.course && !rule.lessons.length) delete rules[m.id];
  if (!Object.keys(rules).length) delete scopes[data.catalogUrl || 'default'];
  const activeCourse = run?.id === m.id;
  const selected = Portal.selectedLessons(course, rule);
  const leavingCurrent = rule.course || rule.lessons.includes(run?.active) ||
    (course.lessons.length > 0 && !selected.length);
  if (activeCourse && leavingCurrent) course.awaitingExit = false;
  else if (activeCourse && selected.length && selected.every((lesson) => lesson.done))
    course.awaitingExit = true; // Let the current player's final question or feedback finish.
  await save(account, data);
  if (!activeCourse) return;
  if (leavingCurrent && !Portal.needsPlayback(course, rule)) {
    await chrome.tabs.sendMessage(run.tab, { type: 'stop' }, { frameId: 0 }).catch(() => {});
    await navigate(run, data);
  } else {
    await chrome.tabs.sendMessage(run.tab, {
      type: 'selection', token: run.token, ...selection(data, m.id),
    }, { frameId: 0 }).catch(() => {});
  }
}

async function handle(m, sender) {
  let run = await lease();
  if (isPanel(sender)) {
    if (m.type === 'geminiSettings') {
      if (m.key) {
        if (typeof m.key !== 'string' || m.key.length > 512 || /\s/.test(m.key))
          throw Error('API anahtarını kontrol edin.');
        if (!(await chrome.permissions.contains({ origins: [geminiOrigin] })))
          throw Error('Gemini bağlantı izni gerekiyor.');
        await session.set({ gemini: { key: m.key, revision: crypto.randomUUID() } });
      } else await session.remove('gemini');
      if (run) await chrome.tabs.sendMessage(run.tab, { type: 'geminiChanged' }).catch(() => {});
      return {};
    }
    if (m.type === 'view') {
      const account = await panelAccount(run, m.portalTab);
      return {
        account,
        run,
        data: account ? await load(account) : empty(),
        geminiEnabled: !!(await session.get('gemini')).gemini,
      };
    }
    if (m.type === 'editQueue') {
      await editQueue(m, run);
      return {};
    }
    if (m.type === 'stop' && run) {
      await session.remove('run');
      await chrome.tabs.sendMessage(run.tab, { type: 'stop' }, { frameId: 0 }).catch(() => {});
      return {};
    }
    if (m.type !== 'start' || run) return {};
    const current = await chrome.tabs.get(m.tab);
    const route = Portal.parse(current.url);
    const catalogUrl = Portal.catalogUrl(m.catalogUrl);
    if (m.catalogUrl && !catalogUrl)
      throw Error('Uzaktan Eğitim Kapısı’na ait bir katalog veya program listesi bağlantısı girin.');
    const options = { catalogUrl, resume: !!m.resume, includeDetails: !!m.includeDetails };
    if (route?.id && m.resume && m.resumeHere !== false) {
      const account = await chrome.tabs.sendMessage(m.tab, { type: 'account' }, { frameId: 0 });
      const data = await load(account);
      const id = Portal.nextCourse(data);
      if (
        !account || id !== route.id || data.nextPage || data.catalogVersion !== 2 ||
        (data.catalogUrl || null) !== catalogUrl
      )
        throw Error('Kayıtlı sıraya eğitim kataloğundan devam edebilirsiniz.');
      run = {
        tab: m.tab,
        account,
        includeDetails: !!(data.includeDetails || data.courses[id].recommended),
        id,
        target: current.url,
        token: crypto.randomUUID(),
        note: 'Eğitim sürdürülüyor…',
        active: null,
      };
      await session.set({ run });
      try {
        await chrome.tabs.sendMessage(
          m.tab,
          { type: 'resume', token: run.token, includeDetails: run.includeDetails, ...selection(data, id) },
          { frameId: 0 },
        );
      } catch (err) {
        await session.remove('run');
        throw err;
      }
      return {};
    }
    if (route?.type !== 'catalog' || (catalogUrl && route.url !== catalogUrl)) {
      // A popup closes when Chrome opens a tab. The worker owns the pending start
      // until the destination catalog reports its signed-in account.
      const tab = route ? current : await chrome.tabs.create({ url: 'about:blank' });
      await openTarget({
        tab: tab.id,
        target: catalogUrl || Portal.recommended,
        options,
        note: 'Eğitim kataloğu açılıyor…',
      });
      return {};
    }
    const catalog = await chrome.tabs
      .sendMessage(m.tab, { type: 'catalog' }, { frameId: 0 })
      .catch(() => {
        throw Error('Eklentinin sayfaya bağlanması için kataloğu bir kez yenileyin.');
      });
    await startCatalog(m.tab, catalog, options);
    return {};
  }
  if (!run || sender.tab?.id !== run.tab || sender.frameId !== 0) return {};
  const route = Portal.parse(sender.url);
  if (run.options) {
    if (
      m.type === 'hello' && route?.type === 'catalog' &&
      route.url === run.target && m.catalog?.url === run.target
    ) {
      try {
        await startCatalog(run.tab, m.catalog, run.options);
      } catch (err) {
        await session.remove('run');
        throw err;
      }
    }
    return {};
  }
  if (!route || m.account !== run.account) {
    await session.remove('run');
    return {};
  }
  if (m.type === 'hello' && route.type === 'catalog' && !run.id && route.url === run.target) {
    const data = await load(run.account);
    addPage(data, m.catalog);
    await save(run.account, data);
    await navigate(run, data);
    return {};
  }
  // A course being removed can still have a queued hello from its old document.
  if (!run.id || route.id !== run.id) return {};
  if (m.type !== 'hello' && (m.type !== 'report' || m.token !== run.token)) return {};
  const data = await load(run.account);
  const rule = Portal.exclusions(data)[run.id];
  if (rule?.course) {
    await chrome.tabs.sendMessage(run.tab, { type: 'stop' }, { frameId: 0 }).catch(() => {});
    await navigate(run, data);
    return {};
  }
  if (m.type === 'hello')
    return { token: run.token, includeDetails: run.includeDetails, ...selection(data, run.id) };
  const course = data.courses[run.id];
  if (route.type === 'detay' && m.courseDone) {
    markCourseDone(data, run.id);
    await save(run.account, data);
    await navigate(run, data);
    return {};
  }
  if (route.type === 'detay' && run.includeDetails && m.unavailable) {
    data.skipped.push(run.id);
    await save(run.account, data);
    await navigate(run, data);
    return {};
  }
  const ended = (Array.isArray(m.ended) ? m.ended : m.ended ? [m.ended] : [])
    .filter((key) => !rule?.lessons?.includes(key));
  let changed = false;
  if (m.lessons?.length || ended.length) {
    let rows = mergeLessons(course.lessons, m.lessons || [], ended);
    // The provisional single-video row is superseded by the real topic menu.
    if (route.type === 'video' && rows.some((l) => l.key.startsWith('konu-')))
      rows = rows.filter((l) => l.key !== 'video');
    changed = JSON.stringify(rows) !== JSON.stringify(course.lessons);
    course.lessons = rows;
  }
  // The last video can end before the player releases a question or feedback dialog.
  const selected = Portal.selectedLessons(course, rule);
  const finished = course.lessons.length > 0 && selected.every((lesson) => lesson.done);
  const excludedActive = rule?.lessons?.includes(m.active);
  if (typeof m.allowExit === 'boolean') {
    const awaitingExit = selected.length > 0 && finished && !m.allowExit && !excludedActive;
    if (!!course.awaitingExit !== awaitingExit) {
      course.awaitingExit = awaitingExit;
      changed = true;
    }
  }
  if (changed) await save(run.account, data);
  if (finished && (m.allowExit || excludedActive || !selected.length)) {
    if (excludedActive || !selected.length)
      await chrome.tabs.sendMessage(run.tab, { type: 'stop' }, { frameId: 0 }).catch(() => {});
    await navigate(run, data);
    return {};
  }
  const mediaPlaying = m.mediaPlaying ?? null;
  if (run.note !== m.note || run.active !== m.active || run.mediaPlaying !== mediaPlaying) {
    Object.assign(run, { active: m.active, note: m.note, mediaPlaying });
    await session.set({ run });
  }
  return { token: run.token, ...selection(data, run.id) };
}

// Serialize popup commands and player reports even across asynchronous storage reads.
let tail = Promise.resolve();
function ordered(fn) {
  const result = tail.then(fn);
  tail = result.catch(() => {});
  return result;
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  // A slow model response must not block stopping the player or changing settings.
  const result =
    m.type === 'answerQuestion' ? answerQuestion(m, sender) : ordered(() => handle(m, sender));
  result.then(
    (result) => reply(result || {}),
    (err) => reply({ error: err.message }),
  );
  return true;
});
chrome.tabs.onRemoved.addListener((tab) =>
  ordered(async () => {
    if ((await lease())?.tab === tab) await session.remove('run');
  }),
);
chrome.tabs.onUpdated.addListener((tab, change) => {
  if (!change.url && change.status !== 'complete') return;
  ordered(async () => {
    const run = await lease();
    if (run?.tab !== tab) return;
    const current = await chrome.tabs.get(tab).catch(() => null);
    const r = Portal.parse(current?.pendingUrl || current?.url);
    if (!r || (run.id ? r.id !== run.id : r.url !== run.target)) await session.remove('run');
  });
});

const Portal = (() => {
  const origin = 'https://uzaktanegitimkapisi.gov.tr';
  const recommended = origin + '/Aioneri/size-ozel';
  const general = origin + '/egitimler';
  const guid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
  function parse(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    let url;
    try {
      url = new URL(raw, origin);
    } catch {
      return null;
    }
    if (url.origin !== origin || url.username || url.password) return null;
    const path = url.pathname.toLowerCase().replace(/\/$/, '');
    const params = new URLSearchParams();
    for (const [key, value] of url.searchParams) params.set(key.toLowerCase(), value);
    const program = /^\/program\/grup\/(\d+)$/.exec(path)?.[1];
    if (program || ['/egitimler', '/egitimlerim', '/aioneri/size-ozel'].includes(path)) {
      const page = Number(params.get('sayfa') || 1);
      if (!Number.isSafeInteger(page) || page < 1) return null;
      url.hash = '';
      return { type: 'catalog', program, recommended: path === '/aioneri/size-ozel', page, url: url.href };
    }
    const kind = /^\/egitimler\/(detay|scormv2|scorm|video)$/.exec(path)?.[1];
    const id = params.get('uniq')?.toLowerCase();
    if (!kind || !guid.test(id || '')) return null;
    return { type: kind, id, topic: params.get('konuguid')?.toLowerCase(), url: url.href };
  }
  function firstPage(route) {
    const url = new URL(route.url);
    for (const key of [...url.searchParams.keys()])
      if (key.toLowerCase() === 'sayfa') url.searchParams.set(key, '1');
    return url.href;
  }
  function catalogUrl(input) {
    if (!input) return null;
    const route = /^https:\/\//i.test(input) && parse(input);
    if (route?.type !== 'catalog') return null;
    const url = new URL(route.url);
    for (const key of [...url.searchParams.keys()])
      if (key.toLowerCase() === 'sayfa') url.searchParams.delete(key);
    return url.href;
  }
  function nextPageUrl(page, candidate, source) {
    const next = parse(candidate);
    if (
      next?.type !== 'catalog' || next.page !== page.page + 1 ||
      next.program !== page.program || next.recommended !== page.recommended
    ) return null;
    if (!source) return next.url;
    // Some pagination links carry only the page number. Keep the selected list's filters.
    const target = new URL(next.url);
    const filters = new URL(source).searchParams;
    for (const [key, value] of target.searchParams) {
      if (key.toLowerCase() === 'sayfa' || (key === 'siralama' && !filters.has(key))) continue;
      if (!filters.getAll(key).includes(value)) return null;
    }
    for (const key of new Set(filters.keys())) {
      target.searchParams.delete(key);
      for (const value of filters.getAll(key)) target.searchParams.append(key, value);
    }
    return target.href;
  }
  function exclusions(data) {
    return data.exclusions?.[data.catalogUrl || 'default'] || {};
  }
  function selectedLessons(course, rule) {
    if (rule?.course) return [];
    return rule?.lessons?.length
      ? course.lessons.filter((lesson) => !rule.lessons.includes(lesson.key))
      : course.lessons;
  }
  function needsPlayback(course, rule) {
    if (rule?.course) return false;
    if (!course.lessons.length) return true;
    return selectedLessons(course, rule).some((lesson) => !lesson.done || course.awaitingExit);
  }
  function nextCourse(data) {
    const rules = exclusions(data);
    return data.queue.find((id) =>
      !data.skipped?.includes(id) && needsPlayback(data.courses[id], rules[id]));
  }
  return { origin, recommended, general, parse, firstPage, catalogUrl, nextPageUrl,
    exclusions, selectedLessons, needsPlayback, nextCourse };
})();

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
    if (['/egitimler', '/egitimlerim', '/aioneri/size-ozel'].includes(path)) {
      const page = Number(params.get('sayfa') || 1);
      if (!Number.isSafeInteger(page) || page < 1) return null;
      url.hash = '';
      return { type: 'catalog', recommended: path === '/aioneri/size-ozel', page, url: url.href };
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
  function nextCourse(data) {
    return data.queue.find(
      (id) =>
        !data.skipped?.includes(id) &&
        (data.courses[id].awaitingExit ||
          !data.courses[id].lessons.length ||
          data.courses[id].lessons.some((l) => !l.done)),
    );
  }
  return { origin, recommended, general, parse, firstPage, nextCourse };
})();

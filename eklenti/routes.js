const Portal = (() => {
  const origin = 'https://uzaktanegitimkapisi.gov.tr';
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
    if (['/egitimler', '/egitimlerim'].includes(path)) {
      return { type: 'catalog', page: Number(params.get('sayfa') || 1), url: url.href };
    }
    const kind = /^\/egitimler\/(detay|scormv2|scorm|video)$/.exec(path)?.[1];
    const id = params.get('uniq')?.toLowerCase();
    if (!kind || !guid.test(id || '')) return null;
    return { type: kind, id, topic: params.get('konuguid')?.toLowerCase(), url: url.href };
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
  return { origin, parse, nextCourse };
})();

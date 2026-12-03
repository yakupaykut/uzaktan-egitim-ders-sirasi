const assert = require('node:assert/strict');

module.exports = async function verifyQueueEdits({ page, panel, silentWav }) {
  const origin = 'https://uzaktanegitimkapisi.gov.tr';
  const program = origin + '/Program/Grup/73';
  const otherProgram = origin + '/Program/Grup/74';
  const paths = ['video', 'ScormV2', 'video'].map((type, index) =>
    '/Egitimler/' + type + '?Uniq=ab000000-0000-4000-8000-00000000000' + index);
  const frameUrl = 'https://vod2.uzaktanegitimkapisi.gov.tr/SCORM/sira/story.html';
  const user = '<span class="header-user-button">Sıra testi</span>';
  const html = (route, body) => route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  const wav = silentWav(120);
  await page.route(origin + '/sira.wav', (r) => r.fulfill({ contentType: 'audio/wav', body: wav }));
  for (const list of [program, otherProgram]) {
    await page.route(list, (r) => html(r, user + paths.map((path, i) =>
      '<div class="ProgEgitimListe"><h3>Kurs ' + (i + 1) + '</h3><a href="' + path + '">Aç</a></div>').join('')));
  }
  await page.route(origin + paths[0] + '*', (r) => {
    const current = Number(new URL(r.request().url()).searchParams.get('KonuGuid') || 1);
    const topics = [1, 2, 3].map((n) => {
      const href = n === 2 && current === 1 ? '#' : paths[0] + '&KonuGuid=' + n;
      return '<tr><td class="' + (current === n ? 'active' : '') + '"><a class="konu-item" href="' + href +
        '"><div><span class="konu-number">' + n + '</span><div>Video ' + n + '</div></div></a></td></tr>';
    });
    return html(r, user + '<video id="CbikoPl_html5_api" src="/sira.wav" controls muted></video><table>' +
      topics.join('') + '</table>');
  });
  await page.route(origin + paths[1], (r) => html(r, user + '<iframe id="ScoFrame" src="' + frameUrl + '"></iframe>'));
  await page.route(origin + paths[2], (r) => html(r, user + '<h2>Tek video</h2>'));
  await page.route(frameUrl, (r) => html(r,
    '<button data-slide-title="Slayt 1" data-ref="s1" class="cs-selected">Slayt 1</button>' +
    '<button data-slide-title="Slayt 2" data-ref="s2" class="cs-restricted" ' +
    'onclick="document.querySelector(\'.cs-selected\').classList.remove(\'cs-selected\');this.classList.add(\'cs-selected\')">Slayt 2</button>'));

  async function click(name) {
    const button = panel.getByRole('button', { name, exact: true });
    await panel.waitForFunction(() => !task);
    await button.waitFor({ state: 'visible' });
    await button.evaluate((node) => node.click());
    await panel.waitForFunction(() => !task);
    await panel.evaluate(() => refresh());
  }
  async function selectCatalog(url) {
    await panel.locator('#catalogUrl').evaluate((input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }, url);
  }
  const remove = (title) => click(title + ' – Sıradan çıkar');
  const restore = (title) => click(title + ' – Sıraya geri ekle');
  const total = () => panel.locator('#total').textContent();
  await page.goto(program);
  await page.bringToFront();
  await panel.reload();
  await panel.evaluate(() => refresh());
  await selectCatalog(program);
  await click('Sırayla izlemeye başla');
  await page.waitForURL(origin + paths[0]);
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.1);
  await remove('Kurs 3');
  await remove('Video 3');
  assert.match(await total(), /^2 eğitim · 2 bilinen bölüm$/);
  await remove('Video 1');
  await panel.getByRole('status').filter({ hasText: 'Sıradaki seçili konu' }).waitFor();
  assert.equal(await page.locator('video').evaluate((v) => v.paused), true);
  await click('Çıkarılanlar');
  await restore('Video 1');
  await page.waitForFunction(() => !document.querySelector('video').paused);
  assert.equal(await panel.locator('#done').textContent(), '0');
  await click('Tümü');
  await page.locator('.konu-item').nth(1).evaluate((a, href) => a.href = href, paths[0] + '&KonuGuid=2');
  await remove('Video 1');
  await page.waitForURL(origin + paths[0] + '&KonuGuid=2');
  await remove('Video 2');
  await page.waitForURL(origin + paths[1]);
  await remove('Slayt 1');
  await panel.getByRole('status').filter({ hasText: 'Sıradaki seçili slayt' }).waitFor();
  const frame = page.frameLocator('#ScoFrame');
  assert.equal(await frame.locator('.cs-selected').innerText(), 'Slayt 1');
  await frame.locator('[data-ref="s2"]').evaluate((node) => node.classList.add('cs-viewed'));
  await frame.locator('[data-ref="s2"].cs-selected').waitFor();
  await remove('Kurs 2');
  assert.equal(await total(), '0 eğitim · 0 bölüm');
  await click('Çıkarılanlar');
  await restore('Kurs 3');
  assert.match(await total(), /^1 eğitim/);
  await click('Tümü');
  await click('Sıraya devam et');
  await page.waitForURL(origin + paths[2]);
  await panel.evaluate(() => refresh());
  assert.deepEqual(await panel.locator('#courses summary').allTextContents(), ['Kurs 3']);
  await click('Sırayı durdur');
  // Restore a single video while stopped. Other videos and the SCORM course stay excluded.
  await panel.reload();
  await panel.evaluate(() => refresh());
  await click('Çıkarılanlar');
  await restore('Video 3');
  await click('Tümü');
  assert.deepEqual(await panel.locator('#courses summary').allTextContents(), ['Kurs 1', 'Kurs 3']);
  await selectCatalog(otherProgram);
  await click('Sırayla izlemeye başla');
  await page.waitForURL(origin + paths[0]);
  await panel.getByRole('button', { name: 'Video 1 – Sıradan çıkar', exact: true }).waitFor();
  assert.deepEqual(await panel.locator('#courses summary').allTextContents(), ['Kurs 1', 'Kurs 2', 'Kurs 3']);
  await page.locator('.konu-item').nth(2).evaluate((node) => {
    const marker = document.createElement('span');
    marker.className = 'konu-item-checkbox';
    marker.innerHTML = '<i class="fa-check"></i>';
    node.append(marker);
  });
  await panel.waitForFunction(() => document.querySelector('#done').textContent === '1');
  await remove('Video 3');
  assert.equal(await panel.locator('#done').textContent(), '0');
  await click('Çıkarılanlar');
  await restore('Video 3');
  assert.equal(await panel.locator('#done').textContent(), '1');
  await click('Tümü');
  await remove('Kurs 1');
  await page.waitForURL(origin + paths[1]);
  assert.deepEqual(await panel.locator('#courses summary').allTextContents(), ['Kurs 2', 'Kurs 3']);
  await click('Sırayı durdur');
  console.log('OK • eğitim, video ve SCORM slaytı çıkarma, kilitli bölümü bekleme, geri ekleme, sayaçlar ve kataloğa özel kayıt');
};

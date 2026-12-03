/* Run using Chrome for Testing. All portal and media responses are local fixtures. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const portal = 'https://uzaktanegitimkapisi.gov.tr';
const frameHost = 'https://vod2.uzaktanegitimkapisi.gov.tr';
const videoId = '10000000-0000-4000-8000-000000000001';
const storyId = '20000000-0000-4000-8000-000000000002';
const detail = '/Egitimler/Detay?Uniq=30000000-0000-4000-8000-000000000003';
const film = '/Egitimler/video?Uniq=' + videoId;
const slides = '/Egitimler/Scorm?Uniq=' + storyId;
const nextPage = '/egitimlerim?sayfa=2&siralama=1';
const user = '<button class="header-user-button">Test Kullanıcısı</button>';
const resumePrompt = `<div role="dialog"><p>Kaldığınız yerden devam etmek ister misiniz?</p>
  <button onclick="throw Error('Yanlışlıkla baştan başlatıldı')">Baştan başlat</button>
  <button onclick="document.body.dataset.resumed='yes';this.parentElement.remove()">Devam</button></div>`;

function catalog(link, title, more = '') {
  return user + '<article><h3>' + title + '</h3><a href="' + link + '">Oynat</a></article>' + more;
}
function video(second) {
  const topicLink = film + '&KonuGuid=ikinci';
  const rows = ['Giriş', 'Uygulama']
    .map((title, i) => {
      const href = i === 0 ? film + '&KonuGuid=ilk' : second ? topicLink : '#';
      return (
        '<tr><td class="' +
        (i === Number(second) ? 'active' : '') +
        '"><a class="konu-item" href="' +
        href +
        '"><div><span class="konu-number">' +
        (i + 1) +
        '-</span><div>' +
        title +
        '</div></div></a></td></tr>'
      );
    })
    .join('');
  return (
    user +
    resumePrompt +
    '<video id="CbikoPl_html5_api" muted controls src="/clip.wav"></video><table>' +
    rows +
    '</table>' +
    '<script>document.querySelector("video").addEventListener("ended",()=>{document.querySelectorAll(".konu-item")[1].href="' +
    topicLink +
    '";});</script>'
  );
}
const storyFixture = `<main>${resumePrompt}
  <div class="cs-restricted cs-viewed" data-slide-title="Tanıtım" data-ref="s0">Tanıtım</div>
  <div class="cs-restricted cs-viewed cs-selected" data-slide-title="Temel Kavramlar" data-ref="s1">Temel Kavramlar</div>
  <div class="cs-restricted" data-slide-title="Son slayt" data-ref="s2">Son slayt</div>
  <input type="range" data-ref="progressBar" min="0" max="10" value="0" disabled>
  <button id="replay">Tanıtımı tekrar oynat</button>
  <button id="next" hidden>İLERİ</button>
  <div id="choice" hidden><p>Hangi renk iki renkten oluşur?</p>
    <div role="radiogroup">${['Mavi', 'Yeşil', 'Kırmızı', 'Sarı', 'Hiçbiri'].map((name, i) => '<button role="radio" aria-checked="false" aria-label="' + name + '" value="' + i + "\" onclick=\"this.setAttribute('aria-checked','true');quizSubmit.disabled=false\">" + name + '</button>').join('')}</div>
    <button id="quizSubmit" disabled aria-label="Gönder (Ctrl+Alt+S)">GÖNDER</button></div>
  <section id="storyQuestion" hidden>
    <p>Bu uzun soru başka bir slayttaki açıklamayla ilgili olabilir mi?</p>
    <div class="slide"><div class="acc-shadow-dom">
      <div class="acc-shadow-el acc-text" id="storyStem" hidden><p>Hangi sayı çifttir?</p></div>
      <form>${['Bir', 'İki', 'Üç', 'Beş', 'Yedi']
        .map(
          (label, i) =>
            '<div class="acc-shadow-el"><input class="acc-shadow-el acc-radio" type="radio" name="sayi" value="' +
            i +
            '" aria-labelledby="label-' +
            i +
            '"><label id="label-' +
            i +
            '">' +
            label +
            '</label></div>',
        )
        .join('')}</form>
    </div></div>
    <button id="submit" aria-label="Gönder (Ctrl+Alt+S)">GÖNDER</button>
  </section>
  <div role="dialog" id="simpleFeedback" hidden><p>Doğru cevap.</p><button onclick="simpleFeedback.hidden=true;storyQuestion.hidden=false">Devam</button></div>
  <div class="acc-shadow-dom" style="opacity:0" id="feedback" hidden>
    <div role="dialog" aria-hidden="true"></div>
    <div data-represents="_player.scene.slide.other.title" aria-hidden="true"><h1>Yanlış Cevap</h1></div>
    <button data-represents="_player.scene.slide.other.button" onclick="throw Error('Başka katmandaki düğme seçildi')">Devam Ediniz</button>
    <div><div class="acc-shadow-el acc-text" data-represents="_player.scene.slide.result.title"><h1>Doğru Cevap</h1></div></div>
    <button class="acc-shadow-el acc-button" data-represents="_player.scene.slide.result.button" id="continueResult" disabled><p>Devam Ediniz</p></button>
    <form aria-hidden="true"><input type="radio"></form>
  </div>
  <script>
    const bar=document.querySelector('input'), items=document.querySelectorAll('[data-ref^="s"]');
    function play(index) {
      items.forEach((n,i)=>n.classList.toggle('cs-selected',i===index));
      items[index].classList.add('cs-viewed');
      bar.value=0;
      const timer=setInterval(()=>{
        bar.value=Number(bar.value)+1;
        if (bar.value==='10') {
          clearInterval(timer);
          if(index===0) play(1);
          else if(index===1) next.hidden=false;
          else choice.hidden=false;
        }
      },200);
    }
    replay.onclick=()=>{items[1].classList.remove('cs-viewed');play(0);};
    next.onclick=()=>{if(bar.value!=='10') throw Error('Erken slayt geçişi'); next.hidden=true;play(2);};
    quizSubmit.onclick=()=>{
      const picked=choice.querySelector('[aria-checked=true]');
      if(picked?.value!=='1' || document.body.dataset.answered) throw Error('Hatalı veya yinelenen yanıt');
      document.body.dataset.answered='yes';choice.hidden=true;simpleFeedback.hidden=false;
    };
    submit.onclick=()=>{
      if(storyQuestion.querySelector('input:checked')?.value!=='1' || document.body.dataset.storyAnswered)
        throw Error('SCORM formunda hatalı veya yinelenen yanıt');
      document.body.dataset.storyAnswered='yes';storyQuestion.hidden=true;feedback.hidden=false;
    };
    continueResult.onclick=()=>{
      if (document.body.dataset.continued) throw Error('Sonuç penceresine iki kez basıldı');
      document.body.dataset.continued='yes';
      setTimeout(()=>feedback.hidden=true,1500);
    };
  </script></main>`;

function silentWav(seconds) {
  const rate = 8000,
    size = seconds * rate;
  const buffer = Buffer.alloc(44 + size, 128);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(size + 36, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(size, 40);
  return buffer;
}

async function main() {
  const ext = path.resolve(__dirname, '../eklenti');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROME_BINARY || undefined,
    headless: true,
    args: [
      '--disable-extensions-except=' + ext,
      '--load-extension=' + ext,
      '--host-resolver-rules=MAP * ~NOTFOUND',
    ],
  });
  const errors = [],
    visited = [];
  context.setDefaultTimeout(15000);
  context.on('weberror', (e) => errors.push(String(e.error())));
  try {
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const wav = silentWav(4);
    const completedId = '70000000-0000-4000-8000-000000000007';
    const catalogPages = [];
    await context.route(/^https?:/, (route) => {
      const url = new URL(route.request().url());
      if (![portal, frameHost].includes(url.origin)) return route.abort();
      let html;
      if (url.pathname === '/clip.wav') return route.fulfill({ contentType: 'audio/wav', body: wav });
      if (['/Aioneri/size-ozel', '/egitimler', '/egitimlerim'].includes(url.pathname))
        catalogPages.push(url.pathname + ':' + (url.searchParams.get('sayfa') || '1'));
      if (url.pathname === '/Aioneri/size-ozel') {
        html =
          url.searchParams.get('sayfa') === '2'
            ? catalog(film.replace('video', 'Detay'), 'Video eğitimi')
            : catalog(
                '/Egitimler/Detay?Uniq=' + completedId,
                'Önerilen eski eğitim',
                '<a href="?sayfa=2">2</a>',
              );
      } else if (url.pathname === '/egitimler' && url.search)
        html = catalog(detail, 'Katılım gereken eğitim');
      else if (url.pathname === '/egitimler')
        html = catalog(
          slides,
          'Etkileşimli eğitim',
          '<a href="' + nextPage + '">2</a><a href="' + detail + '">Ayrıntı</a>',
        );
      else if (url.pathname === '/egitimlerim')
        html =
          url.searchParams.get('sayfa') === '3'
            ? user + '<a href="/bilgilerim/certegt/' + completedId + '">Sertifikayı Görüntüle</a>'
            : catalog(film, 'Video eğitimi', '<a href="?sayfa=3">3</a>');
      else if (url.pathname === '/Egitimler/Detay')
        html = user + '<a href="' + detail.replace('Detay', 'video') + '">Eğitime Katıl</a>';
      else if (url.pathname === '/Egitimler/video' && url.search === new URL(detail, portal).search)
        html =
          user +
          `<h2>Tek video</h2><video id="CbikoPl_html5_api" controls muted src="/clip.wav"></video>
          <button onclick="manualFeedback.hidden=false">Yanıtımı gönder</button>
          <button onclick="throw Error('Sonuç penceresi dışındaki düğmeye basıldı')">Devam Ediniz</button>
          <div role="dialog" id="manualFeedback" hidden><h2>Yanlış Cevap</h2>
            <button onclick="manualFeedback.hidden=true;document.body.dataset.continued='yes'">Devam Ediniz</button>
          </div>`;
      else if (url.pathname === '/Egitimler/video')
        html = video(url.searchParams.get('KonuGuid') === 'ikinci');
      else if (url.pathname === '/Egitimler/Scorm')
        html = user + '<a href="' + slides.replace('Scorm', 'ScormV2') + '">Eğitimi aç</a>';
      else if (url.pathname === '/Egitimler/ScormV2')
        html =
          user +
          '<iframe id="ScoFrame" src="' +
          frameHost +
          '/LiveApp/streams/SCORM/test/story.html"></iframe>';
      else if (url.origin === frameHost) html = storyFixture;
      else return route.abort();
      visited.push(url.pathname);
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    });
    const page = context.pages()[0];
    const panel = await context.newPage();
    await panel.goto(new URL('panel.html', worker.url()).href);
    await page.goto(portal + '/egitimler');
    await page.bringToFront();
    // Exercise the popup document against a foreground portal tab as Chrome does.
    async function clickMain(expected) {
      await panel.evaluate(() => refresh());
      assert.equal(await panel.locator('#mainAction').innerText(), expected);
      await panel.evaluate(() => document.querySelector('#mainAction').click());
    }
    await panel.locator('#includeDetails').evaluate((e) => (e.checked = false));
    await clickMain('Sırayla izlemeye başla');
    await page.waitForURL('**/Egitimler/video?*');
    assert.deepEqual(catalogPages.slice(-5), [
      '/Aioneri/size-ozel:1',
      '/Aioneri/size-ozel:2',
      '/egitimler:1',
      '/egitimlerim:2',
      '/egitimlerim:3',
    ]);
    assert.doesNotMatch(await panel.locator('#courses').innerText(), /Önerilen eski eğitim/);
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.1);
    assert.equal(await page.locator('body').getAttribute('data-resumed'), 'yes');
    await clickMain('Sırayı durdur');
    await page.waitForFunction(() => document.querySelector('video').paused);
    const position = await page.locator('video').evaluate((v) => v.currentTime);
    await panel.waitForFunction(
      () => document.querySelector('#mainAction').textContent === 'Sıraya devam et',
    );
    assert.equal(await panel.locator('#done').textContent(), '0');
    await clickMain('Sıraya devam et');
    await page.waitForFunction((t) => document.querySelector('video').currentTime > t + 0.1, position);
    await page.waitForURL('**/*KonuGuid=ikinci', { timeout: 15000 });
    console.log('OK • gerçek medya bitişi, bölüm sırası ve durdurup sürdürme');
    await page.waitForURL('**/*ScormV2*', { timeout: 15000 });
    const row = (title) =>
      panel
        .locator('#courses li')
        .filter({ has: panel.getByText(title, { exact: true }) })
        .locator('small');
    await row('Tanıtım').filter({ hasText: 'Ziyaret edildi' }).waitFor();
    await row('Temel Kavramlar').filter({ hasText: 'İzleniyor' }).waitFor();
    assert.equal(await row('Son slayt').textContent(), 'Kalan');
    assert.equal(await panel.locator('#done').textContent(), '2');
    await page.frameLocator('#ScoFrame').getByRole('button', { name: 'Tanıtımı tekrar oynat' }).click();
    await row('Tanıtım').filter({ hasText: '✓ Tamamlandı' }).waitFor();
    await panel.waitForFunction(() => document.querySelector('#note').textContent.includes('bir yanıt'));
    assert.equal(await panel.locator('#done').textContent(), '4');
    assert.equal(
      await page.frameLocator('#ScoFrame').locator('body').getAttribute('data-resumed'),
      'yes',
    );
    // Simulate the optional-permission prompt and Google response only in this offline Chrome profile.
    await worker.evaluate(() => {
      chrome.permissions.contains = async () => true;
      globalThis.aiCalls = [];
      globalThis.fetch = async (url, init) => {
        if (!url.startsWith('https://generativelanguage.googleapis.com/v1beta/models/'))
          throw Error('Beklenmeyen hedef');
        aiCalls.push(JSON.parse(JSON.parse(init.body).contents[0].parts[0].text));
        if (aiCalls.length === 1) return new Response('{}', { status: 429 });
        if (aiCalls.length === 2)
          await new Promise((resolve) => {
            globalThis.releaseAnswer = resolve;
          });
        return Response.json({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"secim":2}' }] } }],
        });
      };
    });
    async function enableGemini() {
      await panel.evaluate(() => {
        chrome.permissions.request = async () => true;
        document.querySelector('#aiKey').value = 'test-only';
        document.querySelector('#aiForm').requestSubmit();
      });
      await panel.waitForFunction(() => document.querySelector('#aiState').textContent === 'Açık');
    }
    async function disableGemini() {
      await panel.evaluate(() => document.querySelector('#aiDisable').click());
      await panel.waitForFunction(() => document.querySelector('#aiState').textContent === 'Kapalı');
    }
    await enableGemini();
    await panel.waitForFunction(() =>
      document.querySelector('#note').textContent.includes('kotası doldu'),
    );
    assert.equal(await worker.evaluate(() => aiCalls.length), 1);
    await disableGemini();
    await enableGemini();
    await panel.waitForFunction(() =>
      document.querySelector('#note').textContent.includes('Gemini yanıtı bekleniyor'),
    );
    await disableGemini();
    await worker.evaluate(() => releaseAnswer());
    assert.equal(
      await page.frameLocator('#ScoFrame').locator('[role=radio][aria-checked=true]').count(),
      0,
    );
    await enableGemini();
    await panel.waitForFunction(() =>
      document.querySelector('#note').textContent.includes('soru metni okunamadı'),
    );
    assert.equal(await worker.evaluate(() => aiCalls.length), 3);
    await page
      .frameLocator('#ScoFrame')
      .locator('#storyStem')
      .evaluate((el) => {
        el.hidden = false;
      });
    await panel.waitForFunction(() =>
      document.querySelector('#note').textContent.includes('Devam düğmesinin etkinleşmesi'),
    );
    assert.equal(await panel.locator('#done').textContent(), '4');
    await page
      .frameLocator('#ScoFrame')
      .locator('#continueResult')
      .evaluate((el) => {
        el.disabled = false;
      });
    await panel
      .waitForFunction(() => document.querySelector('#done').textContent === '5', null, {
        timeout: 20000,
      })
      .catch(async (err) => {
        console.error(await panel.locator('main').innerText(), visited);
        throw err;
      });
    await panel.waitForFunction(() =>
      document.querySelector('#note').textContent.includes('tüm bölümler tamamlandı'),
    );
    assert.equal(await panel.locator('#left').textContent(), '0');
    assert.equal(await panel.locator('#total').textContent(), '2 eğitim · 5 bölüm');
    await panel.locator('[data-filter=done]').evaluate((b) => b.click());
    await panel.waitForFunction(() => document.querySelectorAll('#courses li').length === 5);
    await panel.locator('[data-filter=left]').evaluate((b) => b.click());
    await panel.waitForFunction(() => document.querySelectorAll('#courses li').length === 0);
    assert(visited.includes('/egitimlerim'));
    assert.equal(visited.filter((p) => p === '/Egitimler/video').length, 2);
    assert.deepEqual(errors, []);
    assert.equal(await worker.evaluate(() => aiCalls.length), 4);
    assert.deepEqual(await worker.evaluate(() => aiCalls[0]), {
      soru: 'Hangi renk iki renkten oluşur?',
      secenekler: ['Mavi', 'Yeşil', 'Kırmızı', 'Sarı', 'Hiçbiri'],
    });
    assert.deepEqual(await worker.evaluate(() => aiCalls[3]), {
      soru: 'Hangi sayı çifttir?',
      secenekler: ['Bir', 'İki', 'Üç', 'Beş', 'Yedi'],
    });
    assert.equal(
      await page.frameLocator('#ScoFrame').locator('body').getAttribute('data-story-answered'),
      'yes',
    );
    assert.equal(
      await page.frameLocator('#ScoFrame').locator('body').getAttribute('data-continued'),
      'yes',
    );
    await disableGemini();
    console.log(
      'OK • önceki ziyaret, izlenen slayt, kilitli slayda doğal geçiş, soru, kalıcı kayıt ve filtreler',
    );
    assert(!visited.includes('/Egitimler/Detay'));
    await page.goto(portal + '/egitimler?katilim=1');
    await page.bringToFront();
    await panel.evaluate(() => (document.querySelector('#includeDetails').checked = true));
    await clickMain('Sırayla izlemeye başla');
    await page.waitForURL(portal + detail.replace('Detay', 'video'));
    await page.getByRole('button', { name: 'Yanıtımı gönder' }).click();
    await page.waitForFunction(() => document.body.dataset.continued === 'yes');
    await panel.waitForFunction(
      () =>
        document.querySelector('#done').textContent === '1' &&
        document.querySelector('#note').textContent.includes('tüm bölümler tamamlandı'),
      null,
      { timeout: 20000 },
    );
    assert(visited.includes('/Egitimler/Detay'));
    assert.deepEqual(errors, []);
    console.log('OK • Devam Ediniz, elle verilen yanıt sonrası devam ve tek videolu eğitim');

    // Storyline can advance its slider while its full-slide MP4 stays paused at zero.
    const retryCatalog = portal + '/egitimler?oynatma=1';
    const stalledCourse = '/Egitimler/ScormV2?Uniq=40000000-0000-4000-8000-000000000004';
    await page.route(retryCatalog, (r) =>
      r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: catalog(stalledCourse, 'Slayt videosu'),
      }),
    );
    await page.route(frameHost + '/LiveApp/streams/SCORM/test/story.html', (r) =>
      r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `
      <div class="cs-selected cs-viewed" data-slide-title="Video" data-ref="film">Video</div>
      <div id="slide-window"><div class="slide-object-video shown" aria-hidden="true">
        <video width="320" height="180" preload="auto" muted src="/clip.wav"></video>
      </div></div>
      <input id="bar" type="range" data-ref="progressBar" max="4000" value="0" disabled>
      <button id="play-pause" aria-label="Duraklat (Ctrl+Alt+P)">Oynat / Duraklat</button>
      <script>
        const video = document.querySelector('video'), toggle = document.querySelector('button');
        let clicks = 0;
        setInterval(() => { if (toggle.ariaLabel.startsWith('Duraklat')) bar.value = Math.min(4000, Number(bar.value) + 100); }, 100);
        toggle.onclick = () => {
          document.body.dataset.clicks = ++clicks;
          if (toggle.ariaLabel.startsWith('Duraklat')) {
            toggle.ariaLabel = 'Oynat (Ctrl+Alt+P)'; video.pause();
          } else {
            toggle.ariaLabel = 'Duraklat (Ctrl+Alt+P)'; video.play();
          }
        };
      </script>`,
      }),
    );
    await page.goto(retryCatalog);
    await clickMain('Sırayla izlemeye başla');
    await page.waitForURL(portal + stalledCourse);
    const filmFrame = await (await page.waitForSelector('#ScoFrame')).contentFrame();
    await filmFrame.waitForFunction(() => Number(document.querySelector('#bar')?.value) === 4000);
    assert.equal(await filmFrame.locator('video').evaluate((v) => v.currentTime), 0);
    assert.equal(await panel.locator('#done').textContent(), '0');
    assert.doesNotMatch(await panel.locator('#note').textContent(), /oynatılıyor/i);
    assert.equal(await row('Video').textContent(), 'Bekliyor');
    await filmFrame.waitForFunction(() => document.querySelector('video').currentTime > 0.5);
    assert.equal(await filmFrame.locator('body').getAttribute('data-clicks'), '2');
    await row('Video').filter({ hasText: 'İzleniyor' }).waitFor();
    await panel.waitForFunction(
      () =>
        document.querySelector('#done').textContent === '1' &&
        document.querySelector('#note').textContent.includes('tüm bölümler tamamlandı'),
    );
    assert.deepEqual(errors, []);
    console.log('OK • slayt %100 iken duran medya, oyuncu üzerinden toparlama ve gerçek video bitişi');

    const auditCatalog = portal + '/egitimler?sayim=1';
    const auditCourse = '/Egitimler/ScormV2?Uniq=50000000-0000-4000-8000-000000000005';
    const unknownCourse = '/Egitimler/video?Uniq=60000000-0000-4000-8000-000000000006';
    await page.route(auditCatalog, (r) =>
      r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: catalog(auditCourse, 'Sayaç denetimi', catalog(unknownCourse, 'Sıradaki eğitim')),
      }),
    );
    await page.route(frameHost + '/LiveApp/streams/SCORM/test/story.html', (r) =>
      r.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `
        <div id="menu">
          <div id="first" class="cs-selected cs-viewed" data-slide-title="Film" data-ref="_player.scene.a"></div>
          <div id="second" data-slide-title="Son bölüm" data-ref="_player.scene.b"></div>
        </div>
        <div id="slide-window"><div id="stage" class="slide cs-a">
          <video id="hiddenClip" hidden muted src="/clip.wav"></video>
          <video id="movie" width="300" height="120" muted preload="auto" src="/clip.wav"></video>
          <span>Oynatıcı</span>
        </div></div>
        <input id="bar" type="range" data-ref="progressBar" max="4050" value="900">
        <button id="play">Filmi oynat</button>
        <div id="quiz" role="dialog" hidden>Bir seçenek belirleyin.</div>
        <script>
          const firstRow = document.querySelector('#first');
          menu.append(second.cloneNode(true));
          hiddenClip.play();
          play.onclick = () => movie.play();
          movie.onended = () => {
            firstRow.remove();
            movie.hidden = true;
            stage.className = 'slide cs-quiz';
            quiz.hidden = false;
            bar.value = bar.max;
          };
        </script>`,
      }),
    );
    await page.goto(auditCatalog);
    await panel.locator('[data-filter=all]').evaluate((b) => b.click());
    await clickMain('Sırayla izlemeye başla');
    await page.waitForURL(portal + auditCourse);
    const auditFrame = await (await page.waitForSelector('#ScoFrame')).contentFrame();
    await auditFrame.waitForFunction(() => document.querySelector('#hiddenClip')?.ended);
    assert.equal(await panel.locator('#done').textContent(), '0');
    assert.equal(await panel.locator('#left').textContent(), '2');
    assert.match(await panel.locator('#coverage').textContent(), /1 eğitimin bölüm sayısı/);
    await auditFrame.getByRole('button', { name: 'Filmi oynat' }).click();
    await auditFrame.locator('#quiz').waitFor();
    await row('Film').filter({ hasText: 'Tamamlandı' }).waitFor();
    assert.equal(await panel.locator('#done').textContent(), '1');
    assert.equal(await panel.locator('#left').textContent(), '1');
    assert.equal(await row('Son bölüm').textContent(), 'Kalan');
    await panel.locator('[data-filter=done]').evaluate((b) => b.click());
    await panel.waitForFunction(() => document.querySelectorAll('#courses li').length === 1);
    await clickMain('Sırayı durdur');
    await clickMain('Sıraya devam et');
    await panel.waitForFunction(() => document.querySelector('#note').textContent.includes('bekliyor'));
    assert.equal(await panel.locator('#done').textContent(), '1');

    // The player can replace its stage just before the full movie's native ended event.
    await page.route(frameHost + '/long.wav', (r) =>
      r.fulfill({ contentType: 'audio/wav', body: silentWav(100) }),
    );
    await auditFrame.evaluate(async () => {
      quiz.hidden = true;
      stage.className = 'slide cs-b';
      document.querySelector('#second').className = 'cs-selected cs-viewed';
      bar.max = '100000';
      bar.value = '0';
      movie.onended = () => {
        throw Error('Slayt doğal medya bitişinden önce değişmeliydi');
      };
      movie.onloadedmetadata = () => {
        movie.currentTime = 98;
      };
      movie.onseeked = () => movie.play();
      const clock = setInterval(() => {
        bar.value = String(movie.currentTime * 1000);
        if (movie.currentTime < 99.65 || movie.paused) return;
        clearInterval(clock);
        movie.pause();
        movie.hidden = true;
        stage.className = 'slide cs-feedback';
        bar.value = '0';
        quiz.hidden = false;
      }, 40);
      movie.hidden = false;
      movie.src = URL.createObjectURL(await (await fetch('/long.wav')).blob());
    });
    await auditFrame.locator('#quiz').waitFor();
    await panel.waitForFunction(() => document.querySelector('#done').textContent === '2');
    assert.equal(await panel.locator('#left').textContent(), '0');
    await clickMain('Sırayı durdur');
    await clickMain('Sıraya devam et');
    assert.equal(page.url(), portal + auditCourse);
    await auditFrame.evaluate(() => {
      quiz.hidden = true;
      stage.className = 'slide cs-b';
    });
    await page.waitForURL(portal + unknownCourse);
    await clickMain('Sırayı durdur');
    assert.deepEqual(errors, []);
    console.log(
      'OK • görünmeyen video, soru açılırken biten film, eksik/yinelenen menü, bilinmeyen eğitim ve kalıcı sayaç',
    );

    const group = portal + '/Program/Grup/57';
    const secondGroup = portal + '/Program/Grup/58';
    const groupVideo = '/Egitimler/video?Uniq=80000000-0000-4000-8000-000000000008';
    const groupDetail = '/Egitimler/Detay?Uniq=90000000-0000-4000-8000-000000000009';
    const programPages = [];
    function card(link, title) {
      return '<li><div class="ProgEgitimListe"><div class="EgitimListeText">' + title +
        '</div><a href="' + link + '">Aç</a></div></li>';
    }
    await context.route(portal + '/Program/Grup/**', (request) => {
      const url = new URL(request.request().url());
      programPages.push(url.href);
      let body = user;
      if (url.pathname.endsWith('/57')) {
        body += card(groupVideo, 'Program videosu') + card(film, 'Tamamlanmış video');
        body += '<aside><a href="' + unknownCourse + '">Başka eğitim</a></aside>';
        body += url.searchParams.has('sayfa')
          ? card(groupDetail, 'Program ayrıntısı')
          : '<a href="/egitimler?sayfa=2">Genel</a><a href="/Program/Grup/58?sayfa=2">Başka grup</a>' +
            '<a href="?alan=diger&sayfa=2">Başka filtre</a><a href="?sayfa=2">2</a>';
      } else body += card(film, 'Tamamlanmış video');
      return request.fulfill({ contentType: 'text/html; charset=utf-8', body });
    });
    await context.route(portal + groupVideo, (request) =>
      request.fulfill({ contentType: 'text/html; charset=utf-8', body: user }));
    async function enterCatalog(value) {
      await panel.locator('#catalogUrl').evaluate((input, url) => {
        input.value = url;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
    }
    await page.goto('about:blank');
    await page.bringToFront();
    await panel.locator('[data-filter=all]').evaluate((b) => b.click());
    await enterCatalog(portal + film);
    await clickMain('Sırayla izlemeye başla');
    await panel.locator('#note.error').waitFor();
    assert.equal(programPages.length, 0);
    const generalBeforeProgram = catalogPages.length;
    await enterCatalog(group + '?alan=isg&sayfa=4');
    const opened = context.waitForEvent('page');
    await clickMain('Sırayla izlemeye başla');
    const programTab = await opened;
    await programTab.waitForURL(portal + groupVideo);
    assert.equal(page.url(), 'about:blank');
    assert.deepEqual(programPages, [group + '?alan=isg', group + '?sayfa=2&alan=isg']);
    assert.equal(catalogPages.length, generalBeforeProgram);
    await panel.evaluate(() => refresh());
    assert.deepEqual(await panel.locator('#courses summary').allTextContents(), ['Program videosu', 'Program ayrıntısı']);
    await clickMain('Sırayı durdur');
    await panel.reload();
    await programTab.bringToFront();
    await panel.evaluate(() => refresh());
    assert.equal(await panel.locator('#catalogUrl').inputValue(), group + '?alan=isg');
    await clickMain('Sıraya devam et');
    await clickMain('Sırayı durdur');
    assert.equal(programPages.length, 2);
    await enterCatalog(secondGroup);
    await clickMain('Sırayla izlemeye başla');
    await programTab.waitForURL(secondGroup);
    await panel.waitForFunction(() => document.querySelector('#note').textContent.includes('eğitim bulunamadı'));
    assert.equal(catalogPages.length, generalBeforeProgram);
    assert.equal(await panel.locator('#courses summary').count(), 0);
    await enterCatalog('');
    await clickMain('Sırayla izlemeye başla');
    await programTab.waitForURL('**/egitimlerim?sayfa=3');
    await panel.waitForFunction(() => document.querySelector('#note').textContent.includes('eğitim bulunamadı'));
    assert.deepEqual(catalogPages.slice(generalBeforeProgram), [
      '/Aioneri/size-ozel:1', '/Aioneri/size-ozel:2', '/egitimler:1', '/egitimlerim:2', '/egitimlerim:3',
    ]);
    const beforeRecommended = catalogPages.length;
    await enterCatalog(portal + '/Aioneri/size-ozel');
    await clickMain('Sırayla izlemeye başla');
    await programTab.waitForURL('**/Aioneri/size-ozel?sayfa=2');
    await panel.waitForFunction(() => document.querySelector('#note').textContent.includes('eğitim bulunamadı'));
    assert.deepEqual(catalogPages.slice(beforeRecommended), ['/Aioneri/size-ozel:1', '/Aioneri/size-ozel:2']);
    assert.deepEqual(errors, []);
    console.log('OK • program bağlantısı, kapsam ve filtreler, durdurup sürdürme, liste değiştirme ve varsayılan sıra');
    await require('./siradan-cikarma.cjs')({ page: programTab, panel, silentWav });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

# Ders Sırası

**Ders Sırası**, Aykut Bilişim Teknolojileri tarafından Uzaktan Eğitim Kapısı için geliştirilen bir Chrome eklentisidir. Kataloğunuzdaki eğitimleri sırayla açar, video veya SCORM slaytı bittiğinde sonraki bölüme geçer. Eklenti panelinden hangi bölümü izlediğinizi, hangilerini tamamladığınızı ve kaç bölüm kaldığını görebilirsiniz.

## Kurulum

Masaüstünde **Chrome 120 veya üzeri** gerekir. Eklenti klasörü doğrudan tarayıcıya yüklenebilir.

1. GitHub’da **Code → Download ZIP** ile kaynak kodu indirin veya depoyu klonlayın. ZIP indirdiyseniz kalıcı bir klasöre çıkarın.
2. Chrome’un adres çubuğuna `chrome://extensions` yazın ve **Geliştirici modu** seçeneğini açın.
3. **Paketlenmemiş öğe yükle** düğmesine basıp projenin içindeki **`eklenti/`** klasörünü seçin. Seçtiğiniz klasörün içinde `manifest.json` bulunmalıdır.
4. Açık eğitim sekmesini bir kez yenileyin. Chrome’un uzantılar menüsünden **Ders Sırası** panelini açın.

**Sürüm paketinden kurulum.** Elinizde `Ders-Sirasi-1.4.0.zip` varsa paketi çıkarın. Üçüncü adımda, doğrudan içinden çıkan `manifest.json` dosyasının bulunduğu klasörü seçin.

Güncelleme sırasında kayıtlarınızı korumak için yeni dosyaları kurulu eklentiyle aynı klasöre yerleştirin. İki bölüm arasında `chrome://extensions` sayfasında eklentiyi yeniden yükleyin, ardından eğitim sekmesini yenileyin. [Ayrıntılı kurulum kılavuzu](KURULUM.txt)

## İlk eğitimi başlatma

1. Portalda oturum açın. Belirli bir programı izlemek için paneldeki **Katalog bağlantısı (isteğe bağlı)** alanına listenin adresini yapıştırın. Örneğin [Temel İş Sağlığı ve Güvenliği programı](https://uzaktanegitimkapisi.gov.tr/Program/Grup/57).
2. **Sırayla izlemeye başla** düğmesine basın. Bağlantı girdiğinizde eklenti yalnızca o listenin sayfalarını tarar ve eğitimleri listedeki sırayla açar. Alanı boş bırakarak **Size Özel** veya genel katalogdan başlatırsanız önce öneriler, ardından genel kataloğun tüm sayfaları taranır. [Size Özel eğitimler](https://uzaktanegitimkapisi.gov.tr/Aioneri/size-ozel) · [Genel katalog](https://uzaktanegitimkapisi.gov.tr/egitimler)
3. Ara vermek için **Sırayı durdur** düğmesine basın. Daha sonra aynı ders sekmesinde veya katalogda **Sıraya devam et** ile devam edin. Yarım kalan bir SCORM dersi kaldığınız yerden sürdürmeyi önerirse eklenti **Devam** seçeneğini kullanır.

Bir eğitim sıraya yalnızca bir kez girer. Portalda sertifikası veya “Eğitime Tekrar Katıl” işareti bulunan eğitimler ile eklentide tamamlanan eğitimler yeni sıraya eklenmez. Katılım gerektiren eğitimleri dahil etmek için paneldeki kutu varsayılan olarak işaretlidir. Durdurulan bir sırada bağlantıyı değiştirip başlattığınızda yeni listenin sırası oluşturulur. Önceki bölüm kayıtlarınız korunur.

## Sıradan eğitim veya video çıkarma

Panelde **Eğitim sırası** altında eğitim adının yanındaki **Çıkar** düğmesi eğitimin tamamını sıradan çıkarır. Tek bir videoyu veya SCORM slaytını çıkarmak için eğitim adını açıp ilgili bölümün yanındaki **Çıkar** düğmesine basın. **Çıkarılanlar** filtresinden öğeyi **Geri ekle** ile eski sırasına alabilirsiniz.

Sayaçlar sırada seçili bölümleri gösterir. İzleme geçmişiniz saklanır. Seçimler aynı portal hesabında ve aynı katalog yeniden tarandığında da geçerlidir. Oynatılan bölümü çıkarırsanız eklenti sıradaki seçili bölüme geçer. Portal sonraki bölümün kilidini henüz açmadıysa oynatma bekler. Önceki bölümü geri ekleyerek devam edebilirsiniz.

## İzleme durumu

<img src="docs/izleme-paneli.png" width="360" alt="Örnek panelde dört bölümden biri tamamlanmış, biri izleniyor ve ikisi sırada bekliyor.">

| Paneldeki durum | Nasıl okunur? |
| --- | --- |
| **Tamamlandı** | Eklenti bölümün bitişini veya kilitli sonraki slayda doğal geçişi gözlemledi. Standart video oynatıcısında portalın tamamlandı işareti de dikkate alınır. |
| **İzleniyor / Bekliyor** | Sıradaki etkin bölümdür. Video yüklenirken, durduğunda veya oynatıcı bir seçim beklerken panelde durum mesajı görünür. |
| **Ziyaret edildi** | SCORM menüsü bölümün daha önce açıldığını gösterir. Bitiş doğrulanana kadar bölüm kalan sayısına dahildir. |
| **Kalan** | Bilinen bölümler arasında tamamlanma kaydı bekleyenlerin toplamıdır. Eğitimler açılıp bölüm listeleri okundukça toplam güncellenir. |

Örnekteki **3 kalan** bölüm, o anda izlenen *Klasör yapısı* ile sıradaki iki bölümü kapsar. Bu sayaçlar Chrome profilinizdeki izleme kaydını gösterir. Resmî tamamlama ve sertifika durumunu portalda görebilirsiniz.

## Gemini ile soru yanıtlama

Bu özellik isteğe bağlıdır. Etkinleştirmek için panelde **Soru yanıtlama · Gemini** bölümünü açın, kendi API anahtarınızı girin ve **Otomatik yanıtı aç** düğmesine basın. Chrome, Google API alan adına bağlanmak için izin ister. [Google AI Studio’da anahtar oluştur](https://aistudio.google.com/apikey)

Özellik açıkken eklenti, okuyabildiği tek seçimli sorunun metnini ve seçeneklerini Google’a gönderir. Model bir seçenek belirlerse eklenti bu seçeneği işaretleyip gönderir. Yanıt hatalı olabilir. Kota dolarsa veya soru okunamazsa yanıtı oynatıcıdan kendiniz verebilirsiniz. Kullanım kotası ve ücretlendirme Google projenizin planına bağlıdır. [Gemini API fiyatlandırması](https://ai.google.dev/gemini-api/docs/pricing)

## Veriler ve izinler

- Eğitim sırası ve bölüm durumları `chrome.storage.local` içinde tutulur. Aynı Chrome profilindeki kayıtlar, portalda görünen kullanıcı adından cihazda türetilen bir özetle ayrılır.
- Eklenti katalog ve ders sayfalarında, ayrıca portalın alt alan adlarından sunulan SCORM oynatıcılarında çalışır. Google API bağlantısı, kullanıcı Gemini özelliğini etkinleştirdiğinde istenir.
- Gemini anahtarı `chrome.storage.session` içinde, o Chrome oturumu boyunca tutulur. Panelde **Kapat ve anahtarı sil** seçeneğiyle anahtarı hemen silebilirsiniz.

## Geliştirme ve test

Eklenti, Manifest V3 ve düz JavaScript kullanır. Oynatıcı entegrasyonları, arka plan işlemleri ve panel [eklenti/](eklenti/) altında yer alır.

Tarayıcı testlerini çalıştırmak için proje kökünde **Node.js 20 veya üzeri** ve npm kullanın.

```sh
npm ci
npx playwright install chromium
npm test
```

Testler geçici bir tarayıcı profilinde yerel örnek dersleri ve benzetilmiş Gemini yanıtlarını kullanır. Senaryolar video bitişini, SCORM geçişlerini, soru sonrası devamı, durdurup sürdürmeyi ve bölüm sayaçlarını kapsar. [Test senaryoları](tests/akisi-dogrula.cjs)

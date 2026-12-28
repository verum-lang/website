---
sidebar_position: 4
title: Verum Studio
description: "Yerel ve uzak düğümlerde Verum düzenleme, etkileşimli VBC hata ayıklama, Proof Infoview, CBGR yükseltmesi, kontrol noktaları ve denetimli ajan iş birliği için tarayıcı tabanlı grafik çalışma alanı."
locale: "tr"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/tr/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio, tarayıcınızda bir çalışma alanı açar. Verum kaynak kodunu düzenleyin,
bir betik çalıştırın, bir modülü denetleyin ya da bir teoremi veya sonlu fonksiyon
sözleşmesini kontrol ederken kaynak kodu ve sonuçları bir arada görünür tutun. Yan
yana Koyu (Dark) ve Açık (Light) tema ekran görüntüleriyle görsel bir tur için
**[Verum Studio genel bakış](/tr/studio)** sayfasına bakın.

<StudioShot view="workspace" hydrate="visible" locale="tr" />

## 5 dakikalık Studio turu {#five-minute-studio-tour}

Verum Studio'da yeni misiniz? Başlatmadan canlı hata ayıklamaya ve kanıt incelemeye geçmek için şu beş adımı izleyin:

1. **Başlatın:** `verum studio ./my-project` (veya bağımsız `verum-studio --workspace ./my-project`) komutunu çalıştırın ve terminalinize yazdırılan belirteçli `http://127.0.0.1:<port>/#<token>` URL'sini açın.
2. **Düzenleyin ve denetleyin:** çalışma alanı ağacında herhangi bir `.vr` dosyasını açın; tanılamalar, üzerine gelme türleri ve tamamlama paylaşılan derleyici ve LSP dizini üzerinde çalışır.
3. **VBC'yi çalıştırın veya hata ayıklayın:** çıktı panelinde stdout/stderr akışını görmek için Çalıştır'ı tetikleyin ya da bir kenar boşluğu kesme noktası ayarlayıp çerçeveleri ve yerel değişkenleri incelemek için etkileşimli VBC hata ayıklayıcısını başlatın.
4. **Kanıtları ve CBGR'yi inceleyin:** Proof Infoview yükümlülüklerini ve CBGR katman yükseltme ipuçlarını yan yana görüntülemek için imleci bir `theorem`, `requires`/`ensures` sözleşmesi veya referans üzerine getirin.
5. **Kontrol noktası alın ve gözden geçirin:** büyük yeniden düzenlemelerden veya gözden geçirilen ajan düzenlemelerinden önce bir çalışma alanı kontrol noktası yakalayın, ardından doğrudan kontrol noktaları bölmesinden farkı görüntüleyin veya geri yükleyin.

## Çalışma alanı başlatma {#start-a-workspace}

Verum deposundan bağımsız Studio ana bilgisayarını (host) ve kaynak kanıt işçisini
derleyin:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

İşlem tarafından yazdırılan URL'yi açın. Bu URL oturum kimlik bilgisini
içerir; gizli tutun. Düzenleyici varlıkları paketli olarak gelir; bu nedenle
düzenleme ve yerel yürütme için bir CDN veya çalışan bir Node.js hizmetine
gerek yoktur. Studio'yu uzak bir geliştirme, derleme veya GPU düğümünde barındırmak
için `--host` ve `--port` parametrelerini geçirin (aşağıdaki
[Yerel ve uzak düğüm barındırma](#local-and-remote-node-hosting) bölümüne bakın).

Belirteç (token) olmadan Studio bir bağlantı sayfası gösterir. Çalışma alanı
yalnızca sunucu kimlik bilgisini kabul ettikten sonra açılır; Escape tuşu bu
adımı atlamaz. Belirteç geçerli tarayıcı sekmesinde saklanır ve her API
isteğinde doğrulanır. Reddedilen oturum erişimi, düzenleyici taslağınızı
koruyarak çalışma alanını yeniden kilitler.

Studio'yu içeren CLI derlemeleri ayrıca `verum studio [WORKSPACE]` komutunu
ve takma adı olan `verum playground` komutunu sunar. Yerel sağlayıcı
çalıştırılabilir dosyasını seçmek için `--codex` veya `--agy`, kaynak kanıt
işçisini seçmek için `--proof` kullanın. Studio varsayılan çalıştırılabilir
dosya adlarını `PATH` üzerinde arar.

### Yerel ve uzak düğüm barındırma {#local-and-remote-node-hosting}

Hem `verum studio [WORKSPACE]` (takma ad `verum playground`) hem de bağımsız
`verum-studio`, tek ana bilgisayarlı yerel oturumların yanı sıra uzak geliştirme,
derleme veya GPU sunucularında barındırmayı da destekler:

| CLI bayrağı | Ortam değişkeni | Varsayılan | Amaç |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Bağlanılacak arabirim IP'si veya ana bilgisayar adı (`127.0.0.1`, `::1`, `0.0.0.0`, `::` ya da belirli bir LAN / WireGuard / Tailscale IP'si). |
| `--port <PORT>` | — | `0` | Uzak düğümler, ters vekiller (reverse proxy) veya kapsayıcılar için açık TCP dinleme bağlantı noktası (`0` uygun bir bağlantı noktası seçer). |
| `--public-origin <ORIGIN>` (tekrarlanabilir) | `VERUM_STUDIO_PUBLIC_ORIGIN` (virgülle ayrılmış) | *(yok)* | Bir HTTPS ters vekili arkasında izin verilen `Host` ve `Origin` üstbilgilerini sabitler (ör. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(üretilir)* | İsteğe bağlı önceden paylaşılan oturum belirteci (`>= 24` yazdırılabilir, boşluk içermeyen karakter). Belirtilmediğinde Studio başlangıçta yeni bir 256 bit CSPRNG belirteci üretir. |

Varsayılan olarak Studio, katı DNS yeniden bağlama (DNS-rebinding) korumasıyla
`127.0.0.1` adresine bağlanır ve hem `127.0.0.1:<port>` hem de `localhost:<port>`
isteklerini kabul eder; bu da SSH bağlantı noktası yönlendirmesi üzerinden
doğrudan çalışır.

**1. SSH bağlantı noktası yönlendirmesi (varsayılan geri döngü bağlaması):**

```bash
# Uzak düğümde
verum studio /srv/project --port 7788

# Yerel makinenizde
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Yerel tarayıcınızda yazdırılan `http://127.0.0.1:7788/...` (veya `http://localhost:7788/...`)
URL'sini açın.

**2. Doğrudan WireGuard veya Tailscale arabirimi bağlaması:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

`--public-origin` olmadan geri döngü dışı belirli bir IP'ye bağlandığında Studio,
`Host` değerini o arabirime sabitler ve tarayıcı `Origin` üstbilgilerinin aynı
ana bilgisayar ve bağlantı noktasıyla eşleşmesini zorunlu kılar.

**3. HTTPS ters vekil (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio hem `Host` hem de `Origin` değerlerini bildirilen genel kökenlere sabitler
ve ters vekillerin canlı güncellemeleri arabelleğe almadan iletmesi için
Server-Sent Events akışında (`GET /events`) otomatik olarak `X-Accel-Buffering: no`
gönderir.

**4. Kapsayıcılar veya uzak düğümler için joker arabirim bağlaması (`0.0.0.0` veya `::`):**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

`--public-origin` olmadan joker bir adrese bağlandığında Studio, tarayıcı `Origin`
değerinin aynı ana bilgisayar ve bağlantı noktasıyla eşleşmesi koşuluyla sözdizimsel
olarak geçerli tüm `Host` üstbilgilerini kabul eder. `Host` ve `Origin` değerlerini
belirli genel uç noktalarla sınırlandırmak istediğinizde `--public-origin` ekleyin.
Başlangıçta Studio belirteçli erişim URL'sini (`http://<bind>/#<token>` veya
`Listening on: http://<bind>` ile birlikte `<public-origin>/#<token>`) yazdırır
ve geri döngü ötesine bağlandığında uzak kip aktarım uyarısı verir.

:::caution{title="Güvenlik ve yürütme sınırları"}
Her `/api` ve `/events` isteğinde sabit zamanlı Bearer belirteci kimlik
doğrulaması zorunludur ve kökenler arası CSRF istekleri reddedilir. Studio,
bağlı dinleyicisinde düz HTTP konuşur: Studio'yu geri döngü dışına açarken
aktarım şifrelemesini her zaman bir HTTPS ters vekili, WireGuard, Tailscale
veya SSH tüneli üzerinden sonlandırın. Gönderilen programlar uzak ana bilgisayar
hesabının işletim sistemi izinleriyle yürütülür—yalnızca güvendiğiniz kodları
açın ve çalıştırın. Dış duvar saati (wall-time) ve çıktı bütçeleri birer kaynak
sınırıdır, işletim sistemi yalıtım alanı (sandbox) değildir. Çok kullanıcılı
ortak düzenleme desteklenmez.
:::

## Çalışma alanınızı düzenleme {#arrange-your-workspace}

Panel başlıklarındaki oklar Gezgin ve İş Birlikçi panellerini dosya ve ajan
durumunu gösteren dar şeritlere, Sonuçlar panelini ise özet bir çubuğa daraltır.
Geri yüklemek için bir şeridi veya Sonuçlar okunu seçin. Bir paneli yeniden
boyutlandırmak için ayırıcıyı sürükleyin; ayırıcı odaktayken ok tuşlarını, Home
veya End tuşlarını ya da daraltmak için Enter tuşunu kullanın. Panel boyutları ve
daraltma tercihleri bu tarayıcıda saklanır. Üst başlıkta komut paleti, panel
açma/kapama düğmeleri, tema değiştirme ve Ayarlar yer alır. Etiketini görmek
için bir eylem simgesinin üzerine gelin veya klavyeyle odaklanın. Tema düğmesi
doğrudan Sistem, Açık ve Koyu arasında geçiş yapar; Sistem, işletim sistemi
tercihinizi izler.

Pencere daraldıkça Studio düzenleyici için alan ayırmayı korur. Her iki yan
panel sığmadığında bir yan paneli genişletmek ona öncelik verir. Küçük ekranlarda
bölmeler arasında geçiş yapmak için alt gezinme çubuğunu kullanın. Kısa pencerelerde
Sonuçlar'ı genişletmek orta alanı kullanır; daraltmak düzenleyiciye geri döner.
Kaydırma çubukları hareketsizken belirsiz kalır ve etkileşim sırasında görünür.

Düzenleyici, aynı anda birden fazla çalışma alanı dosyasını açık tutmak için
**çoklu sekme çubuğunun** yanı sıra **Ayarlar** içinde **yazı tipi boyutu** ve
**programlama bitişik harf (ligature)** denetimlerini destekler (panel yerleşimi
ve tema seçimleriyle birlikte tarayıcı başına kaydedilir).

## Klavye komutları {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="tr" />

Command/Ctrl + Shift + P ile veya üst başlıktaki simgesinden **Komut paletini**
açın. Çevrilmiş komut adına veya kararlı komut tanımlayıcısına göre arama yapın,
seçmek için Yukarı/Aşağı tuşlarını kullanın ve yürütmek için Enter'a basın.
Escape paleti kapatır ve odağı geri yükler. Kullanılamayan komutlar görünür
kalır ancak yürütülemez. Palet komutları ve araç çubuğu düğmeleri aynı eylemleri
ve kullanılabilirlik denetimlerini kullanır.

| Eylem | Varsayılan kısayol |
| --- | --- |
| Komut paleti | Command/Ctrl + Shift + P |
| Klavye kısayolları | F1 |
| Ayarlar | Command/Ctrl + Comma |
| Proje dosyası bul | Command/Ctrl + P |
| Gezgin'i aç/kapat | Command/Ctrl + B |
| İş Birlikçi'yi aç/kapat | Command/Ctrl + Shift + B |
| Sonuçlar'ı aç/kapat | Command/Ctrl + J |
| Düzenleyiciye / iş birlikçiye / sonuçlara odaklan | Alt + 1 / 2 / 3 |
| Kaynağı kaydet | Command/Ctrl + S |
| Düzenleyici odaktayken kaynağı çalıştır | Command/Ctrl + Enter |
| Düzenleyici odaktayken modülü denetle | Command/Ctrl + Shift + Enter |
| Düzenleyici odaktayken bildirimi denetle | Alt + Shift + Enter |
| Kaynak içinde bul | Command/Ctrl + F |
| Çalışma Alanı Araması | Command/Ctrl + Shift + F |
| Satıra git | Alt + G |
| Tanıma git | F12 |
| Tanıma göz at | Alt + F12 |
| Uygulamaya git | Alt + Shift + F12 |
| Tüm başvuruları bul | Shift + F12 |
| Belge sembolleri / Çalışma alanı sembolleri | Command/Ctrl + Shift + O / Alt + Shift + O |
| Çağrı hiyerarşisi | Alt + Shift + H |
| Türü ve belgelemeyi göster | Command/Ctrl + Shift + Space |
| Geri / ileri git | Ctrl + F12 / Ctrl + Shift + F12 |
| Düzenleyicideki sonraki / önceki tanı | F8 / Shift + F8 |
| Dosyalar genelinde sembolü yeniden adlandır | F2 |
| Belgeyi biçimlendir | Alt + Shift + F |
| Tamamlama iste | Ctrl + Space |
| Kesme noktasını aç/kapat | F9 |
| Hata ayıklayıcı devam et / üzerinden atla / içine gir / dışına çık / durdur | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Proof Infoview ve CBGR Isı Haritasını aç | Alt + Shift + P |
| CBGR kaçış analizini incele | Alt + Shift + E |
| Güvenli CBGR referansını yükselt (`&T` → `&checked T`) | Alt + Shift + C |
| Oluşturucu odaktayken ajan iletisi gönder | Command/Ctrl + Enter |

**Türü ve belgelemeyi göster**, biçimlendirilmiş imzalar ve belgeleme dahil olmak
üzere fareyle kullanılan aynı LSP üzerine gelme (hover) penceresini açar. Kapatmak
için Escape'e basın. İmleci hareket ettirmek veya belgeyi düzenlemek klavye
açılır penceresini kapatır. Komut palette de bulunur ve yeniden atanabilir.

**Belgeyi biçimlendir**, paylaşılan Verum LSP biçimlendirme işlemini ve
yapılandırılan Verum çalıştırılabilir dosyasını kullanır. Geçerli arabelleği
kaydetmeden düzenler ve tek bir geri alma adımı oluşturur. Biçimlendirme sırasında
belge değişirse Studio bayat sonucu reddeder. Geçersiz aralıklar, çakışan
düzenlemeler ve bir Unicode karakterini bölen düzenlemeler herhangi bir değişiklik
uygulanmadan reddedilir. Biçimlendirici, yorumları aynı kod belirteçlerine bağlı
tutar ve değişmez (literal) yazımını korur. Yorumlar veya çok satırlı belirteçler
içeren dosyalarda içe aktarma sıralaması atlanır. Bir biçimlendirici hatası
nedenini bildirir ve arabelleği değiştirmeden bırakır.

Atamaları aramak, düzenlemek veya sıfırlamak için **Ayarlar → Klavye kısayolları**
bölümünü açın veya F1'e basın. `Mod+Shift+K` veya `F6` gibi bir birleşim girin,
ardından o alanda Enter'a basın veya Uygula simgesini seçin. `Mod` platformu
izler: macOS'ta Command, diğer sistemlerde Ctrl. `Ctrl` ve `Meta` açık değiştiricileri
seçer; `Alt` ve `Shift` bir tuşu niteleyebilir. Noktalama işaretleri `Slash`
veya `Comma` gibi fiziksel tuş adlarını kullanır. Atamalar klavye düzenleri
genelinde tuş konumlarını izler. Boş bir atama kısayolu devre dışı bırakır;
sıfırlama varsayılanını geri yükler. Özgün Studio birleşimleri, Sayfayı Kaydet
gibi bir tarayıcı eylemini beklenmedik biçimde çağırmamaları için yeniden
atandıktan sonra da ayrılmış kalır.

Örtüşen bağlamlardaki çakışan Studio atamaları reddedilir. Giriş bağlamları
ayrı olduğu için düzenleyici ve ajan oluşturucu aynı kısayolu paylaşabilir.
Geri al, yinele, arama ve tamamlama dahil temel düzenleyici komutları bu kayıt
defterine katılır; önceki atamaları yeniden atamadan sonra gönderimi durdurur.
Yerel metin seçimi, imleç hareketi ve kalan düzenleyici düzenleme kısayolları
çalışmaya devam eder. Özel atamalar bu düzenleyici varsayılanlarına göre
önceliklidir. Tarayıcı ve işletim sistemi ayırmaları yine de bazı birleşimlerin
sayfaya ulaşmasını engelleyebilir.

Tercihler bu tarayıcıda saklanır. Araç ipuçları ve erişilebilirlik kısayol
ipuçları etkin atamaları yansıtır. İletişim kutuları ve giriş yöntemi (IME)
birleştirmesi çalışma alanı gönderimini askıya alır. Tab denetimler arasında
gezinir; dosya ağacında, sonuç sekmelerinde ve odaktaki ayırıcılarda ok tuşlarını
kullanın. Escape ardından Tab, girinti eklemeden düzenleyiciden çıkmanızı sağlar.
Yerel ağaç ve palet denetimleri de giriş yöntemi birleştirmesine ve tam tuş
değiştiricilerine uyar. Enter'ı basılı tutmak dosyaları art arda açmaz veya
palet komutlarını yürütmez; ok tuşlarıyla gezinme tekrarlayabilir. Ağaçta
Alt + Enter değiştirilmiş bir dosyanın incelemesini açar ve değiştirilmemiş
bir dosya için hiçbir şey yapmaz.

## Projede gezinme ve değişiklikleri inceleme {#navigate-a-project-and-review-changes}

Kaynak gezinmesi bu oturum için dosya konumlarını ve seçimleri saklar. Tanımlardan,
tanılardan ve mimari bağlantılarından dönmek için Geri/İleri simgelerini veya
klavye komutlarını kullanın. Düzenlemeler geçerli arabellek içindeki konumları
yeniden eşler. Dosya geçişini iptal etmek taslağı ve geçmiş hedefini korur.
Kaydedilmiş bir dosya dışarıdan değiştirilmişse Studio geçerli kaynağı açar
ve eski seçimi geri yüklemediğini bildirir. Bu komutlar **Ayarlar → Klavye
kısayolları** içinde yeniden atanabilir.

Gezgin, dizinleri siz genişlettiğinizde yükler ve çalışma alanı dosya
yönetimini destekler (onay ve yol güvenliği doğrulamasıyla dosya ve klasör
**oluşturma**, **yeniden adlandırma** ve **silme**). Kapalı alt ağaçlar başlangıçta
özyinelemeli bir tarama gerektirmez. Klasör genişletme durumu çalışma alanı
başına hatırlanır. Gezinmek için ok tuşlarını, daraltmak veya genişletmek için
Sol/Sağ tuşlarını, bir dosyayı açmak için Enter'ı ve ilk ya da son görünür
girdiye ulaşmak için Home/End tuşlarını kullanın. Dosya adı öneki yazmak odağı
görünür ağaç içinde taşır. **Klasörleri daralt** kök görünümü geri yükler.

Dosya süzgeci, kapalı klasörler dahil proje genelindeki yollarda arama yapar.
Command/Ctrl + P sonrasında bir yol yazın ve eşleşen ilk dosyayı açmak için
Enter'a basın. Aşağı/Yukarı, daha fazla klavye gezintisi için odağı ilk/son
görünür ağaç girdisine taşır. Sonuçlar klasör hiyerarşisini korur. Arama 200
eşleşme veya 50.000 ziyaret edilen girdiden sonra durur ve kesilmeyi bildirir;
sonucu daraltmak için sorguyu iyileştirin. Tek bir dizin en fazla 10.000 açık
girdi içerebilir. Gizli yollar, sembolik bağlantılar, `target`, `node_modules`
ve `llvm` gezinmeden hariç tutulur.

**Değişiklikler**, ağacı silinen ve izlenmeyen dosyalar dahil Git değişikliklerine
göre süzer. Klasör sayıları değişen alt öğeleri özetler. İki karakterli rozetler
Git'in dizin (index) ve çalışma ağacı durumunu ayrı ayrı korur: `M` değiştirilmiş,
`A` eklenmiş, `D` silinmiş, `R` yeniden adlandırılmış ve `??` izlenmeyen anlamına
gelir; nokta o tarafta değişiklik olmadığını gösterir. Çakışma durumları görünür
kalır. Alt bilgi bir Git dalını, Git'siz bir çalışma alanını ve kullanılamayan
Git incelemesini ayırt eder.

İncelemek için bir değişiklik rozetini seçin veya değiştirilmiş bir dosyada
Alt+Enter'a basın. **Hazırlanmış (Staged)** dizini HEAD ile karşılaştırır;
**Çalışma ağacı (Working tree)** kaydedilmiş dosyaları dizinle karşılaştırır.
İzlenmeyen bir dosya kaydedilmiş tam metnini gösterir. Kaydedilmemiş düzenleyici
taslaklarının ayrı bir noktası vardır ve her iki Git karşılaştırmasının da
parçası değildir. Değişiklikler görünümünden Studio, incelenen değişikliklerin
doğrudan **hazırlanmasını** (`workspace.git_stage`), **hazırlıktan
çıkarılmasını** (`workspace.git_unstage`) ve **işlenmesini (commit)**
(`workspace.git_commit`) destekler; yıkıcı sıfırlama ve atma işlemleri Studio'nun
dışında kalır. Sayfa görünürken durum canlı çalışma alanı olayları aracılığıyla
otomatik olarak yenilenir; **Dosyaları yenile** anında güncelleme ister. Yenileme,
mevcut dosya satırlarını, klavye odağını ve değişiklik inceleme düğmelerini korur.
Odaktaki bir dosya kaybolursa odak hayatta kalan bir üst veya komşu satıra
taşınır; boş bir ağaç odağı dosya süzgecine döndürür. Git durumu ve yamalar
atomik bir depo anlık görüntüsünü değil, okundukları zamanı açıklar.

### Kontrol noktaları ve çalışma alanı araması {#checkpoints-and-workspace-search}

**Çalışma Alanı Araması** (`Command/Ctrl + Shift + F`), kaydedilmiş çalışma
alanı dosyalarında düzenli ifade eşleştirme, tam sözcük eşleştirme, büyük/küçük
harf duyarlılığı anahtarları ve dahil/hariç tutma yol süzgeçleriyle arama yapmak
için sabitlenebilir bir arama bölmesi açar. Bir eşleşmeyi seçmek doğrudan
dosyaya ve satıra atlar.

**Kontrol noktaları**, kapsamlı düzenlemeler veya yeniden düzenlemeler öncesinde
güvenle deneme yapabilmeniz için çalışma alanı dosya durumunun anlık görüntüsünü
`.verum-studio/checkpoints/` altında alır:

- `checkpoint.create` izlenen çalışma alanı dosyalarının adlandırılmış bir anlık görüntüsünü yakalar.
- `checkpoint.list` zaman damgaları ve dosya sayılarıyla saklanan kontrol noktalarına göz atar.
- `checkpoint.diff` bir kontrol noktası ile geçerli çalışma alanı arasında canlı bir birleşik diff önizlemesi görüntüler.
- `checkpoint.restore` dosyaları kontrol noktasına geri alır ve etkilenen açık düzenleyici sekmelerini temiz biçimde yeniden yükler.

Çok dosyalı düzenlemeler (dosyalar arası `F2` yeniden adlandırma ve doğrulanmış
ajan düzenleme kümeleri gibi) değişiklikleri diske yazmadan önce otomatik bir
uygulama öncesi kontrol noktası oluşturur.

Studio ayrıca dil sunucusuna bağlı bir dosya sistemi izleyicisi (`didChangeWatchedFiles`)
tutar ve kimliği doğrulanmış bir Server-Sent Events akışı (`GET /events`) üzerinden
bağlı sekmelere canlı tanılar, izleyici olayları, Git güncellemeleri ve hata
ayıklama/test bildirimleri gönderir.

Denetimli ajan araçları `verum_files` ve `verum_changes` de aynı dizin, yol
arama ve Git hizmetlerini kullanır. Dosya sistemi keşfi derleyici analizini
veya kanıt kapsamını tesis etmez. Verum kaynak önerileri yalnızca kaynak
yetkisini ve sürüm denetimini korur.

Bir belgeyi açmak, yeniden yüklemek veya oluşturmak, okuma veya onay beklerken
geçerli taslağın değişmediğini denetler. Yazmaya devam ederseniz Studio o
taslağı korur ve geçişin yeniden denenmesi gerektiğini bildirir. Bir taslağı
kaydetmek de kaydetme isteği havadayken yapılan düzenlemeleri korur.

## Proje lint incelemesi {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="tr" />

**Sonuçlar → Tanılar** yolunu açın ve **Proje lint'i** seçeneğini seçin. Studio
çalışma alanı genelindeki kaydedilmiş Verum kaynaklarını tarar ve her paketin
lint yapılandırmasını uygular. Dosya yolu, kural, ileti veya öneriye göre arama
yapın. Sonuçları daraltmak için bir önem derecesi seçin. Bir süzgeç etkinken
sekme eşleşen sayıyı ve toplamı gösterir. Özet ayrıca ekranda kaç eşleşme
olduğunu ve ayrıştırıcının kaç dosyayı kabul ettiğini gösterir. Kaynak konumunu
açmak için bir bulguyu seçin.

Tek bir alan içinde tam bir ifadeyi aramak için çift tırnak kullanın. Bir
ifadeyi ayrı sözcüklerle birleştirebilirsiniz. Örneğin `main.vr "unused import"`
aynı bulguda yolu ve ifadeyi eşleştirir. Eşleştirme büyük/küçük harfi yoksayar.
Siz yazarken açılan bir tırnak işareti metnin geri kalanını gruplar.

Görüntülenen ilk bulguyu açmak için proje arama alanında **Enter** tuşuna basın.
**Shift + Enter** görüntülenen son bulguyu açar. Sonraki grubu klavye
gezintisine dahil etmek için **Daha fazla bulgu göster** seçeneğini seçin.

Görüntülenen bulguları sırayla kopyalamak için proje süzgeçlerinin yanındaki
**Görünür tanıları kopyala** düğmesini kullanın. **Daha fazla bulgu göster**
rapora sonraki eşleşmeleri ekler. Her girdi önem derecesini, kuralı, çalışma
alanına göreli yolu ve iletiyi, ayrıca bire dayalı satır ve sütunu ve
kullanılabilir olduğunda **Önerilen eylem** bilgisini içerir. Rapor düzenleme
yüklerini, kaynak karmalarını (hash) ve kaydedilmemiş değişiklikleri hariç tutar.
Kaydedilmiş kaynakları değiştirdikten sonra incelemeyi yenileyin.

Bulguları süzülmüş veya sonraki bir sayfada olsa bile etkilenen herhangi bir
dosyayı açmak için **Ayrıştırılamayan dosyalar** bölümünü genişletin. Bir dosya
ayrıştırılamadıysa ve raporda bunun için ayrıştırıcı tanısı yoksa Studio o
dosya için bir hata sayar. Metni tarayan kurallar yine de başka bulgular
bildirebilir.

**Önerilen eylem** iletinin altında lint aracının tavsiyesini gösterir. Lint
aracı düzenlemeler de sağladığında, kuralın değiştireceği tam metni incelemek
için **Önerilen düzenlemeyi incele** seçeneğini seçin. **Düzenleyiciye uygula**
geri alınabilir tek bir düzenleme oluşturur. Değişiklik hazır olduğunda dosyayı
kaydedin. İncelemeden sonra kaynak değiştiyse düzenlemeyi uygulamadan önce
raporu yenileyin.

Komut paleti **Projeyi lint ile incele** komutunu sunar. Ajanlar `verum_lint`,
komut satırı istemcileri ise `verum lint --inspect` kullanır. Her rapor
etkilenen her dosya için kaynak SHA-256 değerini ve UTF-16 düzenleme aralıklarını
içerir. JSON raporunda isteğe bağlı `finding.suggestion` alanı düz metin tutar.
Bir bulgu, makine tarafından uygulanabilir düzenlemeleri olmayan bir öneriye
sahip olabilir. Dil sunucusu öneriyi tanı iletisinin ayrı bir satırında içerir.

### Yerel Test Çalıştırıcı {#native-test-runner}

Studio, düzenleyiciden ayrılmadan çalışma alanı genelinde `@test` paketlerini
keşfetmek ve çalıştırmak için Sonuçlar bölmesinde bütünleşik bir **Yerel Test
Çalıştırıcı (Native Test Runner)** sunar. Testleri ad veya modüle göre süzün,
her test için geçti/kaldı/atlandı durumunu ve başarısızlık tanılarını inceleyin
ve doğrudan başarısız olan doğrulamalara atlayın. Ajanlar aynı çalıştırıcıyı
`verum_test` üzerinden çağırır.

## Arabirim dilini seçme {#choose-an-interface-language}

İngilizce veya Rusça seçmek ve çalışma alanı yolunu, sunucu adresini ve bağlantı
durumunu incelemek için **Ayarlar**'ı açın. Studio başlangıçta desteklenen bir
tarayıcı dilini izler ve açık bir seçimi hatırlar. Dil değiştirmek çalışma
alanını yeniden yüklemeden veya taslakları, geri alma geçmişini ya da etkin
işlemleri atmadan arabirimi, erişilebilirlik etiketlerini ve düzenleyici
aramasını günceller. Kaynak kodu, derleyici tanıları, kanıt raporları ve ajan
yanıtları özgün metinlerini korur.

## Standart kütüphane derlemesini inceleme {#inspect-a-standard-library-build}

**Ayarlar → Standart kütüphane raporu** içinde tek bir `[stdlib-unavailable]`
satırı içeren yerel bir derleme günlüğü veya o satırdan gelen raporu içeren bir
JSON dosyası seçin. Tarayıcı seçilen dosyayı yerel olarak okur. Toplamlar
raporu üreten derlemeyi açıklar. Boş bir liste çalışma zamanı davranışını test
edilmemiş bırakır.

Bir modül, fonksiyon veya işlem adının herhangi bir bölümüne göre süzün. Arama
büyük/küçük harfi yoksayar. Eşleşen gruplar genişletilir ve süzülen sayı derleme
toplamlarından ayrı görünür. Her girdi o derleme için kullanılan modül kaynağındaki
bayt konumunu verir. **Süzgeci temizle** önceki grupları geri yükler. Başka bir
geçerli rapor seçmek aramayı temizler.

Derlemeleri karşılaştırmak için **Önceki rapor (isteğe bağlı)** altında daha
eski dosyayı seçin. Studio hangi işlemlerin ortaya çıktığını, hangilerinin
kaybolduğunu ve hangilerinin kaldığını listeler. Yinelenen çağrıları modül,
fonksiyon ve işleme göre gruplar. Bir çağrıyı farklı bir bayt konumuna taşımak
sayısını değiştirmez.

Karşılaştırma her iki tam raporu da kapsar. Arama alanı yalnızca geçerli raporu
süzer. Tek bir derlemeye dönmek için **Önceki raporu kaldır** seçeneğini seçin.
Bir modül derlemeden ayrıldığında bir çağrı kaybolabilir; bu nedenle bir
özelliğin çalıştığını doğrulamak için ayrı bir çalışma zamanı testi kullanın.

## Bir betiği keşfetme {#explore-a-script}

Başlangıç deneyi eksiksiz bir Verum betiğidir:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Bunu CLI'nin stdin betik girişi üzerinden yürütmek için **Çalıştır** seçeneğini
seçin. Çıktı `42` olur. Gönderilen arabellek kaydedilmemiş olsa bile yürütülür.
Betik kipi CLI ile aynı dili ve standart kütüphane uygulamasını kullanır; Studio
deneyleri başka bir dile çevirmez.

**Kaynak kipini**, duvar saati bütçesini ve betik izinlerini seçmek için
**Yürütme seçenekleri**'ni açın. **Kaynak bildirimleri** modül sözdizimini
korur ve bir betik üstbilgisini tanır. **Betik girişi** geçerli belgede üst
düzey deyimlere açıkça izin verir. Bu seçim düzenleyici analizine, Çalıştır'a
ve Denetle'ye birlikte uygulanır; içe aktarılan dosyaların nasıl ayrıştırıldığını
değiştirmez. Seçim geçerli tarayıcı sekmesi boyunca geçerlidir. Amaç dosyayla
birlikte taşınması gerektiğinde betik üstbilgisini kullanın. Kanıt işlemleri
**Kaynak bildirimleri** gerektirir.

**Kaynak / CLI varsayılanları** CLI'nin frontmatter ilkesini korur; açık bir
ilke olmadan yürütme kısıtlamasız olabilir. **Tüm izinleri reddet** `--deny-all`
geçirir ve frontmatter içindekiler dahil izinleri temizler. **Tüm izinlere izin
ver** `--allow-all` geçirir. Bunlar işletim sistemi yalıtımı değil, yorumlayıcı
ilke denetimleridir: kapsam çalışma zamanı işlemine bağlıdır ve her FFI veya
iç içe yürütme yolunu sınırlandırmaz. Yalnızca güvendiğiniz kodları yürütün.

**Çalıştırma planını incele**, bir işlem başlatmadan kaynak karmasını,
çalıştırılabilir dosyayı, bütçeyi ve seçilen kipi gösterir. Kaynağı veya yürütme
ayarlarını düzenlemek görüntülenen planı geçersiz kılar. Her çalıştırma makbuzunda
aynı sözleşmeyi saklar; kayıtlı bir izin kipi olmayan daha eski bir makbuz
**Kaydedilmedi** olarak gösterilir. Modül ve kanıt denetimleri betik izni
geçersiz kılmalarını sessizce yoksaymak yerine reddeder. Ajan araçları aynı
planlayıcıyı ve başlatıcıyı kullanır: `verum_plan` bir isteği inceler, yürütme
ise mevcut insan inceleme akışını izlemeye devam eder.

**Modülü denetle**, bir kaynak anlık görüntüsü üzerinde `verum check` çalıştırır.
Bunu şu tür modül kaynakları için kullanın:

```verum
fn main() {
    print(42);
}
```

Betik üstbilgisi CLI, LSP ve Studio için betik ayrıştırmasını seçer. Yalın üst
düzey deyimler Studio'da **Betik girişi** gerektirir. Kipi değiştirmek kaynak
baytları değişmese bile analizi ve planları geçersiz kılar. Makbuzlar kipi
kaydeder: farklı bir kip veya kayıtlı bir kipi olmayan daha eski bir makbuz
geçerli belge için kanıt olarak sunulamaz.

Studio kendi kaydetmelerini sıralar ve bir dosyayı değiştirmeden önce disk
sürümünü açtığınız sürümle karşılaştırır. Algılanan harici bir düzenleme
kaydetmeyi reddeder ve taslağınızı inceleme için hazır bırakır. Bu iyimser
çakışma algılamasıdır: bağımsız bir yazıcı yine de dosya sistemi değiştirmesiyle
yarışabilir. Değişiklikleri uygularken eşzamanlı yazmalardan kaçının. Düzenleyici
ayrıca 512 KiB'a kadar olan düzenli UTF-8 proje metin dosyalarını açar ve kaydeder.
Çalıştır, Denetle ve Kanıtla `.vr` kaynaklarına uygulanır; destekleyici metinler
Verum tanıları olmadan düz metin düzenleme kullanır. Gizli yollar, üst dizin
geçişi, ikili içerik ve sembolik bağlantılar reddedilir.

## Etkileşimli VBC hata ayıklayıcı {#interactive-vbc-debugger}

Studio, doğrudan düzenleyiciden Verum programlarında adım adım ilerlemek için
bütünleşik bir **VBC Katman 0 etkileşimli hata ayıklayıcı** içerir:

- **Kesme noktaları**: Yürütülebilir satırlarda kesme noktalarını açıp kapatmak için düzenleyici oluğuna tıklayın veya **F9** tuşuna basın.
- **Yürütme denetimi**: **F5** ile başlatın veya devam edin, **F10** ile üzerinden atlayın, **F11** ile içine girin, **Shift + F11** ile dışına çıkın, **Shift + F5** ile durdurun veya çalışan bir oturumu duraklatın (`debug.pause`).
- **Çağrı yığını, değişkenler ve yazmaçlar**: Her duraklamada etkin yığın çerçevelerini, yerel bağlamaları ve VBC (Verum bayt kodu) yazmaçlarını inceleyin. CBGR (yetki tabanlı nesil referansları) referansları; katmanı (`&T`, `&checked T`, `&unsafe T`), referans türünü, nesli (generation), dönemi (epoch), yetkileri ve canlılık durumunu gösteren satır içi **CBGR referans hapları** olarak işlenir.
- **Konsol ve ifade değerlendirici**: Etkin çerçevedeki değerleri sorgulamak için **ifade değerlendirici** (`debug.evaluate`) ile birlikte yakalanan `stdout` ve `stderr` çıktısını canlı olarak inceleyin.
- **CBGR telemetri sayaçları**: Yürütme sırasında hata ayıklayıcı telemetri çubuğunda canlı CBGR denetim sayılarını, katman dökümünü ve başarısızlık sayılarını izleyin.

## Çalışma zamanı tanılarını inceleme {#inspect-runtime-diagnostics}

Komut paletinde **Çalışma zamanı tanılarıyla çalıştır** seçeneğini seçin veya
Yürütme seçenekleri içinde **Çalışma zamanı tanılarını kaydet** seçeneğini
etkinleştirin. Komut, Klavye kısayolları içinde kendi atamasına sahip olabilir.
Denetimli ajan aracı `verum_run` aynı `runtime_diagnostics: true` seçeneğini
kabul eder ve aynı makbuzu döndürür. `--runtime-report` destekleyen bir Verum
çalıştırılabilir dosyası kullanın.

**Yöntem gönderim ölçümleri**, bu yorumlayıcıda yürütülen VBC `CallM`
gönderimlerini kaydeder. Her satır modül örneğini, çağırıcıyı, bayt kodu
konumunu, yöntem seçicisini ve sonucu, bir çağrı sayısı ve nanosaniye cinsinden
toplam/en yüksek işleyici süresiyle birlikte tanımlar. Satırlar toplam işleyici
süresine göre sıralanır. Bu, yöntem gönderim işleyicisinin içindeki süredir:
başka bir fonksiyonun çerçevesine giren bir çağrı, o fonksiyonun sonraki
yürütmesini içermez. Eşzamanlı iç içe çağrılar örtüşebilir; bu nedenle tüm
satırları toplamak toplam program süresini vermez. Sınırlı yakalama en fazla
64 ayrı yer/sonuç satırı tutar ve düşürülen çağrıları açıkça bildirir. Statik
olarak çözümlenen çağrılar ve diğer yönergeler `CallM` olarak sayılmaz.

İşlem, o yorumlayıcının tablo göndericisi tarafından döndürülen CBGR hatalarının
sınırlı bir raporunu saklar. Başarısızlık türünü, yazmaç veya opak adresi,
mevcut olduğunda nesil veya dönem değerlerini, fonksiyon ve bayt kodu konumunu
inceleyin. JSON okuyucuların yuvarlama yapmaması için sayaçlar ondalık dizeler
olarak kalır. Rapor, yakalama başladığında CBGR denetimlerinin etkin olup
olmadığını belirtir. En fazla 256 gönderim gözlemi saklanır; tam bir yakalama
düşürülen gözlemleri açıkça bildirir. Tek bir başarısızlık birden fazla çağrı
sınırında görünebilir.

**Görev kuyruğu**, tanıtıcıları (handle) atılmış görevler dahil en fazla 64
yakın zamanlı işbirlikçi görevin anlık görüntüsünü gösterir. Her satır görev
kimliğini, geçerli zamanlayıcı durumunu ve bir çerçeveye girildiğinde gerçek
giriş fonksiyonunu saklar. Başarısız görevler, bekleyen bir çağırıcının aldığı
kaydedilmiş yorumlayıcı hatasının aynısını gösterir. Hata metni 2048 UTF-8
baytıyla sınırlıdır; kesilme ve atlanan eski görevler açıktır. Tamamlanan bir
görev bir uygulama hata değeri döndürebilir. Tamamlanma doğruluğu tesis etmez.

Anlık görüntü CLI çalıştırması bittiğinde toplanır; çalışan bir sunucudan canlı
telemetri değildir. Kreş (nursery) işleri ve yerel işçi iş parçacıkları bu
yakalamanın dışındadır. Daha eski bir çalıştırılabilir dosya görev gözlemlerini
tamamen atlayabilir; yokluk sıfır görevin çalıştığı anlamına gelmez. Yakalama
zamanlamayı değiştirmez, ayrılmış bir hatayı üst öğeye yaymaz veya görev
tanıtıcı ömürlerini kısaltmaz.

Serileştirilmiş JSON raporu ortak bir **1 MiB** sınırına sahiptir. JSON kaçış
karakterleri bu sınıra sayılır. Gerekirse dışa aktarma bütün gözlemleri kaldırır
ve atlanan CBGR kayıtları, yöntem yerleri ve görev sonuçları için ayrı sayılar
bildirir. Bunlar yakalamanın düşürülen çağrı ve eski görev sayılarına ektir.
Saklanan hatalar ve ölçümler sığdırılmak üzere yeniden yazılmaz. Kaynak ve
çalıştırma kimliği bozulmadan kalır. CBGR ve yöntem kayıtları özgün öneklerini
korur; görev kayıtları en son girdileri saklar. Atlamalar içeren boş bölümler
hiç başarısızlık oluşmadığını tesis etmez.

`verum.runtime-report/2` zarfı, sıfır sayılar dahil `export_loss` muhasebesini
zorunlu kılar. Studio ayrıca eksik dışa aktarma muhasebesi bayt bütçesi garantisi
tesis etmeyen sürüm 1 raporlarını da okur. Yalnızca sürüm 1'i anlayan tüketiciler,
kayıp üstverilerini sessizce yoksaymak yerine sürüm 2'yi reddetmelidir.

Rapor hem işlem kimliğiyle hem de gönderilen kaynak karmasıyla eşleşmelidir.
Eksik, bozuk biçimli veya eşleşmeyen raporlar kullanılamaz kalır. Boş ve başarılı
bir yakalamaya dönüşemezler. Bunlar kötü niyetli programlar için kurcalamaya
dayanıklı sertifikalar değil, güvenilir bir yerel işlemden gelen tanı kayıtlarıdır.

**Kaynak satırını göster**, tam bir kaynak eşleme girdisi onu tanımladığında
kaydedilmiş çalışma alanı dosyasını açar. Studio satırı seçmeden önce kaynak
sürümünü denetler ve CLI'nin yapay betik üstbilgisini hesaba katar. Eşleşen
bir kaynak eşlemesi olmayan bağımlılıklar ve önbelleğe alınmış bayt kodu için
rapor bayt kodu konumlarını gösterir.

Bu yakalama ayırma ömürlerini, başarılı referans denetimlerini, diğer
yorumlayıcı örneklerini veya yerel/AOT yürütmesini izlemez. Yakalama veya
dışa aktarma atlamaları olmayan boş bir CBGR yakalaması, kapsanan hiçbir CBGR
hatasının gözlenmediği anlamına gelir; bellek güvenliğinin bir kanıtı değildir.

## Kanıt delillerini inceleme {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="tr" />

Özdeşlik örneğini açın. **Yürütme seçenekleri** içinde **Kanıt kapsamı**
altından **Mantıksal teorem**, **Kanıt bildirimi** altından `identity`
seçeneğini seçin ve **Bildirimi denetle**'yi seçin:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Kaynak işçisi bu bildirimi açık [`verum-source-pi-id/1` mantıksal profilini](./native-proof-replay.md)
kullanarak denetler. Bildirim seçici geçerli derleyici analizinden gelir.
Mantıksal kapsam için mantıksal teoremleri, yardımcı teoremleri (lemma) ve
sonuç teoremleri (corollary), sonlu kapsam için ise sonkoşullu fonksiyonları
sunar. Aksiyomlar ve belirsiz yinelenen adlar sunulmaz. Keşif bir bildirimin
desteklendiği veya kanıtlandığı anlamına gelmez; seçilen doğrulayıcı onu
bağımsız olarak denetler.

Studio, bağlı oturum içinde her belge için kanıt kapsamını ve seçimi ayrı
ayrı hatırlar. İlk kullanımda belirsiz olmayan tek bir hedef seçilir. Düzenleme,
yeni analiz gelene kadar kanıt eylemlerini geçersiz kılar. Seçili bir bildirimi
kaldırmak veya yeniden adlandırmak geçerli bir hedef seçmeyi gerektirir; Studio
onun yerine başka bir bildirim koymaz. Oturumu kilitlemek seçimleri temizler.

Kanıt terimini `x`'ten `A`'ya değiştirmek bir ret üretir. Bu mantıksal bir kanıt
yargısıdır; çalışma zamanı uygulama karşılığını veya deneysel kullanışlılığı
tesis etmez.

Sıradan bir fonksiyon gövdesini ve sözleşmelerini denetlemek için **Sonlu
fonksiyon sözleşmesi**'ni ve fonksiyonu seçin.
[Sonlu kaynak profili](./native-proof-replay.md#finite-source-function-contracts),
sözleşmeli yardımcılara yapılan korumalı çağrılar dahil Boole ve alansız
varyant fonksiyonlarını denetler. Başarılı bir sonuç, denetlenen fonksiyon
sözleşmelerini ve çağrı yükümlülüklerini sahipleri ve çağrılanlarıyla birlikte
listeler. Tam kaynak aralıklarını ve kanıt paketini incelemek için **Tam
denetleyici raporu**'nu genişletin.

Sonlu bir sözleşme için, bazı argümanların `requires` koşulunu sağladığına dair
ayrı bir kanıt istemek üzere **Kabul edilebilir girdileri denetle** seçeneğini
etkinleştirin. Tanım kümesi boşsa Studio, gerektirme (implication) geçerli
olsa bile bu denetimi başarısız olarak işaretler. Kaydedilmiş bir sonucu
onaylamak için denetimi yeniden çalıştırın.

Tam kaynağını seçmek için bir bildirimin, yükümlülüğün veya konumlu tanının
yanındaki **Kanıt konumunu göster** seçeneğini kullanın. Çağrı yükümlülükleri
çağrı yerini; fonksiyon sözleşmeleri ise bildirimlerini gösterir. Gezinme
kaydedilen dosyayı yeniden açabilir. Studio seçimi taşımadan önce kaynak ve
aralık karmalarını doğrular, Unicode karakter sınırlarını korur ve düzenleyici
sürümünü yeniden denetler.

Her sonuç seçilen profilini, bildirimini ve kaynak sürümünü kaydeder. Arabelleği
düzenlemek daha eski bir sonucu farklı bir sürüme ait olarak işaretler. Studio
işçi yanıtını bu isteğe, geçerli kaynak detaylandırıcı ve yerel denetleyici
kimliklerine ve eksiksiz, tutarlı yerel kanıta karşı doğrular. Bildirim ve
bağımlılık aralıkları yakalanan kaynakla eşleşen karmaya sahip olmalıdır; çağrı
aralıkları yakalanan sahip bildirimlerinin içinde yer almalı ve yakalanan bir
çağrılana başvurmalıdır. Tek başına sıfır çıkış kodu veya `verified` durum
alanı yeterli değildir. Başka bir denetleyici sürümünden gelen kanıtlar dahil
bu bağlamadan yoksun saklanan bir başarı, geri yüklendiğinde sonuçsuz hale
gelir. Yapılandırılmış işçi ve yerel kanıt depolaması güvenilir kalır; bu
tutarlılık denetimleri dijital imzalar veya işçinin uygulamasının bağımsız bir
kanıtı değildir.

Desteklenmeyen kaynak yapıları reddedilen sözleşmelerden ayrı kalır. Bir işçi
çökmesi, eşleşmeyen veya eksik rapor sonuçsuzdur; bir kaynak sınırını tüketmek
reddedilen bir teorem değildir. Kanıt yapıtları sıradan işlem metninden ayrı
olarak kaynak işçisinin çıktı bütçesine sahiptir; bu nedenle tam denetlenmiş
paketler konsol akışı sınırına göre kesilmez. Studio, işçi raporlarını
(`SourceReport::decode_for`) ve kalıcı kanıt işi makbuzlarını (`RECEIPT_JSON_NESTING_LIMIT`
ve `AdmissionLimits` yapısal bütçeleriyle `decode_bounded_json`) sıradan
yığınlar üzerinde sınırlı bir yinelemeli JSON zarf denetimi aracılığıyla çözer;
böylece 128 JSON kapsayıcısını aşan derin kanıt raporları hem canlı olarak hem
de yeniden başlatma yüklemelerinde temiz biçimde doğrulanır.

### Proof Infoview ve CBGR ısı haritası {#proof-infoview-and-cbgr-heatmap}

Kaynağa bağlı yeniden oynatmanın yanı sıra Studio, derleyici analiziyle
yönlendirilen iki canlı biçimsel yöntem paneli sunar:

- **Etkileşimli Proof Infoview** (**Alt + Shift + P**): Açık kanıt hedeflerini,
  hipotezleri ve çözücüden bağımsız taktik önerilerini görüntülemek için
  teoremler, yardımcı teoremler ve sözleşmeli fonksiyonlar içinde imleci izler.
  Satır içi bir **taktik deneme REPL'i**, arabelleği değiştirmeden geçerli
  hedefe karşı aday taktikleri sınamanıza olanak tanır; dürüstlük başlıkları
  ise bildirimi etkileyen **geçişli aksiyom** veya **kanıtlanmamış bağımlılık**
  uyarılarını (`admit` / `sorry` / doğrulanmamış çağrılanlar) yüzeye çıkarır.
- **CBGR Kaçış Analizi ve Referans Isı Haritası** (kaçış analizi için **Alt + Shift + E**; Proof Infoview ve CBGR Isı Haritası için **Alt + Shift + P**): Varsayılan `&T`
  (Katman 0), derleyici tarafından kanıtlanmış `&checked T` (Katman 1) ve
  `&unsafe T` (Katman 2) referanslarını bir bakışta ayırt edebilmeniz için
  kaçış analizi (escape analysis) katmanlarını doğrudan düzenleyici üzerinde
  bindirmeli olarak gösterir. Derleyici tarafından kaçış güvenli olarak kanıtlanan
  referanslar için `&T`'den `&checked T`'ye tek tıkla güvenli yükseltme yapmak
  üzere **Alt + Shift + C** tuşlarına basın (veya satır içi kod eylemini kullanın).

## Bir ajanla çalışma {#work-with-an-agent}

İş Birlikçi içinde bir sağlayıcı seçin, ardından **Bağlan**'a basın. Codex,
app-server v2 ve dinamik araçlarla yerel bir Codex CLI kullanır. Antigravity,
`agy acp` aracılığıyla Ajan İstemci Protokolünü (ACP) destekleyen yerel bir
`agy` CLI kullanır. Bağlanmak protokolü ve kaydedilmiş sağlayıcı oturumunu
denetler. **Oturum aç**, sağlayıcının kendi hesap akışını kullanır: Codex
için ChatGPT, Antigravity için Google. Studio her sağlayıcı için işletim
sisteminin yerel uygulama verileri dizininde `VerumStudio` altında ayrı bir
profil tutar. Hesap erişimi ve abonelik sınırları geçerlidir.

Antigravity gönderdiğiniz metni alır ve hesabın varsayılan modelini kullanır.
Özel bir çalışma dizininde çalışır. Studio bir istemi iletmeden önce profilin
araç kısıtlamalarını denetler. Baştaki bir `/` CLI'nin komut sözdizimini
çağırır; bu nedenle Studio metin konuşmasında bu girdiyi reddeder.

İlk iletiyi göndermeden önce bir rol seçin. Bir Codex **Yazar (Author)**,
kaydedilmemiş düzenlemeler dahil seçili düzenleyici arabelleğini ve kaydedilmiş
sürümünü alır. Kaynak değiştirme önerebilir veya bir Verum çalıştırması,
denetimi ya da kanıtı isteyebilir. Kabul etmeden önce tam öneriyi inceleyin.
Bir değiştirme beklenen disk sürümünü gerektirir.

`verum_run`, `verum_check` ve `verum_proof` için ana bilgisayar, planı yazarın
etkin turunda onay bekleyen tam istekten oluşturur. Gönderilen metni okumak
için **Tam kaynağı incele**'yi genişletin. Yolunu ve SHA-256 değerini,
çalıştırılabilir dosyayı, ayrıştırma kipini ve süre sınırını inceleyin.
Çalıştırmalar ayrıca betik izin kipini ve çalışma zamanı tanıları ayarını da
gösterir. Kanıt denetimleri bildirimi ve kanıt profilini gösterir. Önizleme
isteği beklemede bırakır. Başarısız olursa **Reddet** kullanılabilir tek
eylemdir. İşlem bittiğinde araç yanıtı tam makbuzu içerir ve başarıyı yalnızca
`succeeded` durumu için bildirir. Bir kanıt yargısı için denetleyici raporunu
okuyun. Makbuz bağlantıyı, konuşmayı ve turu, ayrıca onaylanan istek için ana
bilgisayar tarafından verilen `review_id` değerini kaydeder. Makbuzunu
**Sonuçlar**'da görmek için tamamlanan istekte **İşlem makbuzunu aç**'ı seçin.
İşlemi bir kanıt paketine eklemek bu tanımlayıcıları kaydedildiği biçimiyle
içerir. İnceleme kimliği olmayan daha eski ajan makbuzları için tur, kullanılabilir
en özgül tanımlayıcıdır.

Yeni bir değerlendirme için bir Codex **İnceleyici (Reviewer)** kullanın. Ona
soruyu, beklenen davranışı ve incelemesi gereken çalıştırma kimliklerini verin.
Studio görevle birlikte seçilen yolu ve kaydedilmiş sürümü gönderir. İnceleyici
kaydedilmiş kodu, Git değişikliklerini, derleyici tanılarını, tanımları ve
saklanan işlem makbuzlarını inceleyebilir. Ana bilgisayar bu rolü konuşma
boyunca denetimli okumalarla sınırlar. Yazar çalışırken bağımsız bir inceleme
yürütmek için **Yeni konuşma**'yı seçin, **İnceleyici**'yi seçin ve inceleme
sorusunu gönderin. Aralarında geçiş yapmak için **Konuşma** seçicisini veya
**Konuşma değiştir** klavye komutunu kullanın. Her konuşma kendi taslağını,
dökümünü ve olay geçmişini tutar. Arka planda bir inceleme isteği iş birlikçi
panelinde görünür. İncelemek ve onaylamak için o konuşmaya geçin. **Durdur**
seçili turu keser. Bu konuşmalar geçerli tarayıcı sekmesine ve sağlayıcı
oturumuna aittir.

Tamamlanmış bir ajan yanıtını başka bir konuşmayla paylaşmak için üzerinde
**İletiyi ilet…** seçeneğini kullanın. Alıcıyı seçin ve tam metni inceleyin.
Studio hem göndereni hem de alıcıyı sağlayıcı bağlantısı ve konuşma kimliğiyle
tanımlar, yanıtı olay sıra numarasına göre seçer ve UTF-8 metninin SHA-256
değerini denetler. **Gelen kutusuna gönder**, onaylanan iletiyi projenin posta
kutusunda saklar. Teslim edilen metni okumak için **Paylaşılan iletiler**'i
açın. **Tüm proje**, operatörün özgün sağlayıcı oturumu sona erdikten sonra
da bir aktarımı bulmasını sağlar. Teslimat, alıcının bir sonraki turunu operatöre
bırakır.

Bir Codex yazarı `verum_handoff` ile bir aktarım önerebilir. Operatör teslimattan
önce aynı iletiyi inceler. Bir Codex yazarı veya inceleyicisi kendi posta
kutusunu okumak için `verum_inbox` isteyebilir. Bir Antigravity konuşması için
**Paylaşılan iletiler**'i açın ve göndermeden önce alınan alıntıyı taslağa
ekleyin.

Seçili konuşmayı incelemek için İş Birlikçi içinde **Eylem sırası**'nı
genişletin. Ana bilgisayar araya giren çağrılar boyunca her inceleme kimliğini
izler. Onayın gönderimden önce geldiğini ve sonucun aynı araca, tura ve
incelemeye ait olduğunu denetler. Bir isteği reddetmek onu gönderimden önce
sonlandırır. **Denetlenmiş (checked)** bir sıra başarısız bir çağrı veya
gönderim öncesi bir ret içerebilir. Ana bilgisayar konuşma başına en fazla 128
adım saklar. **Eksik (Incomplete)** bekleyen bir kararı, bitmemiş bir çağrıyı,
atlanan adımları veya makbuzu ya da inceleme kimliği eksik tamamlanmış bir
yürütmeyi tanımlar. **İhlal (Violation)** ilk çelişkili gözlemi tanımlar.

Codex yazarları ve inceleyicileri kendi konuşmalarını incelemek için argümansız
olarak `verum_action_sequence` isteyebilir. Döndürülen anlık görüntü devam eden
o okumayı hariç tutar ve inceleme kimliğini `inspecting_review` içinde adlandırır.
Operatörün paneli okumayı konuşmanın eylem sırasına dahil eder.

Mimari görünümünden **Belge kanıtlarını incele** seçeneğini veya bir bildirimin
yanındaki kanıt düğmesini seçin. Paket tam kaynak sürümünü, derleyici analiz
kapsamını, belge tanı sayısını ve seçili bildirimin sözleşmelerini veya alanlarını
gösterir. Tam paketi incelemek için **Makine tarafından okunabilir kanıt**'ı
genişletin veya bir inceleyiciye vermek için **Paketi kopyala**'yı kullanın.

Denetimli `verum_evidence` aracı bir çalışma alanı yolu ve `expected_source_hash`
kabul eder. Aynı seçimi sabitlemek için `verum_analyze` içinden bildirim kimliğini
ve proje sürümünü kullanın. İsteğe bağlı bir `operation_id`, saklanan bir işlemi
tam girdi belgesine bağlar. Bunu belirli bir bildirime bağlamak için denetleyici
raporunun da o bildirimi ad, UTF-8 bayt aralığı ve özet (digest) ile tanımlaması
gerekir. Bir çalıştırmanın proje sürümü kaydedilmez. Paket derleyicinin proje
sürümünü ayrı olarak bildirir. Düzenleyici işlemin girdisiyle eşleştiğinde
Sonuçlar içinde **İşlem kanıtını incele** seçeneğini kullanın.

Örneğin inceleyiciden `verum_receipt` ile bir çalıştırmayı incelemesini isteyin.
Tam çalıştırma kimliğini ve belirli bir kaynağı değerlendirirken onun
`expected_source_hash` değerini verin. Eşleşmeyen bir karma reddedilir. Başarılı
bir betik yürütmesi o çağrı için gözlemlenmiş bir sonuç tesis eder. Bir teorem
için bildirimi, kanıt profilini ve denetleyici sonucunu inceleyin. Yerel yürütmeyle
ilgili bir iddia için modeli o uygulamaya bağlayan ek kanıtları inceleyin.

### Eşzamanlı doğrulama kapısı ve ajan araç takımı {#synchronous-verify-gate-and-agent-toolset}

Bir ajanın önerdiği düzenleme kümesi kabul için sunulmadan önce Studio, aday sürüm
üzerinde **eşzamanlı bir doğrulama kapısı (synchronous verify gate)** çalıştırır
ve ilke ile mimari ihlallerini doğrudan öneri üzerinde işaretler:

- **Mimari kural dürüstlüğü (`ARH-001`..`ARH-009`)** ve boş sözleşmelere,
  sessiz aksiyom veya `admit` sızıntılarına ve bozuk mimari sınırlara karşı
  koruma sağlayan **ATS-V anti-örüntü denetimleri (`ATS-V-AP-043`)**.
- İstenmeyen Katman 1'den Katman 0'a referans düşüşlerini veya denetimsiz
  güvenli olmayan (`unsafe`) kullanımların eklenmesini algılayan **CBGR gerileme
  denetimleri (`CBGR-REG-001`, `CBGR-REG-002`)**.
- Bir bildirimin yetkisini genişleten yeni eklenmiş `using` bağlam yetkilerini
  işaretleyen **Yetki yükseltme denetimleri (`CAP-ESC-001`)**.

`verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` ve
`verum_action_sequence` araçlarına ek olarak Studio aşağıdaki denetimli ajan
araçlarını sunar:

| Araç | Amaç |
| --- | --- |
| `verum_test` | Çalışma alanı Yerel Test Çalıştırıcı'sını isteğe bağlı ad/modül süzgeçleriyle çalıştırır ve yapılandırılmış geçti/kaldı tanılarını döndürür. |
| `verum_grep` | Kaydedilmiş çalışma alanı dosyalarında düzenli ifade, tam sözcük, büyük/küçük harf ve yol süzgeçleriyle arama yapar. |
| `verum_cbgr` | Bir dosya için CBGR kaçış analizi (escape analysis) katmanlarını ve güvenli `&T` → `&checked T` yükseltme adaylarını inceler. |
| `verum_proof_view` | Bir imleç konumunda Proof Infoview hedef durumunu, hipotezleri, taktik önerilerini ve geçişli aksiyom/kanıtlanmamış bağımlılık uyarılarını sorgular. |
| `verum_verify_proposal` | İnceleme öncesinde bir aday düzenleme kümesine karşı eşzamanlı doğrulama kapısını (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) çalıştırır. |
| `verum_explain` | Derleyici, lint aracı ve doğrulama tanı kodları için yapılandırılmış açıklamaları ve düzeltme rehberliğini arar. |

Yerel istemciler belgelenmiş sağlayıcı protokollerini kullanır.
[Codex app-server kimlik doğrulaması ve araçları](https://learn.chatgpt.com/docs/app-server) ·
[Antigravity CLI ve ACP](https://antigravity.google/docs/cli/acp).
Claude abonelik tümleştirmesi sağlanmaz:
[Claude Agent SDK belgeleri](https://code.claude.com/docs/en/agent-sdk/overview),
Claude abonelik oturum açma olanağı sunan üçüncü taraf ürünler için Anthropic
onayı gerektirir. Studio bu gereksinimin yerine bir API anahtarı akışı koymaz.

## Deneyi incelenebilir tutma {#keep-an-experiment-inspectable}

Studio gönderilen her kaynağı ve yürütme makbuzunu çalışma alanında
`.verum-studio/runs/` altında saklar. Bir makbuz işlemi, kaynak karmasını,
çalıştırılabilir dosya yolunu, süre bütçesini, çıktıyı, çıkış bilgilerini ve
varsa kanıt raporunu kaydeder. Yakın zamanlı sonuçlar yeniden başlatma sonrasında
geri yüklenir; kapatma nedeniyle kesintiye uğrayan bir çalıştırma sonuçsuzdur.

Bu, sonucu tüm proje bağımlılıklarının, derleyici ikilisinin veya işletim
sisteminin dondurulmuş bir kopyasına değil, giriş kaynağına bağlar. İçe aktarılan
dosyalar bağımsız olarak değişebilir. Tekrarlanabilir bir tam proje iddiası
gerektirdiğinde bu yapıtları ayrıca saklayın.

En fazla iki işlem eşzamanlı olarak çalışır. Her çıktı akışı sınırlıdır; dış
duvar saati sınırı beş dakikaya kadar yapılandırılabilir. İptal alt işlemi
sonlandırır; Unix üzerinde işlem grubunu da sonlandırır. Kanıt işçisi ayrıca
kendi kabul ve işlem sınırlarını uygular. Bu sınırlar her iç aritmetik işlemin
kesilebilir olduğunu veya anlamsal bir iş bütçesine yazıldığını kanıtlamaz.

## Dil analizini ve proje yapısını inceleme {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="tr" />

Studio, `verum lsp` tarafından kullanılan aynı LSP hizmetini **öncelikli hızlı/yavaş
kuyruklara** sahip özel bir analiz işçisi üzerinde çalıştırır: etkileşimli
sorgular (üzerine gelme, tamamlama, imza yardımı, gezinme ve anlamsal belirteçler)
hızlı şeritte duyarlı kalırken tam çalışma alanı denetimleri ve doğrulama yavaş
şeritte çalışır ve bir dosya sistemi izleyicisi dış dosya değişikliklerini
`didChangeWatchedFiles` aracılığıyla yayar. Tanılar kaydedilmemiş düzenlemeler
dahil geçerli arabelleğe başvurur.

Düzenleyicide dil sunucusu **anlamsal belirteç vurgulama** (`&checked`,
`&unsafe`, `deprecated` ve `async` sembollerini görsel olarak ayırt eder),
**LSP kod katlama**, canlı `activeParameter` izlemeli **İmza Yardımı**, **Satır
İçi İpuçları** (çıkarılan türler ve parametre adları), **Çağrı Hiyerarşisi**
(**Alt + Shift + H**), **Tür Hiyerarşisi**, **Tür Tanımına Git**, **Uygulamaya
Git** (**Alt + Shift + F12**; **Alt + F12** **Tanıma Göz At** penceresini açar),
**Belge ve Çalışma Alanı Sembolleri** (**Command/Ctrl + Shift + O** /
**Alt + Shift + O**) ve **Tüm Başvuruları Bul** (**Shift + F12**) özelliklerini
yönetir. **Tanılar**'ı açmak için düzenleyici durum çubuğundaki analiz göstergesini
seçin. İçe aktarılan bir bildirimden gelen tanılar bağımlılık dosyasını ve onun
kendi kaynak aralığını gösterir. İçe aktaran dosyada metnin altını çizmezler.
Birini seçmek bağımlılığı açar ve aralığı seçmeden önce kaynak karmasını ve proje
sürümünü denetler; değişen kaynaklar yeni analiz gerektirir.

**Geçerli dosya** içinde tanı kodu, ileti veya yola göre arama yapın. Arama
derleyici notlarını ve ilgili konumları içerir. Herhangi bir sırada hepsini
gerektirmek için birden fazla sözcük girin. Proje lint'inde olduğu gibi çift
tırnak bir ifadeyi bir arada tutar. Örneğin `E400 "type mismatch"` hem kodu
hem de ifadeyi gerektirir. Sonuçları daha da daraltmak için bir önem derecesi
seçin. Sekme sayısı eşleşen bulguları ve bağımlılıklar dahil toplamı gösterir.

Tanılar arama alanında görüntülenen ilk eşleşmeyi açmak için **Enter** tuşuna,
son eşleşmeyi açmak için **Shift + Enter** tuşuna basın. Her iki kısayol da
bir bağımlılığı açabilir. Listeye döndüğünüzde arama yerinde kalır.

**F8** ve **Shift + F8** açık dosyadaki eşleşen bulgular arasında gezinir. Tek
eşleşme zaten seçili olduğunda her iki tuş da araç ipucunu açar. Kaynağını
açmak için listeden bir bağımlılık bulgusu seçin. Tüm bulguları yeniden
göstermek için **Süzgeçleri sıfırla**'yı kullanın veya süzgeç denetimlerinde
**Escape** tuşuna basın. **Proje lint'i** kendi arama ve önem derecesi ayarlarını
korur. Bu görünüm açıkken **F8** ve **Shift + F8** geçerli dosyadaki tüm
tanılarda gezinir. Süzgeçlerini kullanmaya devam etmek için **Geçerli dosya**
sekmesine geri dönün.

Kaynak aralığına gitmek için bir tanıyı seçin. Derleyicinin notlarını ve önerilen
eylemi okumak için bir bulgunun yanındaki **Derleyici ayrıntıları**'nı genişletin.
Düzenleyici aynı ayrıntıları tanı araç ipucunda gösterir. Bir fonksiyonun içindeki
hatalar için derleyici bulabildiğinde kapsayan bildirimi notta adlandırır. Ajan
analiz aracı bu notları ve önerileri tanıyla birlikte alır.

Kaydedilmiş bir işlem **Tanılar / standart hata** içinde iletilere sahip olabilir.
Studio, biçimlendirilmiş hata ve uyarı satırlarındaki ilk sekiz ayrı kodun her
biri için bir arama sunar. Açıklamasını okumak için bir kod seçin. İşlem
bittikten sonra karşılık gelen satır ve sütunu açmak için `src/main.vr:2:19`
gibi bir konum seçin. Studio çalışma alanı içindeki Verum dosyalarında en fazla
sekiz ayrı konum listeler. **Denetle** için geçici dosya adı denetlediğiniz
dosyaya geri eşlenir. Hem **Denetle** hem de **Çalıştır** için girdi dosyası,
kaydedilmemiş düzenlemeler dahil kaydedilen kaynakla hâlâ eşleşmelidir. Derleyici
bir ifadeyi şapka işaretleriyle (`^`) işaretlerse ve kaynak satırının tamamı
eşleşirse Studio o ifadeyi seçer. Örneğin bir tanı `42` sayısının her iki
basamağının altını çizdiğinde bağlantı her iki basamağı da seçer. Alt çizgi
eksik veya belirsizse bağlantı imleci bildirilen sütuna yerleştirir. Bir
bağımlılıktaki konum açık arabelleğe veya diskteki sürüme başvurur.

Bir program da bu biçimde metin yazdırabilir. Studio özgün çıktıyı ve işlem
durumunu korur. Bir konumu veya açıklamayı açmak kaynağı değiştirmez.

Yalnızca o bulgu için eylem istemek üzere açık dosyadaki bir bulgunun yanından
**Hızlı düzeltme / Kod eylemleri**'ni seçin. Düzenleyici seçimini korur. Bir
bağımlılıktaki bulgu için önce bağımlılığı açın.

Derleyici bir metin düzenlemesi sağladığında **Derleyici ayrıntıları** başlığını
gösterir. Tanılar süzgecinde başlığı arayabilirsiniz. Düzenlemeyi önizlemek
için açık dosyada bir başlık seçin. Studio dil hizmetinden geçerli bir eylem
ister ve dosyasının, aralığının ve değiştirmesinin hâlâ eşleştiğini denetler.
Eylem değiştiyse veya birkaç eylem eşleşiyorsa geçerli bulguyu yeniden seçin.

Örneğin derleyici, görünür alanlar arasında tek bir yakın eşleşme olduğunda
yanlış yazılmış bir alanı düzeltmeyi önerebilir. Kısaltma başlatıcısı için
önizlemenin özgün değişkeni iki nokta üst üstenin sağında tuttuğunu denetleyin.

`using` listesinde bilinmeyen bir bağlam için **F8** adı seçer. Seçim için
kod eylemleri istemek üzere **Ctrl + .** (macOS'ta **Cmd + .**) tuşlarına basın.
Studio o seçimdeki tanıları dil hizmetine gönderir. Yeniden düzenlemeler
(refactoring) de listede görünebilir.

Konumlarını, kaldırılan metni ve eklenen metni incelemek için bir metin
düzenlemesi seçin. **F2**, yeni bir sembol adı girdikten sonra birleşik bir
çok dosyalı diff önizlemesi açar. Tek dosyalı düzenlemeler için **Düzenleyiciye
uygula** geçerli arabelleği günceller, böylece hazır olduğunuzda kaydedebilirsiniz;
**İptal** arabelleğe dokunmadan bırakır.

Çok dosyalı `F2` yeniden adlandırma ve dosyalar arası yeniden düzenlemeler
atomik karşılaştır-ve-değiştir (compare-and-swap) uygulaması (`workspace.apply_edits`)
kullanır: Studio her hedef dosyanın beklenen sürümünü doğrular, `.verum-studio/checkpoints/`
altında otomatik bir uygulama öncesi kontrol noktası oluşturur, tüm düzenlemeleri
birlikte uygular ve herhangi bir sürüm uyuşmazlığında temiz biçimde geri alır;
böylece kısmi yeniden adlandırmalar hiçbir zaman diske inmez. Beklerken bir
hedef arabelleği düzenlediyseniz eylemi yeniden isteyin.

**Tanılar** içinde **Geçerli dosya**'yı seçin ve görüntüleme sırasına göre bir
rapor kopyalamak için süzgeçlerin yanından **Görünür tanıları kopyala**'yı
seçin. Yalnızca bir bağımlılıktaki hataları toplamak için **Hata**'yı seçin ve
arama kutusuna yolunu girin. Ayrıca kopyala düğmesine odaklanıp **Enter**
tuşuna da basabilirsiniz. Kopyalama, geçerli analizde en az bir eşleşen bulgu
varken kullanılabilir. Bu görünüm bağımlılık tanılarını içerir. Çalışma alanı
genelindeki kaydedilmiş kaynaklar için [Proje lint incelemesi](#review-project-lint)
bölümüne bakın.

Bir hata raporu hazırlamak için **Geçerli dosya** içindeki bir bulgunun yanından
**Tanıyı kopyala**'yı kullanın. Metin önem derecesini, mevcut olduğunda kodu,
dosyayı ve bire dayalı satır ile sütunu içerir. **Derleyici ayrıntıları**
daraltılmış olsa bile tam iletiyi, notları, önerilen eylemleri ve ilgili
konumları içerir. Dosya konumları çalışma alanına göreli yollar kullanır. Studio
çalışma alanında bir yolu çözümleyemezse satırı ve sütunu korur ve yolu atlar.

Studio kopyalamadan önce analizin güncel olduğunu denetler. Tarayıcınız panoyu
engelliyorsa pano erişimine izin verin ve yeniden deneyin. Paylaşmadan önce
raporu inceleyin. Studio düzenleyici arabelleğini eklemez ancak derleyici
iletileri kaynağınızdan alıntı yapabilir.

Bir yazma işlemi bağımlı bir tanığı geçersiz kılacaksa ana tanı yazma hedefini
veya değiştiren yöntem adını seçer. İlgili konumu, tanığın türünü tesis eden
önceki alan izdüşümünü seçer. Her iki aralık da geçerli arabellekteki
düzenlemeleri izler.

Tamamlama ve üzerine gelme dil sunucusunu kullanır ve **F12** bir tanıma
gider. Başka bir dosyaya gezinmek, kaydedilmemiş değişiklikler için mevcut
inceleme akışını korur.

**Yapı**, dil sunucusunun ayrıştırılmış AST'sinden bildirimleri, bağlam
gereksinimlerini, önkoşulları ve sonkoşulları yansıtır. Tam kaynak aralığına
dönmek için bir bildirimi veya yan tümceyi seçin. Teorem, yardımcı teorem ve
sonuç teorem kartları bir mantıksal kanıt eylemi sunar; sonkoşullu fonksiyonlar
bir sonlu sözleşme eylemi sunar. Bu eylemler kanıt seçiciyle aynı geçerli
bildirim modelini kullanır. Proje denetçisi çalışma alanı dosya envanterini
analiz edilmiş belge anlık görüntüleriyle birleştirir. Her anlık görüntü
belge sürümünü, kaynak karmasını ve proje üretim karmasını taşır. Kapalı
bağımlılıklar **Dizinlenmiş kaynak** olarak işaretlenebilir: bildirimleri içe
aktarmalar için kullanılabilirken gövdeleri açık arabellek denetimi almamıştır.
Diğer dosyalar analiz edilmemiş olarak işaretlenir. Geçersiz veya bekleyen kaynak
sürümleri eski bir yapıyı güncel olarak görüntülemez.

Çalışma alanı kaynaklarına yol sırasıyla göz atmak için **Kaynak mimarisi**
altında **Proje dosyaları**'nı açın. **Daha fazla kaynak dosyası yükle** sonraki
sayfayı ekler ve önceki dosyaları kullanılabilir tutar. Ajan aracı `verum_project`
aynı envanteri kullanır. Devam etmek için `after` olarak `workspace.next`
geçirin. Boş (null) bir imleç son sayfayı işaretler.

**Yapı** ayrıca sahip modül veya öğe üzerindeki [`@arch_module`](../architecture-types/index.md)
bildirimlerini de gösterir. **Bildirilen mimari**, özniteliğin derleyici
tarafından kullanılan aynı çekirdek ayrıştırıcı tarafından yorumlandığı anlamına
gelir. Bildirilen kısıtlamaların denetlendiği veya modülün kanıtlandığı anlamına
gelmez. `foundation`, `stratum` ve `lifecycle` gibi açık argümanlar kaynak
yazımlarını korur. Yakalanan sürümdeki tam aralığına gitmek için bir argüman
değerini veya öznitelik adını seçin.

Ayrıştırıcı tarafından sağlanan değerler dahil kanonik biçimi incelemek için
**Çekirdek yorumu ve varsayılanlar**'ı genişletin. Bu varsayılanlar açık kaynak
argümanlarından ayrıdır. **Geçersiz mimari bildirimi** argümanlarını korur ve
kanonik bir biçim sunmadan yorumlama hatasını bildirir. Dosya ayrıştırılamıyorsa
mimari bildirimleri kullanılamaz; eksik bir ek açıklama mimari doğruluğu tesis
etmez.

Ajan analizi ve kanıt istekleri bu aynı bildirim durumlarını, argümanları ve
kaynak aralıklarını sürüme bağlı anlık görüntüde alır. Derleyici tanıları,
yürütmeler ve kanıt sonuçları ayrı kanıtlar olarak kalır; bir yaşam döngüsü
ek açıklaması başarılı bir kanıt denetiminin yerini tutamaz.

Paylaşılan hizmet, derleyicinin modül kayıt defterini ve bildirim hazırlığını
kullanarak modül yolu içe aktarmalarını yakalanan proje kaynaklarına ve yerel
yol bağımlılıklarına göre çözümler. **Yapı**, çözümlenen içe aktarma bağlamalarını
ve çıkarılan bildirim türlerini görüntüler; içe aktarılan tanımlar, takma adlar
ve yeniden dışa aktarmalar dahil olmak üzere bildiren kaynaklarına gider. Dışa
aktarılan bir arabirimi değiştiren bağımlılık düzenlemeleri etkilenen tüketicileri
yeniden denetlerken, yalnızca gövde düzenlemeleri aralık duyarsız arabirim parmak
izi alma yoluyla önbelleğe alınmış tüketici denetimlerini yeniden kullanır ve
tanım aralıklarını yerinde yeniler. Dış değişikliklerden sonra proje yenileme
denetimini kullanın; odağı geri döndürmek de geçerli kaynak analizini yeniler.

Seçili modülü incelemek için kaydedilmiş bir proje dosyasında **Kaynak mimarisi**'ni
açın. **İçe aktaranlar (Imported by)** düzenleyicide kapalı dosyalar dahil ondan
bağlama içe aktaran modülleri listeler. **Şuradan içe aktarır (Imports from)**
seçili modülün çözümlenen adlarını sağlayıcıya göre gruplar. Özgün `mount`
ifadesini ve yerel adlarını görmek için bir modülü genişletin. Kaynak aralığını
ziyaret etmek için `mount` ifadesini veya bildirimini ziyaret etmek için çalışma
alanı tanımına sahip bir adı seçin.

**Dolaylı içe aktarma bağımlıları**, en kısa mesafeye göre sıralanmış iki veya
daha fazla çözümlenmiş içe aktarma yoluyla erişilebilen modülleri listeler. En
kısa bir zinciri incelemek için bir modülü genişletin ve kaynağını ziyaret etmek
için bir `mount` seçin. Görünüm ajan araçlarına sunulan aynı sürüme bağlı
çözümleyici kenarlarını kullanır; metin eşleştirme veya adlandırma kurallarından
bağlantı çıkarmaz. Döngüler modülleri tekrarlamaz. Bu içe aktarma erişilebilirliğidir,
bir düzenlemenin davranışı değiştirdiğinin kanıtı değildir. Çözümlenmemiş içe
aktarmalar ve dizin dışındaki kaynaklar ek yolları gizleyebilir.

Kapsam satırı dizinlenmiş kaynaklara göre incelenen modülleri, çözümlenmemiş içe
aktarmaları ve incelenemeyen kaynakları gösterir. Kapalı dosyalar dahil
ayrıştırma veya modül kayıt boşluklarını ve çözümleyici hatalarını görmek için
genişletin. Tüm dizini tek seferde işlemeden listeyi süzün ve ek girdileri
gösterin. Konumunu ziyaret etmek için bir kaynak veya `mount` seçin. Kapsam
eksik olduğunda boş bir çözümlenmiş kenar listesi yalıtımı tesis etmez. Seçili
modül kendi hatalarını ve çözümleyici iletilerini de gösterir. Yapılandırma
hangi içe aktarmaların etkin olduğunu belirler. İlişkiler görüntülenen proje
sürümü için ad çözümlemesini açıklar. Bir yolun çalışıp çalışmadığını veya bir
sözleşmenin geçerli olup olmadığını tesis etmek için karşılık gelen yürütmeyi
veya kanıtı çalıştırın. Ajan araçları aynı ilişkileri `verum_project` içinden
`import_topology` içinde alır. Topoloji kapsamını `indexed-source-mounts` olarak
tanımlar, proje sürümünü taşır ve yakalanan kaynak kimliğini her ilişkiye veya
hataya ekler. Studio bu sonuçları farklı bir proje sürümüyle veya kaynak
karmasıyla birleştirmeyi reddeder. Kaynak baytları değişmese bile düzenleyici
sürümleri yenilenir. Bunlar içe aktarma ilişkileridir; veri akışı, çalışma zamanı
sırası veya kanıt kapsamı iddia etmezler.

Bir proje bildirimi proje düzenini seçer: bu dizin mevcut olduğunda `src/`
kaynak köküdür. Bir bildirim olmadan çalışma alanı dizini kaynak köküdür; iç
içe bir `src/` sıradan bir modül ad alanı olarak kalır ve yanındaki betikleri
gizlemez.

Yeni bir kaydedilmemiş girdi, yolu `src/` dışında ancak çalışma alanı içinde
olduğunda bile proje içe aktarmalarını, türleri ve tanım gezintisini kullanmaya
devam edebilir. Modül kimliği ve düzenleyici arabelleği birlikte yakalanır.
Kaynak düzeni dışındaki girdiler diskte bir dosya gerektirmeden belge oturumları
aracılığıyla katılır. Çakışan bir modül sahibi dosya sırasına göre seçilmek
yerine tanılanır. Kaynak tarafından bildirilen ve açık betik kipleri için de
aynı kurallar geçerlidir.

`verum studio`, sürüm derleyicisinin gömülü standart kütüphane üstverisini
kullanır. Bağımsız sunucu eşleşen sürümden `--stdlib-metadata /path/to/runtime.core_metadata`
kabul eder. Düzenleyici, Yapı görünümü ve denetimli ajan araçları aynı üstveri
kimliğini ve tür analizini paylaşır. Dışa aktarılan bildirim türleri, iç içe
referanslar ve genel (generic) argümanlar dahil yeniden adlandırılmış içe
aktarmalar boyunca bildiren modüllerini korur. Bir kütüphanenin özel içe aktarma
yazımı yeni bir genel tür oluşturmaz. Genel yeniden dışa aktarmalar kopyalanmış
bir tanımlayıcı içeren arşiv modülü yerine kaynak bildiriminin sahibini korur;
aynı ada sahip ilgisiz bildirimler bir kimlik tesis etmez. Kaynak metni olmayan
kütüphane sembolleri bir gezinme hedefi olmadan türlerini ve bildiren modüllerini
görüntüler. **Tanılar** içinde analiz kapsamı geçerli sürüm için kullanılan
kaynak dosyalarını ve kütüphane bilgilerini tanımlar. Studio sürüm üstverisini
kullandığında şema sürümünü ve SHA-256 özetini görmek için kapsamı genişletin.
Belgeyi düzenlemek analiz bitene kadar önceki kapsamı temizler.

Kurulu ikili `cog`lar ve yalnızca kaynaklı genel protokol tohumlama bu düzenleyici
yolunun dışında kalır. Tam proje derleme ve kanıt kabulü hâlâ karşılık gelen
CLI işlemini gerektirir. Analiz istekleri kuyruk süresi dahil ortak bir 30
saniyelik bütçeye sahiptir. Süresi dolan veya terk edilen istekler derleyici
analizine işbirlikçi iptal sinyali gönderir; kuyruktaki süresi dolmuş istekler
atlanır. Derleyici kontrol noktaları başarılı bir yargı yayımlamadan veya kısmi
tür bilgisini saklamadan kesilen işi durdurur. Bu gerçek zamanlı bir yürütme
garantisi değil, işbirlikçi iptaldir. Değişmemiş başka bir kaydedilmiş kaynağı
açmak zaten açık olan belgeler için geçerli analizi yeniden kullanır. İlgisiz
düzenlemeler de gözlemlenen modül girdileri hâlâ eşleştiğinde tamamlanmış
denetimleri yeniden kullanır; bir bağımlılıktaki yalnızca gövde düzenlemeleri
aralık duyarsız arabirim parmak izi alma yoluyla önbelleğe alınmış tüketici
denetimlerini yeniden kullanır ve değişmemiş tüketicileri yeniden tür denetiminden
geçirmeden tanım aralıklarını yenilerken, arabirim değişiklikleri etkilenen
bağımlıların yeniden denetlenmesini tetikler. Zaman aşımına uğrayan bir analiz
başarılı bir denetim değildir. Bildirim/bağlam görünümü Tür Olarak Mimariyi
keşfetmeye yönelik bir kaynak izdüşümüdür; çalışma zamanı uygulama karşılığının
kanıtı değildir. Kaynak yakalama sınırları ve bağımlılık kapsamı için
[LSP analiz kapsamı](./lsp.md#diagnostics) bölümüne bakın. Canlı analiz ve
işlem planlayıcısı seçili kaynak kipini paylaşır. Ajan istekleri varsayılan olarak
`source` olmak üzere `source_mode: "source"` veya `source_mode: "script"` kabul
eder; kanıt paketi analizinde ve saklanan işleminde aynı kipi gerektirir.

Denetimli ajan araçları `verum_analyze` ve `verum_project` aynı hizmeti ve anlık
görüntü biçimini kullanır. Analiz, diske yazmadan gönderilen kaynağı inceleyebilir;
kaynağı atlamak kaydedilmiş dosyayı analiz eder. Dil incelemesi rastgele LSP
komutları yürütemez veya çalışma alanı yol kısıtlamalarını aşamaz. Denetimli
`verum_format` aracı dosya yazmadan aynı biçimlendirici aracılığıyla sürüme
bağlı düzenlemeler döndürür; bir öneriyi uygulamak ayrı bir inceleme olarak kalır.

MCP aktarımı, eksiksiz bir modüller arası mimari grafiği, yerel durum yapıtı
içe aktarması ve kalıcı konuşma sürdürme Studio'ya tümleşik değildir. Mevcut
uçbirim araçları ayrı yetenekler olarak kalır.

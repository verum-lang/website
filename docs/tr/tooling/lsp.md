---
sidebar_position: 4
title: LSP
description: "Dil Sunucusu Protokolü 3.17 — tanılamalar, tamamlama, üzerine gelme (hover), iyileştirme karşı örnekleri, CBGR ipuçları."
locale: "tr"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/tr/docs/tooling/lsp"
---

# Dil Sunucusu {#language-server}

`verum lsp`, varsayılan olarak stdin/stdout üzerinden bir **Dil Sunucusu
Protokolü 3.17** (Language Server Protocol 3.17) sunucusu çalıştırır; ayrıca
`--transport socket --port <PORT>` (`127.0.0.1` üzerinde TCP) ve
`--transport pipe` (Unix alan soketi `/tmp/verum-lsp.sock` veya Windows
adlandırılmış borusu `\\.\pipe\verum-lsp`) seçeneklerini de destekler. Her
büyük düzenleyici bağlanabilir. Sunucu, dizinleme altyapısını
[Studio](/tr/docs/tooling/studio) ve REPL ile paylaşır.

## Hızlı başlangıç {#quick-start}

İyileştirme üzerine gelme (hover) imzalarını, CBGR ödünç alma katmanlarını ve `verum lsp` üzerinden gelen canlı tanılamaları incelemek için bu bağımsız dosyayı LSP destekli herhangi bir düzenleyicide açın:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## LSP kurulumunuzu 60 saniyede doğrulayın {#verify-lsp-in-60-seconds}

1. **Sunucu ikilisinin başladığını doğrulayın:** `verum lsp --help` komutunu çalıştırın ve düzenleyicinizin `PATH` üzerindeki aynı `verum` çalıştırılabilir dosyasını işaret ettiğini doğrulayın (standart kütüphane üst verisinin kullanılabilirliğini kontrol etmek için `verum doctor` kullanın).
2. **Aktarım kipini kontrol edin:** çoğu düzenleyici `verum lsp` komutunu stdio üzerinden başlatır; uzaktan hata ayıklama veya el ile inceleme için `--transport socket --port 9257` veya `--transport pipe` parametrelerini geçirin.
3. **Canlı analiz kapsamını inceleyin:** bir başlangıç yüklemesi sembolünün (`List`, `Maybe`) veya bir `mount core.*` içe aktarımının üzerine gelin. Tanılamalar bağımsız bir konakta eksik standart kütüphane üst verisi bildirirse sürüm ikilisinin gömülü `.core_metadata` yapıtının sağlam olduğunu doğrulayın.
4. **Betik ve modül kipini eşleştirin:** `#!` veya `// /// script` ön bilgisi olmayan dosyalar varsayılan olarak modül sözdizimini kullanır; üst düzey karalama betiklerini `languageId: "verum-script"` ile açın veya bir betik başlığı ekleyin.
5. **Tam proje denetimlerini doğrulayın:** LSP düşük gecikmeli geri bildirim için açık tamponları ve başvurulan bağımlılık bildirimlerini denetler; tam proje derleme ve sözleşme kabulü için CLI üzerinden `verum check` veya `verum verify` çalıştırın.

## Özellikler {#features}

### Tanılamalar {#diagnostics}

Açık belgeler, yakalanmış bir proje kaynak üretimine (source generation) göre
ayrıştırılır ve tür denetiminden geçirilir. Hizmet; modül adayı çözümlemesini,
dışa aktarım görünürlüğünü, içe aktarım çözümlemesini ve bildirim hazırlamayı
derleyiciyle paylaşır. Dolayısıyla proje türleri, işlevler, takma adlar ve
yeniden dışa aktarımlar; tanılamaları, içe aktarılan ad tamamlamalarını,
üzerine gelme (hover) bilgilerini ve tanım gezinmesini aynı kaynak kayıt
defterinden besler.

`#!` ile (UTF-8 BOM toleranslı) veya satır içi `// /// script` ön bilgi
(frontmatter) bloğuyla başlayan kaynak dosyalar betik olarak analiz edilir.
Üst düzey deyimleri derleyicinin betik kapsamını kullanır ve tanılamalar özgün
kaynak konumlarını korur. Bir `// /// script` ... `// ///` ön bilgi bloğu
yerel `path` bağımlılıklarını — ister tablo dizisi biçiminde
(`dependencies = [{ name = "helper", path = "./helper" }]`) ister tablo
biçiminde (`[dependencies]` / `helper = { path = "./helper" }`) —
bildirdiğinde, dil sunucusu `verum.toml` gerektirmeden tanılamalar, üzerine
gelme, tamamlama ve tanıma gitme için bu yerel modülleri otomatik olarak
çıkarır ve çözümler. Betik başlığı olmayan dosyalar varsayılan olarak modül
sözdizimini kullanır. İstemciler, üst düzey deyimlere izin vermek için bir
girdiyi açıkça `languageId: "verum-script"` ile veya kaynak bildirimlerini
korumak için `"verum"` ile açabilir. Kip o belgeye aittir, proje revizyonuna
katılır ve artımlı düzenlemelerde korunur. İçe aktarılan dosyalarda betik
sözdizimine izin vermez. Kipi değiştirmek için belgeyi kapatıp ilgili dil
kimliğiyle yeniden açın. Studio bu paylaşılan ilkeyi yürütme seçeneklerinde
sunar.

Bir `Verum.toml` veya `verum.toml` bildirimi cog adını ve yerel yol
bağımlılıklarını sağlar; `src/` dizini mevcut olduğunda bunu kaynak kökü
olarak seçer. Bildirim yoksa çalışma alanı dizini kaynak kökü olarak kalır.
Açık tamponlar, yakalanmış disk içeriklerini geçersiz kılar. Etkin bağımlılık
içeriklerindeki değişiklikler, belge sürümü değişmemiş tüketiciler dahil
olmak üzere açık tüketicileri yeniden denetler. Değişmemiş kayıtlı bir
kaynağın açılması veya kapatılması diğer belgelerin analizini yeniden
kullanır. Kaynak düzenindeki düzenlenmiş bir bağımlılığın kapatılması disk
içeriklerini geri yükler ve bu içerikler farklı olduğunda tüketicileri
geçersiz kılar. Hiç kaydedilmemiş bir dosyanın kapatılması bildirimlerini
üretimden kaldırır. Yeniden kullanım, başarısız aramalar ve takma adlar
dahil olmak üzere denetleyici tarafından okunan gerçek modül verilerine
dayanır. İlgisiz düzenlemeler, tamamlanmış bir denetimi korurken proje
üretim makbuzunu ilerletebilir. Yeniden dışa aktarımlar, gözlemlenen bildirim
değişiklikleri ve yeni çözümlenebilen içe aktarımlar bu yeniden kullanımı
geçersiz kılar; bir katalog taraması ihtiyatlı olarak tüm kataloğa bağımlıdır.
Dosya izleyici bildirimleri ve analiz istekleri de değişen disk kaynaklarını
ve bildirimlerini algılar.

Proje içindeki ancak yapılandırılmış kaynak kökünün dışındaki açık girdiler de
analize katılır. Projeye göre modül sahiplikleri ve kesin tampon baytları
aynı kaynak üretimine girer; hizmetin önce onları kaydetmesine veya ek
dizinlerde aramasına gerek yoktur. Bu girdiler açık oldukları sürece
katılırlar. İçe aktarımlar, türler ve gezinme, normal proje kaynaklarıyla aynı
kayıt defterini kullanır. Aynı modülü sahiplenen iki kaynak dosya belirsiz
olarak reddedilir; hiçbir dosya diğerini geçersiz kılmaz. Açık betik kipi bu
kuralı atlamaz veya bir girdinin kurulu bir kütüphane modülünün yerini
almasına izin vermez. Proje ad alanı yapılandırıldığında modül sahipliği
korunur. Aynı son eke sahip yerel ve bağımlılık modülleri ayrı kimliklerini
korur; belirsiz bir göreli istek, kayıt sırasına göre birini seçmek yerine
nitelenmelidir.

Yayımlanan her tanılama kümesi kendi belge sürümünü içerir; anlık görüntü
(snapshot) istekleri ayrıca etkin kaynaklardan, proje yapılandırmasından ve
kütüphane kimliğinden türetilen bir proje üretim özeti döndürür. Belge
sürümleri ve yeniden açma enkarnasyonları ayrı yayım korumaları olarak kalır.
Bayat tanılama üretimleri güncel sonuçların yerini alamaz. `verum/getProfile`
tamamlanan proje denetimlerini `compilationMetrics.projectChecks` içinde
bildirir; böylece değişmemiş belge yeniden kullanımı gözlemlenebilir olur.
Konumlar, BMP dışı karakterler ve CRLF satır sonları dahil olmak üzere LSP
UTF-16 sütunlarını kullanır. Çalışma alanı kökü olmadan analiz modül-yerel
kalır.

Release CLI, gömülü standart kütüphane tür üstverisini bu hizmete sağlar.
Kütüphane içe aktarımları; bildirim sahipliği, genel görünürlük, sabitler ve
statik değerler dahil olmak üzere derleyicinin modül-dışa aktarım
izdüşümünü ve tür denetleyicisini kullanır. Anlık görüntüler
`library_metadata.sha256` alanını içerir; yapıt kimliği de proje üretim
özetine katılır. Kaynak metni olmayan kütüphane sembolleri, uydurulmuş bir
gezinme konumu olmadan tür bilgisi sağlar.

Bağımsız ana bilgisayarlar eşleşen release `.core_metadata` yapıtını
sağlayabilir. Bu olmadan `analysis_scope`, yerleşiklerle (builtins) analiz
bildirir. Kayıt defterinden kurulu ikili cog'lar düzenleyici hizmeti
tarafından yüklenmez. Yalnızca kaynak (source-only) kapsayıcı protokol
tohumlama işlemi derleyici sorumluluğu olarak kalır. Boş bir tanılama
listesi, tüm bağımlılık gövdelerini veya tüm proje sözleşmelerini değil, açık
modül gövdelerini ve kullanılabilir bağımlılık bildirimlerini kapsar. Derleme
kabulü için CLI proje denetleyicisini kullanın. İsteğe bağlı disk lint
denetimi yalnızca kayıtlı kaynak tamponla eşleştiğinde çalışır; imleç
iyileştirme doğrulaması ayrı bir istektir.

Tanılama aralıkları, onları üreten dosyaya ve kaynak revizyonuna aittir. Bir
bağımlılığı içe aktarırken keşfedilen hatalar, kapalı dosyalar dahil olmak
üzere o bağımlılık için yayımlanır; tanılama çekme (pull) yanıtları bunları
ilgili belge raporları olarak içerir. Belge anlık görüntüleri bunları
geçerli tamponun tanılamalarından ayrı olarak, kaynak URI ve SHA-256 ile
birlikte `dependency_diagnostics` içinde sunar. Unicode sütunları LSP UTF-16
koordinatlarını kullanır.

`verum/documentSnapshot` ve `verum/projectSnapshot` istekleri aynı
bildirimleri, çözümlenmiş bağlamaları, kaynak özetlerini, proje revizyonunu ve
yakalama sorunlarını Studio'ya, VS Code'un Architecture görünümüne ve
incelenmiş aracı araçlarına sunar. Kaynak yakalama işlemi 4.096 dosya, dosya
başına 512 KiB ve toplam 64 MiB ile sınırlandırılmıştır; bir sınırı aşmak
eski bir üretimi tutmak yerine analizin kullanılamadığını bildirir. Açık
kaynak-kütüphane dizinleri, cog adından mutlak kaynak köküne eşlenen başlangıç
`initializationOptions.libraryRoots` haritası üzerinden sağlanabilir. Özel
derleme özelliği seçimi, dosyaya göreli bağlamalar (mounts) ve ikili arşiv
yükleme, derleyici derleme sorumlulukları olarak kalır.

### Kayıpsız IDE sözdizimi ağacı {#lossless-ide-syntax-tree}

Açık belgeler kayıpsız artımlı sözdizimi ağacı veri hattı (`LosslessParser` /
`AstSink` ile `EventBasedParser`) üzerinden ayrıştırılır; bu, tanılamalar,
gezinme ve yeniden düzenleme için kullanılan anlamsal AST'nin yanında birebir
gidiş-dönüş (round-trip) kaynak metnini korur.

Her yüzey yazımındaki protokol bildirimleri — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` ve
`unsafe type ... is protocol` — ayrı bir indirgenmiş ayrıştırıcı yerine
doğrudan kanonik derleyici dilbilgisine devredilir. Hem kayıpsız somut
sözdizimi ağacı hem de indirgenmiş kanonik `TypeDecl` protokol taşıyıcısı;
kesin `FileId` kimliğini, bayt doğruluğunda aralıkları, bitişik öndeki dış
öznitelikleri (`@cfg` ve `@deprecated` gibi), görünürlük niteleyicilerini
(kısıtlı `public(in ...)` dahil), genel parametreleri, `extends`
sınırlarını, `where` ve `where meta` yan tümcelerini, ilişkili türleri ve
sabitleri ve bağlam yöntemi imzalarını korur. Hatalı biçimlendirilmiş bir
protokol bildiriminin içinde sözdizimi kurtarma çalıştığında, kurtarılan her
ayrıştırıcı tanılaması hataya yol açan tam belirteç aralığında yayılır.

### Kod gezinme {#code-navigation}

- **Tanıma / bildirime / tür tanımına / uygulamaya git.**
- **Başvuruları bul** — protokol yöntemi dağıtımları dahil. Bağlanmış
  (mounted) bir işlev için sunucu, bir içe aktarım takma adı üzerinden yapılan
  çağrılar dahil olmak üzere açık dosyalar arasında bildirimi izler. Aynı ada
  sahip yerel bir bağlama farklı bir bildirime aittir.
- **Belge sembolleri** — üst düzey öğelerin daraltılabilir ağacı.
- **Çalışma alanı sembolleri** — cog'lar genelinde bulanık (fuzzy) arama.
- **Belge vurgulamaları ve bağlantıları** — aynı sembol vurgulama ve
  tıklanabilir `mount` bağlantıları.
- **Seçim ve katlama aralıkları** — sözdizimine duyarlı seçimi
  genişletme/daraltma ve kod katlama.
- **Çağrı hiyerarşisi** — bu işlevi kim çağırıyor, o kimleri çağırıyor.
- **Tür hiyerarşisi** — bu protokolü kim uyguluyor, bunu kim genişletiyor.
- **Kod merceği (Code lens) ve satır içi hata ayıklama değerleri** —
  çalıştırılabilir giriş noktaları ve hata ayıklayıcı değer incelemesi.

### Düzenleme {#editing}

- **Tamamlama** — bağlama duyarlı, `.` sonrasında protokol yöntemleri,
  `match` içinde örüntü tamamlamaları, `mount` sonrasında modül öğeleri.
  Sonlu bir izin verilen değerler kümesine sahip öznitelik argümanları LSP
  seçim parçacıkları yayar: `@inline(` yazıldığında satır içinde `always |
  never | hint | release`; `@repr(` yazıldığında `C | packed | transparent |
  cache_optimal`; `@optimize(` yazıldığında `none | size | speed | balanced`;
  `@device(` yazıldığında `cpu | gpu` sunulur.
- **İmza yardımı** — bir çağrı yazarken canlı argüman ipuçları.
- **Üzerine gelme (Hover)** — tam tür, iyileştirmeler, sözleşmeler,
  öznitelikler, belge yorumları ve hesaplanan **etkin** özellikler (ör.
  "`&checked` düzeyine yükseltildi").
- **Satır içi ipuçları (Inlay hints)**:
  - `let` bağlamalarında çıkarımlanan türler.
  - CBGR katmanı (yükseltme sonrası `&T` → `&checked T`).
  - Yetki bitleri (`Database with [Read]`).
  - `using [...]` bağlam yan tümceleri (örtük olduğunda).
  - İyileştirme yüklemleri (çıkarımlandığında).
- **Yeniden adlandırma** — sembole duyarlı, görünürlüğe saygılı. Bağlanmış
  işlevler için bildirimi yeniden adlandırmadan önce içe aktaran dosyaları
  açın. Proje grafiği kapalı bir içe aktarıcı saptarsa sunucu kısmi bir
  düzenlemeden kaçınmak için yeniden adlandırmayı reddeder. Ayrıca belirsiz
  düzenlemeleri ve yerel bir içe aktarım takma adının üzerine yazacak
  değişiklikleri de reddeder.
- **Kod eylemleri**:
  - Otomatik içe aktarım (Auto-import).
  - Eksik protokol yöntemlerini türetme.
  - `@verify(...)` ek açıklaması ekleme.
  - `match` kollarını bölme / birleştirme.
  - Kanıtın başarılı olduğu yerlerde `&checked` düzeyine yükseltme.
  - `if let` yapısını `match` yapısına dönüştürme.
  - Makroları satır içinde genişletme.
  - Otomatik `using [...]` yayılımı ile "İşlev çıkar" (Extract function).

### Biçimlendirme {#formatting}

- `verum fmt` aracılığıyla (`fmt.enabled` değeri `false` olduğunda LSP içi
  geri dönüşle) **tam dosya, aralık ve yazarken biçimlendirme** (`}`, `;`,
  `\n` ve `|>` boru hatları için `>` üzerine tetiklenir).
- `verum.toml` veya `.verum.toml` içindeki `[fmt]` (veya `[format]`) üzerinden yapılandırılabilir:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Yeniden düzenleme {#refactoring}

- **İşlev / değişken çıkarma.**
- **İşlev / değişkeni satır içine alma (Inline).**
- **İyileştirme biçimini dönüştürme** — satır içi ↔ tür düzeyinde ↔ çıplak
  `requires` yan tümcesi.
- **Yukarı taşı / aşağı indir (Lift / sink)** — bir bağlamayı blok
  yapısında yukarı veya aşağı taşıma.
- **Sözdizimi sadeleştirme (Desugar)** — `if let Some(x) = … else { return }`
  ↔ `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Anlamsal belirteçler {#semantic-tokens}

Statik analize dayalı ince taneli sözdizimi vurgulama:

- **Kullanılmayan** / değiştirilen (mutated) / taşınan (moved) değişkenleri
  ayırt eder.
- **Yetki taşıyan referansları** farklı renklendirir.
- **Doğrulanmış** ve doğrulanmamış kod yollarını gösterir.
- **Saf** (pure) işlevlere karşı bağlam kullanan veya yan etkili işlevler için farklı ton kullanır.

## Yapılandırma {#configuration}

Sunucu, istemcinin `initializationOptions` aracılığıyla (başlangıçta) **ve**
`workspace/didChangeConfiguration` aracılığıyla (canlı, yeniden başlatma
olmadan) gönderdiği her yapılandırma düğmesine uyar. `workspace/didChangeConfiguration`
üzerinden gönderilen iç içe
`{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
nesneleri, aşağıda gösterilen aynı `LspConfig` anahtarlarına düzleştirilir.

### `initializationOptions` anahtarları {#initializationoptions-keys}

| Anahtar | Tür | Varsayılan | Amaç |
|---------|-----|------------|------|
| `enableRefinementValidation` | bool | `true` | İyileştirme tanılamaları için ana anahtar. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Çağrı başına zaman sınırı: 100 ms, 1 s veya yapılandırılan `verificationTimeout`. |
| `showCounterexamples` | bool | `true` | Tanılamalara somut karşı örnekleri ekle. |
| `maxCounterexampleTraces` | int | `5` | Bir karşı örnekteki yürütme izi adımlarının üst sınırı. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | İmleç iyileştirme doğrulaması için çözücü-bağımsız doğrulama stratejisi (`"disabled"` işçi sorgularını devre dışı bırakır ve `unknown` döndürür). |
| `verificationTimeout` | int (ms) | `50` | Canlı imleç doğrulaması için sorgu başına doğrulama zaman aşımı (`smtTimeout` takma adını da kabul eder). |
| `cacheValidationResults` | bool | `true` | Değişmemiş iyileştirmelerin yeniden çalışmaması için doğrulama sorgularını önbelleğe al. |
| `cacheTtlSeconds` | int | `300` | Önbellek girdisi yaşam süresi (TTL). |
| `cacheMaxEntries` | int | `1000` | Önbellek kapasitesi. Küçültmede en eski girdiler çıkarılır. |
| `cbgrEnableProfiling` | bool | `false` | CBGR çalışma zamanı profil oluşturma enstrümantasyonunu aç. |
| `cbgrShowOptimizationHints` | bool | `false` | İsteğe bağlı CBGR satır içi ipuçları (`0ns` / `~1.5ns` rozetleri). |
| `verificationShowCostWarnings` | bool | `true` | Bir işlevin doğrulanması yavaş olduğunda tanılama yayımla. |
| `verificationSlowThresholdMs` | int | `5000` | Üzerinde bir işlevin "yavaş" sayıldığı eşik. |
| `lint.enabled` | bool | `true` | Tanılama yayımı sırasında kayıtlı belgelerde `verum lint` çalıştır (düz takma ad: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | `verum lint` komutuna iletilen isteğe bağlı `--profile NAME` (düz takma ad: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Lint denetimi için `verum` ikili dosyasına açık yol (`null` değeri `PATH` kullanır; düz takma ad: `lintBinary`). |
| `fmt.enabled` | bool | `true` | `textDocument/formatting` isteklerini `verum fmt` üzerinden yönlendir (`false` LSP içi biçimlendiriciye geri döner; düz takma ad: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Biçimlendirme için `verum` ikili dosyasına açık yol (`null` değeri `PATH` kullanır; düz takma ad: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Kaynak kütüphaneler için cog adından mutlak kaynak kök dizinine isteğe bağlı başlangıç eşlemi. |

Sunucu bu anahtarları `initialize` zamanında bir kez uygular ve her
`workspace/didChangeConfiguration` gördüğünde yeniden uygular. Önbellek
yerinde `resize` edilir — yeni kapasite izin verdiğinde sıcak girdiler korunur.
`verum_lsp`'nin yapılandırmasını `verum.toml` içindeki bir `[lsp]` bölümünden
değil, LSP `initializationOptions` ve `workspace/didChangeConfiguration`
üzerinden okuduğunu unutmayın.

### Düzenleyici tarafı geçersiz kılmaları (VS Code) {#editor-side-overrides-vs-code}

VS Code uzantısı `settings.json` içinde bu `verum.*` ayarlarına katkı
sağlar ve sunucuya yönelik anahtarlarını başlangıçta ve canlı yapılandırma
değişikliklerinde iletir:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code şeması ve tam LSP başlatma seçenekleri"}
`verum.lsp.smtTimeout` ayarı `smtTimeout` olarak iletilir (`verum lsp`
bunu `verificationTimeout` ile birlikte kabul eder). Sunucu tarafındaki ek
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` ve
`libraryRoots` anahtarları, VS Code uzantısı bildiriminde ayar olarak
bildirilmek yerine doğrudan LSP `initializationOptions` üzerinden
(örneğin Neovim veya özel LSP istemcilerinde) `verum lsp` tarafından kabul
edilir.
:::

### Özel `verum/*` JSON-RPC yöntemleri — mimari {#custom-verum-json-rpc-methods-architecture}

Desteklenen `verum/*` yöntemleri [Özel LSP uzantıları](#custom-lsp-extensions)
başlığı altında listelenmiştir. Çağrı yolları şöyledir:

1. İstemci stdio / TCP / boru aktarımı üzerinden `verum/validateRefinement`
   (veya benzerini) gönderir.
2. LSP yönlendiricisi, standart özel yöntem zinciri aracılığıyla kayıtlı
   eşleşen `handle_*` eşzamansız yöntemine dağıtım yapar.
3. İyileştirme işleyicileri açık belgeyi yakalar ve tam olarak o kaynağı
   analiz eder. Doğrulama, SMT işini adanmış bir `verum-smt-worker` iş
   parçacığına gönderir. Analiz sırasında belge değiştirilir, kapatılır veya
   yeniden açılırsa yanıt reddedilir.
4. İşçi iş parçacığı yalnızca çözücü-bağdaştırıcı bağlamına sahiptir; bir
   `tokio.sync.oneshot` aracılığıyla `SmtCheckResult` döndürür. Await sınırını
   yalnızca `Send` türleri geçer.
5. `getEscapeAnalysis` ve `getProfile` SMT katmanına dokunmaz — doğrudan
   işleyicinin eşzamansız bağlamında çalışır.

Tamamlayıcı istemci tarafı yüzeyleri:

- `verum.showEscapeAnalysis` (VS Code komutu) imleci yeniden konumlandırır ve
  `editor.action.showHover` komutunu çağırır — üzerine gelme balonu zaten
  sunucunun döndürdüğü tam CBGR markdown içeriğini barındırır.
- Hızlı düzeltmeler / `checked` düzeyine yükseltme, LSP'nin halihazırda
  yönlendirdiği standart `textDocument/codeAction` aracılığıyla da
  kullanılabilir.
- `verum profile` / `verum verify --profile` CLI komutları etkileşimli
  olmayan giriş noktaları olarak kalır.

## Düzenleyici tümleştirmesi {#editor-integration}

### VS Code {#vs-code}

Marketplace üzerinden [VS Code için Verum](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) uzantısını kurun veya bir uçbirimde aşağıdaki komutu çalıştırın. Uzantı VS Code 1.150 veya üzerini gerektirir.

```bash
code --install-extension MaximSereda.verum-vscode
```

VS Code uzantısına özgü özellikler:

- Satır içi karşı örnek gezgini.
- "İmleçteki testi çalıştır" kod merceği.
- Belirgin sonuçsuz çıktılarla açık imleç iyileştirme doğrulaması.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDE'leri {#jetbrains-ides}

Pazaryerinden **Verum** eklentisini kurun. Yerel bir LSP istemcisi kaydeder
ve Verum'a özgü hızlı düzeltmeleri IntelliJ intention menüsünde sunar.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / herhangi bir LSP uyumlu düzenleyici {#kate-sublime-any-lsp-capable-editor}

Genel LSP kurulumu: komut `verum lsp`, kök işaretleyici `verum.toml`, dosya
türü `.vr`.

## Özel LSP uzantıları {#custom-lsp-extensions}

Standart LSP 3.17'nin ötesinde, Verum sunucusu şu JSON-RPC yöntemlerini
yönlendirir:

| Yöntem                       | Amaç                                                                                                        |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Bir `core.*` modül URI'si için gömülü standart kütüphane kaynak metnini döndürür (standart kütüphanede tanıma gitme için kullanılır). |
| `verum/validateRefinement`   | Bir imleç konumundaki iyileştirmeyi doğrular; karşı örnekler ve hızlı düzeltme düzenlemeleriyle birlikte `{ status, valid, diagnostics, performance_ms }` döndürür. |
| `verum/promoteToChecked`     | Kanıt yorumuyla birlikte `&T` → `&checked T` yükseltmesi yapar; uygulanacak `TextEdit` listesini döndürür. |
| `verum/inferRefinement`      | Bir sembol için kullanımlarından en dar iyileştirme türünü çıkarımlar; `{ inferred_type, confidence, usages, edits }` döndürür. |
| `verum/getEscapeAnalysis`    | İmlecin altındaki referans mührü (sigil) için CBGR kaçış analizi (escape analysis) raporu; `{ markdown, range, sigil, tier, derefCostNs, promotable }` döndürür. |
| `verum/getProfile`           | Pano web görünümü (dashboard webview) tarafından kullanılan önbelleğe alınmış belge bazlı derleme / CBGR profil özetini döndürür. |
| `verum/documentSnapshot`     | Açık bir belge için `verum-document-analysis/1` döndürür (kaynak özeti, sürüm, tanılamalar, bildirimler, bağlamlar, bağlamalar, bağımlılık tanılamaları). |
| `verum/documentEvidence`     | Açık bir belge anlık görüntüsü için yapılandırılmış doğrulama ve analiz kanıtlarını döndürür.                |
| `verum/projectSnapshot`      | İçe aktarım topolojisi ve kütüphane üstverisi dahil olmak üzere açık belgeler ve kaynak bağımlılıkları genelinde (`coverage: "open-documents-and-source-dependencies"`) `verum-project-analysis/1` döndürür. |
| `verum/checkSnapshot`        | Açık bir belgeyi (sıcak yol) veya dönüşte açık tamponu geri yükleyerek geçici bir alternatif taslak kaynağını denetler. |

Bu yöntemler, LSP hizmetinin özel yöntem zinciri aracılığıyla kaydedilir.
İyileştirme yöntemlerini süren SMT bağdaştırıcı oturumu, eşzamansız çalışma
zamanından yalıtılmış adanmış bir işletim sistemi iş parçacığında
(`verum-smt-worker`) çalışır; böylece `Send` sınırını geçen future'lar
asla `Send` olmayan bağdaştırıcı bağlama türlerini yakalamaz.

## Analiz revizyonları ve doğrulama sonuçları {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot`, `{ textDocument: { uri }, version }` girdisini
kabul eder ve `verum-document-analysis/1` döndürür: kesin kaynak özeti,
sürüm, derleyici tanılamaları, bildirim aralıkları, bağlam gereksinimleri ve
bağlamalar (`mounts`). Uyuşmayan bir sürüm `ContentModified` ile reddedilir.
`verum/documentEvidence` açık bir belge anlık görüntüsü için yapılandırılmış
kanıtları inceler ve `verum/checkSnapshot` ya sıcak açık tamponu ya da çıkışta
açık tamponu geri yükleyerek geçici bir taslak kaynağını denetler.
`verum/projectSnapshot`, `coverage: "open-documents-and-source-dependencies"`
ile açık belgeler ve kaynak bağımlılıkları genelinde `verum-project-analysis/1`
döndürür; bu tüm proje kanıtı değildir. [Studio](./studio.md) ve
[VS Code uzantısı](./vscode-extension.md) bu paylaşılan izdüşümleri tüketir.

İyileştirme yöntemleri snake_case alanları kullanır: `text_document`,
`include_proof`, `inferred_type` ve `performance_ms`. Belge LSP oturumunda
açık olmalıdır. `verum/validateRefinement` şunlardan birini bildirir:

| Durum | Anlam |
|-------|-------|
| `valid` | Seçilen iyileştirme yükümlülüğü kanıtlandı. |
| `invalid` | Bu yükümlülük için bir karşı örnek bulundu. |
| `unknown` | Doğrulama devre dışı bırakıldı, seçilen işçi tarafından desteklenmiyor, zaman aşımına uğradı veya sonuçsuz kaldı. |
| `not_applicable` | İmleçte desteklenen bir iyileştirme yükümlülüğü bulunamadı. |

Uyumluluk alanı `valid` yalnızca `valid` durumu için `true` değerini alır.
Eksik bir yükümlülük, eksik bir sonuç veya zaman aşımı asla bir kanıt olarak
sunulmamalıdır. Doğrulama önbellekleri kaynak içeriğine, imleç konumuna,
kipe ve yapılandırmaya bağlıdır. Sonuçsuz sonuçlar önbelleğe alınmaz.
`verificationEngine` ayarını `"disabled"` yapmak geçerlilik iddia etmek
yerine `unknown` döndürür. Bu imleç işlemi tüm işlev veya tüm proje
doğruluğunu kanıtlamaz; bu yükümlülükler için doğrulama komutlarını kullanın.

## Başarım {#performance}

Dil sunucusu, büyük çalışma alanlarında düzenlemeyi duyarlı tutmak için üç
artımlı mekanizmayı birleştirir:

- **Bildirim-ve-gövde arayüzü parmak izi çıkarma**: Her modül, dışa
  aktarılan bildirimlerinin aralığa duyarsız (span-insensitive) özetini işlev
  gövdelerinden ayrı olarak hesaplar. Bir bağımlılıktaki yalnızca gövde
  düzenlemeleri, değişmeyen tüketiciler için önbelleğe alınmış tür denetimi
  sonuçlarını yeniden kullanır ve bağımlı modülleri yeniden tür denetiminden
  geçirmeden tanım aralıklarını yerinde yeniler; imza veya dışa aktarım
  değişiklikleri ise etkilenen tüketicileri yeniden denetler.
- **Tembel doğrulama işçisi**: Adanmış arka plan doğrulama işçi iş parçacığı,
  sunucu başlangıcı sırasında değil ilk iyileştirme doğrulama isteğinde
  tembel olarak başlatılır; bu sayede sıradan düzenlemeler için soğuk
  başlatma süresi düşük kalır. İyileştirme sorguları çağrı başına zaman
  sınırlarına uyar ve özdeş kaynak ile ayarlarda önbelleğe alınmış sonuçları
  yeniden kullanır; bir zaman sınırı aşımı asla doğrulama başarısı sayılmaz.
- **Parçalı (Sharded) `VRMETA2` `CoreMetadataIndex`**: Standart kütüphane
  tür üstverisi, yalnızca modül dizinini başlangıçta çözen (gömülü release
  üstverisi için sıfır-kopyalı) ve içe aktarımlar bunlara başvurduğunda
  bireysel standart kütüphane modül parçalarını isteğe bağlı olarak çözen
  parçalı bir `VRMETA2` yan dosyasından (sidecar) yüklenir.

## Günlükleme ve tanılamalar {#logging-and-diagnostics}

stdio kipinde `stdout` ve `stderr` LSP JSON-RPC akışını taşıdığından,
`verum lsp` sunucu izleme günlüklerini `/tmp/verum-lsp.log` dosyasına ekler:

```bash
tail -f /tmp/verum-lsp.log
```

JSON-RPC iletilerini, istek zamanlamalarını, önbellek isabet oranlarını ve
doğrulama işçisi kararlarını doğrudan düzenleyicinizin çıktı panelinde
incelemek için düzenleyicinizin LSP izleme düzeyini `"verbose"` olarak da
ayarlayabilirsiniz.

## Çekişmeli girdilere karşı dayanıklılık {#robustness-against-adversarial-input}

LSP, düzenleyicinin sürecinde veya uzun ömürlü bir sunucu alt süreci olarak
çalışır; herhangi bir istek işleyicisindeki bir panik dil sunucusu
bağlantısını sonlandırır ve elle yeniden başlatmayı gerektirir. Verum'un
LSP'si katı bir **herhangi-bir-girdide-paniksiz-çalışma**
(no-panic-on-any-input) sözleşmesi taşır: rastgele belge metni ve bir imleç
konumu alan her giriş noktası, şu durumlarda bile çökmeden sonlanmalıdır:

- **Çok baytlı UTF-8 imleçleri** — birleştirici aksanlar (`U+0301`), 4
  baytlı ek düzlem kod noktaları (`U+1F980`), CJK tanımlayıcıları (`测试`,
  `函数`), tanımlayıcı veya yorum konumundaki Yunan / Kiril / İbrani / Arap
  harfleri. LSP tarafından taşınan imleç konumu çok baytlı bir dizinin
  ortasına denk gelebilir (UTF-16 ↔ UTF-8 sütun yuvarlaması); sunucu dilim
  üzerinde paniklemek yerine en yakın önceki karakter sınırına kelepçeler
  (clamp).
- **Dengesiz ayırıcılar** (ör. `((((((`, `}}}}}}`, iç içe geçmiş
  `({[<({[<({[<`).
- **Kırpılmış belirteçler** — sözcüğün ortasında kesilmiş her anahtar sözcük
  ve yapısal biçim.
- **Patolojik yapısal girdiler** — 256 derinlikli iç içe geçmiş jenerikler,
  1000 kollu `match`, 1000 adımlı yöntem zinciri, 256 kat yığılmış `@inline`
  öznitelikleri, 64 KB tek satırlı, 100K boş satırlı belgeler.
- **Hatalı biçimlendirilmiş kaçış dizileri** — sonlandırılmamış biçimler
  dahil olmak üzere dize ve karakter sabitlerinde.
- Kaynak ortasında **NUL baytları**.

Sunucunun UTF-8 güvenli metin ilkelleri `verum_common::text_utf8` içinde yer
alır ve LSP, REPL, tanılamalar ile bayt kodu ayrıştırıcısı (disassembler)
arasında paylaşılır:

- `clamp_to_char_boundary(text, byte_offset)` — bir bayt ofsetini en yakın
  önceki karakter sınırına AŞAĞI yuvarlar.
- `safe_prefix(text, byte_offset)` — UTF-8 güvenli `&text[..n]` karşılığı.
- `truncate_chars(text, max_chars)` — karakter sayısı kırpması (tanılama
  önizleme parçacıkları için).
- `find_word_bounds(text, byte_offset, is_word_char)` — karakter
  sınırlarında sözcük başlangıç/bitiş bayt sınırlarını döndürür;
  `prepare_rename`, `word_at_position`, `complete_at_position` tarafından
  kullanılır.

İlkeller sıcak yolda sıfır bellek ayırmalıdır (zero-allocation), yalnızca
standart kütüphane kullanır (`is_char_boundary` / `char_indices`) ve
yerini aldıkları hatalı geçici kodla aynı sınır olan `O(prefix-length)`
karmaşıklığında çalışır.

## Ayrıca bakınız {#see-also}

- **[CLI](/tr/docs/tooling/cli)** — `verum lsp` alt komutu.
- **[Studio](/tr/docs/tooling/studio)** — aynı dil hizmetini kullanan grafik çalışma alanı.
- **[REPL](/tr/docs/tooling/repl)** — satır yönelimli etkileşimli kip.
- **[Kurulum](/tr/docs/getting-started/installation)** — düzenleyici kurulumu.

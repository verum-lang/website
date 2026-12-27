---
sidebar_position: 3
title: "Cog Paketleri"
description: "Verum dokümantasyonu: Cog Paketleri."
locale: "tr"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/tr/docs/tooling/cog-packages"
---

# Cog Paketleri {#cog-packages}

**Cog**, Verum’un paket dağıtım birimidir. Paket CLI’sı, yapılandırılmış bir
HTTP kayıt defterine kaynak arşivleri ve üst verileri yayımlar. Derlenmiş
`.vbca` arşivlerinin ayrı bir [ön derleme iş akışı](/tr/docs/reference/cli-commands#verum-cog-precompile)
vardır.

Referans kayıt defteri taşıyıcı (bearer) kimlik doğrulaması, arşiv kabulü ve
değişmez sürüm kayıtlarını gerçekleştirir. Operatörler varsayılan dosya sistemi
deposunu kullanabilir veya PostgreSQL’i seçebilir. Cog’unuzu yerel olarak
denetlemek için `verum package publish --dry-run` komutunu çalıştırın.

Daha eski bir standart kütüphane arşiviyle derlenmiş bir macOS yorumlayıcısı,
TCP portunu bağlayıp bağlantıları kabul edebilir ancak HTTP yanıtı döndürmez.
Kendi barındırdığınız bir örneğe paket yüklemeden önce kimlik doğrulamasız bir
`GET /api/v1/cogs/publish` isteği gönderin. İşleyen bir yayınlama yolu
`Allow: POST` ile `405 Method Not Allowed` döndürür. Bu, HTTP yolunu denetler.
Kalıcılık denetimi için bir test kayıt defterine yayımlayın, aynı depoyla
yeniden başlatın ve sürümü ad ve sürüme göre geri alın.

PostgreSQL için her iki kayıt defteri şema geçişini sırayla uygulayın, çalışma
zamanı rolüne `public.verum_publications` üzerinde `SELECT` ve `INSERT` izni
verin ve `VERUM_REGISTRY_STORAGE=postgres` ayarlayın. Yansıtma geçişi dolu
bir eski tabloyu reddeder; eksik sürüm üst verilerini uydurmaz.

Bağdaştırıcı, tam kaydı ve onun ad, sürüm ve dizin yansıtmasını tek bir ekleme
işleminde saklar. Özdeş bir yeniden deneme özgün baytlarla ve yansıtmayla
eşleşmelidir; aynı koordinatta farklı içerik bir çakışma döndürür. PostgreSQL
düzeyindeki denetimler eşzamanlı yazmaları, geri almayı ve temiz olmayan bir
yeniden başlatma sonrası kurtarmayı sınar. Yeniden derlenen Verum bağdaştırıcısı
ve tam HTTP yayınlamadan yüklemeye iş akışı hâlâ uçtan uca doğrulama
gerektirir. Bkz.
[kayıt defteri yapılandırması ve test komutları](https://github.com/verum-lang/registry/blob/main/README.md).

## Hızlı başlangıç {#quick-start}

`Verum.toml` içinde bildirilen sürüm dizeleriyle eşleşen anlamsal paket
sürümlerini `core.base.semver.SemVer` kullanarak ayrıştırın ve inceleyin:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Kayıt defteri yapılandırma {#configure-a-registry}

Projenin `Verum.toml` dosyasında kayıt defteri taban URL’sini açıkça ayarlayın:

```toml
[registry]
index = "https://registry.example.com"
```

Örnek URL’yi kayıt defterinizin adresiyle değiştirin. Alan adına rağmen bu
taban URL’dir: paket işlemleri `/api/v1` ve kendi uç noktalarını sona ekler.
`index` içine `/api/v1` eklemeyin.

`verum package publish`, `search` ve `install` bu ayarı kullanır. Geçersiz bir
proje bildirimi sessizce başka bir kayıt defteri seçmek yerine hataya yol açar.
Açık bir ayar olmadığında, bildirim destekli ve projesiz işlemler aynı
varsayılan tabanı kullanır: `https://vcogs.io`. Kendi barındırdığınız bir
kayıt defteri kullanırken bir URL yapılandırın. Varsayılan bir adresi seçmek
hizmetin erişilebilirliğini kanıtlamaz.

[Yerel cog kayıt defteri](/tr/docs/tooling/cog-registry), kendi
`verum cog-registry` komutlarına sahip ayrı bir doğrulama bildirimleri
kataloğudur.

## Yayınlama {#publishing}

Bu komutları cog projesinin içinden çalıştırın:

```bash
verum package publish --dry-run
verum package publish
```

Bir deneme çalıştırması (`--dry-run`) bildirimi ve yayınlama bağımlılıklarını
doğrular, kaynak arşivini oluşturur, SHA-256 özetini hesaplar ve yayınlama üst
verileri ile boyut sınırlarını denetler. Yükleme yapmaz veya kimlik doğrulama
belirteci gerektirmez. Doğrulamadan sonra geçici arşivi siler.

Arşiv oluşturma işlemi tar akışının, gzip akışının ve son çıktı boşaltımının
tamamlanmasını denetler. Bu aşamaların herhangi birindeki bir hata, deneme
çalıştırması dahil olmak üzere yüklemeden önce komutu başarısız kılar.

Gerçek bir yükleme `VERUM_REGISTRY_TOKEN` değişkenini veya kimlik bilgileri
dosyasını (`<config_dir>/verum/credentials`, `token = "..."` satırını arar)
okur ve taşıyıcı kimlik doğrulamalı bir istek gönderir. Belirteci kabuğunuz
veya CI gizli bilgi yapılandırmanız üzerinden sağlayın. CLI’da `login` alt
komutu yoktur.

`--allow-dirty` sağlanmadıkça işlenmemiş değişiklikler içeren bir Git çalışma
ağacından yayınlama reddedilir. Deneme çalıştırması kirli bir ağaca izin verir.
Derleme, testler, lint denetimi ve önceki bir sürümle uyumluluk ayrı
denetimlerdir; publish komutu bunları gerçekleştirmez.

İstemci, yalnızca kayıt defteri ad, sürüm ve arşiv sağlama toplamı istekle
eşleşen bir JSON makbuzu döndürdüğünde başarıyı kabul eder. Yayınlama
yönlendirmeleri reddedilir. Eşleşen bir makbuz bu baytları ve koordinatları
onaylar; kaynak doğruluğunu sertifikalamaz veya kalıcı depolamayı kanıtlamaz.

### Kabul ve değişmez sürümler {#admission-and-immutable-releases}

Referans yayınlama gerçekleştirimi bir sürümü yazmadan önce arşiv özetini, tam
gzip ve tar akışlarını, kaynak sınırlarını, güvenli göreli yolları ve kök
`Verum.toml` ile gönderilen kaynak üst verileri arasındaki uyumu denetler.
Arşiv yolları ASCII büyük/küçük harf katlamasından sonra ayrı kalmalıdır.
Örneğin `Verum.toml` ve `verum.toml` aynı arşivde birlikte bulunamaz. Bir alt
girdi üst dizinini ima ettiğinde bile, olağan bir dosya ve bir dizin aynı yolu
işgal edemez. Kayıt defteri ayrıca bağlantıları, eksik akışları ve uyumsuz
üst verileri reddeder.

Tek bir değişmez kayıt; kesin arşivi, tam üst verileri, kimliği doğrulanmış
yayıncıyı ve yetkiyi ile bir sunucu zaman damgasını saklar. Başarı makbuzu,
dosya ve dizin eşitlemesinin ardından verilir. Aynı yayıncı ve yetki
tarafından yapılan özdeş bir yeniden deneme, kimlik bilgisi döndürme veya
yeniden başlatma sonrasında bile özgün kaydı ve zaman damgasını korur. Aynı ad
ve sürümde farklı üst veriler, arşiv baytları, yayıncı veya yetkiyle yapılan
ikinci bir geçerli yayınlama çakışma üretir. Okunamayan veya bozuk depolanmış
kayıtlar hata üretir; hiçbir zaman mevcut olmayan sürümler gibi ele alınmazlar.

### Kaynak arşivi {#source-archive}

Paket komutu aşağıdakileri içeren gzip sıkıştırmalı bir tar arşivi oluşturur:

```text
Verum.toml
src/               # kaynak dizinindeki dosyalar, mevcutsa
README.md          # mevcut ilk README çeşidi, mevcutsa
LICENSE            # mevcut ilk LICENSE çeşidi, mevcutsa
```

Bildirim girdisi, eski küçük harfli dosya adını kullanan projeler dahil olmak
üzere her zaman `Verum.toml` olur. `src/` içindeki veya arşivlenen kök
girdilerdeki sembolik bağlantılar ve olağan olmayan dosyalar reddedilir.
Derlenmiş bayt kodu, üretilmiş API dokümantasyonu ve kanıt sertifikaları bu
komut tarafından üretilmez.

Yayınlama üst verileri kimlik, açıklayıcı alanlar, bağımlılıklar, özellikler ve
kesin arşiv baytlarının SHA-256 sağlama toplamını taşır. Varsayılan istemci
sınırları 256 KiB serileştirilmiş üst veri ve 64 MiB arşiv verisidir.

Kaynak yayınlama imza, kanıt, profil, IPFS veya türetilmiş yapıt iddialarını
kabul etmez. Paket komutu yine de mevcut imzalama anahtarlarını otomatik olarak
keşfeder; bir anahtar imza üretirse yayınlama ve deneme çalıştırması
desteklenmeyen iddialar hatasıyla başarısız olur. İmzalı yayınlama daha fazla
tümleştirme gerektirir.

## Bağımlılıklar {#dependencies}

`[dependencies]` içindeki girdiler bir sürüm gereksinimi veya ayrıntılı bir
bildirim kullanabilir:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Yayınlama üst verileri normal `[dependencies]` tablosunu yansıtır; geliştirme
ve derleme bağımlılık tabloları arşivlenen bildirimde kalır. Bunların
yayınlama doğrulaması ve tüketici işlemesi henüz tümleştirilmemiştir. Yayınlama
`features`, `optional` ve `default-features` alanlarını — açık boş listeler ve
`false` değerleri dahil — korur. Bildirimde `default_features` da kabul edilir.
Yayımlanan ayrıntılı bir bağımlılık açık ve geçerli bir sürüm gereksinimi
içermelidir; açık `"*"` izinlidir ancak eksik sürüm hatadır.

Bir [yayınlama gereksinimini](/tr/docs/reference/verum-toml#version-requirements)
[`parse_cargo`](/tr/docs/stdlib/base#version-requirements) ile denetleyin.
`parse` komutunun genişletilmiş dilbilgisi ek ifadeleri kabul eder. Tek başına
ayrıştırma bir bağımlılığı çözümlemez veya yüklemez.

Geliştirme için yerel ve Git kaynakları bildirilebilir:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Kaynak yayınlama biçimi `path`, `git`, `branch`, `tag` veya `rev` alanlarını
temsil edemez. Yayınlama, bir sürüm sağlasa bile bunlardan herhangi birini
içeren bir bağımlılığı reddeder. Yayınlamadan önce geliştirme kaynaklarını
açıkça kayıt defteri bağımlılıklarıyla değiştirin; otomatik bir yoldan sürüme
yeniden yazma yoktur.

Bilinmeyen ayrıntılı bağımlılık alanları bildirim yüklenirken hata verir. `ipfs`,
`registry`, `package` ve `workspace` gibi alanlar CLI bağımlılık şeması
tarafından kabul edilmez.

Yayınlama üst verilerinde özellik bildirimlerinin korunması, tüketicide tam
özellik etkinleştirmesini kanıtlamaz. İsteğe bağlı bağımlılıklar, varsayılan
özellikler ve geçişli özellik birleştirmesi hâlâ uçtan uca tümleştirme
gerektirir. Proje şeması için
[bildirim başvurusuna](/tr/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
bakın.

## Arama ve yükleme {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

`--version` ile kesin bir sürüm kullanın. Argüman bir sürüm gereksinimi olarak
ayrıştırılsa da bu komut sağlanan metni sürüm uç noktasına iletir; bir aralıktan
eşleşen bir sürüm seçmez. Bayrağın atlanması kayıt defterinin en son sürüm uç
noktasını kullanır.

Yükleme, yapılandırılmış kayıt defterinden üst veriyi ve arşivi alır, arşiv
sağlama toplamını denetler ve üst veri bir imza içeriyorsa imzayı doğrular.
Ardından proje bağımlılığını ve kilit dosyasını günceller. Arşiv önbelleği
işletim sisteminin önbellek dizini altında, `verum/cogs` içindedir.

İstenen tek bir paketin yüklenmesi, çözümlenmiş ve doğrulanmış bir geçişli
bağımlılık kapanışı oluşturmaz. Bağımlılıklarını değiştirdikten sonra projenin
derlemesini ve testlerini çalıştırın; tek başına başarılı bir indirme derleme
kabulü değildir.

## Güven modeli {#trust-model}

Sağlama toplamı karşılaştırması alınan üst veriyle uyumu kanıtlar. Yayıncının
kimliğini bağımsız olarak doğrulamaz. Üst veri bir imza içerdiğinde imza
doğrulaması, hangi yayıncı anahtarlarına güvenileceğine karar vermekten
ayrıdır. Güvenilir bir yayıncıyı veya belirli bir doğrulama düzeyini zorunlu
kılan hiçbir paket seçeneği yoktur.

Bir arşivi indirmeden önce yükleme, seçilen cog ve sürüm için yapılandırılmış
kayıt defterinden bir güvenlik açığı raporu ister. Başarısız bir HTTP yanıtı,
aktarım hatası, hatalı biçimlendirilmiş rapor veya farklı bir cog ya da sürüm
adlandıran rapor yüklemeyi durdurur. Bu hatalar bir arşiv indirilmeden veya
önbelleğe alınmadan ve proje bildirimi ya da kilit dosyası değiştirilmeden önce
oluşur.

Danışma uyarıları içeren geçerli bir rapor uyarılar üretir ve yükleme devam
eder. "No known vulnerabilities" yalnızca geçerli, eşleşen ve boş bir rapora
sahip başarılı bir yanıt için yazdırılır. Bu, kayıt defterinin raporunu
tanımlar; paketin güvenli olduğunu kanıtlamaz.

Rapor doğrulaması için
[`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
ve yükleme sırası için
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
dosyalarına bakın.

## Bağımlılık yönetimi {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add`, `--version` (atlandığında varsayılan `"*"`) ve `[dependencies]`
yerine `[dev_dependencies]` veya `[build_dependencies]` tablosunu seçmek için
`--dev` veya `--build` seçeneklerini kabul eder. `deps remove`, `--dev` veya
`--build` verildiğinde yalnızca seçilen tablodan, iki bayrak da verilmediğinde
üç tablodan birden kaldırır. `deps list`, `[dependencies]` ve `[dev_dependencies]`
tablolarını yazdırır (`[build_dependencies]` yazdırılmaz). `deps update`,
`[dependencies]` üzerinde çalışır ve isteğe bağlı olarak tek bir paket adı
kabul eder. Bu komutlar `--require-verification` bayrağı sunmaz.

`deps update` başarılı bir sürüm dizini yanıtı gerektirir. Ağ ve HTTP
hataları, hatalı biçimlendirilmiş yanıtlar ve geri çekilmemiş (non-yanked)
eşleşen sürümlerin bulunmaması, bağımlılıkların güncel olduğunun göstergesi
değil hatadır. Kayıt defteri okumaları ve çözümleme, komut bildirimi veya kilit
dosyasını yazmadan önce tamamlanır; bu aşamadaki bir hata her iki dosyayı da
değişmemiş bırakır.

İstemci `GET /api/v1/cogs/{name}/index` isteğinde bulunur; yapılandırılmış
herhangi bir taban yol ön ekini korur ve cog adını tek bir yol segmenti olarak
kodlar. HTTP `200`, eşleşen paket kimliği, geçerli kesin sürümler ve SHA-256
sağlama toplamları ile eksiksiz özellik ve geri çekme (yank) alanları
gerektirir. Yinelenen sürümler veya JSON anahtarları, kısmi yanıtlar ve
yönlendirmeler hatadır. Tam yanıt 1 MiB ve 1024 sürüm ile sınırlandırılmıştır;
her iki sınırın aşılması kırpılmış bir sürüm kümesi döndürmek yerine başarısız
olur.

Referans sunucu henüz `deps update` için gereken sürüm dizini uç noktasını
sağlamamaktadır. Değişmez bir sürüm yayımlamak tek başına bağımlılık
güncellemelerinin kullanılabilir olduğunu kanıtlamaz.

## Çalışma alanı yayınlama {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Bu komutları çalışma alanı kökünden çalıştırın. Önce `Verum.toml` dosyasını,
kanonik dosya yoksa yedek olarak eski `verum.toml` dosyasını seçerler. Geçerli
bir eski dosya mevcut olsa bile geçersiz bir kanonik bildirim hatadır.
`workspace add` yolunu eklemeden önce üyeyi doğrular; `workspace remove` bir
üye yolu veya paket adı kabul eder. İkisi de üyelik değişikliklerini seçilen
çalışma alanı bildirimine kalıcı olarak yazar.

`workspace exec`, sağlanan komutu bildirilen her üyenin dizininde sırayla
çalıştırır. Eksik veya geçersiz bir üye bildirimi, başlatılamayan bir komut
veya sıfır olmayan bir alt çıkış kodu genel komutun başarısız olmasına neden
olur. Diğer üyeler yine de denenir; bu nedenle başarısız bir çağrı bazı
üyelerde çalışmayı tamamlamış olabilir.

Her `package publish` çağrısı kendi bildirim ve bağımlılık denetimlerini
uygular. Üye bağımlılıklarını yeniden yazmaz veya atomik bir çoklu paket
sürümü sağlamaz.

## Gerçekleştirim başvuruları {#implementation-references}

Çalıştırılabilir dağıtım
[`PackageCommands` ve `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs)
içindedir. [Paket işleyicisi](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
arşiv oluşturma ve yüklemenin sahibidir;
[yayınlama bağımlılık yansıtması](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[istek kodlaması](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
ve [makbuz denetimi](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
istemci kabul sınırını tanımlar.

## Ayrıca bakınız {#see-also}

- [Derleme sistemi](/tr/docs/tooling/build-system)
- [Bildirim başvurusu](/tr/docs/reference/verum-toml)
- [Cog kütüphane API’leri](/tr/docs/stdlib/cog)
- [VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)

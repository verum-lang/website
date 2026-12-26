---
sidebar_position: 13
title: Modüller
description: "Verum dokümantasyonu: Modüller."
locale: "tr"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/tr/docs/language/modules"
---

# Modüller {#modules}

Varsayılan olarak Verum'un modül yolları dizin yapısını izler: her `.vr`
dosyası bir modüldür; `mod.vr` içeren her dizin bir modüldür; içe aktarmalar
`mount` ile açıkça yapılır.

## Dosya = modül {#file-module}

```
src/
├── main.vr           // `my_cog.main` modülü (uygulama girişi)
├── lib.vr            // `my_cog.lib` modülü
├── util.vr           // `my_cog.util` modülü
├── http/
│   ├── mod.vr        // `my_cog.http` modülü
│   ├── client.vr     // `my_cog.http.client` modülü
│   └── server.vr     // `my_cog.http.server` modülü
```

Manifestteki cog adı ad alanı önekini sağlar. Tireler alt çizgiye dönüşür.
Bir dosya, `mod.vr` olarak adlandırılmadığı sürece kendi dosya gövdesini
(stem) katkı olarak verir; `mod.vr` durumunda modül yolunu çevreleyen dizin
sağlar. Giriş işlevi, kardeşleriyle aynı görünürlük kurallarıyla kendi
dosyasının modülünde denetlenir. [İki dosyalı bir örnek üzerinde çalışın](/tr/docs/getting-started/project-structure#mounting-modules).

`my_cog.http` modülünü `src/http.vr` veya `src/http/mod.vr` dosyalarından yalnızca birinde tanımlayın. Modül her iki dosyada da tanımlıysa `verum check` ve `verum run` komutları `E_MODULE_PATH_COLLISION` hatası vererek durur. Tek bir tanım bırakın ya da diğerini farklı bir modül yoluna taşıyın.

Açık ve tam nitelikli bir `module` bildirimi, dosyanın bildirilen ad alanını
sağlar. Giriş dosyası bu kimliği içe aktarmalar ve protokol tutarlılığı için
tutarlı biçimde kullanır. Aynı bildirilen modül kimliği altında yüklenmiş
farklı bir kaynağın yerini alamaz.

Kaynak tür denetimi, standart kütüphane ve proje kodu için aynı kuralları
kullanır. `mod.vr` içeren bir dizin de dahil olmak üzere `core/` altına bir
dosya yerleştirmek, tür hatalarını bastırmaz ya da çözümlenmemiş yöntem ve
alanları kabul etmez. Bağımlılıkların, kullanımları denetlenmeden önce
bildirimlerine çözümlenmesi gerekir. Tek bir kaynak dosyanın başarılı
denetimi, bütün bir kütüphane arşivinin derlenip doğrulandığını göstermez.

## `mount` — içe aktarma {#mount-import}

Adlandırılmış bir `mount`, bir modülden bildirimler seçer. `my-project` adlı
bir cog içinde `mount my_project.model.{read};`, modelin `read` işlevini
çağıranın kullanımına sunar. Bir işlevi bağlamak (`mount`), imzasındaki
türleri de korur. Bu türler, o dosyanın kendi `mount` bildirimleri dahil olmak
üzere işlevi bildiren dosyada çözümlenir. Çağıran tarafta aynı ada sahip bir
tür, dönüş türünün yerine geçemez.

Kullanıcı modülleri özel bir örtük `mount core.prelude.*;` alır. Bu,
`Result` gibi adları yeniden dışa aktarmadan hem giriş dosyasında hem de içe
aktarılan proje modüllerinde sağlar. Bir dosya için örtük bağlamayı devre dışı
bırakmak üzere `@no_implicit_prelude` özniteliğini doğrudan modül başlığının
üzerine yerleştirin:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Açık `mount` bildirimleri o modülde yine de geçerlidir. Diğer kütüphane
öğeleri için bildirimi kendi sahibi olan modülden bağlayın. `mount core.*;`
gibi bir joker (glob) bağlama, tüm kökün dışa aktarımlarını ister ve derleme
işini önemli ölçüde artırabilir.

Paketlenmiş denetleyici, prelude dışındaki bazı genel arşiv sabitlerini de
çözümleyebilir. Örneğin, `fn main() { print(WAL_MAGIC_LE); }` bir `mount`
olmadan denetlenir. Bir bağımlılığın açık olması gerektiğinde adlandırılmış bir
`mount` kullanın. Yalnızca bir dosyanın `mount` listesine bakmak bu çevresel
(ambient) adları gözden kaçırabilir.

## Görünürlük {#visibility}

Kaynakta tanımlanan ilişkili sabitler, içe aktarmalar ve yeniden adlandırılmış
bağlamalar boyunca bildiren türlerini ve görünürlüklerini korur. Bir türü içe
aktarmak onun özel sabitlerini açığa çıkarmaz. Bir tür adını paylaşan yerel
bir değer öncelik kazanır; bu durumda üye erişimi tür yapıcısı yerine o
değeri kullanır.

Her [kayıt alanı](/tr/docs/language/types#field-visibility) kendi
görünürlüğüne sahiptir. Bir tür veya modül takma adı ve bir fabrika tarafından
döndürülen değer, özgün alan izinlerini korur. Derleyici `pub(in path)`
içindeki göreli bir yolu bildiren modülden başlayarak çözümler.

Görünürlük niteleyicileri tek tek bildirimlere uygulanır. `public` ve `pub`
eşdeğer yazılımlardır; işaretsiz bir bildirim özeldir (`private`). Dilbilgisi
ayrıca kısıtlı genel biçimler olan `internal`, `protected` ve açık `private`
niteleyicilerini de kabul eder.

Mevcut modül erişim denetleyicisi, dışa aktarılan bir öğe kendisine
ulaştığında şu kuralları uygular:

| Niteleyici | Modül erişim denetleyicisindeki kural |
|------------|---------------------------------------|
| (yok) veya `private` | Yalnızca tanımlayan modül. |
| `pub(super)` | Yalnızca doğrudan üst modül; kardeşlere veya daha uzak atalara erişim vermez. |
| `pub(in path)` | Adlandırılan modül ve onun alt ağacı. |
| `pub(cog)` | Aynı cog içindeki modüller. |
| `public` veya `pub` | Herhangi bir modül. |
| `internal` | Mevcut gerçekleştirimde yalnızca tanımlayan modül. |
| `protected` | Mevcut gerçekleştirimde yalnızca tanımlayan modül. |

**Gerçekleştirim sınırlaması:** `internal`, `pub(cog)`'un bir takma adı olarak
değil, ayrı bir niteleyici olarak ayrıştırılır. Cog içinde amaçlanan
görünürlüğü ifade etse de modül denetleyicisi ona `pub(cog)` ile aynı erişimi
vermez. Benzer şekilde `protected`, bu denetim aracılığıyla alt modüllere veya
gerçekleştiren türlere erişim sağlamaz. Bkz.
[görünürlük ayrıştırıcısı](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[bildirim modeli](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
ve [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="İçe aktarma görünürlüğü derleyici yolları arasında tekdüze değildir"}

Olağan kaynak dışa aktarım çıkarımı, kısıtlı bildirimleri ve bunların erişim
politikalarını korur. Adlandırılmış içe aktarmalar ve doğrudan joker içe
aktarmalar bu politikaları içe aktaran modüle uygular: bir `public(cog)`
yardımcısı kendi cog'u içinde erişilebilirken başka bir cog'dan erişilemez
kalır. Tek bir genel işlevi içe aktarmak, modülünün özel işlevlerini çağıranın
yalın-ad kapsamına getirmez.

Derlenmiş kütüphaneler de nominal türlerin ve tür takma adlarının bildirilen
kapsamını korur. `core` altındaki bir kardeş, `public(in core)` bir türü
nitelikli yoluyla adlandırabilir veya yerel bir takma ad altında bağlayabilir.
`core` dışındaki bir modül, her iki yazım için de görünürlük veya içe aktarma
hatası alır.

Derleyici bu bildirimi koruyan çıkarımı kaynak cog bağımlılıkları ve dosyalar
arası modül kaydı için kullanır. Ayrı bir proje-dosyası yükleme yolu ise aksi
halde genel olmayan bildirimleri dışa aktarım tablosuna genel (`public`) olarak
yerleştirir. Sonuç olarak, bir içe aktarmanın bir yol üzerinden kabul
edilmesi, özel yardımcıların her derleme yolunda gizli kaldığını kanıtlamaz.
Bunlar mevcut gerçekleştirim sınırlamalarıdır.

İlgili sınırlar şunlardır:
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[bağımlılık ve proje-dosyası yükleme](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
ve [dosyalar arası kayıt](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

[Kod üretecinde](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs)
ayrı bir ad çözümleme geri dönüşü de vardır: başarısız bir nitelikli arama
bunun yerine yalın bir adı bağlayabilir. Bir `[mount-fallback]` uyarısı bu
rotayı tanımlar. Bu yoldan yapılan başarılı bir çağrı, yazılan modül yolunun
veya görünürlüğünün gözetildiğinin kanıtı değildir.

:::

## Protokol tutarlılığı {#protocol-coherence}

Herhangi bir `implement P for T` için, `P` veya `T`'den en az biri
gerçekleştirimi sağlayan cog içinde tanımlanmış olmalıdır. Bu, **yetim kuralı**
(orphan rule) olarak adlandırılır. Bu kural olmasaydı, iki cog aynı anda bir
`implement Display for ThirdPartyType` sağlayabilir ve alt akış kullanıcıları
hangi örneğin çağrılacağı konusunda belirsizlik yaşardı.

Verum'un `CoherenceChecker` bileşeni, `[protocols].coherence` altında
(varsayılan olarak `strict`; `lenient` ve `unchecked` seçenekleri mevcuttur)
derleme zamanında dört güvenceyi denetler:

1. **Yetim (Orphan)** — yukarıdaki `P`/`T` eş-konumlandırma kuralı. Şu anda,
   çakışmayan bir yetim gerçekleştirim derlemeyi başarısız kılmak yerine bir
   `[coherence]` uyarısı bildirir.
2. **Örtüşme algılama** — `@specialize` olmadan aynı somut türe uygulanabilen
   iki `implement` bloğu, varsayılan `strict` kip altında `error<E405>` ile
   reddedilir (`lenient` altında uyarılara indirgenir).
3. **Özelleştirme denetimi** — bir `implement<T: A> P for List<T>` ile daha
   özgül bir `implement<T: A + B> P for List<T>` iyi kurulmuş bir hiyerarşi
   oluşturur; elmas (diamond) yapılar işaretlenir.
4. **Cog'lar arası çakışma algılama** — iki bağımlılık cog'unun ikisi de
   gerçekleştirim sağladığında, bağlayıcı sessizce birini seçmek yerine
   çakışmayı işaretler.

Yabancı bir türü yabancı bir protokolle genişletmeniz gerekiyorsa, türü bir
newtype içine sarın:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Yeniden dışa aktarmalar {#re-exports}

```verum
public mount .self.internal.Tool;    // `Tool`'u bu modülün API'sinin parçası yapar
public mount .self.util.*;            // `util` içindeki tüm genel öğeleri yeniden dışa aktarır
```

Yeniden dışa aktarmalar, daha derin bir iç yapıdan düz bir genel API
oluşturmanıza olanak tanır.

Bir yeniden dışa aktarma, soysal parametreleri dahil olmak üzere özgün
nominal tür kimliğini korur. VBC kaynak derlemesinde, bir ad alanı `mount`
bildirimi veya ad alanı takma adı, bu genel API üzerinden açığa çıkarılan bir
türü niteleyebilir. İçe aktarmayı yeniden adlandırmak türü değiştirmez veya
özel bir bildirimi genel hale getirmez. Eksik veya belirsiz bir dışa aktarılan
tür, başka bir modül aynı kısa adı bildirse bile reddedilir. Kütüphane
üstverisi, adlandırılmış içe aktarmalar, joker içe aktarmalar ve yeniden dışa
aktarma zincirleri boyunca kurallı (canonical) bildiren modülü korur. Bir
bildirimi yeniden yüklemek, tür adlarını çağıran tarafta çözümlemek yerine bu
bağlamaları kullanır. Çözümlenmemiş açık bir yeniden dışa aktarmanın yerini
ikinci bir joker içe aktarmadan gelen aynı adlı bir tür alamaz. Yukarıdaki
yükleyiciye özgü görünürlük sınırlamaları yine de geçerlidir.

Bir joker (`glob`) — ister bağlansın (`mount`) ister yeniden dışa
aktarılsın — hedefin genel türlerini, protokollerini, sabitlerini ve serbest
işlevlerini taşır:

* `mount core.prelude.*` ardından `range(0, 5)` — çalışır;
* `mount core.base.iterator.*` ardından `range(0, 5)` — çalışır;
* `mount core.text.format.*` ardından `println_empty()` — çalışır.

Yukarıda belgelenen yükleyiciye özgü görünürlük sınırlamaları yine de
geçerlidir.

## Bağlamadan bir ad kullanma {#using-a-name-without-mounting-it}

Tam nitelikli bir yol bir ifadedir; dolayısıyla bir ad hiç kapsama
getirilmeden tek seferlik kullanılabilir:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Bu, `mount` bildiriminin gerçekleştirdiği çözümlemenin aynısıdır ve o tek
geçiş için çalıştırılır: modül yüklenir ve öğe tıpkı bir `mount` gibi
çözümlenir, ancak kısa ad sonrasında bağlı **kalmaz**. Bir kez
`core.a.b.NAME` yazmak, `NAME` adını bir sonraki satırda görünür kılmaz — bunun
için onu bağlayın (`mount`).

Bir ad birden fazla kez kullanıldığında `mount` tercih edin; tek bir
referansın aksi halde dosyanın gerçekte sahip olmadığı bir bağımlılık gibi
okunan bir içe aktarmayı zorunlu kılacağı yerlerde nitelikli biçim yerini hak
eder.

Her iki yazım da aynı modülleri yükler ve aynı sürede derlenir; dolayısıyla
seçim yalnızca okunabilirlikle ilgilidir.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // joker bağlamadan kapsamda olan serbest bir işlev
    let e: Range<Int> = r;    // benzer şekilde bir tür
}
```

Doğal yöntemler (`List.push`) modül düzeyinde adlar değildir ve hiçbir zaman
bir `mount` tarafından kapsama sokulmazlar — bunlara alıcıları üzerinden
ulaşılır.

## Modül düzeyindeki öğeler {#module-level-items}

Modül kapsamında aşağıdaki öğeler geçerlidir:

- `type T is ...` — tür tanımları.
- `fn ...` — işlevler.
- `const X: T = v;` — sabitler.
- `static X: T = v;` — statikler (`mut` için `unsafe` gerektirir).
- `implement ...` — protokol gerçekleştirimleri.
- `module M { ... }` — satır içi alt modüller.
- `extern "C" { ... }` — FFI bildirimleri.
- `context ...` — bağlam tanımları.
- `mount ...` — içe aktarmalar.
- `public mount ...` — yeniden dışa aktarmalar.

## Döngüsel modüller {#cyclic-modules}

Döngüsel `mount` kullanımına izin verilir — derleyici döngüleri bildirim
sırası akıl yürütmesi ve ertelenmiş detaylandırma yoluyla çözümler. Pratik
sınır, döngüsel **tür** tanımlarının sonsuz boyut döngüsünü kırmak için bir
dolaylama (`Heap<T>` veya `Shared<T>`) gerektirmesidir:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Bir döngü çözümlenemediğinde, tanı mesajı gerçek bağımlılık grafiğinden
çıkarılan derecelendirilmiş bir **kırma stratejileri** listesi içerir:

| Strateji            | Derleyicinin yapmanızı önerdiği şey |
|---------------------|-------------------------------------|
| `ExtractInterface`  | İki tarafın da bağımlı olduğu paylaşılan bir protokolü yeni bir modüle çıkarın. |
| `InvertDependency`  | Doğrudan içe aktarmak yerine bir geri çağırım (callback) veya sağlayıcı geçirin. |
| `LazyInit`          | Başlatmayı ilk kullanım yardımcısına erteleyin. |
| `MergeModules`      | Sıkı sıkıya bağlı iki modülü tek bir modülde birleştirin. |
| `MoveItems`         | Kenarı kırmak için soruna yol açan öğeleri başka yere taşıyın. |
| `RuntimeDependency` | Çalışma zamanı gönderimi (dyn / `@injectable`) ile döngüyü kabul edin. |

Stratejiler, yeniden düzenleme karmaşıklığına göre 1–4 arasında
derecelendirilir (`MoveItems` 1; `LazyInit` ve `MergeModules` 2;
`ExtractInterface` ve `InvertDependency` 3; `RuntimeDependency` 4), böylece
durumunuza uyan en ucuz seçeneği seçebilirsiniz.

## Koşullu modüller {#conditional-modules}

Modüller `@cfg` öznitelikleriyle kapılanabilir; yükleyici, yüklemi `false`
olarak değerlendirilen kapılı modülleri atlar ve bunları hiç ayrıştırmaz,
böylece bağımlılık grafiğini en küçük düzeyde tutar.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Bunu, IFDEF tarzı gürültü olmadan isteğe bağlı arka uçlar, platforma özgü
kod ve çalışma zamanı katmanına özgü gerçekleştirimler için kullanın.

## Dil profilleri {#language-profiles}

Her cog, hangi dil özelliklerinin ve doğrulama varsayılanlarının geçerli
olacağını kısıtlayan bir **profil** seçer. Profil, `Verum.toml` içinde
(eski küçük harfli `verum.toml` da kabul edilir) `[language]` altında
bildirilir ve cog'un her modülüne yayılır.

| Profil        | `unsafe` | Doğrulama varsayılanı | Tipik hedef |
|---------------|----------|-----------------------|-------------|
| `application` | varsayılan olarak yasak | çalışma zamanı denetimleri + iyileştirmeler | hizmetler, CLI araçları, uygulamalar |
| `systems`     | izinli   | çalışma zamanı denetimleri + iyileştirmeler | ayırıcılar, sürücüler, motorlar |
| `research`    | varsayılan olarak yasak | biçimsel doğrulama etkin | bağımlı türler, kanıt ağırlıklı kod (`cubical`, `hott`) |

Çıplak donanım (bare-metal) ve çalışma zamansız hedefler, dördüncü bir
`[language]` profil değeri olarak değil, hedef/çalışma zamanı ayarları ve
`@cfg(runtime = "embedded")` gibi koşullu derleme öznitelikleri aracılığıyla
ayrı olarak yapılandırılır.

## Artımlı ve paralel yükleme {#incremental-and-parallel-loading}

Modül yükleyicisi ayrıştırılmış kaynakları önbelleğe alır; derleyici analizi
modül bağımlılıklarını ve öğe özetlerini (hashes) ayrı olarak izler.
Standart kütüphane derlemesi, `verum stdlib precompile --threads N` ile
seçilen sınırlı bir işçi havuzuyla bağımsız kaynak modüllerini denetleyebilir.
Arşiv üretilmeden önce seçilen her kaynağın geçmesi gerekir ve son tanı
mesajları kaynak sırasını korur.

Bunlar ayrı aşamalardır: paralel yükleme, her derleyici geçişinin paralel
yürütüldüğü veya sabit bir hızlanma sağlandığı anlamına gelmez. Önbellek
sınırları, işçi denetimleri ve profil oluşturma için
[artımlı derleme](/tr/docs/architecture/incremental-compilation) sayfasına
bakın.

## Gizlilik dosyaya değil, öğeye göre belirlenir {#privacy-is-by-item-not-by-file}

`public`, bir bildirimin amaçlanan dışa aktarılan API'sini işaretler.
Modülün de çözümlenmesi ve öğenin dışa aktarım tablosuna ulaşması gerekir.
Kaynak içe aktarmaları ile proje-dosyası yükleme arasındaki mevcut farklılıklar
için [görünürlük sınırlamalarına](#visibility) bakın; bir niteleyici tek
başına her nitelikli erişim yolunun aynı sınırı zorladığını göstermez.

## `cog` — paket {#cog-the-package}

Cog, dağıtım birimidir. Cog'lar `Verum.toml` içinde (eski küçük harfli
`verum.toml` da kabul edilir) tanımlanır; bkz.
**[Cog Paketleri](/tr/docs/tooling/cog-packages)** ve
**[verum.toml başvurusu](/tr/docs/reference/verum-toml)**.

Nitelikli bir yolda `cog`, mevcut paketin kökünden başlar. Örneğin,
`cog.api` onun `api` öğesini adlandırır. Bir değer ifadesindeki yalın `cog`
ise bu addaki yerel bağlamayı okur; dolayısıyla `&cog` onu ödünç alır. Aynı
ayrım, yalın `super` ile üst modülden başlayan `super.api` gibi bir yol için
de geçerlidir.

## Ayrılmış modül adları {#reserved-module-names}

- `core` — yerleşik standart kütüphane.
- `std` — derleme zamanında `core` için takma ad.
- `meta` — derleme zamanı standart kütüphanesi.
- `intrinsics` — derleyici iç işlevleri (intrinsics).

Bu adlar gölgelenemez.

## Gölgeleme ve kullanımdan kaldırma uyarıları {#shadowing-and-deprecation-warnings}

| Kod  | Anlam |
|------|-------|
| W001 | `PreludeShadowing` — yerel bir bildirim aynı adlı bir prelude öğesini gölgeler |
| W002 | `UnusedImport` — içe aktarma kullanıma hiçbir şey getirmez |
| W003 | `GlobImportShadowing` — aynı ad iki joker `mount` bildiriminden gelir |
| W004 | `DeprecatedItem` — içe aktarılan öğe `@deprecated` ile işaretlenmiştir |
| W005 | `SelfShadowing` — bir tanım dış kapsamdaki aynı adlı bir tanımı gölgeler |
| W006 | `ModuleNameCollision` — bir modül adı hem bir dosya hem de satır içi olarak bildirilmiştir |

Her kod, ilgili modül veya öğe üzerinde `@allow(W0NN)` ile tek tek
bastırılabilir.

## Ayrıca bakınız {#see-also}

- **[Araçlar → cog paketleri](/tr/docs/tooling/cog-packages)** — modüllerin
  dağıtım birimiyle nasıl eşleştiği.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** — profil
  bildirimi, özellik kapıları, bağımlılık sözdizimi.
- **[Mimari → artımlı derleme](/tr/docs/architecture/incremental-compilation)**
  — önbellek ve paralel yükleme mekanizması.
- **[Yemek Kitabı → doğrulama ekleme](/tr/docs/cookbook/adding-verification)**
  — modüller arası iyileştirme sözleşmeleri.

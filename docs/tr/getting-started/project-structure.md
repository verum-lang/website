---
sidebar_position: 6
title: "Proje Yapısı"
description: "Bir Verum projesinin anatomisi — dosyalar, modüller, görünürlük ve çalışma alanları."
locale: "tr"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/tr/docs/getting-started/project-structure"
---

# Proje Yapısı {#project-structure}

Bir Verum projesine **cog** adı verilir. Bu sayfa dizin düzenini, manifesti,
modül sistemini ve tüm bunların birlikte nasıl çalıştığını ele alır.

## Bir cog'un anatomisi {#anatomy-of-a-cog}

`verum new my-project --profile application` komutundan sonra:

```
my-project/
├── verum.toml            # paket manifesti (Verum.toml da kabul edilir)
├── README.md             # otomatik oluşturulur
├── .gitignore            # otomatik oluşturulur
├── src/
│   └── main.vr           # giriş noktası
├── tests/
│   └── main_test.vr      # tümleştirme testleri
├── benches/              # yerleşik kıyaslamalar (verum bench)
└── examples/             # çalıştırılabilir örnekler
```

Proje büyüdükçe `src/` dizinini modüller — `.vr` dosyaları ve `mod.vr`
dizinleri — hâlinde düzenlersiniz:

```
my-project/src/
├── main.vr
├── lib.vr                # isteğe bağlı kütüphane kökü
├── config.vr             # modül: my_project.config
├── handlers/             # dizin modülü: my_project.handlers
│   ├── mod.vr            #   modülün kökü
│   ├── user.vr           #   alt modül: my_project.handlers.user
│   └── order.vr          #   alt modül: my_project.handlers.order
└── protocols.vr          # modül: my_project.protocols
```

Derleme sisteminin algıladığı isteğe bağlı proje düzeyindeki alt dizinler:

| Dizin         | Amaç                                                |
|---------------|-----------------------------------------------------|
| `tests/`      | Tümleştirme testleri — her dosya ayrı bir ikili     |
| `benches/`    | `verum bench` ile çalıştırılabilen yerleşik istatistiksel kıyaslamalar |
| `examples/`   | `verum run examples/<name>.vr` ile çalıştırılabilen örnekler |
| `proofs/`     | Teorem sertifikaları için isteğe bağlı dizin (`verum elaborate-proof` varsayılan olarak `<source-dir>/elaborated/*.vproof` kullanır; `--output-dir` ile geçersiz kılın; genel yabancı proje kanıt dışa aktarımı kullanılamaz) |
| `target/`     | Derleme çıktıları (git tarafından yoksayılır): `debug/`, `release/`, `doc/`, ayrıca `--closure-cache` kullanıldığında `target/.verum_cache/closure-hashes/`. Varsayılan doğrulama önbelleği `.verum/verify-cache` konumundadır (`[verify].cache_dir` ile yapılandırılabilir). |
| `verum.lock`  | Bağımlılık kilit dosyası (büyük harfli `Verum.lock` da tanınır) |

Yalnızca üç şey zorunludur: `verum.toml`, `src/` ve `src/` içinde `main.vr`
veya `lib.vr`.

## `verum.toml` — manifest {#verum-toml-the-manifest}

Manifest, cog'un kimliğini ve bağımlılıklarını tanımlar. CLI önce `Verum.toml`
dosyasını arar ve yoksa `verum.toml` dosyasına geçer (`verum new` şu anda
bunu oluşturur). Proje başına tek bir manifest bulundurun.

:::info{title="Core standart kütüphanesi ve harici bağımlılıklar"}
`core` (Verum'un standart kütüphanesi) önceden derlenmiştir ve `verum` araç zincirinin içinde paketlenmiştir — harici paketler indirmeden `mount core.*` yapabilirsiniz. `verum new` gibi şablonlar uyumluluk işaretçisi olarak `[dependencies]` içinde hâlâ `stdlib = "0.1"` kaydını tutabilir; üçüncü taraf cog'lar ise kayıt defteri sürümleri, yerel `path` girdileri veya `git` koordinatları üzerinden çözümlenir.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` ve `windows_subsystem` kod üretiminde etkindir;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` ve `panic`
# ileriye dönüktür (etkin denetimler: [llvm].target_triple / --target,
# [profile.*] ve [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU sayısı
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Bu örnek, `verum new --profile application` sonrasında oluşan temsili bir
`verum.toml` dosyasının okunabilirlik için kısaltılmış hâlini yansıtır. Tam şema
`[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`,
`[debug]`, `[lsp]`, `[registry]` ve `[verify.modules]` için ek bölümler de
kapsar.

`[verify].default_strategy` dokuz değeri kabul eder: `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` ve
`synthesize` (diğer herhangi bir değer manifest doğrulamasında başarısız olur).
`[profile.*].verification` alanı `none`, aynı dokuz stratejiyi ve küçük
harfli alt çizgisiz yazımları (`complexitytyped`, `coherentstatic`,
`coherentruntime` ve `coherent`) kabul eder (`assume` profil düzeyi yoktur).
On üç stratejinin tamamı — alt çizgili `complexity_typed`, `coherent_static`,
`coherent_runtime` ve `coherent` yazımları dâhil — ayrıca denetim izli
`assume` kaçış kapağı kaynak düzeyindeki `@verify(...)` / `@assume(...)`
özniteliklerinde kullanılabilir. (CBGR politikası için `[runtime].cbgr_mode`
`managed`, `checked`, `mixed` veya `unsafe` değerlerini kabul ederken,
`[profile.*].cbgr_checks` `all`, `optimized`, `proven` veya `audit-points`
değerlerini kabul eder.) Her stratejinin ne yaptığı için
[kademeli doğrulama](/tr/docs/verification/gradual-verification) sayfasına
bakın.

Tam şema ve yapılandırılabilir her alan için
[reference/verum-toml](/tr/docs/reference/verum-toml) sayfasına bakın.

### Profiller {#profiles}

`[language].profile`, proje için varsayılan dil yeteneklerini ve doğrulama
ayarlarını seçer:

| Profil | `unsafe` blokları | Varsayılan doğrulama (`dev` / `release`) | Tipik kullanım |
|--------|-------------------|------------------------------------------|----------------|
| `application` (varsayılan) | İzin verilmez | `runtime` / `runtime` | Hizmetler, CLI'lar, web API'leri (varsayılan olarak güvenli). |
| `systems` | İzin verilir | `runtime` / `runtime` | Ayırıcılar, sürücüler, FFI, işletim sistemi ve düşük düzey kod. |
| `research` | İzin verilmez | `formal` / `certified` | Bağımlı türler, biçimsel kanıtlar, SMT ağırlıklı çalışmalar. |

Tekil herhangi bir ayarı `[verify]`, `[safety]`, `[llvm]`, `[linker]` veya
`[profile.*]` bölümünde geçersiz kılabilirsiniz.

## Modül sistemi {#the-module-system}

### Modül dosyaları {#module-files}

Manifestteki cog adı, her modül yolunun ilk bölümünü belirler. `my-project`
adlı bir cog için derleyici `src/main.vr` dosyasını `my_project.main` ve
`src/model.vr` dosyasını `my_project.model` olarak kaydeder. Checkout dizinini
yeniden adlandırmak her iki yolu da bozmaz. İç içe bir dosya her dizin için
bir segment ekler. Örneğin `src/handlers/mod.vr`, `my_project.handlers`
modülünün sahibidir.

İç içe geçmiş bir cog'un kendi kaynak ağacı vardır. Bir projeyi derlediğinizde
veya çalıştırdığınızda derleyici çözümlenen giriş dosyasından başlar ve kendi
`verum.toml` veya `Verum.toml` dosyasına sahip bir dizine ulaştığında kardeş
modülleri toplamayı durdurur. Fonksiyonlarını veya `main` fonksiyonunu üst
cog'a eklemeden orada ikinci bir proje tutabilirsiniz.

### Modülleri bağlama (mounting) {#mounting-modules}

Boş bir dizinde bu manifestle başlayın.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

`src/model.vr` içinde, bu cog'daki diğer modüllere okuma değerine erişim izni
verin.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

`src/main.vr` içinde fonksiyonu bağlayın (`mount`). `reading` değişkeninin türü
dönüş imzasından gelir; böylece çağıran `Reading` türünü ayrı olarak bağlamadan
alanı kullanabilir.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Manifesti içeren dizinden önce `verum check`, ardından
`verum run --tier interpret` komutunu çalıştırın. Program `42` yazdırır. Alan
bildiriminden `public(cog)` belirtecini kaldırıp tekrar denetleyin. `value`
artık `my_project.model` modülüne özel olduğu için derleyici alan erişiminde
`E202` hatası bildirir.

### Yollar {#paths}

| Kök | Anlamı |
|-----|--------|
| `cog` | Geçerli cog'un kök modülü |
| `self` | Geçerli modül |
| `super` | Üst modül |

:::note{title="crate şu anda da ayrıştırılmaktadır"}
`crate`, `cog` ile aynı belirtece sözcüksel olarak çözümlenir; bu nedenle
`crate.types.User` ve `public(crate)` kabul edilir. Kurallı ad `cog`dur:
birime verilen ad budur, tanıların yazdırdığı ad budur ve dilbilgisinin
belirttiği ad budur. `cog` yazın.
:::

### Görünürlük {#visibility}

Görünürlük her bildirime aittir. `public` kurallı anahtar sözcüktür (`pub` eş
anlamlı olarak kabul edilir); işaretlenmemiş bir bildirim özeldir.

Bir öğe modül erişim denetleyicisine ulaştığında denetleyici şu kuralları
kullanır:

| Değiştirici | Erişilebilir olduğu yerler |
|-------------|----------------------------|
| `public` | Herhangi bir modül. |
| `public(cog)` | Aynı cog içindeki modüller. |
| `public(super)` | Yalnızca doğrudan üst modül. |
| `public(in net)` | Adlandırılmış modül ve onun alt ağacı. |
| `private` veya değiştirici yok | Yalnızca tanımlayan modül. |
| `internal` veya `protected` | Mevcut denetleyicide yalnızca tanımlayan modül. |

`internal`, `public(cog)` ile aynı değildir. `protected`, bu denetim yoluyla
uygulayan türlere veya alt modüllere erişim vermez. Kaynak dışa aktarma
çıkarımı, kapsamlarını denetlemeden önce kısıtlı bildirimleri reddedebilir;
proje yükleme ve nitelikli erişimin de sınırlamaları vardır. Bir içe aktarma
sınırı oluşturmak için bir değiştiriciye güvenmeden önce
[Modüller → görünürlük](/tr/docs/language/modules#visibility) bölümüne bakın.

## Giriş noktaları {#entry-points}

`verum run --tier interpret` komutuna bir kaynak dosya geçtiğinizde yorumlayıcı
o dosyanın modülünde `main` arar. Bir kardeş dosya, programın giriş noktası
hâline gelmeden program için bildirimler sağlayabilir. `main` içermeyen
sıradan bir modül için komut bir hata bildirir. Yürütülebilir betikler yine de
üst düzey deyimler kullanabilir.

- **İkili dosyalar** (`verum new my-app`, varsayılan `--template binary`):
  `src/main.vr` dosyasını yürütülebilir bir dosyaya derler. Giriş noktası
  `fn main()` fonksiyonudur ve `async` olabilir.
- **Kütüphaneler** (`verum new my-lib --lib` veya `--template library`):
  `src/lib.vr` dosyasını yeniden kullanılabilir bir cog olarak derler.
- **Her ikisi**: bir cog hem `src/main.vr` hem de `src/lib.vr` içerebilir.
- **Dil profili** (`[language].profile`: `application`, `systems` veya
  `research`), ikili dosya ile kütüphane düzeninden bağımsızdır.

En küçük `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

En küçük `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Testler {#tests}

Testler `tests/` dizininde yer alır. Tümü otomatik olarak keşfedilen üç stil
vardır:

```verum
// tests/arith.vr

// Düz birim testi — yalnızca panik yoksa geçer.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Özellik tabanlı test — test düzeneği varsayılan olarak 256 rastgele
// List<Int> girdisi üretir ve herhangi bir başarısızlığı en küçük karşı
// örneğe küçültür.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametreli tablo güdümlü test — add[0]..add[2] olarak açılır.
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Her dosya ayrı bir üst düzey program olarak derlenir; projenin bağımlılıklarını
paylaşırlar ancak bağımsız olarak çalışırlar. `fn main()` içeren ve öznitelik
taşımayan bir dosya tek bir tam-dosya testi olarak ele alınır (çıkış-0 geçti
anlamına gelir).

Tam kılavuz için **[Araçlar → Test Etme](/tr/docs/tooling/testing)** sayfasına
veya `@property` düzeneğini derinlemesine incelemek için
**[Araçlar → Özellik testi](/tr/docs/tooling/property-testing)** sayfasına
bakın.

Testleri çalıştırın:

```bash
verum test
verum test --filter "addition"             # ada göre alt dizgi eşleşmesi
verum test --interp                        # Katman 0 yorumlayıcısı (--tier interpret)
verum test --aot                           # Katman 1 yerel AOT (--tier aot, varsayılan)
```

## Kıyaslamalar {#benchmarks}

Verum, ısınma bütçeleri, uyarlamalı örnekleme, aykırı değer raporlama ve
kaydedilmiş taban çizgileri sunan yerleşik bir istatistiksel kıyaslama
düzeneği (`verum bench`) içerir. Kıyaslamalar `benches/` içinde yer alır:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` sıfır argümanlı `@bench` fonksiyonlarını keşfeder ve bunları
doğrudan zamanlar (`--interp` ile Katman 0'da işlem içi veya varsayılan
olarak Katman 1 AOT'ta sentezlenmiş bir sürücü ikilisi aracılığıyla).

Çalıştırın:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Katman 0 işlem içi (--tier interpret)
```

## Örnekler {#examples}

Çalıştırılabilir örnekler `examples/` içinde yer alır:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Her örnek eksiksiz bir Verum programıdır (kendi `fn main` fonksiyonuna sahiptir).

## Çalışma alanları {#workspaces}

Çoklu cog çalışma alanları bir kilit dosyasını ve bir derleme hedefini
paylaşır:

```
my-workspace/
├── verum.toml                 # çalışma alanı kökü
├── verum.lock                 # paylaşılan kilit (Verum.lock da tanınır)
├── target/                    # paylaşılan derleme hedefi
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Çalışma alanı manifesti:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Tekil üye manifestleri yerel kardeş cog'lara `path` aracılığıyla başvurur ve
harici sürümleri açıkça bildirir:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Çalışma alanı derleme semantiği için
[tooling/build-system](/tr/docs/tooling/build-system) ve yayımlama için
[tooling/cog-packages](/tr/docs/tooling/cog-packages) sayfasına bakın.

## Derleme zamanı işleri — derleme betiği yoktur {#compile-time-work-there-is-no-build-script}

Verum'da **`build.vr` yoktur** ve bir derleme betiğinin genellikle yaptığı iki
iş bunun yerine sıradan kaynak kodda halledilir. Bu, Cargo'dan kasıtlı bir
farktır: bir derleme betiği, ikinci bir uzlaşımlar dilinde yazılmış ve
çıktısını tür denetleyicisinin göremediği ikinci bir programdır. Aşağıdaki her
iki karşılık da cog'un geri kalanını denetleyen aynı derleyici tarafından
denetlenir.

**Yerel bir kütüphaneyi bağlamak** bildirimseldir — `@ffi` kütüphaneyi
adlandırır, `extern` sembollerini bildirir ve bağlayıcı satırı modülün
gerçekten kullandığı şeylerden türetilir:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Derleme zamanında bir varlığı okumak** bir `meta` fonksiyonudur. Derleme
sırasında salt okunur olan `BuildAssets` bağlamıyla — `load`, `load_text`,
`exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs` — çalışır ve
`CompileDiag` üzerinden rapor verir; böylece eksik bir varlık stderr üzerinde
bir ileti yerine bir kaynak aralığında derleme hatası olur:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` yazamaz ve proje sınırının dışını okuyamaz: `..` içeren yollar
reddedilir. Kod üretmesi gereken bir `meta` fonksiyonu bir `TokenStream`
döndürür — bkz. [meta/overview](/tr/docs/language/meta/overview).

## `target/` dizini {#the-target-directory}

`target/` tüm derleme çıktılarını tutar. Düzen:

```
target/
├── debug/                      # `verum build` çıktısı
│   ├── my-project              # derlenmiş ikili dosya (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # cog başına nesne dosyaları
├── release/                    # `verum build --release` çıktısı
├── cog-vbca/                   # `verum cog precompile` arşivleri (`.vbca`)
├── doc/                        # `verum doc` çıktısı (HTML belgeleri)
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` artımlı önbelleği
```

`target/` dizinini silmek güvenlidir; sıfırdan yeniden oluşturulur.
Varsayılan disk üzeri doğrulama önbelleği `target/` dışında,
`.verum/verify-cache` konumunda yer alır (`[verify].cache_dir` ile
yapılandırılabilir) — bunu saklamak sonraki doğrulamaları hızlandırır.

## Yoksayma kalıpları {#ignore-patterns}

En küçük `.gitignore`:

```
target/
verum.lock              # uygulamalar: commit edin  |  kütüphaneler: commit etmeyin
```

Derlemeleri yeniden üretilebilir kılmak için uygulamalarda `verum.lock` (veya
`Verum.lock`) dosyasını commit edin; tüketicilerin kendi bağımlılık sürümlerini
çözümleyebilmesi için kütüphanelerde hariç tutun. CLI önce `Verum.lock`
dosyasını arar ve yoksa `verum.lock` dosyasına geçer.

## En küçük verum.toml {#verum-toml-minimum}

En küçük proje manifesti cog'un kimliğini ve dil profilini bildirir:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

`src/main.vr` yok mu? `verum new hello` ikisini birden oluşturur.

## Sırada ne var {#next}

- **[Merhaba, Dünya](/tr/docs/getting-started/hello-world)** — çalışan bir
  program oluşturun.
- **[Dil Turu](/tr/docs/getting-started/tour)** — dil özelliklerini 10
  dakikada gözden geçirin.
- **[tooling/build-system](/tr/docs/tooling/build-system)** — `verum build`
  nasıl çalışır, profiller, hedefler.
- **[tooling/cog-packages](/tr/docs/tooling/cog-packages)** — cog'ları
  yayımlama ve tüketme.
- **[reference/verum-toml](/tr/docs/reference/verum-toml)** — her manifest
  alanı.
- **[language/modules](/tr/docs/language/modules)** — tam modül ve görünürlük
  yapısı.

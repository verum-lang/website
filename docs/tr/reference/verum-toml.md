---
sidebar_position: 6
title: Verum.toml
description: "Verum belgeleri: Verum.toml."
locale: "tr"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/tr/docs/reference/verum-toml"
---

# `Verum.toml` — Bildirim Başvurusu {#verum-toml-manifest-reference}

Kanonik proje bildirimi `Verum.toml` dosyasıdır. CLI, eski `verum.toml`
yazımını da okur ve her ikisi de mevcut olduğunda kanonik dosyayı tercih
eder. Proje iskele oluşturma aracı hâlâ küçük harfli yazımı oluşturur.
Her proje için tek bir bildirim dosyası bulundurun.

Bu sayfa konak CLI şemasını açıklar. Verum tarafındaki
[`core.cog.manifest` API'si](/tr/docs/stdlib/cog#manifest) ayrı bir
şemaya sahiptir ve konak CLI tarafından kullanılan ayrıştırıcı değildir.

## Hızlı başlangıç {#quick-start}

Projenizin `Verum.toml` bildiriminin yanında geliştirme ve sürüm profili
ayarlarını Verum kodunda modelleyin:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## En az örnek {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — paket kimliği {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # zorunlu
version     = "0.1.0"                # zorunlu
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

`[cog]` bölümü yalnızca üstveri içindir. `edition`, `profile`, `rust-min`,
`readme`, `documentation` ve `verification` tanınan alanlar
**değildir** — bunlara karşılık gelen kavramlar aşağıdaki bölümlerde yer
alır.

## `[language]` — dil profili {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Profil | Güvensiz (`unsafe`) | Bağımlı türler | Hedef kitle |
|---|---|---|---|
| `application` (varsayılan) | ✗ | isteğe bağlı (`opt-in`) | kullanıcıların ~%80'i — `unsafe` yok, iyileştirme türleri + çalışma zamanı denetimleri |
| `systems` | ✓ | ✓ | ayırıcılar (allocators), sürücüler, işletim sistemi kodu |
| `research` | ✗ | ✓ + zorunlu doğrulama | kanıt ağırlıklı kod (biçimsel kanıtlar, `unsafe` yok) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

**Alt çizgi** yazımına dikkat edin: `dev-dependencies` değil,
`dev_dependencies`.

Ayrıntılı bağımlılık alanları: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` ve `default-features` (takma ad
`default_features`). `ipfs`, `registry`, `package` ve `workspace` dâhil
bilinmeyen alanlar reddedilir.

Kaynak yayını için `[dependencies]` altındaki her girdinin açık ve geçerli
bir sürüm gereksinimine sahip olması gerekir. Ayrıntılı girdiler özellik
listesini ve her iki Boole seçeneğini korur. Kaynak alanları (`path`, `git`,
`branch`, `tag`, `rev`) bir sürüm mevcut olsa bile reddedilir; yayınlama
bunları yeniden yazmaz. Açık bir `"*"` kabul edilirken, eksik sürüm hata
sayılır. Bkz. [Cog paketleri](/tr/docs/tooling/cog-packages#dependencies).

### Sürüm gereksinimleri {#version-requirements}

Yayınlama, Cargo ile uyumlu sürüm gereksinimlerini kabul eder.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — tam olarak 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — açık aralık.
- `0` ve `^0` kararlı `0.x` sürümlerini kabul eder. `^0.0` kararlı `0.0.x` sürümlerini kabul eder.

Tek bir joker karakter (`*`, `x` veya `X`) ya da virgülle ayrılmış en
fazla 32 karşılaştırma belirtin. Tüm karşılaştırmalar sağlanmalıdır.
İşleçlerin ve virgüllerin çevresinde ASCII boşluklara izin verilir. Boş
dizeler, `||` ve `>=1.4 <2.0` geçersizdir. Bkz.
[ön sürüm eşleştirme](/tr/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI, `verum build --features gpu` ve `--all-features` seçeneklerini kabul
eder. Yayınlama, özellik bildirimlerini ve bağımlılık seçeneklerini korur.
İsteğe bağlı bağımlılıkların tüketici tarafından etkinleştirilmesi,
varsayılan özellikler ve geçişli özellik birleştirme henüz tam olarak
bütünleştirilmemiştir; bu alanların bildirilmesi tüm bağımlılık
kenarlarının doğru seçileceğini garanti etmez.

## `[build]` — temel derleme ayarları {#build-basic-build-settings}

```toml
[build]
# Etkin ayarlar
windows_subsystem = "console"        # console | gui (yalnızca Windows PE; CLI --windows-subsystem geçersiz kılar)
strict_codegen    = false            # hata sınıfı esnek atlamaları kesin hataya yükseltir (--strict-codegen geçersiz kılar)

# İleriye dönük ayarlar (ayrıştırılır ve doğrulanır, henüz derleme boru hattına bağlanmamıştır)
target            = "native"         # etkin denetim: [llvm].target_triple veya CLI --target
opt_level         = 2                # etkin denetim: [profile.<dev|release>].opt_level
incremental       = true             # ileriye dönük
lto               = false            # etkin denetim: [linker].lto veya CLI --lto
codegen_units     = 16               # ileriye dönük
panic             = "unwind"         # ileriye dönük (unwind | abort)
```

:::note{title="Etkin ve ileriye dönük [build] alanları"}
`[build]` altında yalnızca `windows_subsystem` ve `strict_codegen`
derleme boru hattına bağlanmıştır. Diğer alanlar (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units` ve `panic`) bildirim yükleyicisi
tarafından ayrıştırılıp doğrulanır — varsayılan dışı değerlere
ayarlandıklarında bir hata ayıklama tanılaması yayımlanır — ancak henüz
kod üretimini etkilemezler. Etkin denetim için `[llvm].target_triple` /
`--target`, `[profile.<dev|release>].opt_level` ve
`[linker].lto` / `--lto` kullanın.
:::

`windows_subsystem`, Windows PE çalıştırılabilir dosyalarının başlangıçta
bir konsol penceresi ayırıp ayırmayacağını denetler (`/SUBSYSTEM:CONSOLE`
ve `/SUBSYSTEM:WINDOWS` karşılaştırması) ve Windows dışındaki hedeflerde
yoksayılır. Öncelik sırası şöyledir: `--windows-subsystem`, ardından
`[build].windows_subsystem`, ardından `fn main` üzerindeki kaynak düzeyi
`@gui` / `@console` özniteliği, ardından `console`.

`strict_codegen = true`, VBC indirmesi sırasında hata sınıfındaki esnek
atlamaları kesin derleme hatalarına yükseltirken indirgenemez atlamaları
tolere etmeye devam eder. Öncelik sırası şöyledir: `VERUM_STRICT_CODEGEN=1`,
ardından `--strict-codegen`, ardından `[build].strict_codegen`, ardından
`false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Profil başına geçersiz kılmalar. Aynı on isteğe bağlı anahtarı taşıyan
dört alt tablo vardır — `[profile.dev]`, `[profile.release]`,
`[profile.test]` ve `[profile.bench]`:

```toml
[profile.release]
tier             = "1"               # "0" interpreter | "1" aot (takma adlar kabul edilir)
verification     = "certified"       # aşağıdaki "doğrulama düzeyleri" tablosuna bakın
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # derleyicinin seçimi için atlayın
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier`, yorumlayıcı modu için `"0"`, `"interpreter"`, `"interp"`
dizelerini ve AOT için `"1"`, `"aot"`, `"release"`, `"native"` dizelerini
kabul eder. `cbgr_checks` kebap-kasa (kebab-case) yazımlıdır ve
[üç katmanlı referans modeli](/tr/docs/language/cbgr) ile eşleşir:
`optimized` kaçış analizinin güvenli olduğunu kanıtlayabildiği denetimleri
elemesine izin verir, `proven` yalnızca kanıtlanamayanları denetler ve
`audit-points` denetimleri sınır noktalarıyla kısıtlar. Her anahtar ve her
alt tablo isteğe bağlıdır; eksik bir `[profile.release]` derleyicinin
sürüm varsayılanlarına geri döner.

### Doğrulama düzeyleri — on üç stratejili merdiven {#verification-levels-fourteen-strategy-ladder}

Her `[profile.*]` alt tablosunun `verification` alanı on dört küçük
harfli dizeden birini kabul eder: dil bilgisi tarafından kabul edilen
on üç doğrulama stratejisi ve yalnızca araç tarafına özgü `none` gözcü
değeri. Yükseltmelerin her zaman tek yönde (gevşek → katı)
denetlenebilmesi için stratejiler kesin olarak monoton bir ν-ordinal
merdiven üzerinde sıralanmıştır.

`VerificationLevel` küçük harfli varyant adlarıyla (alt çizgisiz) seri
durumdan çıkarıldığı için `[profile.*].verification` üç çok sözcüklü
stratejiyi alt çizgisiz yazar (`complexitytyped`, `coherentstatic`,
`coherentruntime`); buna karşılık kaynak düzeyindeki `@verify(...)`
öznitelikleri dil bilgisinin alt çizgili yazımlarını (`complexity_typed`,
`coherent_static`, `coherent_runtime`) kullanır.
`[verify].default_strategy`, dokuz çözücü/doğrulama stratejisine
(`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`,
`certified`, `synthesize`) göre doğrulama yapar ve `complexity_typed`,
`coherent_static`, `coherent_runtime` ile `coherent` değerlerini reddeder.

| `[profile.*].verification` | `@verify(...)` yazımı | ν-ordinal | Strateji | Ne zaman seçilmeli |
|---|---|:-:|---|---|
| `none` | *(yalnızca araca özgü)* | — | Denetimsiz (yalnızca araca özgü gözcü — bir `@verify(...)` özniteliğine karşılık gelmez) | Asla otomatik seçilmez; yalnızca açık geçersiz kılma ile. |
| `runtime` | `runtime` | 0 | Çalışma zamanı doğrulamaları; biçimsel kanıt yok | `application` profili için varsayılan. |
| `static` | `static` | 1 | Veri akışı + CBGR | SMT olmadan önemsiz biçimde karar verilebilir iyileştirme türleri. |
| `fast` | `fast` | 2 | Azaltılmış zaman aşımına sahip yetenek yönlendiricisi (≤ 100 ms / hedef) | UNKNOWN toleranslı; yinelemeli geliştirme. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Sınırlı aritmetik doğrulaması (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); polinom zamanlı; CI ≤ 30 sn | Kripto protokoller, gerçek zamanlı, gömülü sistemler. |
| `formal` | `formal` | ω | Tam SMT doğrulaması (varsayılan strateji) | `research` profili için varsayılan `dev`. |
| `proof` | `proof` | ω + 1 | Kullanıcı taktik bloğu + çekirdek yeniden denetimi (SMT'ye baskın gelir; tümevarımı kabul eder) | Teoremler / temel yardımcı teoremler. |
| `thorough` | `thorough` | ω · 2 | Uzatılmış zaman aşımlı portföy yarışı; zorunlu `decreases` / `invariant` / `frame` | Eksik belirtimleri yakalar. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + çapraz çözücü mutabakatı: iki bağdaştırıcı da UNSAT döndürmelidir | Uyuşmazlıkta UNKNOWN. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + sertifika somutlaştırma + çok biçimli dışa aktarma | `research` profili için varsayılan `release`; `.verum-cert` dışa aktarımı için zorunludur (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Zayıf işlemsel tutarlılık — α-sertifikası + sembolik ε-iddiası; `\|P\|·\|φ\|` içinde polinom; CI ≤ 60 sn | Tutarlılık gerektiren kod için üretim yedeği. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Hibrit işlemsel tutarlılık — α-sertifikası + çalışma zamanı ε-izleyicisi; iz sınırlı; CI ≤ 5 dk | Hibrit tutarlılık; çalışma zamanı izlemesi kabul edilebilir. |
| `coherent` | `coherent` | ω · 2 + 5 | Katı işlemsel tutarlılık — α/ε çift yönlü denetim; tek üstel; CI ≤ 30 dk | Tam işlemsel tutarlılık gerektiren kritik güvenlik kodu. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Ters kanıt araması (sentez); boşluklar yetenek yönlendiricisi tarafından dağıtılan SyGuS bağdaştırıcısı ile doldurulur | Maliyet sınırsızdır — yalnızca isteğe bağlı (`opt-in`). |

**Yön** — `@verify(runtime)` altında derlenen bir işlevde `@verify(proof)`
her zaman kabul edilir (gevşek → katı, ν-ordinal içinde monoton). Tersi
yeniden kanıt gerektirir ve düzey çıkarımı geçişi tarafından reddedilir.

Tam ν-koordinat sıralaması, yetenek yönlendiricisi dağıtım tablosu ve
strateji başına maliyet / tamlık ödünleşimi için
[Kademeli doğrulama](/tr/docs/verification/gradual-verification)
sayfasına bakın.

## `[verify]` — biçimsel doğrulama {#verify-formal-verification}

```toml
[verify]
# Temel davranış
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # .verum/state/smt-stats.json dosyasına yazar
persist_stats         = true
fail_on_divergence    = true              # ileriye dönük: ayrıştırılır ve doğrulanır, henüz bağlanmamıştır

# Bütçe / profilleme düğmeleri — iş akışı için `docs/verification/performance.md`
# ve `docs/verification/cli-workflow.md` dosyalarına bakın.
total_budget            = "120s"          # bu duvar saati süresini aşarsa derlemeyi başarısız kıl
slow_threshold          = "5s"            # bundan yavaş işlevleri işaretle
profile_slow_functions  = true            # --profile verildiğinde profilleyiciyi etkinleştir
profile_threshold       = "1s"            # yalnızca bunu aşan işlevleri profille

# Disk önbelleği
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # bundan eski girdileri çıkar

# Paylaşılan CI önbelleği — S3 veya Redis, çalıştırmalar arasında kanıtları okur + yazar.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# İleriye dönük modül başına geçersiz kılma (ayrıştırılır ve doğrulanır, henüz dağıtıma bağlanmamıştır).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Adlandırılmış profiller — `verum verify --verify-profile <name>` ile seçilir.
# Etkin kalıtım: CLI bayrağı > profil > [verify] > varsayılan.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="İleriye dönük [verify] alanları"}
`[verify.modules."<path>"]` ve `[verify].fail_on_divergence` bildirim
yükleyicisi tarafından ayrıştırılıp doğrulanır (ayarlandığında bir hata
ayıklama izi yayımlanır), ancak henüz doğrulama dağıtım boru hattına
bağlanmamıştır. `[verify.profiles.<name>]` altındaki adlandırılmış
profiller, `default_strategy`, `solver_timeout_ms`, `enable_telemetry`,
`persist_stats` ve `[verify.solver.*]` etkindir.
:::

Stratejiye özgü zaman aşımı çarpanları: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Etkin öncelik sırası (en yüksek → en düşük):

1. CLI bayrağı (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `--verify-profile <name>` ayarlanmışsa etkin `[verify.profiles.<name>]`.
3. Üst düzey `[verify]`.
4. Yerleşik varsayılan.

*(Ayrılmış `[verify.modules."module.path"]` tabloları ayrıştırılır ancak
dağıtım sırasında henüz başvurulmaz.)*

İnsan tarafından okunabilir süreler: `s`, `m`, `h`, `d` son ekleri (veya
yalın bir tam sayı = saniye).

### `[verify.solver]` — doğrulama motoru ince ayarı {#verify-solver-verification-engine-tuning}

Verum'un biçimsel doğrulama alt sistemleri (niceleyici eleme, ara
değerleme, statik sınır eleme, çift benzeşim, ayrım mantığı, UNSAT
çekirdeği çıkarma, eniyileme, paralel portföy ve derlemeler arası
doğrulama önbelleği) için çözücüden bağımsız yapılandırma tabloları. Tam
matris ve parametre kapsamları için
[Mimari → SMT bütünleştirmesi → Yapılandırma düğmeleri](/tr/docs/architecture/smt-integration#configuration-knobs)
sayfasına bakın. Altta yatan çözücü motorları derleyici iç bileşenleridir
ve üreticiye özgü bildirim bölümleri üzerinden yapılandırılmazlar.

:::info{title="Buradaki yanlış yazılmış bir anahtar görmezden gelinmez, HATA verir"}
`[verify.solver]` ve alt tabloları `deny_unknown_fields` ile seri
durumdan çıkarılır. `[verify.solver.sep-logic]` (kısa çizgi ile) veya
`max_unfoldng_depth` yazmak bildirim ayrıştırmasını başarısız kılar ve
düşürülüp geçilmek yerine hatalı alanı adıyla bildirir.

Bilinmesi gereken iki sonuç:

* **Kısmi bir tablo sorun değildir.** Her alan varsayılan değere sahiptir;
  dolayısıyla `[verify.solver.qe] simplify_level = 0` yazmak o tablonun
  diğer altı anahtarını — ve kardeş tabloları — oldukları gibi bırakır.
* **Değerler erken aşamada bir kez okunur.** `verum build` ve
  `verum verify` bu bloğu herhangi bir doğrulama işi başlamadan önce
  yükler; doğrulama katmanı bir bileşenin bildirimle, diğerinin ise
  varsayılanlarla çalışmasına izin vermek yerine daha sonraki bir
  yüklemeyi reddeder.
:::

```toml
[verify.solver]
# Strateji dağıtım modu
backend                 = "auto"          # auto | portfolio | capability (takma adlar: capability-based, smart)

# Niceleyici eleme
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Ara değerleme (interpolation)
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # false ise project_onto_shared girdiyi olduğu gibi döndürür
max_projection_vars     = 100             # eleme kümesi bunu aştığında MBI vazgeçer

# Statik doğrulama (sınır eleme)
[verify.solver.static]
timeout_ms              = 30_000          # genel
constraint_timeout_ms   = 100             # kısıt başına
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Çift benzeşim (bisimulation)
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Ayrım mantığı (separation logic)
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # artık hesaplamayı atlamak için false yapın (~%30 kodlayıcı azaltımı)

# Unsat-core çıkarma
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Eniyileyici (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # false ise push/pop etkisiz işlemdir (no-op)
max_solutions           = 100             # Pareto ön sınırı; alan `Maybe<usize>` olduğundan
                                          # negatif bir gözcü ayrıştırılamaz — sınırsız DEĞİL,
                                          # 100 (`unwrap_or(100)`) varsayılanı için
                                          # anahtarı atlayın
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Paralel portföy
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # enable_lemma_exchange üzerinde daha geniş geçit
enable_lemma_exchange   = true            # yalnızca enable_sharing de true olduğunda etkindir
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Doğrulama önbelleği (derlemeler arası doğrulama sonucu yeniden kullanımı)
[verify.solver.cache]
max_size                = 2_000           # girdi sayısı
max_size_bytes          = 524_288_000     # tam sayı bayt (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # std::time::Duration tablosu (30 gün)
statistics_driven       = true            # yalnızca pahalı sorguları önbellekle
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Doğrulama parametre-kapsam disiplini"}
Bu bölümdeki her ayarlanabilir parametre, doğrulama katmanı içinde
belirli bir kapsama (süreç geneli, bağlam başına veya sorgu başına)
bağlanmıştır. Bu eşleme birbirinin yerine kullanılamaz — bir parametreyi
yanlış kapsamda atamak sessizce etkisiz kalabilir (`no-op`). Doğrulayıcı
anahtar başına doğru kapsamı seçer ve
[Doğrulama → Çözücü ince ayarı → Parametre-kapsam disiplini](/tr/docs/verification/solver-tuning#parameter-scope-discipline)
adresindeki operatör kılavuzu bildirimin sunduğu her düğmeyi belgeler.
:::

### Özet: bildirim doğrulayıcıya nasıl ulaşır {#recap-how-the-manifest-reaches-the-verifier}

`verum.toml` içinde bir değer ayarladığınızda tam zincir:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← herhangi bir doğrulama işinden önce bir kez
    ↓ (verum_smt::config::effective)
Alt sistem kurucuları (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (doğrulayıcı yöntemi tarafından danışılır)
İç doğrulama motoru yapılandırması
    ↓ (her yeni sorgu bağlamında çağrı başına bağlantı)
Sorgu başına doğrulayıcı parametreleri
```

`Default::default()` bilerek kurulu yapılandırma üzerinden YÖNLENDİRİLMEZ
— yalnızca `new()` kurucuları ona başvurur. Başka bir yerdeki bir
bildirim ne söylerse söylesin, değişmez varsayılanları isteyen bir test
veya çağırıcı yine onları alır.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Kayıt defterinizin temel URL'sini `/api/v1` olmadan verin; paket komutları
API yolunu sonuna ekler. `publish`, `search` ve `install` bu ayarı etkin
bildirimden okur. Projesiz ve bildirim destekli varsayılanlar farklılık
gösterdiğinden bunu açıkça ayarlayın. Geçersiz bir bildirim, yedek bir
kayıt defteri seçilmek yerine hata olarak bildirilir. Yayınlama iş akışı
ve sınırları için
[Cog paketleri](/tr/docs/tooling/cog-packages#configure-a-registry)
sayfasına bakın.

## Dil özelliği bölümleri {#language-feature-sections}

Dokuz dikgen bölümün her biri bir alt sistemi denetler. Her alan makul
bir varsayılan değere sahiptir; yalnızca değiştirmek istediklerinizi
ekleyin.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # isteğe bağlı; nadir ve maliyetli
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = mantıksal CPU sayısı
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = işletim sistemi varsayılanı
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # @device(GPU) kodu için MLIR yolu
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Yerel derlemede `[codegen]` bölümündeki `debug_info` seçilen profildeki `debug` ayarından önceliklidir. `debug_info` belirtilmezse varsayılan olarak `dev` hata ayıklama bilgilerini etkinleştirir, `release` ise devre dışı bırakır. `none` bu bilgileri açıkça devre dışı bırakır. `line` ve `full` aynı LLVM hata ayıklama bilgilerini etkinleştirir. `debug_assertions` bağımsız çalışır.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=çok aşamalı
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Dosya komutları (`check`, `build`, `run` ve `verify`), kaynak dosyanın
sahibi olan bildirimi kullanır, ardından açık CLI geçersiz kılmalarını
uygular. Modül yüklemeyle aynı proje sınırını kullanırlar: bildirimin
dizini, hemen altındaki çocuk dizinler ve `src` ağacı. İlişkisiz tek
başına bir dosya, komut bir proje dizininden başlatılsa bile varsayılan
ayarları kullanır.

`unsafe_allowed = false`, kapanımlar (closures), ertelenmiş işler ve iç
içe bildirimler içinde de geçerlidir. `ffi = false` haricî bildirimleri
reddeder; `ffi_boundary = "strict"`, `unsafe` olmadan yapılan bir haricî
bildirim için uyarı üretirken `"lenient"` bu uyarıyı bastırır.

Yükseltilmiş bir `mls_level`, bildirimler ve yapılandırılmış bağlam
sınırları üzerinde sınıflandırma denetimlerini etkinleştirir. Bu, çağrı
grafiği boyunca bilgi akışı güvenliğinin bir kanıtı değildir; bkz.
[sınıflandırma sınırları](/tr/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC ile LLVM AOT uyuşmalıdır
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # isteğe bağlı 64-bit onaltılık yeniden oynatma tohumu (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

IDE bütünleştirmesi için Hata Ayıklama Bağdaştırıcısı Protokolü (DAP) yapılandırması.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = otomatik seç; --transport socket ile kullanılır
show_erased_proofs = false
```

`dap_enabled = false` olduğunda `verum dap` başlatmayı reddeder.

## `[linker]` — yerel bağlama {#linker-native-linking}

Tam bağlayıcı denetimi (`verum_compiler` tarafından ayrıştırılır):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # tüm platformlarda varsayılan true
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Profil kapsamlı geçersiz kılmalar:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

LLVM arka ucu yapılandırması ve ileriye dönük yerel derleme bölümleri.
Kod üretimi tarafından yalnızca `[llvm]` etkin biçimde tüketilir;
`[optimization]`, `[lto]`, `[pgo]` ve `[cross_compile]` bildirim
yükleyicisi tarafından ayrıştırılıp doğrulanır ancak henüz derleme boru
hattına bağlanmamıştır.

```toml
# Etkin: LLVM arka ucu tarafından tüketilir
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # LLVM kod üretimi için hedef üçlüsü
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # virgülle ayrılmış, `+`/`-` ön ekli

# İleriye dönük: ayrıştırılır ve doğrulanır, henüz kod üretimine bağlanmamıştır
[optimization]
level    = 3           # etkin denetim: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # etkin denetim: [linker].lto = "thin" | "full" veya --lto
mode    = "thin"

[pgo]
enabled      = true    # henüz LLVM/MLIR arka ucuna bağlanmamıştır
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # etkin denetim: [llvm].target_triple veya --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # henüz bağlanmamıştır
linker  = "clang"                               # henüz bağlanmamıştır
```

:::warning{title="İleriye dönük bölümler: [optimization], [lto], [pgo] ve [cross_compile]"}
Bildirim yükleyicisi `[optimization]`, `[lto]`, `[pgo]` ve
`[cross_compile]` bölümlerini ayrıştırıp doğrular (varsayılan dışı
değerler bulunduğunda bir tanılama günlüğe kaydeder), ancak bu dört
bölümden hiçbiri şu anda derleme veya bağlayıcı boru hattına aktarılmaz.
Bunun yerine etkin denetimleri kullanın:

- **Hedef üçlüsü / çapraz derleme:** `[llvm].target_triple` veya
  `--target <TRIPLE>` (bkz.
  [Kurulum → Verum programlarını çapraz derleme](/tr/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Eniyileme düzeyi:** `[profile.<dev|release>].opt_level`. Varsayılan değer `dev` için `0`, `release` için `3` olur. `debug_assertions` belirtilmezse hata ayıklama doğrulamaları yalnızca `0` düzeyinde etkindir.
- **LTO:** `[linker].lto = "thin" | "full"` (veya
  `[profile.release.linker].lto`) ya da `--lto thin|full`.
- **PGO, özel sysroot ve özel bağlayıcı sürücüsü:** platform bayraklarını
  doğrudan `[linker].extra_flags` üzerinden veya sistem bağlayıcınıza
  geçirin.
:::

Etkin bildirim denetimleri ve CLI eşdeğerleri (derleme zamanı):

| Etkin TOML alanı | CLI bayrağı |
|---|---|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` bu profili seçer ve `0` dahil açıkça belirtilen `opt_level` değerini korur. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| çıktı üretme | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

CLI bayrakları geçerli derleme için etkin bildirim denetimlerini **her
zaman geçersiz kılar**; `Verum.toml` değerleri proje temel çizgisini
tanımlar.

## `[lint]` — linter politikası {#lint-linter-policy}

`[lint]` bölümü `verum lint` komutunu yönlendirir. Kural başına önem
derecesi, profiller, dosya başına geçersiz kılmalar, adlandırılmış mimari
katmanlar, adlandırma kuralı zorlaması ve Verum'a özgü iyileştirme /
yetenek / bağlam / CBGR katmanı / doğrulama politikalarını destekler.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Tam şema, her düğme, her ön ayar ve öncelik yığını:
**[Başvuru → Lint yapılandırması](/tr/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # CBGR katmanı / iyileştirme maliyetlerini satır içi göster
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Otomatik olarak oluşturulur. Tüm geçişli bağımlılıkların tam sürümlerini
sabitleştirir. İkili projeler için depoya ekleyin; kütüphaneler için
isteğe bağlıdır.

## CLI geçersiz kılmaları (`-Z`) {#cli-overrides-z}

Herhangi bir bildirim değeri, dosyayı düzenlemeden komut satırından
geçersiz kılınabilir:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Öncelik sırası (düşük → yüksek):

1. Yerleşik varsayılanlar
2. `verum.toml` değerleri
3. Üst düzey CLI bayrakları (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. `-Z KEY=VALUE` geçersiz kılmaları

Geçersiz anahtarlar tüm geçerli ön ekleri listeleyen açıklayıcı bir hata
üretir. Yazım hataları, düzenleme mesafesi aracılığıyla "bunu mu
demek istediniz" önerilerini tetikler.

## İnceleme ve doğrulama {#inspecting-validating}

```bash
verum config show              # insan tarafından okunabilir çözümlenmiş özellik kümesi
verum config show --json       # makine tarafından okunabilir JSON
verum config validate          # geçerliyse çıkış kodu 0, değilse tanılarla sıfır dışı
```

`verum config show` komut satırı seçeneklerini uyguladıktan sonra `verum.toml` dosyasını doğrular. `-Z codegen.debug_info=<MODE>` ile yapılan değişikliği de dikkate alarak açıkça belirtilen `debug_info` değerini gösterir. Değer belirtilmemişse `[profile.dev].debug` ayarına göre `true` için `line` ve `false` için `none` gösterir. JSON alanının adı `features.codegen.debug_info` olur.

## Ayrıca bakınız {#see-also}

- **[Cog paketleri](/tr/docs/tooling/cog-packages)** — dağıtım hikâyesi.
- **[Derleme sistemi](/tr/docs/tooling/build-system)** — bildirimin
  derleyiciyi nasıl yönlendirdiği.
- **[CLI komutları](/tr/docs/reference/cli-commands)** — bu ayarları
  tüketen `verum` alt komutları.

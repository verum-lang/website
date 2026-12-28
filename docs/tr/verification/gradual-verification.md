---
sidebar_position: 1
title: Kademeli Doğrulama
description: "Verum dokümantasyonu: Kademeli Doğrulama."
locale: "tr"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/tr/docs/verification/gradual-verification"
---

# Kademeli Doğrulama {#gradual-verification}

> Tek bir program tüm doğrulama yelpazesini kapsar — prototipler için
> çalışma zamanı denetimleri, sıradan kod için statik çözümleme, kritik
> değişmezler için biçimsel kanıtlar, çekirdek için sertifikalı çapraz
> doğrulanmış kanıtlar.

Verum'da doğrulama **anlamsaldır, arka uca özgü değildir**. Ne kadarının
kanıtlanmasını istediğinizi (yani *amacı*) siz seçersiniz; tekniği (yani
*uygulamayı*) derleyici seçer. Bu sayede yerleşik çözücü kullanıcı kodunu
değiştirmeden gelişebilir ve tek bir proje dosya dosya stratejileri
harmanlayabilir.

## Hızlı başlangıç {#quick-start}

Sıradan yardımcılar için `@verify(static)` ile bir işlevin SMT aracılığıyla
bir son koşulu (`ensures result >= 0`) kanıtlaması gereken yerlerde
`@verify(formal)` özniteliğini bir arada kullanın:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Başlangıç stratejisi seçimi {#choosing-a-starting-strategy}

Çoğu proje kod olgunlaştıkça merdivenin dört basamağını tırmanır:

| Aşama | Öznitelik | Elde edilen | Tipik kullanım |
|---|---|---|---|
| 1. Prototip | `@verify(runtime)` | Dinamik doğrulama denetimleri, sıfır SMT derleme ek yükü | Keşif betikleri ve deneme dalları |
| 2. Günlük kod | `@verify(static)` | Tür denetimi, CBGR çözümlemesi ve hızlı yapısal denetimler | Uygulama mantığı için varsayılan |
| 3. Çekirdek değişmezler | `@verify(formal)` | `requires`/`ensures` ve iyileştirmelerin yetki yönlendirmeli SMT kanıtı | Alan değişmezleri, ayrıştırıcılar, durum makineleri |
| 4. Kritik güvence | `@verify(thorough)` / `reliable` / `certified` | Portföy çözücü yarışı, çapraz çözücü uzlaşması ve çekirdekçe yeniden denetlenmiş sertifikalar | Kripto ilkelleri, ayırıcılar, güvenlik çekirdekleri |

## İki katmanlı mimari {#two-layer-architecture}

Verum'da doğrulama amacı **iki ayrı katmandan** geçer. Her ikisini de
anlamak, yalnızca derlenen ek açıklamalar yazmakla yükümlülüğü tam olarak
istediğiniz yere yönlendiren ek açıklamalar yazmak arasındaki farktır.

### Katman 1 — derleme zamanı gradyanı (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Bu, *boru hattı* kararlarını yönlendiren kaba üç yönlü
`Runtime | Static | Proof` anahtarıdır: SMT katmanının çağrılıp
çağrılmayacağı, çalışma zamanı doğrulama denetimlerinin üretilip
üretilmeyeceği, bir kanıt sertifikasının oluşturulup oluşturulmayacağı.
`verum_verification::level` içinde tanımlanmıştır.

### Katman 2 — işlemsel strateji (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Bu, *çözücü ve doğrulama* kararlarını yönlendiren yükümlülük başına
on üç stratejili
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
numaralandırmasıdır: hangi arka ucun kullanılacağı, zaman aşımının ne kadar
agresif olacağı, bir portföy yarışının yapılıp yapılmayacağı, çapraz
doğrulama gerekip gerekmediği, işlemsel tutarlılığın zorlanıp
zorlanmayacağı veya hedefin sentez olarak ele alınıp alınmayacağı.
`verum_smt::verify_strategy` içinde tanımlanmıştır; stratejiye duyarlı
anahtarlayıcı yardımcıları
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`
içinde yer alır.

Yazdığınız her `@verify(strategy)` özniteliği *her iki* katmana da
yansıtılır — kaba gradyan boru hattını, ince strateji ise çözücüyü
denetler.

## On üç strateji {#the-thirteen-strategies}

`verify_strategy` dilbilgisi üretimi (bkz.
[Dilbilgisi başvurusu — İşlevler](../reference/grammar-ebnf.md#2-5-functions)),
dokuz çekirdek stratejiyi, üç *tutarlılık (coherence)* stratejisini ve
bir *karmaşıklık-türlü* stratejiyi kapsayan on üç kanonik anahtar sözcüğü
kabul eder. Her biri **farklı** bir işlemsel davranışa sahiptir (`proof`
stratejisini `formal` içine veya `reliable` stratejisini `thorough` içine
çökerten takma ad birleştirmesi yoktur):

| Strateji            | ν-ordinali     | Gradyan  | Ne yapar | Ne zaman kullanılır |
|---------------------|:--------------:|----------|----------|---------------------|
| `runtime`           | 0              | Runtime  | yalnızca çalışma zamanı doğrulama denetimi; SMT yok | prototipleme, geliştirme derlemeleri |
| `static`            | 1              | Static   | statik tür düzeyinde doğrulama; hızlı yolda çözücü çağrısı yok | varsayılan hızlı yol |
| `fast`              | 2              | Proof    | 0.3× zaman aşımlı yetenek yönlendiricisi; bilinmeyenler derlemeyi engellemez | yinelemeli geliştirme |
| `complexity_typed`  | 3              | Proof    | sınırlı aritmetik doğrulaması (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); polinom zamanlı; CI bütçesi ≤ 30 sn | kripto protokolleri, gerçek zamanlı, gömülü sistemler |
| `formal`            | ω              | Proof    | tam SMT doğrulaması, arka ucu yetenek yönlendiricisi seçer | önerilen üretim varsayılanı |
| `proof`             | ω + 1          | Proof    | kullanıcı tarafından sağlanan taktik bloğu; çekirdek yeniden denetler. SMT'ye baskındır ve tümevarımı kabul eder. | teoremler, temel lemmalar |
| `thorough`          | ω · 2          | Proof    | 2× zaman aşımıyla portföy yarışı — ilk başarı kazanır; zorunlu `decreases` / `invariant` / `frame` | zor yükümlülükler |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + iki çözücü bağdaştırıcısı da UNSAT döndürmelidir; herhangi bir uyuşmazlık → UNKNOWN | kritik kod, güvenlik denetimleri |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + çapraz doğrulama ve çekirdek oluşum denetimleri (yerel sertifikalar `.vproof` / `verum-native/1` kullanır) | güvenlik açısından kritik kod, çapraz doğrulanmış denetimler |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-sertifikası + sembolik ε-savı; `\|P\|·\|φ\|` cinsinden polinom; CI ≤ 60 sn | zayıf tutarlılık; üretim geri dönüşü |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-sertifikası + çalışma zamanı ε-izleyicisi; iz sınırlı; CI ≤ 5 dk | hibrit tutarlılık; çalışma zamanı izleme |
| `coherent`          | ω · 2 + 5      | Proof    | 108.T-köprüsü üzerinden α/ε çift yönlü denetim; tek üstel; CI ≤ 30 dk | tam işlemsel tutarlılık gerektiren güvenlik açısından kritik kod |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | hedefi sentez problemi olarak ele alır; yetenek yönlendiricisi sentez yetenekli bir bağdaştırıcıya (SyGuS tabanlı) yönlendirir | program sentezi, boşluk doldurma, değişmez üretimi |

**Katı monotonluk.** ν-ordinalleri, merdiveni katı biçimde monoton
kılmak için sabitlenmiştir:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Tutarlılık üçlüsü.** `coherent_*` ailesi Teorem 18.T1'i (işlemsel
tutarlılık) gerçekleştirir: `φ` özelliğine sahip bir `P` programı için
katı `coherent` stratejisi ikili `T_108(φ)` adına HEM statik α-sertifikasını
HEM DE çalışma zamanı ε-izleyicisini doğrular ve iki taraftan biri
başarısız olursa ya da uyuşmazlık çıkarsa kararı reddeder. Polinom /
iz-sınırlı varyantlar pratik geri dönüşler sağlar. Standart kütüphane
taşıyıcı türleri ve anlambilimi için
[İşlemsel tutarlılık](./coherence.md) sayfasına bakın.

**`complexity_typed` stratejisi.** Hedefi sınırlı aritmetik katmanından
(`core.math.frameworks.bounded_arithmetic` uyarınca V_0 / V_1 / S^1_2 /
V_NP / V_PH / IΔ_0) geçirir. Doğrulama sistemin karmaşıklık sınıfına göre
*polinom zamanlıdır* ve zayıf-AFN-T sonucu (Teorem 137.T), zayıf katman
içinde hiçbir L_Abs gerçekleştirilemeyeceğini garanti eder — sınırlı
aritmetik doğrulaması tam aritmetik doğrulamasından kesin olarak daha
zayıftır, ancak yönetilebilir bir başarım bütçesine sahiptir.

Diakrisis ν-değişmezi sayılabilir ordinaller düzeyinde yaşar; Verum'un
`verum_smt::verify_strategy::NuOrdinal` numaralandırması, bir CI
denetiminin strateji başına ayrı sıralamaları doğrulayabilmesi için
on üç katmanı tam olarak kodlar. Teorem düzeyindeki koordinatlar için
kullanılan tam Cantor normal biçim kodlaması adına bkz.
[MSFS koordinat sayfası](msfs-coord.md#2-the-ordinal-type).

**Sentez dikliği (orthogonality).** `synthesize`, doğrusal merdivene
*modal olarak diktir*: bir Bool kararı yerine `(GoalShape, WitnessShape)`
çifti döndürür, dolayısıyla ν değeri sabit bir değer değil bir **üst
sınırdır**. Başarılı bir sentez, tanık-stratejinin ν değerine çöker
(MSFS Teorem 4.4 uyarınca).

Herhangi bir `--mode` geçirilmediğinde `verum verify` tarafından seçilen strateji `proof` kipidir; argümansız `@verify` ise varsayılan olarak `formal` (tam SMT çözümlemesi) kipini kullanır.

### Dağıtımın bulunduğu yer {#where-the-dispatch-lives}

Derleyici bir işlev üzerinde `@verify(thorough)` gördüğünde izlenen zincir
şudur:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (yapılandırılmış `ast_assertions` sağlandığında
   `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   tarafından çağrılır; üretim derleyicisi doğrulama aşamaları henüz
   doğrudan `SmtBackendSwitcher` oluşturmaz)
   geçici olarak `BackendChoice::Portfolio` arka ucuna geçer, yetkin her
   arka ucu paralel çalıştırır, ilk başarıyı kabul eder ve çağıranın arka
   ucunu geri yükler.

`certified` ayrıca portföy yürütmesini, iki dik doğrulama tekniğini
çalıştıran ve uyuşmazlık halinde sert bir hata yükselten
`verum_smt::portfolio_executor::solve_cross_validate` ile eşler — çözücü
veya kodlama uyuşmazlıklarını kabul edilen bir teoreme dahil etmek yerine
yakalar.

### Proje düzeyinde eşleme {#project-level-mapping}

Eşleşen proje düzeyindeki yapılandırma ve modül bazlı geçersiz kılmalar
için aşağıdaki `[verify]` / `[verify.modules."..."]` şemasına bakın.

## Strateji talep etme {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Karşılık gelen CLI çağrıları (`compare`, `cubical` ve `dependent` CLI
sürücü kipleri dahil):

```bash
verum verify --mode runtime      # yalnızca çalışma zamanı doğrulamaları
verum verify --mode proof        # tam SMT (varsayılan)
verum verify --mode thorough     # portföy yarışı + zorunlu sonlanma/değişmezler
verum verify --mode certified    # çapraz doğrulanmış + çekirdek tarafından yeniden denetlenmiş sertifikalar
verum verify --mode compare      # çalışma zamanı + kanıt yan yana
verum verify --mode cubical      # kübik taktik odaklı kanıt
verum verify --mode dependent    # bağımlı tür odaklı kanıt
```

Proje düzeyinde, `verum.toml` içindeki `[verify]` bölümünde varsayılanları ayarlayın
(not: modül bazlı `[verify.modules."..."]` geçersiz kılmaları bildirim şeması tarafından ileriye dönük anahtarlar olarak ayrıştırılır ve henüz doğrulama dağıtımına bağlanmamıştır):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # .verum/state/smt-stats.json dosyasına yaz
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Stratejiye özgü zaman aşımı çarpanları uygulanır: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Her stratejinin gerçekte ne yaptığı {#what-each-strategy-actually-does}

### `runtime` {#runtime}

İyileştirmeler `assert` çağrılarına dönüşür. `ensures` yan tümceleri
dönüş sonrası denetimlere dönüşür. Bir başarısızlık geçerli görevi
panikletir. Hızlı yineleme için kullanışlıdır.

### `static` {#static}

- **Veri akışı**: denetim akışına göre türleri daraltır. `if x > 0 { ... }`
  ifadesi dal içinde `x`'i güçlendirir.
- **CBGR (yetki tabanlı nesil referansları)**: nesil denetimi elemesi,
  kaçış analizi (escape analysis), referans katmanı yükseltmesi
  (**[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals#compile-time-analysis-suite)**
  bölümünde belgelenmiştir).
- **İyileştirme türlendirmesi**: yüklemler alt-türleme kuralları
  aracılığıyla denetlenir; hızlı yolda çözücü çağrısı yoktur.

### `formal` {#formal}

Bir iyileştirme veya sözleşme sözdizimsel olarak kapatılamadığında,
derleyici bunu SMT-LIB biçimine çevirir ve **yetenek yönlendiricisi**
aracılığıyla dağıtır (bkz. **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)**).
Yönlendirici, yükümlülüğün kuram karışımına göre bir bağdaştırıcı seçer.

Sonuçlar SMT-LIB parmak izine göre anahtarlanarak önbelleğe alınır — işlev
veya bağımlılıkları değişene kadar bir kanıt geçerli kalır. Derleme
süresi *yeni* yükümlülüklerin sayısıyla doğrusal olarak ölçeklenir.

### `proof` {#proof}

Salt otomatik SMT kapatmasının ötesinde tümevarımı ve yapılandırılmış
adımları destekleyen, kanıt çekirdeği tarafından denetlenen açık bir
kullanıcı `proof { … }` / `proof by …` taktik bloğu kullanır.

### `fast` {#fast}

`formal` gibidir ancak çözücü zaman aşımı taban sürenin %30'una
düşürülür ve önemsiz olmayan stratejiler (portföy, kanıt çıkarımı)
atlanır. Birkaç yüz milisaniyeden fazla süren hedefler derlemeyi
engellemek yerine "unknown" olarak döndürülür.

### `thorough` {#thorough}

Mevcut stratejileri paralel olarak yarıştırır — doğrudan SMT, niceleyici
ipuçlarıyla SMT, kanıt arama, eşdeğerlik kapanışı — ve zorunlu
`decreases`, `invariant` ve `frame` belirtimlerini dayatırken ilk
başarıyı kabul eder. Zaman aşımı taban sürenin 2 katıdır.

### `reliable` {#reliable}

`thorough` çalıştırır ve bağımsız çözücü bağdaştırıcılarının `unsat`
üzerinde uzlaşmasını gerektirir. Arka uçlar arasındaki herhangi bir
uyuşmazlık, bir tarafı sessizce kabul etmek yerine `unknown` olur.

### `certified` {#certified}

Dik bir doğrulama tekniği (`solve_cross_validate`) üzerinden çapraz
doğrulama ve çekirdek oluşum denetimleriyle `reliable` çalıştırır. İki
boru hattı arasındaki uyuşmazlık sert bir derleme hatasıdır. Kapalı
yerel kanıt terimleri `verum check-proof` (`.vproof`) ve taşınabilir
`verum-native/1` denetleyicisi aracılığıyla denetlenir. `verum export`
komutunun `typed-ir` ve `owl2-fs` hedeflerini desteklediğini ve çıktı
yazmadan önce dış kanıt yardımcısı biçimlerini (Lean, Coq, Agda,
Dedukti, Metamath) `106` çıkış koduyla reddettiğini unutmayın — bkz.
[Kanıt dışa aktarımı](./proof-export.md).

### `synthesize` {#synthesize}

Hedefi bir *sentez problemi* olarak ele alır: bir belirtim verildiğinde,
bunu sağlayan bir terim (işlev gövdesi, tanık, taktik) üretir. Kanıt
yükümlülüklerini doldurmak veya bir sözleşmeye göre kod taslağı
oluşturmak için kullanışlıdır.

## Kanıt yükümlülükleri {#proof-obligations}

Derleyici bir yükümlülüğü sözdizimsel olarak kapatamadığında şuna
benzeyen bir yükümlülük üretir:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

Yükümlülük, yetenek yönlendiricisi üzerinden dağıtılır ve seçilen
stratejiye göre tek bir bağdaştırıcıya, portföy yürütücüsüne veya
taktik değerlendiricisine beslenir.

## Telemetri ve istatistikler {#telemetry-and-stats}

Telemetri, `[verify] enable_telemetry` aracılığıyla kapsam dışı
bırakılabilir (opt-out). Herhangi bir doğrulamaya dokunan bir
derlemeden sonra:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # makine tarafından okunabilir
$ verum smt-stats --reset       # yazdırdıktan sonra temizle
```

`[verify] persist_stats = true` (varsayılan) olduğunda istatistikler
`.verum/state/smt-stats.json` dosyasında kalıcı olarak saklanır.

## Çerçeve aksiyomları — güven sınırlarını görünür kılma {#framework-axioms-making-trusted-boundaries-visible}

Her teorem ilk ilkelerden yeniden kanıtlanamaz — ve kanıtlanmamalıdır
da. Bazı sonuçlar matematiğin geri kalanından gelir: Lurie'nin Yüksek
Topos Kuramı, Schreiber'ın Diferansiyel Kohezyonu, Connes'un yeniden
yapılandırma teoremi, Petz'in monoton kuantum metrikleri sınıflandırması,
Arnold–Mather felaket normal biçimleri, Baez–Dolan üçlü kategori
tutarlılığı ve benzerleri. Verum, sınırı kesinlikle açık tutarken bu
sonuçları aksiyom olarak *varsaymanıza* olanak tanır.

### Çerçeve aksiyomu bildirme {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` türlendirilmiş bir
özniteliktir. Tanımlayıcı kısa, makine tarafından okunabilir bir çerçeve
adıdır (kural gereği `core/math/frameworks/<name>.vr` altındaki bir
dosyayla eşleşir); atıf ise varsayılan belirli sonuca işaret eden
serbest biçimli, insan tarafından okunabilir bir referanstır.

### Güven sınırını listeleme {#enumerating-the-trusted-boundary}

Bir kanıt derlemini kabul etmeden önce her dış denetçi, dayandığı
güvenilir sonuçların tam kümesini görmek ister. Verum bu kümeyi talep
üzerine üretir:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Hatalı biçimlendirilmiş `@framework(...)` öznitelikleri (yanlış argüman
biçimi) komutun sıfır olmayan bir çıkış koduyla sonlanmasına neden olur;
böylece CI "gizli aksiyom yok" kuralıyla kapı koyabilir.

### Katmanlı teorem etiketleri {#stratified-theorem-tags}

Kesin, çerçeve-koşullu ve katmanlı teoremleri ayırt eden derlemler için
(Üniter Holonomik Monizm biçimselleştirmesi bunun kanonik örneğidir)
kural, her aksiyomun nedenini `@framework` satırında işaretlemek ve
`verum audit --framework-axioms` çıktısını kanonik denetim izi olarak
kullanmaktır — her teoremin güvenilir tabanı basit bir dosya `grep`
işlemi uzaklığındadır.

## Güvenilir çekirdek — `verum_kernel` {#the-trusted-kernel-verumkernel}

Yukarıdaki tüm kanıt düzeneği (`verum_types` içinde ayrıntılandırma,
`verum_verification` içinde taktikler, `verum_smt` içinde SMT dağıtımı,
kübik NbE, çerçeve aksiyomu kayıt defteri), **açık türlendirilmiş bir
hesapta** kanıt terimleri üretir. Tek bir denetçi / tek bir oturumluk
denetim bütçesine tabi tutulan ayrı bir sandık (crate) — `verum_kernel`
— **tek güvenilir denetleyicidir**. Çekirdek bir terimi kabul ederse
teorem kanıtlanmış sayılır; reddederse hiçbir aşağı akış geçişi onu
kurtaramaz.

Çekirdek üç giriş noktası sunar:

| Giriş noktası       | Rol |
|---------------------|------|
| `infer`             | Bir `CoreTerm` ve bir aksiyom kayıt defteri verildiğinde terimin çıkarılan türünü veya türlendirilmiş bir `KernelError` döndürür. |
| `verify_full`       | Bir `CoreTerm` ve *beklenen* bir tür verildiğinde `infer` sonucunun beklenen türle uyuştuğunu doğrular. |
| `replay_smt_cert`   | Bir `SmtCertificate` zarfını (şema sürümü, bilinen arka uç, boş olmayan iz, kural etiketi, yükümlülük özeti) doğrular ve opak çözücü izleri çekirdekte bağımsız olarak yeniden oluşturulmadığı veya güvenilmediği için `Err(KernelError.UnsupportedSmtCertificate)` döndürür. (`replay_smt_cert_with_obligation` ek olarak `replay_smt_cert` çağrısından önce beklenen yükümlülük özetini doğrular.) |

Her biri türlendirme bağlamını ve aksiyom kayıt defterini salt okunur
girdiler olarak alır.

Bu sınırdan doğrudan iki sınır özelliği çıkar:

1. **SMT sertifikalarına çekirdek tarafından güvenilmez.**
   `replay_smt_cert`, zarf denetimlerinden sonra opak çözücü izlerini
   koşulsuz olarak `Err(KernelError.UnsupportedSmtCertificate)` ile
   reddettiğinden, bir SMT sonucu sessizce çekirdek tarafından denetlenen
   bir kanıt terimine dönüştürülemez. Yalnızca SMT tarafından kapatılan
   yükümlülükler (`fast`, `formal`, `thorough`, `reliable` ve SMT
   destekli `certified` denetimleri), SMT çözücüsüne ve çeviri boru
   hattına olan güveni korur; bağımsız çekirdek kabulü `infer` ve
   `verify_full` ile denetlenen kapalı bir yerel kanıt terimi
   (`.vproof` / `verum-native/1`) gerektirir.

2. **Taktikler, TCB dışındadır.** Bir `CoreTerm` kuran her taktik, o
   terimi tür denetimi için çekirdeğe sunar. Hatalı bir taktik terimi
   oluşturmayı reddedebilir veya yanlış türlendirilmiş bir terim
   oluşturabilir, ancak `verum_kernel` bileşenini yanlış türlendirilmiş
   bir türetimi kabul etmeye asla ikna edemez.

Yerel kanıt terimi doğrulaması için açık güvenilir hesaplama tabanı (TCB)
bu nedenle şunlardır:

- konak derleyici ve bağlantılı bağımlılıkları (kaçınılmaz),
- `verum_kernel::{check, infer, verify_full}` döngüsü ve alt yordamları
  (`substitute`, `structural_eq`, evren kuralları) ve
- `AxiomRegistry::register` aracılığıyla kaydedilen aksiyomlar (her biri
  kendi `FrameworkId` atfını taşır).

Yerel bir `CoreTerm` yerine SMT tarafından kapatılan yükümlülükler için
SMT çözücü arka ucu ve `verum_smt::translate` çeviri geçişi bu
yükümlülüklerin güven sınırının bir parçasıdır. Tam güven-sınırı
muhasebesi için [Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)
sayfasına bakın.

## Merdiveni tırmanma {#moving-up-the-ladder}

Tek seferde geçiş zorunluluğu yoktur — işlevler bağımsız olarak
yükseltilir:

1. `@verify(runtime)` ile yazın.
2. Değişmezleri ek açıklamalarla belirtin; derleyici `@verify(static)`
   düzeyinde neyi kanıtladığını raporlar.
3. Önemsediğiniz değişmezler için `ensures` / iyileştirme türlerini
   doldurun ve `@verify(formal)` ekleyin.
4. Kanıtlanması zor değişmezler için `@verify(thorough)` veya
   `@verify(reliable)` düzeyine yükseltin.
5. Kritik %0,01'lik kısım için çapraz doğrulanmış denetim adına
   `@verify(certified)` kullanın, kapalı yerel kanıt terimlerini
   `verum check-proof` ile yeniden denetleyin ve varsayımları
   `verum audit` ile denetleyin.

## `core.verify` stdlib yüzeyi {#the-core-verify-stdlib-surface}

Kendi doğrulama duruşu hakkında akıl yürütmesi gereken kütüphane kodu,
`core.verify` altında sunulan iç politika türlerinin kullanıcıya dönük
yansımasını kullanır:

| Modül                       | Yüzey                                                                                     |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` stratejileri](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` politika dağıtımı |
| `core.verify.certificate`   | `CertificateSummary` (`verum_kernel::SmtCertificate` zarf alanlarının salt okunur görünümü) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert` protokolü, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` ve `verify_alpha_epsilon_correspondence` (bkz. [İşlemsel tutarlılık](./coherence.md)) |

`core.verify` altındaki metakuramsal doğrulama modülleri
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`), `core.verify.*` şemsiyesi
altında yeniden dışa aktarılmak yerine nitelikli yolla bağlanır.

Derleyicinin uyguladığı aynı "kanıtla veya geri dön" anlambilimini
isteyen çağıranlar `evaluate_attempt(level, attempt) -> outcome`
üzerinden geçer. Sonuç tablosu:

| Düzey   | `Proven`    | `Failed(r)`                | `Unattempted`                |
|---------|-------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| `Fast` ve tutarlılık kipleri dahil diğer tüm stratejiler | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

Kaynak API ve derleyici her strateji için bu politikayı kullanır.
`allows_runtime_fallback` yalnızca `Runtime` ve `Static` için doğrudur;
tek başına ordinal sıralaması geri dönüşü belirlemez. `Failed(r)` kendi
nedenini korurken `Unattempted` eksik-girişim tanısı üretir.
`evaluate_attempt` çağrısı sağlanan bir sonucu bir sonuca eşler;
çözücüyü çalıştırmaz veya bir kanıt kurmaz.

Gerçek sertifikaların oluşturulması çekirdek tarafında kalır;
`CertificateSummary` yalnızca inceleme amaçlı bir görünümdür, dolayısıyla
kullanıcı kodu iz baytları uyduramaz. Zarf bir `schema_version` alanı ve
tanısal bağlam için serbest biçimli bir `metadata` anahtar-değer
listesi taşır; `validate_schema`, sürümü çekirdeğin geçerli
`CERTIFICATE_SCHEMA_VERSION` değerini aşan tüm sertifikaları reddeder.

## Ayrıca bkz. {#see-also}

- **[İyileştirme yansıtması](/tr/docs/verification/refinement-reflection)**
  — yansıtılmış yüklemleri çözücüye açık hale getirme.
- **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)** — yetenek
  yönlendiricisinin mevcut SMT arka uçları arasında nasıl seçim yaptığı.
- **[Sözleşmeler](/tr/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Kanıtlar](/tr/docs/verification/proofs)** — taktik DSL'si.
- **[Kübik ve HoTT](/tr/docs/verification/cubical-hott)** — yüksek
  eşitsel akıl yürütme.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml#verify-formal-verification)**
  — tam `[verify]` şeması.
- **[Mimari → doğrulama boru hattı](/tr/docs/architecture/verification-pipeline)**
  — çözücü tarafı iç yapısı.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/verification-pipeline#trusted-kernel)**
  — adlandırılmış ve taşınabilir denetim yolları, güven sınırları ve
  mevcut kapsama sınırları.

---
sidebar_position: 1
title: Kademeli Doğrulama
description: "Verum dokümantasyonu: Kademeli Doğrulama."
locale: "tr"
canonicalId: "verification/gradual-verification"
canonicalSha256: "4ef3fbfe54a0e5f2"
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

Bu, *çözücü* kararlarını yönlendiren yükümlülük başına yedi yönlü
`Runtime | Static | Formal | Fast | Thorough | Certified | Synthesize`
stratejisidir: hangi arka ucun kullanılacağı, zaman aşımının ne kadar
agresif olacağı, bir portföy yarışının yapılıp yapılmayacağı, çapraz
doğrulama gerekip gerekmediği, hedefin sentez olarak ele alınıp
alınmayacağı. `verum_smt::verify_strategy` içinde tanımlanmıştır; dağıtım
`BackendSwitcher::solve_with_strategy` içinde yer alır.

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
| `complexity_typed`  | < ω (n)        | Proof    | sınırlı aritmetik doğrulaması (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); polinom zamanlı; CI bütçesi ≤ 30 sn | kripto protokolleri, gerçek zamanlı, gömülü sistemler |
| `formal`            | ω              | Proof    | tam SMT doğrulaması, arka ucu yetenek yönlendiricisi seçer | önerilen üretim varsayılanı |
| `proof`             | ω + 1          | Proof    | kullanıcı tarafından sağlanan taktik bloğu; çekirdek yeniden denetler. SMT'ye baskındır ve tümevarımı kabul eder. | teoremler, temel lemmalar |
| `thorough`          | ω · 2          | Proof    | 2× zaman aşımıyla portföy yarışı — ilk başarı kazanır; zorunlu `decreases` / `invariant` / `frame` | zor yükümlülükler |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + iki çözücü bağdaştırıcısı da UNSAT döndürmelidir; herhangi bir uyuşmazlık → UNKNOWN | kritik kod, güvenlik denetimleri |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + sertifika somutlaştırma, çekirdek yeniden denetimi, çok biçimli dışa aktarım | güvenlik açısından kritik kod, dış denetim, `.verum-cert` dışa aktarımı |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-sertifikası + sembolik ε-savı; `\|P\|·\|φ\|` cinsinden polinom; CI ≤ 60 sn | zayıf tutarlılık; üretim geri dönüşü |
| `coherent_runtime`  | ω · 2 + 4      | Hybrid   | α-sertifikası + çalışma zamanı ε-izleyicisi; iz sınırlı; CI ≤ 5 dk | hibrit tutarlılık; çalışma zamanı izleme |
| `coherent`          | ω · 2 + 5      | Proof    | 108.T-köprüsü üzerinden α/ε çift yönlü denetim; tek üstel; CI ≤ 30 dk | tam işlemsel tutarlılık gerektiren güvenlik açısından kritik kod |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | hedefi sentez problemi olarak ele alır; yetenek yönlendiricisi sentez yetenekli bir bağdaştırıcıya (SyGuS tabanlı) yönlendirir | program sentezi, boşluk doldurma, değişmez üretimi |

**Katı monotonluk.** ν-ordinalleri, merdiveni katı biçimde monoton
kılmak için sabitlenmiştir:

```text
ν-rank:   0 < 1 < 2 < n<ω < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Tutarlılık üçlüsü.** `coherent_*` ailesi Teorem 18.T1'i (işlemsel
tutarlılık) gerçekleştirir: `φ` özelliğine sahip bir `P` programı için
katı `coherent` stratejisi ikili `T_108(φ)` adına HEM statik α-sertifikasını
HEM DE çalışma zamanı ε-izleyicisini doğrular ve iki taraftan biri
başarısız olursa ya da uyuşmazlık çıkarsa kararı reddeder. Polinom /
iz-sınırlı varyantlar pratik geri dönüşler sağlar. Tam anlambilim için
bkz. VFE foundational-extensions.md §6.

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

`formal` önerilen varsayılandır ve herhangi bir `--mode` geçirilmediğinde
`verum verify` tarafından seçilen stratejidir; argümansız `@verify` de
aynı şekilde davranır.

### Dağıtımın bulunduğu yer {#where-the-dispatch-lives}

Derleyici bir işlev üzerinde `@verify(thorough)` gördüğünde izlenen zincir
şudur:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::BackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   geçici olarak `self.current = BackendChoice::Portfolio` ayarlar,
   yetkin her arka ucu paralel çalıştırır, ilk başarıyı kabul eder ve
   çağıranın arka ucunu geri yükler.

`certified` ayrıca iki dik doğrulama tekniğini çalıştıran ve uyuşmazlık
halinde sert bir derleme hatası yükselten `solve_cross_validate` yolundan
geçer — her iki boru hattındaki bir çözücü hatası veya kodlama uyuşmazlığı
sessizce kabul edilen bir teoreme dahil edilmek yerine bu kapıda
yakalanır.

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

Proje düzeyinde, `verum.toml` içindeki `[verify]` bölümünde bir
varsayılan ve modül bazlı geçersiz kılmalar ayarlayın:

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

### `formal` / `proof` {#formal-proof}

Bir iyileştirme veya sözleşme sözdizimsel olarak kapatılamadığında,
derleyici bunu SMT-LIB biçimine çevirir ve **yetenek yönlendiricisi**
aracılığıyla dağıtır (bkz. **[SMT yönlendirmesi](/tr/docs/verification/smt-routing)**).
Yönlendirici, yükümlülüğün kuram karışımına göre bir bağdaştırıcı seçer.

Sonuçlar SMT-LIB parmak izine göre anahtarlanarak önbelleğe alınır — işlev
veya bağımlılıkları değişene kadar bir kanıt geçerli kalır. Derleme
süresi *yeni* yükümlülüklerin sayısıyla doğrusal olarak ölçeklenir.

### `fast` {#fast}

`formal` gibidir ancak çözücü zaman aşımı taban sürenin %30'una
düşürülür ve önemsiz olmayan stratejiler (portföy, kanıt çıkarımı)
atlanır. Birkaç yüz milisaniyeden fazla süren hedefler derlemeyi
engellemek yerine "unknown" olarak döndürülür.

### `thorough` / `reliable` {#thorough-reliable}

Mevcut stratejileri paralel olarak yarıştırır — doğrudan SMT, niceleyici
ipuçlarıyla SMT, kanıt arama, eşdeğerlik kapanışı — ve ilk başarıyı
kabul eder. Zaman aşımı taban sürenin 2 katıdır.

### `certified` {#certified}

`thorough` çalıştırır *ve* sonucu dik bir doğrulama tekniğiyle çapraz
doğrular. İki boru hattı arasındaki uyuşmazlık sert bir derleme hatasıdır.
Ortaya çıkan kanıt, Coq, Lean, Dedukti veya Metamath'e dışa aktarılabilen
bir sertifika olarak VBC (Verum bayt kodu) arşivine gömülür. Dış denetime
tabi kodlar için bunu kullanın.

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
| `replay_smt_cert`   | Bir `SmtCertificate` üzerinden denetlenebilir bir kanıt terimi yeniden türetir; sertifika yeniden oynatılamazsa kapalı başarısızlık (fail-closed) verir. |

Her biri türlendirme bağlamını ve aksiyom kayıt defterini salt okunur
girdiler olarak alır.

Bu sınırdan iki sonuç doğar:

1. **SMT, TCB dışındadır.** Her çözücü bağdaştırıcısı bir
   `SmtCertificate` üretir; çekirdek `replay_smt_cert` aracılığıyla
   sertifikadan denetlenebilir bir kanıt terimi yeniden türetir. Sahte
   bir "kanıt" yayan bir çözücüdeki hata burada kanıt yeniden oynatma
   aşamasında başarısız olur — kabul edilen bir teoreme sızamaz.

2. **Taktikler, TCB dışındadır.** 22 yerleşik taktiğin her biri dahil
   olmak üzere her taktik bir `CoreTerm` üretir ve çekirdek bunu yeniden
   denetler. Hatalı bir taktik terimi oluşturmayı reddedebilir veya
   yanlış türlendirilmiş bir terim oluşturabilir, ancak çekirdeğe asla
   yalan söyleyemez.

Açık güvenilir hesaplama tabanı (TCB) bu nedenle tam olarak şunlardır:

- konak derleyici ve bağlantılı bağımlılıkları (kaçınılmaz),
- `verum_kernel::{check, infer, verify_full}` döngüsü ve alt yordamları
  (`substitute`, `structural_eq`, evren kuralları) ve
- `AxiomRegistry::register` aracılığıyla kaydedilen aksiyomlar (her biri
  kendi `FrameworkId` atfını taşır).

Diğer her alt sistem — ayrıntılandırıcı, 22 taktik, SMT arka uçları,
kübik NbE değerlendiricisi, dışa aktarıcılar — hatalar içerebilir, ancak
bu hatalar "yanlış bir teorem kabul edildi" olarak değil, "ayrıntılandırıcı
geçerli bir programı reddetti" veya "SMT sertifikası yeniden oynatma
başarısız oldu" şeklinde ortaya çıkar.

## Merdiveni tırmanma {#moving-up-the-ladder}

Tek seferde geçiş zorunluluğu yoktur — işlevler bağımsız olarak
yükseltilir:

1. `@verify(runtime)` ile yazın.
2. Değişmezleri ek açıklamalarla belirtin; derleyici `@verify(static)`
   düzeyinde neyi kanıtladığını raporlar.
3. Önemsediğiniz değişmezler için `ensures` / iyileştirme türlerini
   doldurun ve `@verify(formal)` ekleyin.
4. Kanıtlanması zor değişmezler için `@verify(thorough)` düzeyine
   yükseltin.
5. Kritik %0,01'lik kısım için `@verify(certified)` kullanın ve dışa
   aktarılan kanıtı gözden geçirin.

## `core.verify` stdlib yüzeyi {#the-core-verify-stdlib-surface}

Kendi doğrulama duruşu hakkında akıl yürütmesi gereken kütüphane kodu,
`core.verify` altında sunulan iç politika türlerinin kullanıcıya dönük
yansımasını kullanır:

| Modül                       | Yüzey                                                                                     |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` stratejileri](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` politika dağıtımı |
| `core.verify.certificate`   | `CertificateSummary` (`verum_kernel::SmtCertificate` zarf alanlarının salt okunur görünümü) + `validate_schema` + `get_metadata` |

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

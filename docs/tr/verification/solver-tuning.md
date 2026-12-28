---
sidebar_position: 31
title: Çözücü Ayarlaması
description: "Verum'un biçimsel doğrulama motorunu ayarlamak için eksiksiz başvuru kılavuzu — çözücüden bağımsız bütçeler, stratejiler, profiller, modül bazlı geçersiz kılmalar, alt sistem parametreleri ve iş akışı tarifleri."
locale: "tr"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/tr/docs/verification/solver-tuning"
---

# Çözücü Ayarlaması {#solver-tuning}

Bu sayfa, Verum'un çözücüden bağımsız doğrulama motoru için
**operatör kılavuzudur**: bütçeler, stratejiler, profiller, modül
bazlı geçersiz kılmalar ve niceleyici eleme, aradeğerleme
(interpolation), statik doğrulama, ayırma mantığı (separation logic),
çelişki çekirdekleri (unsat cores), paralel portföyler ve sonuç
önbellekleme için alt sistem ayarlama düğmeleri.

Yalnızca işlev başına bütçeyi artırmak istiyorsanız
`@verify(thorough)` kullanın ve okumayı burada bırakabilirsiniz. CI
içinde belleği sınırlamanız, niceleyici elemeyi veya aradeğerlemeyi
ayarlamanız ya da takılı kalan bir kanıtı hata ayıklamanız
gerekiyorsa, yer imlerine eklemeniz gereken sayfa budur.

Altta yatan çözücü uygulamaları derleyicinin iç detaylarıdır; genel
manifestler ve CLI bayrakları, üreticiye özgü arka uç tabloları yerine
strateji düzeyinde ve alt sistem düzeyinde denetimler sunar.

## Hızlı tarifler — belirtiden düğmeye {#symptom-to-knob}

| Belirti | Ayarlanacak ilk düğme | Nerede |
|---|---|---|
| Tek bir zor işlev zaman aşımına uğruyor | `@verify(thorough)` (2× zaman aşımı + portföy yarışı) | İşlev özniteliği |
| Üretilen çözücü sorgularını veya madde başı süreleri inceleme | `verum verify --dump-smt <DIR>` / `--profile-obligation` | CLI bayrağı |
| CI derlemesi doğrulamada çok uzun sürüyor | `--timeout <SECS>` veya `[verify] total_budget` | CLI / `verum.toml` |
| Niceleyici döngüleri / `forall` `Unknown` döndürüyor | Niceleyici eleme / MBQI / E-matching sınırlarını ayarlayın | `[verify.solver.qe]` |
| Çapraz denetim gerektiren denetim düzeyinde kanıt | `@verify(certified)` veya `verum verify --mode certified` | Öznitelik / CLI |
| Prototipleme sırasında hızlı yineleme | `@verify(runtime)` veya `verum verify --mode runtime` | Öznitelik / CLI |

---

## Hızlı başlangıç {#quick-start}

SMT çözücüsünün varsayılan çözücü bütçesi altında milisaniyeler içinde sonuçlandırması için kanıt hedeflerini karar verilebilir doğrusal tam sayı aritmetiği (`QF_LIA`) içinde tutun:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Bu sayfa nasıl okunur {#how-to-read-this-page}

Her alt bölüm, doğrulama yığınındaki **tek bir yapılandırma
yapısını** (struct) kapsar. Her biri için şunları görürsünüz:

- **Sahip** — yapının hangi alt sisteme ait olduğu.
- **Nerede ayarlanır** — manifest bölümü, CLI bayrağı veya `@verify`
  özniteliği.
- **Varsayılan** — `Default::default()` çağrısından elde edilen değer.
- **Etki** — değeri değiştirmenin gerçekte ne yaptığı.
- **Bağlama kapsamı** — alanın hangi çözücü-bağdaştırıcı parametre
  kapsamına (global, Config veya Solver) ulaştığı; bunun neden önemli
  olduğunu görmek için [kapsam disiplini](#parameter-scope-discipline)
  bölümüne bakın.

Listelenen her alan, karşılık gelen çözücü çağrısını denetler.

:::info{title="Manifest yapılandırması"}
`[verify.solver]` ve alt tabloları `deny_unknown_fields` ile seri
durumdan çıkarılır: yanlış yazılmış bir anahtar veya tablo ayrıştırmayı
başarısız kılar ve hatalı öğeyi adlandırır. Kısmi bir tablo sorunsuz
çalışır — her alan varsayılan değerine sahiptir, dolayısıyla tek bir
anahtarı ayarlamak kardeş alanlara ve diğer tablolara dokunmaz.

Alt tablo adları doğrulama alt sistemini izler: `[verify.solver.qe]`,
`[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]` ve `[verify.solver.cache]`.

Üst düzey doğrulama bütçeleri (`solver_timeout_ms`, `default_strategy`,
`total_budget`, `slow_threshold`), adlandırılmış `[verify.profiles.<name>]`
profilleri ve `[verify.modules."<path>"]` geçersiz kılmaları doğrudan
`[verify]` altında yer alır. Bu sayfadaki iki iç yapı — `RefinementConfig`
ve `SubsumptionConfig` — özel manifest tabloları açmak yerine bütçelerini
`[verify]` üzerinden devralır.
:::

---

## Üç ayarlama katmanı {#three-layers-of-tuning}

Çözücüyü ayarladığınızda, değer iç içe geçmiş üç katmandan
geçer:

```
verum.toml [verify.*]            ← kalıcı proje ilkesi
   ↓
CLI bayrağı (--solver, --timeout) ← çağrı bazlı geçersiz kılma
   ↓
@verify(strategy) özniteliği     ← işlev bazlı geçersiz kılma
```

**En özgül** katman kazanır. Planlanan öncelik sırası
(en yüksek → en düşük; `[verify.modules."<path>"]` ve `fail_on_divergence`
anahtarlarının şu anda ileriye dönük manifest anahtarları olarak
ayrıştırıldığına ve henüz doğrulama dağıtımına bağlanmadığına dikkat edin):

1. CLI bayrağı (`verum verify --timeout 60`, tam sayı saniye cinsinden)
2. Etkin manifest profili (`--verify-profile <name>` verildiğinde
   `[verify.profiles.<name>]`)
3. Modül bazlı manifest geçersiz kılması (`[verify.modules."<path>"]`)
4. Üst düzey `[verify]` / `[verify.solver]`
5. İşlev üzerindeki `@verify(strategy)` özniteliği
6. Yerleşik varsayılan

Katman 4 (manifest) içinde, aşağıdaki yapılar yetkili
şemayı oluşturur.

---

## Doğrulama bütçeleri, profiller ve modül geçersiz kılmaları {#verification-budgets-profiles-and-module-overrides}

Çoğu proje yalnızca üst düzey `[verify]` ayarlarına, `verum verify
--verify-profile <name>` ile seçilen adlandırılmış profillere ve modül
bazlı geçersiz kılmalara ihtiyaç duyar:

```toml
[verify]
default_strategy      = "formal"     # @verify varsayılanı (`verum verify` CLI varsayılan olarak `--mode proof` kullanır)
solver_timeout_ms     = 10_000       # taban bütçe; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # ileriye dönük manifest anahtarı

[verify.modules."crypto.signing"]    # ileriye dönük modül bazlı geçersiz kılma anahtarı
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — iyileştirme türü alt türlemesi {#refinementconfig-refinement-type-subtyping}

**Sahip**: `verum_types::refinement::RefinementChecker`.

**Nerede ayarlanır**: Üst düzey `[verify]` (`solver_timeout_ms`) ve
modül bazlı geçersiz kılmalar (`[verify.modules."<path>"]`).

**Ne zaman kullanılır**: tür denetleyicisi bir iyileştirme alt
türlemesini (`T{φ1} <: T{φ2}`) her kanıtladığında — bu da işlev
argümanları, dönüş türleri ve `let` bağlamaları dahil iyileştirmelerin
göründüğü her yerdir.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `enable_smt` | `true` | `false` olduğunda yalnızca sözdizimsel kapsama (subsumption) geri düşer — hızlı ama muhafazakârdır (biçimsel çözümleme gerektiren geçerli programları reddeder). |
| `timeout_ms` | `100` | Sorgu başına doğrulama bütçesi. Belirtim, iyileştirme denetimleri için 10–500 ms aralığını zorunlu kılar; bu aralık dışındaki değerler tür denetimi sırasında uyarı tetikler. |
| `enable_cache` | `true` | Doğrulama koşullarını SHA-256 parmak izlerine göre önbelleğe alır. Devre dışı bırakmak toplam doğrulama süresini ~%30 artırır. |
| `max_cache_size` | `10 000` | LRU sınırı. Her girdi ~512 B'dir; dolayısıyla 10 bin girdi ≈ 5 MB eder. |

**Tarif — hızlı IDE geri bildirimi**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # daha büyük önbellek = daha fazla yeniden kullanım
```

**Tarif — katı CI**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # cömert; CI gecikmeye değil doğruluğa önem verir
```

---

## QEConfig — niceleyici eleme {#qeconfig-quantifier-elimination}

**Sahip**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Kullananlar**: değişmez (invariant) sentezi, en zayıf ön koşul
hesaplaması, iyileştirme projeksiyonu.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | QE çağrısı başına çözücü bütçesi. |
| `max_iterations` | `10` | Yinelemeli niceleyici eleme için ayrılmıştır (şu anda kullanılmıyor). |
| `use_qe_lite` | `true` | Önce çözücünün `qe-light` taktiğini dener — doğrusal aritmetik için hızlıdır. |
| `use_qe_sat` | `true` | QE öncesinde Boole ağırlıklı formülleri SAT ile ön işler. |
| `use_model_projection` | `true` | Doğrusal olmayan durumlar için model tabanlı projeksiyon. |
| `use_skolemization` | `true` | QE-lite + projeksiyon başarısız olduğunda Skolem işlevleri geri dönüşü. |
| `simplify_level` | `2` | Aşağıdaki zincir tablosuna bakın. |

`simplify_level`, artan çözücü taktik zincirlerine eşlenir:

| Düzey | Zincir |
|-------|-------|
| `0` | `skip` (özdeşlik — yeniden yazma yok) |
| `1` | `simplify` |
| `2` (varsayılan) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Daha yüksek düzeyler daha küçük / daha okunabilir değişmezler üretir
ancak daha fazla zaman harcar. `0`, QE sonucunu kendi sadeleştiricisine
sahip bir alt akış yeniden yazıcısına doğrudan beslemek istediğinizde
yararlıdır.

---

## InterpolationConfig — Craig aradeğerlemesi {#interpolationconfig-craig-interpolation}

**Sahip**: `verum_smt::interpolation::InterpolationEngine`.

**Kullananlar**: bileşimsel doğrulama (zor bir hedefi A ⇒ I, I ∧ B ⇒ ⊥
şeklinde bölme), tümevarımsal değişmez sentezi (aradeğeri aday değişmez
olarak kullanma).

| Alan | Varsayılan | Etki |
|-------|---------|--------|
| `algorithm` | `MBI` | Seçenekler: `McMillan` (kanıt tabanlı, en güçlü), `Pudlak` (ikili, en zayıf), `Dual` (birleştirir), `Symmetric` (McMillan/Pudlak yanlılığından kaçınır), `MBI` (model tabanlı, çözücüye özgü), `PingPong` / `Pogo` (özelleşmiş). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Döndürmeden önce sonuç üzerinde `simplify` çalıştırır. |
| `timeout_ms` | `Some(5 000)` | Aradeğerleme başına çözücü bütçesi; `None` = sınırsız (yalnızca çevrimdışı çalıştırmalar için). |
| `proof_based` | `false` | Kanıt tabanlı geri dönüş için ayrılmıştır. |
| `model_based` | `true` | MBI geri dönüş ipucu için ayrılmıştır. |
| `quantifier_elimination` | `true` | `false` olduğunda, MBI'nin `project_onto_shared` işlevi QE'yi atlar ve özgün formülü döndürür. McMillan doğruluğu (`A ⇒ I`) korunur; `I ∧ B ⇒ ⊥` yarısı zayıflar. |
| `max_projection_vars` | `100` | Eleme kümesi daha büyük olduğunda MBI projeksiyonunu reddeder — bazı kuramlarda üstel karmaşıklıktadır. |

**Tarif — büyük yığınlar (heaps)**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~%30 kodlayıcı küçülmesi
max_projection_vars  = 50         # patlamada daha erken vazgeç
```

---

## StaticVerificationConfig — sınırlar / güvenlik {#staticverificationconfig-bounds-safety}

**Sahip**: `verum_smt::static_verification::StaticVerifier`.

**Kullananlar**: çalışma zamanı denetimlerinin derleme zamanında
elenmesi (`CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination` üzerinden dahili olarak denetlenir).

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | Tüm doğrulayıcı geçişi için küresel duvar saati süresi. |
| `constraint_timeout_ms` | `100` | Kısıt başına çözücü bütçesi — zarif bozulmayı (graceful degradation) tetikler (kısıt, elenmek yerine çalışma zamanı CFG'sinde kalır). |
| `enable_proofs` | `true` | Çözücüden kanıt üretimi ister. |
| `enable_unsat_cores` | `true` | Tanılar için minimal çelişki çekirdekleri çıkarır. |
| `minimize_cores` | `true` | *Minimal* bir çekirdek bulmak için yineler (daha maliyetlidir). |
| `enable_caching` | `true` | Çalıştırmalar arası kanıt önbelleği aramaları. |
| `max_cache_size` | `10 000` | Kanıt önbelleği için LRU sınırı. |
| `enable_parallel` | `false` | Ayrılmıştır — mevcut çözücü-bağdaştırıcı bağlamları Send/Sync değildir. |
| `num_workers` | `cpus().max(4)` | Ayrılmıştır. Taban değeri 4'tür; dolayısıyla 2 çekirdekli bir makine bile 4 kaydeder. |
| `auto_tactics` | `true` | Çözücüleri oluştururken çözücünün taktik otomatik seçimini kullanır. |
| `memory_limit_mb` | `Some(4096)` | Süreç geneli bellek tavanı — bunun neden çözücü başına değil küresel olduğunu görmek için [parametre-kapsam disiplini](#parameter-scope-discipline) bölümüne bakın. |

---

## Sabit nokta motoru — Horn tümceleri ve özyinelemeli bağıntılar {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust tümleştirme API'si `verum_smt::fixedpoint::FixedPointEngine`,
derleyicinin iç sabit nokta çözücüsü üzerinde kısıtlı Horn tümcelerini
(CHC) ve özyinelemeli bağıntıları çözer. Bir bağıntıyı kaydetmek,
bildirimini motora aktarır ve paylaşımlı bir tutamaç (handle) döndürür.
Bildirim, bit vektörü genişlikleri ve adlandırılmış türler (sorts) dahil
tam argüman türlerini korur. Olgular değişmez değerleri (literal) korur;
Horn tümceleri bildirilen değişkenlerini evrensel olarak bağlar ve
kısıtlarını korur. `RecursivePredicate.vars`, `DatalogRule.vars` ve
`CHC.vars` bu bağlayıcıları açıkça bildirir; bildirilmemiş sembolik
sabitler reddedilir. Her özyinelemeli öncül ve koruma (guard) gerektirmeye
katılır. Özyinelemeli tanımlar, kuralları kurulmadan önce eksiksiz
olarak doğrulanır. Tek başına bir bağıntıyı kaydetmek hiç olgu eklemez.
Bu nedenle tohumlanmamış bir özyinelemeli döngü, en küçük sabit noktada
hiçbir şey türetmez.

Bir türetilebilirlik sorgusu için `Sat`, sorgulanan atomun kayıtlı
kurallardan çıktığı; `Unsat` ise çıkmadığı anlamına gelir. `Unknown`
sonuçsuzdur; bir kanıt yükümlülüğünü düşürmemelidir. Motor ve kaynak
sınırlarını `set_params` işlevine geçirilen çözücüden bağımsız motor
parametreleriyle ayarlayın. Bir çözücü yanıtı, çekirdek tarafından
denetlenmiş bir kanıt sertifikası değildir.

`validate_solution`, önerilen eksiksiz bir yorumlamayı her özgün
kurala, arka plan savına ve sağlanan küresel özelliğe karşı denetler.
Her bağıntı, kayıtlı argüman sırasıyla açık ve birbirinden farklı
sembolik parametrelere sahiptir. Gövdesi, bu parametreler üzerinde
niceleyicisiz bir kuram formülü olmalıdır; özyinelemeli yüklem
referansları, bağlanmamış semboller ve gizli işlev tanımları reddedilir.
Eksik veya bilinmeyen yorumlamalar ve uyumsuz argüman türleri hatadır.
Yanlış bir arka plan savı, her kanıtı boş (vacuous) kıldığı varsayılmak
yerine bir yükümlülük olarak denetlenir.

Doğrulama taze bir çözücü kullanır ve yalnızca her olumsuzlanmış
yükümlülük sağlanamaz (unsatisfiable) olduğunda kabul eder.
`validate_solution_with_config`, bu denetim için bir `ContextConfig`
kabul eder; bilinmeyen bir sonuç nedenini hata olarak korur. Kabul,
en küçük sabit noktayı veya kaynak program doğruluğunu değil,
tümevarımsal bir üst yaklaşıklığı tesis eder. Ham sorgu yanıtları
ayrı olarak sunulur ve boş çözümlere dönüştürülmez. `x >= 0` gibi
bir yüklem gövdesi, o bağıntının durumlarına ait bir özelliktir;
koşulsuz bir küresel değişmez değildir.

`RecursiveProgramVerifier.verify_recursive_program` açık bir
`RecursiveProgram`'ı denetler: bağıntı bildirimleri, Horn kuralları ve
evrensel olarak nicelenmiş `VerificationCondition` değerleri. Her koşul
girdilerini, çıktılarını ve ara değişkenlerini bağlar; erişilebilir
bağıntı hipotezlerini ve yol kısıtlarını belirtir; ve gerekli savı
ifade eder. Karşılıklı özyinelemeye izin vermek için tüm bağıntılar
kurallardan önce kaydedilir. Eksik tanımlar veya güvenlik koşulları,
bilinmeyen bağıntılar, bağlanmamış değişkenler ve uyumsuz türler hatadır;
kasıtlı olarak boş bir bağıntı, açık bir yanlış-koruma (false-guard)
kuralı gerektirir.

Doğrulayıcı, her savın olumsuzlamasını taze bir ihlal bağıntısına
indirger. Yalnızca her ihlal erişilemez olduğunda `Verified`, ya da
başarısız koşulun dizini ve ham arka uç yanıtıyla `Refuted` döndürür.
Kaynak tükenmesi dahil bilinmeyen bir sonuç hatadır. Her çağrı taze
bir motor kullanır; böylece önceki modeller ve başarısız kayıtlar
sonraki denetimleri etkileyemez. `verify_recursive_program_with_params`
sabit nokta motoru ve kaynak parametrelerini kabul eder; varsayılan
çağrı SPACER CHC algoritmasını ve standart doğrulama zaman aşımını
kullanır.

Bu, sağlanan modelin kısmi doğruluğudur. Çağırıcı, kurallarının gerçek
programı kapsadığını ve koşullarının amaçlanan sözleşmeyi ifade ettiğini
tesis etmelidir. Sonlanma, açık öz-çağrı modeli ve sıralama işlevi
(ranking function) üzerinde ayrı bir denetimdir; her iki sonuç da kaynak
karşılığını tesis etmez veya çekirdek tarafından denetlenmiş bir
sertifika sağlamaz.

Bu bir Verum kaynak ek açıklaması değil, bir Rust çözücü tümleştirme
API'sidir.

---

## SubsumptionConfig — iyileştirme alt türlemesi iç detayları {#subsumptionconfig-refinement-subtyping-internals}

**Sahip**: `verum_smt::subsumption::SubsumptionChecker`.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `cache_size` | `10 000` | Sonuç önbelleği için LRU sınırı. |
| Sorgu başına zaman aşımı | `100` ms | `SubsumptionConfig` üzerindeki sorgu başına doğrulama bütçesi. `RefinementConfig.timeout_ms` veya `[verify].solver_timeout_ms` değiştiğinde yeni bütçenin hemen yürürlüğe girmesi için **dinamik olarak güncellenir**. |

Bu bir iç yapıdır; normalde doğrudan yapılandırmazsınız —
`[verify].solver_timeout_ms` ve `RefinementConfig.timeout_ms` buraya
yayılır.

---

## Korunan geçişler üzerinde sıralama işlevleri {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify`, açık sembolik
parametreler, bir tanım kümesi yüklemi, korunan ardıl argümanları ve
bir `ContextConfig` kabul eder. Tanım kümesinin hem negatif olmayan
bir tam sayı sıralamasını hem de adayın ek kısıtını gerektirdiğini
kanıtlar. Her geçiş için tanım kümesi ve yol koruması, eşzamanlı
ardıl argümanlarının tanım kümesinde kalmasını ve sıralamayı kesin
biçimde azaltmasını gerektirmelidir. Ek kısıt kanıtlanır; karşı
örnekleri gizlemek için asla varsayılmaz.

Yalnızca her olumsuzlanmış yükümlülüğün `Unsat` olması başarı sayılır.
`false` aday sıralamayı çürütür; sonlanmamayı kanıtlamaz. Çözücü
`Unknown` yanıtı ve hatalı biçimlendirilmiş modeller hata döndürür.
Parametreler birbirinden farklı sembolik sabitler olmalıdır ve her
ardıl tam olarak karşılık gelen türe (sort) sahip olmalıdır. Kaynak
ayarları her yükümlülüğe uygulanır.

`RecursiveProgramVerifier::verify_termination`, işlevin açık
parametreleri ve korunan öz-çağrıları ile aynı denetleyiciyi
kullanır. Bunlar Rust model API'leridir; keyfi kaynak gövdelerini,
atlanmış özyinelemeli kenarları, karşılıklı özyinelemeyi, tam sayı
taşma semantiğini veya çekirdek yeniden oynatmayı sertifikalandırmazlar.
Kaynak bağdaştırıcıları ilgili her geçişi sağlamalı ve aradaki
yürütmeyi hesaba katmalıdır.


### Yapılandırılmış döngü gövdelerini denetleme {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` açık bir giriş yüklemini,
değişmezi, gövdeyi, çıkış koşulunu ve son koşulu denetler. Başlatma,
giriş yükleminden ve bildirilen skaler türlerden çıkmalıdır. Koruma,
gerçek ardıl durumdaki değişmezi denetler ve çıkış yeterliliği son
koşulu denetler. `verify_termination_in_domain`, negatif olmama,
tanım kümesi kapalılığı ve kesin azalmayı kanıtlamak için aynı gövde
indirgemesini ve paylaşılan sıralama doğrulayıcısını kullanır.
Çağırıcı ayrıca sağlanan tanım kümesine girişi de tesis etmelidir.

Desteklenen gövde; `Int` ve `Bool` ifadelerinden, sıralı atamalardan,
düz kapsamlı yerel bağlamalardan, bloklardan ve koşullu dallardan
oluşur. Her atama bir önceki durumu okur. Dallar, yol birleşimlerini
sıralamadan her iki yolu da koruyarak türlenmiş koşullu ifadeler
üzerinden birleşir; blok kuyrukları ve gölgelenmiş bağlamalar sözlüksel
anlamlarını korur. Yürütülen toplama, çıkarma, çarpma ve olumsuzlama
her ara adımda işaretli 64 bit sınırları içinde kalmalıdır. Dal ve
Boole kısa devre koşulları bu güvenlik yükümlülüklerini korur.
Belirtim terimleri, sınırlı kaynak durumları üzerinde matematiksel tam
sayı aritmetiği kullanır.

Bilinmeyen adlar, uyumsuz türler ve desteklenmeyen etkiler hata
döndürür. Çağrılar, referans veya bileşik tür mutasyonları, iç içe
döngüler, erken denetim aktarımları, örüntü korumaları, bölme, kalan
ve bit düzeyinde işlemler ek semantik gerektirir ve reddedilir. Eski
`verify_loop_invariant` API'si türler dışında hiçbir giriş varsayımı
sağlamaz; `verify_termination` ise ne bir tanım kümesi kısıtı ne de
bir çıkış koşulu sağlar. İkisi de aday değişmezden veya sıralamadan
eksik varsayımlar çıkarmaz. Bu Rust API'leri desteklenen AST parçasını
doğrular; keyfi derleyici çıktısını sertifikalandırmaz veya çekirdek
sertifikaları üretmezler.


### Skaler çerçeve koşulları {#scalar-frame-conditions}

`verify_frame_condition_with_precondition`, `modifies` listesi dışındaki
her durum değişkeninin dönüşte özgün değerine sahip olduğunu kanıtlamak
için aynı denetlenmiş kaynak geçişini kullanır. İç içe bloklar,
dallar, kapsamlı yereller ve ara aritmetik güvenliği dahil tüm gövdeyi
denetler. `verify_frame_condition` kolaylık API'si girişte yalnızca
bildirilen türleri varsayar. `modifies` listesindeki bilinmeyen adlar
hatadır ve her değişkenin değişmesine izin vermek gövde doğrulamasını
atlatmaz. Yalnızca kanıtlanmış bir yükümlülük başarılı olur; karşı
örnekler ve sonuçsuz çözücü yanıtları hatadır.

Bu, desteklenen skaler parça için bir son-durum çerçevesidir. Geçici
bir yazma ve ardından eski haline getirme bunu sağlayabilir. Bu bir
yazma ayak izi, yığın takma adı (heap-aliasing) veya eşzamanlı müdahale
garantisi değildir; çağrıların ve bellek etkilerinin, bu API'ler
tarafından kabul edilebilmesi için kendi denetlenmiş semantiklerine
gereksinimi vardır.

---

## BisimulationConfig — koindüktif eşdeğerlik {#bisimulationconfig-coinductive-equivalence}

**Sahip**: `verum_smt::coinductive::BisimulationChecker`.

**Kapsam**: Rust ifade düzeyindeki gözlem denetleyicisi. Tek başına bir
kaynak tür şeması en büyük sabit noktayı veya üretkenliği
(productivity) tesis edemez.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `max_depth` | `100` | Özyinelemeli yıkıcı açılımı üzerinde katı sınır. Tükenmesi `Unknown` döndürür. |
| `timeout_ms` | `30 000` | Sorgu başına çözücü bütçesi. |
| `generate_counterexamples` | `true` | `false` olduğunda, biçimlendirme işinden tasarruf etmek için karşı örnek yuvasını `None` bırakır — yalnızca Boole yanıtına gereksinim duyduğunuzda kullanışlıdır. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` sonlu gözlemleri denetler; tükenme sonuçsuzdur. `CoinductiveHypothesis` çözümlenmemiş özyinelemeli gözlemleri düşüremez. `GreatestFixpoint` çözümlenmiş bir model gerektirir ve yalnızca-ifade API'sinde bilinmeyen bir sonuç döndürür. `Hybrid` bu sınırlamaları korur. |

### Türlenmiş bir model üzerinde koindüksiyon {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel`, eşleştirilmiş sembolik
durumlar üzerinde bir aday `R` bağıntısını denetler. Sol ve sağ durum
temsilleri farklı türlere (sorts) sahip olabilir; her başlangıç
durumu ve ardıl kendi tarafının türünü korumalıdır. Her gözlem çifti
eşleşen türlere sahip olmalıdır.

Model başlangıç durumlarını, gözlem çiftlerini ve ardıl çiftlerini
sağlar. `verify(ContextConfig)` şu yükümlülükleri düşürür:

1. Başlangıç çifti `R`'ye aittir.
2. `R`'deki her çift, **her** gözlem çifti için eşit gözlemlere
   sahiptir.
3. `R`'deki her çiftin her ardıl çifti `R`'ye aittir.

Son iki yükümlülük birlikte `R ⊆ F(R)` ifadesini belirtir; burada `F`,
gözlem eşitliğini bağıntı argümanındaki tüm ardıl çiftlerinin üyeliğiyle
birleştirir. Bu argüman yalnızca pozitif olarak görünür, dolayısıyla `F`
monotondur. Koindüksiyon daha sonra başlangıç çiftinin `F`'nin en büyük
sabit noktasındaki üyeliğini verir. İfadeler her iki sembolik duruma
da bağlı olabilir: bu, bağımsız uygulamaların bir varsayımı değil,
ortak davranışlarının bir modelidir.

Her yükümlülük, olumsuzlamasının sağlanabilir olup olmadığı sorularak
denetlenir. Yalnızca `Unsat` onu düşürür. `CandidateRefuted` başarısız
olan yükümlülüğü belirler ve mevcut olduğunda bir çözücü karşı örneği
içerir; başarısız bir aday, başlangıç durumlarının eşdeğer olmadığını
kanıtlamaz. `Unknown` sonuçsuz kalır ve yapılandırılan kaynak ilkesi her
çözücü sorgusuna uygulanır.

Bu, sağlanan model hakkında bir teorem tesis eder. Gözlemleri ve
ardılları gerçek kaynak yürütmeye bağlamak, üretkenliği kanıtlamak ve
kanıtı Verum kanıt çekirdeğinde yeniden oynatmak ayrı yükümlülüklerdir.
Yalnızca-ifade denetleyicisi bu karşılığı otomatik olarak kurmaz.

---

## SepLogicConfig — ayırma mantığı {#seplogicconfig-separation-logic}

**Sahip**: `verum_smt::separation_logic::SepLogicEncoder`.

**Kullananlar**: yığın biçimi doğrulaması (bağlı listeler, ağaçlar,
çizge yüklemleri).

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | Gerektirme başına çözücü bütçesi. |
| `max_unfolding_depth` | `10` | Özyinelemeli yüklem açılımı (`ListSeg`, `TreePred`) sınırı. |
| `enable_frame_inference` | `true` | `infer_frame` işlevini kapılar; `false` olduğunda yalnızca gerektirme geçerliliğine gereksinim duyan çağırıcıların artık hesaplamasını atlaması için türlenmiş hata döndürür (büyük yığınlarda ~%30 kodlayıcı küçülmesi). |
| `enable_symbolic_execution` | `true` | Ayrılmıştır — özellik kodlayıcıda henüz varsayılan olarak etkin değildir. |
| `enable_caching` | `true` | Ayrılmıştır — kodlama önbelleği altyapısı mevcuttur ancak henüz okunmamaktadır. |

---

## UnsatCoreConfig — minimal çekirdek çıkarımı {#unsatcoreconfig-minimal-core-extraction}

**Sahip**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Kullananlar**: iyileştirme türü hata raporlaması (hangi tümceler
çelişiyor?), kanıt arama hata ayıklaması.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `minimize` | `true` | *Minimal* bir çekirdek bulmak için yineler. |
| `quick_extraction` | `false` | Hız uğruna minimallikten ödün verir — çözücünün bulduğu ilk çelişki çekirdeğini döndürür. |
| `max_iterations` | `100` | Minimizasyon yineleme sayısı sınırı. |
| `timeout_ms` | `Some(10 000)` | Çıkarım başına çözücü bütçesi — `unsat_core: true` değerini ayarlayan aynı `Params` içine katlanır. |
| `proof_based` | `false` | Varsayım izleme yerine çözücünün kanıt API'sini kullanır — daha yavaş ama daha kesindir. |

---

## ParallelConfig — portföy + böl-ve-fethet {#parallelconfig-portfolio-cube-and-conquer}

**Sahip**: `verum_smt::parallel::ParallelSolver`.

**Kullananlar**: `@verify(thorough)` ve `@verify(certified)` kipleri
— birden çok çözücü işçisi aynı hedefi düşürmek için yarışır.

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `num_workers` | `cpus()` | İşçi iş parçacığı sayısı. |
| `strategies` | `default_strategies()` | İşçi başına strateji listesi (mantık, taktikler, tohum). |
| `timeout_ms` | `Some(30 000)` | Küresel zaman aşımı. |
| `enable_sharing` | `true` | **Daha geniş kapı** — *herhangi bir* işçiler arası alışveriş için true olmalıdır. |
| `enable_lemma_exchange` | `true` | Özellik bazlı kapı; yalnızca `enable_sharing` de true olduğunda etkindir. |
| `race_mode` | `true` | İlk bitiren diğerlerini sonlandırır. |
| `lemma_exchange_interval_ms` | `500` | İşçilerin öğrenilen tümceleri ne sıklıkla değiş tokuş ettiği. |
| `max_lemmas_per_exchange` | `10` | Tur başına yük boyutu sınırı. |
| `enable_cube_and_conquer` | `false` | Arama uzayı bölümlemesi. |
| `cubes_per_worker` | `4` | Bölümleme hedefi. |

**Tarif — belirlenimci doğrulama**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # çapraz iletişim yok
race_mode       = false   # tüm işçiler bitirir; kararlı sonuç
num_workers     = 1       # tam yeniden üretilebilirlik için tek iş parçacığı
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Sahip**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (kuramlar-modülo-optimizasyon alt sistemi).

**Kullananlar**: kuramlar-modülo-optimizasyon (en iyi çaba
iyileştirmesi, ağırlıklı esnek kısıt çözümü).

| Alan | Varsayılan | Etki |
|-------|---------|--------|
| `incremental` | `true` | `push` / `pop` kapsam manipülasyonunu kapılar. `false` olduğunda push/pop işlemsizdir (yığının dengeli kalması için eşleştirilir). |
| `max_solutions` | `Some(100)` | Pareto cephesi numaralandırma sınırı. Sınırsız değildir — 100'den geniş bir cephe kesilir. |
| `timeout_ms` | `Some(30 000)` | Sorgu başına çözücü bütçesi. |
| `enable_cores` | `true` | Esnek kısıt hata ayıklaması için çelişki çekirdekleri çıkarır. |
| `method` | `Lexicographic` | `Lexicographic` (öncelikli) / `Pareto` (cephe) / `Independent` / `Box` (sınırlayıcı kutu). |

---

## CacheConfig — doğrulama sonucu önbelleği {#cacheconfig-verification-result-cache}

**Sahip**: `verum_smt::verification_cache::VerificationCache`.

**Kullananlar**: derlemeler arası SMT sonuç yeniden kullanımı (`.verum/verify-cache`).

| Alan | Varsayılan | Etki |
|-------|--------:|--------|
| `max_size` | `2 000` | Girdi tavanı. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Bellek tavanı (`u64` bayt). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Sonuç geçerlilik süresi (`std::time::Duration` TOML tablosu). |
| `statistics_driven` | `true` | `false` olduğunda her şeyi önbelleğe alır. `true` olduğunda eklemeleri çözücü istatistiklerine bağlar. |
| `min_decisions_to_cache` | `1 000` | ≥ bu kadar SMT kararı → önbelleğe al. |
| `min_conflicts_to_cache` | `100` | ≥ bu kadar çakışma → önbelleğe al. |
| `min_solve_time_ms` | `100` | ≥ bu kadar geçen süre → önbelleğe al. |
| `distributed_cache` | `None` | İsteğe bağlı `DistributedCacheConfig` tablosu (`{ s3_url, cache_dir, trust, verify_signatures }`); salt URL dizgesi için üst düzey `[verify].distributed_cache` kullanın. |

İstatistik güdümlü önbellekleme yalnızca `VerificationCache::insert_with_stats`
üzerinden yönlenen çağırıcılar için ateşlenir. Varsayılan
`get_or_verify` yolu koşulsuz `insert` kullanır; bu nedenle yukarıdaki
istatistik eşikleri yalnızca çağırıcılar açıkça istatistik
sağladığında uygulanır.

---

## Parametre kapsamı disiplini {#parameter-scope-discipline}

SMT katmanı, aynı parametre anahtarı için bile **birbirinin yerine
kullanılamayan** üç ayrı parametre kapsamına sahiptir:

| Kapsam | Mekanizma | Kalıcılık |
|--------|-----------|-----------|
| Küresel (Global) | Süreç genelinde çalışma zamanı parametresi | Süreç geneli; en son çağrı kazanır. |
| Bağlam (Context) | Doğrulama bağlamı oluşturma seçenekleri | Yeni bir bağlam başlatıldığında uygulanır. |
| Sorgu (Query) | Sorgu başına çözücü parametreleri | Tek bir denetim çağrısı kapsamındadır. |

Doğrulama denetimi başına doğrulanmış kapsam yerleşimi:

| Denetim | Küresel | Bağlam | Sorgu |
|---------|:------:|:-------:|:-----:|
| Bellek tavanı (`memory_limit_mb`) | Destekleniyor | Yok sayılıyor | Sorguları yanlış yönlendirir |
| Yeniden üretilebilirlik tohumu | Destekleniyor | Kısmi | Destekleniyor |
| Otomatik taktik seçimi (`auto_tactics`) | Destekleniyor | Destekleniyor | Desteklenmiyor |
| Kanıt üretimi (`enable_proofs`) | Destekleniyor | Destekleniyor | Desteklenmiyor |
| Zaman aşımı (`timeout_ms`) | Kısmi | Destekleniyor | Destekleniyor |
| Çelişki çekirdeği çıkarımı (`enable_unsat_cores`) | Desteklenmiyor | Destekleniyor | Destekleniyor — zaman aşımıyla aynı parametre yığınına katlanmalıdır |
| Niceleyici stratejisi | yok | yok | Destekleniyor (sorgu başına seçenek) |

:::warning{title="Sezgilerinize güvenmeyin"}
Herhangi bir kapsamda ayarlanabilir görünen bir parametre çoğu zaman
öyle değildir. Bağdaştırıcının sessizce yok sayma davranışı, yanlış bir
seçimin yalnızca yük altında ortaya çıkan «yapılandırma çalışıyor
gibi görünüyor» hata kipini üretmesi anlamına gelir (`memory_max_size`
bunun kanonik örneğidir: bunu `Config` üzerinde ayarlamak derlemenin
başarılı olmasına izin verir ama bağdaştırıcı sınırı yok sayar; `Solver`
üzerinde ayarlamak ise bağdaştırıcının kolay sorguları yanlış
yönlendirmesine neden olur).

Doğrulayıcıya yeni bir parametre ekliyorsanız, göndermeden önce her
kapsamda **deneysel olarak doğrulayın**. Doğrulayıcının uyumluluk
paketi, bu şekilde bağlanmış her parametre için regresyon testleri
içerir.
:::

### Çözücü parametresi çağrıları yıkıcıdır {#solver-parameter-calls-are-destructive}

Bağdaştırıcı sınırında ince bir tuzak: canlı bir çözücü örneğine bir
parametre kümesi uygulamak, o örneğin mevcut parametre durumunun
*yerini alır*. Doğrulayıcı, her çözücü başına ayarlanabilir parametreyi
sorgu başına tek bir toplu uygulamaya katlar; böylece bitişik iki
çağrı yanlışlıkla birbirinin ayarlarını silemez. Uyumluluk paketi bu
katlama davranışını sabitleyen bir regresyon testine sahiptir.

---

## Yaygın iş akışları {#common-workflows}

### Gecikmeye duyarlı (IDE / yazarken) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # daha ucuz

[verify.solver.cache]
max_size          = 100_000  # daha büyük yeniden kullanım penceresi
ttl               = { secs = 604_800, nanos = 0 }  # 7 gün (std::time::Duration tablosu; veya [verify].cache_ttl = "7d" ayarlayın)
```

### CI / üretim derlemeleri {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # sezgisel belirsizliği kaldır
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # belirlenimcilik
race_mode         = false
num_workers       = 1
```

### Derin kanıt hata ayıklaması {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # yavaş ama kesin
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # kapsam yeniden kullanımı yok — sorgu başına temiz durum
```

### Aşırı muhafazakâr (sürüm / sertifikalı yapıtlar) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Telemetri ve inceleme {#telemetry-inspection}

`verum build --smt-stats` ile yapılan bir derlemeden veya bir
`verum verify` çalıştırmasından sonra her ayarın gerçekte ne
başardığını inceleyin:

```bash
verum smt-stats              # insan tarafından okunabilir
verum smt-stats --json       # makine tarafından okunabilir
verum smt-stats --reset
```

Çıktı; toplam hedefleri, ortalama ve toplam çözme süresini, sonuçları,
strateji dağıtım sayılarını, çapraz doğrulama sağlığını ve kuram bazlı
hedef sayılarını, çözülen yüzdeleri ve ortalama milisaniyeleri içerir.
Manifesti göndermeden önce bir ayarlama değişikliğinin beklenen etkiyi
yaratıp yaratmadığını doğrulamak için bunu kullanın.

---

## Ayrıca bkz. {#see-also}

- **[Mimari → SMT tümleştirmesi](/tr/docs/architecture/smt-integration)** —
  yapılandırmaların oturumdan çözücüye nasıl aktığı.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** —
  tam `[verify]` şeması.
- **[Doğrulama → SMT yönlendirmesi](./smt-routing.md)** —
  kuram bazlı arka uç seçim mantığı.
- **[Doğrulama → başarım](./performance.md)** —
  stratejiler arası maliyet / tamlık ödünleşimleri.
- **[Doğrulama → CLI iş akışı](./cli-workflow.md)** —
  çağrı bazlı geçersiz kılmalar ve bütçe yönetimi.

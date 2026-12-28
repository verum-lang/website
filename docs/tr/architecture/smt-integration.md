---
sidebar_position: 8
title: SMT Entegrasyonu
description: "verum_smt bileşeninin yükümlülükleri SMT-LIB biçimine nasıl çevirdiğini, teorileri çözücü bağdaştırıcıları arasında nasıl yönlendirdiğini, portföyleri nasıl çalıştırdığını, sonuçları nasıl önbelleğe aldığını ve çözücüden çekirdeğe güven sınırını nasıl uyguladığını açıklar."
locale: "tr"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/tr/docs/architecture/smt-integration"
---

# SMT Entegrasyonu {#smt-integration}

`verum_smt`, tür denetleyicisi ile SMT alt sistemi arasındaki köprüdür.
**Aşama 3a** (sözleşme doğrulaması) ve **Aşama 4** (anlamsal analiz)
içindeki iyileştirme / bağımlı doğrulayıcı alt adımı sırasında çalışır —
alt sistem içi aşamalar için
**[doğrulama ardışık düzeni](/tr/docs/architecture/verification-pipeline)**
sayfasına bakın (aşağıdaki 5.1–5.7 numaralandırması genel derleme aşamaları
değil, SMT alt sisteminin kendi numaralandırmasıdır).

:::note{title="Çözücü seçimi üzerine"}
Verum'un doğrulama katmanı dil düzeyinde **arka uçtan bağımsızdır**.
Derleyici, yükümlülükleri `SmtBackend` bağdaştırıcı niteliği (trait)
üzerinden bir yetenek yönlendiricisinin arkasındaki çözücü
bağdaştırıcılarına gönderir. Yük taşıyan şey herhangi bir tekil dış
çözücü değil, derleyicinin geri kalanıyla kurulan bağdaştırıcı
sözleşmesidir.
:::

## Hızlı başlangıç {#quick-start}

Verum'un SMT çevirmeni üzerinden yönlendirilen ve yürütülebilir kodla birlikte otomatik olarak doğrulanan bir aritmetik teoremi çalıştırın:

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## Mimari {#architecture}

```mermaid
flowchart TD
    IN[["Yükümlülük (türlendirilmiş IR)"]]
    ES["expr_to_smtlib<br/><i>türlendirilmiş IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>yansıtılmış tanımları enjekte et</i>"]
    CR["capability_router<br/><i>teoriyi sınıflandır → bağdaştırıcı seç</i>"]
    A1[["Bağdaştırıcı A"]]
    A2[["Bağdaştırıcı B"]]
    PF["portfolio_executor"]
    CACHE[["önbellek + telemetri"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

`CACHE` öncesindeki her kutu `verum_smt` içinde yer alır. Derleyicinin geri
kalanıyla sınır, `SmtBackend` bağdaştırıcı niteliğidir (`backend_trait.rs`
+ `solver.rs`); `PortfolioSolver` `solver_adapters.rs` içinde, yetenek
meta verileri ise `solver_capability.rs` içinde yer alır; somut
bağdaştırıcılar özellik bayraklarının arkasında yaşar, böylece aynı
derleme ardışık düzeni doğrulayıcıya dokunmadan farklı bir çözücü
kümesine bağlanabilir.

## Çeviri {#translation}

`expr_to_smtlib.rs` bir iyileştirme / sözleşme ifadesini dolaşır ve
SMT-LIB üretir:

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

Veri türleri, geneller ve iyileştirme türleri soyut bağdaştırıcı API'si
aracılığıyla çözücünün yerel veri türü / tür (sort) sisteminde kodlanır —
doğrulayıcı kendi kodunun içine hiçbir zaman bağdaştırıcıya özgü sözdizimi
gömmez.

## İyileştirme yansıması {#refinement-reflection}

Yansıtılan bir fonksiyon bir bildirim artı bir tanımlayıcı aksiyoma dönüşür:

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

Bu, yansıtılmış tanımların yükümlülük dilinde birinci sınıf olduğu
anlamına gelir — iyileştirme yüklemleri bunları çağırabilir ve SMT
bağdaştırıcısı doğrulayıcının gördüğü özyineleme yapısının aynısını görür.

## Yetenek yönlendirmesi {#capability-routing}

`capability_router.rs`, her yükümlülüğü dokunduğu teorilere göre
sınıflandırır (doğrusal / doğrusal olmayan aritmetik, bit vektörü, dizi,
dizge, sonlu model, özyinelemeli veri türleri, niceleyici değişimi, …).
Sınıflandırma mekaniktir: yönlendirici SMT-LIB ağacını dolaşır, her düğümü
teori katkısıyla etiketler, etiketleri yükümlülüğün imzasına kadar
birleştirir ve imzayı hangi bağdaştırıcıların neyi kanıtlayabildiğini bilen
bir yetenek tablosunda arar.

Yönlendiricinin çıktısı tek bir seçim değil, yükümlülük başına sıralı bir
bağdaştırıcı listesidir — yürütücü (aşağıda) en üstteki bağdaştırıcıyı tek
başına mı çalıştıracağına, iki bağdaştırıcıyı mı yarıştıracağına yoksa bir
portföy mü çalıştıracağına karar verir.

## Arka uç değiştirici {#backend-switcher}

`backend_switcher.rs`, yönlendiricinin sıralaması üzerinde dört yürütücü
stratejisi gerçekler:

- **Manual** — sıralamayı yok sayan sabit bir bağdaştırıcı.
- **Auto** — sıralamanın en üstündeki bağdaştırıcı; ucuz yükümlülükler
  için varsayılandır.
- **Fallback** — en üstteki bağdaştırıcıyı dene; zaman aşımı / bilinmiyor
  durumunda sıralama boyunca geri dön.
- **Portfolio** — birden fazla bağdaştırıcıyı paralel olarak yarıştır.

## Portföy {#portfolio}

`portfolio_executor.rs`:

1. Mevcut her bağdaştırıcıyı aynı yükümlülük üzerinde başlatır.
2. İlk kesin sonucu veya zaman aşımını bekler.
3. Çapraz doğrular:
   - tüm bağdaştırıcılar `unsat` döndürür → kabul edilir.
   - tümü `sat` (karşı örnek) döndürür → reddedilir, kullanıcıya bir karşı
     örnek gösterilir.
   - bağdaştırıcılar uyuşmaz (biri `unsat`, diğeri `sat`) → **uyuşmazlık**
     kesin bir hata olarak işaretlenir, asla sessizce çözümlenmez.
   - zaman aşımları ilkeye göre işlenir (aşağıdaki *Yapılandırma*
     bölümüne bakın).

`@verify(thorough)` ve `@verify(certified)` için kullanılır. Bir uyuşmazlık,
bir doğrulama kararı olarak değil, bir SMT katmanı hatası olarak ele alınır
— yükümlülük ilerlemez.

## Önbelleğe alma {#caching}

Her yükümlülüğün SMT-LIB kanonikleştirilmiş bir parmak izi (SHA-256)
vardır. Kanıt sonuçları proje başına `.verum/verify-cache` altında önbelleğe
alınır. Geçersiz kılma kuralları:

- **Önbellek isabeti**: kaydedilen sonucu geçerli yükümlülük parmak izine
  karşı yeniden doğrular; eşleşirse yükümlülük kısa devre edilir ve sonuç
  yeniden kullanılır.
- **Bağdaştırıcı yükseltmesi**: parmak izleri bağdaştırıcı sürümünü içerir,
  böylece bir bağdaştırıcı yükseltmesi kısmi girdileri geçersiz kılarken
  bağdaştırıcısı yükseltilmemiş yükümlülükleri korur.
- **Derleyici yükseltmesi**: `config_hash` parmak izine katılır, böylece
  bir derleyici sürümü artışı yan etki olarak önbelleği temizler.

## Telemetri ve yönlendirme istatistikleri {#telemetry-routing-statistics}

Her bağdaştırıcı `check()` çağrısı yönlendirme seçimini, sonucu (SAT /
UNSAT / unknown), geçen süreyi ve teori sınıfını `Session` üzerindeki
paylaşılan `Arc<RoutingStats>` içine kaydeder. CLI bu verileri dışa açar:

```bash
verum build --smt-stats      # istatistikleri .verum/state/smt-stats.json dosyasına kalıcı olarak yaz
verum smt-stats              # insan tarafından okunabilir raporu yazdır
verum smt-stats --json       # makine tarafından okunabilir JSON
verum smt-stats --reset      # yazdırdıktan sonra temizle
```

Oturumun `Context` nesnesi (`verum_smt/context.rs`),
`context.with_routing_stats(arc)` aracılığıyla bir yönlendirme istatistiği
toplayıcısı kurulduğunda her `check()` çağrısında otomatik kayıt yapar. Hem
sözleşme doğrulama aşaması hem de iyileştirme doğrulayıcısı oturumun
toplayıcısını otomatik olarak bağlar.

## Kanıt arama {#proof-search}

`proof_search.rs` taktik ilkellerini gerçekler:

- `auto` — varsayılan yapılandırma ile bağdaştırıcı çağrısı.
- `omega` — doğrusal tamsayı parçası (Presburger).
- `ring` — halka aksiyomu yeniden yazımı.
- `simp [rules]` — sadeleştirme yeniden yazımı.
- `induction` — yapısal tümevarım.
- `cases` — durum ayrımı.

Taktikler `tactics.rs` birleştirici dili üzerinden bileştirilir;
kullanıcılar bunları
**[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** sayfasında
belgelenen `@verify` niteliği ve kanıt DSL yüzeyi aracılığıyla betikler.

## Kanıt çıkarma ve yeniden oynatma sınırı {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction`, bir `unsat` yanıtından çözücü kanıt
nesnelerini ve unsat çekirdeklerini ister, bunları yapılandırılmış tanılama
kanıt günlüklerine ayrıştırır ve inceleme ile önbelleğe alma için bu
yapıların dışa aktarılmasını destekler.

:::caution{title="SMT sertifikası yeniden oynatma sınırı"}
Güvenilir çekirdek içine kural kural tam SMT kanıt-terimi yeniden
inşası **gerçeklenmemiştir**. `verum_kernel` içinde `replay_smt_cert` ve
`replay_smt_cert_with_obligation`, `SmtCertificate` zarfını (şema sürümü,
tanınan arka uç etiketi, boş olmayan iz, kural etiketi ve çağırıcı
tarafından sağlanan yükümlülük sağlama toplamı) doğrular ve ardından **opak
çözücü izlerini `KernelError::UnsupportedSmtCertificate` ile açıkça
reddeder**.

Bağımsız olarak yeniden oynatılmış bir çekirdek türetimi olmadan yapılan
tanılama veya yapısal inceleme `VerificationVerdict::StructuralOnly` üretir
— hiçbir zaman teorem çözümü üretmez. Sonuç olarak, **SMT ile çözülen
yükümlülükler için SMT çözücüleri güven sınırının içinde kalır**.
Çözücülerin güvenilir hesaplama tabanından çıkarılması yalnızca
`verum_proof` (`verum-native/1`) altında doğrudan kapalı yerel kanıt
terimleri olarak denetlenen kanıtlar için geçerlidir; bkz.
**[Çekirdek Güven Sınırları](/tr/docs/architecture/trusted-kernel)**.
:::

## Kübik taktik {#cubical-tactic}

`cubical_tactic.rs`, sıradan SMT'nin çözemediği kübik / HoTT
yükümlülüklerini işler:

- Yol indirgemesi.
- HIT tutarlılığı.
- Taşıma (transport) normalleştirmesi.
- Glue / unglue sadeleştirmesi.
- Kategori kuramı yeniden yazımları (birleşme, birim yasaları, …).

Yükümlülükleri daha küçük parçalara ayırır, karar verilebilir olanları
SMT katmanına gönderir ve geri kalanı için kübik yeniden yazım sistemini
uygular.

## Başarım özellikleri {#performance-characteristics}

Çözme gecikmesi öncelikle her yükümlülüğün dokunduğu teorilere ve
yapılandırılan zaman aşımı ile portföy bütçelerine bağlıdır:

| Teori parçası | Tipik çözücü profili |
|---|---|
| Doğrusal tamsayı aritmetiği (`LIA`) ve sabit genişlikli bit vektörleri (`BV`) | Varsayılan tek bağdaştırıcılı yolda hızlıca işlenen karar verilebilir parçalar. |
| Diziler + niceleyiciler | Tetikleyici örneklemesine ve yansıtılan tanım derinliğine duyarlıdır; sorgu başına zaman aşımıyla sınırlıdır. |
| Dizgeler ve doğrusal olmayan aritmetik (`NIA`) | Önemli ölçüde daha yüksek arama maliyeti; özelleşmiş bağdaştırıcılara veya portföy yarışlarına yönlendirilir. |
| Kübik / yol yeniden yazımı | Karar verilebilir alt yükümlülükleri SMT'ye devretmeden önce `cubical_tactic.rs` tarafından ayrıştırılır. |

Projenizdeki gerçek yükümlülük karışımını ve çözücü sürelerini
`verum build --smt-stats`, `verum smt-stats` ya da `verum.toml` içinde
`[verify].enable_telemetry` / `[verify].persist_stats` ile ölçün ve
değişmeyen yükümlülük kararlarını `.verum/verify-cache` aracılığıyla
derlemeler arasında yeniden kullanın.

## Yapılandırma düğmeleri {#configuration-knobs}

Doğrulayıcı, her biri belirtim varsayılanlarıyla eşleşen bir `Default`
değerine sahip türlendirilmiş yapılandırma yapıları üzerinden ayarlanabilir
seçeneklerini sunar. Aşağıda açıklanan alanlar **dil düzeyindeki**
düğmelerdir — bağdaştırıcıya özgü iç çözücü parametrelerini değil, bir
Verum proje yazarının makul biçimde yapılandırabileceği davranışı
tanımlarlar. Bağdaştırıcıya özgü ayarlar bağdaştırıcının kendi
yapılandırma yüzeyine aittir.

### `RefinementConfig` — iyileştirme türü doğrulaması {#refinementconfig-refinement-type-verification}

İyileştirme alt türü sorguları (`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`) için
`RefinementChecker::check_with_smt` ve
`verify_refinement_with_assumptions` tarafından kullanılır.

| Alan             | Varsayılan | Etki |
|------------------|-----------:|------|
| `enable_smt`     | `true`     | SMT yolunu açıp kapatır; `false` olduğunda yalnızca sözdizimsel kapsama (subsumption) geri döner. |
| `timeout_ms`     |      `100` | Sorgu başına bütçe. |
| `enable_cache`   | `true`     | Doğrulama koşullarını SHA-256 parmak izine göre önbelleğe alır. |
| `max_cache_size` |   `10 000` | Önbellek haritası boyutu sınırı; taşma durumunda en eski girdiler çıkarılır. |

Zaman aşımı SMT katmanına doğrulayıcıdan çözücüye özgü parametre
anahtarları yazarak değil, bağdaştırıcı niteliğinin türlendirilmiş zaman
aşımı ayarlayıcısı üzerinden ulaşır.

### `QEConfig` — niceleyici eleme {#qeconfig-quantifier-elimination}

Değişmez sentezi, en zayıf önkoşul hesaplaması ve iyileştirme izdüşümü
için `QuantifierEliminator` tarafından kullanılır.

| Alan                   | Varsayılan | Etki |
|------------------------|-----------:|------|
| `timeout_ms`           |    `5 000` | Sorgu başına bütçe. |
| `use_qe_lite`          |     `true` | Hızlı yol doğrusal aritmetik QE. |
| `use_qe_sat`           |     `true` | Boole ağırlıklı formüller için SAT ön işlemeli QE. |
| `use_model_projection` |     `true` | Doğrusal olmayan durumlar için model tabanlı izdüşüm. |
| `use_skolemization`    |     `true` | Skolemleştirme geri dönüşü. |
| `simplify_level`       |        `2` | Artan sadeleştirme zinciri (`0` atla, `1` sadeleştir, `2` sadeleştir + yay, `3+` artı bağlam sadeleştirmesi). |

### `InterpolationConfig` — Craig aradeğerlemesi {#interpolationconfig-craig-interpolation}

Bileşimsel doğrulama ve tümevarımlı değişmez sentezi için
`InterpolationEngine` tarafından kullanılır.

| Alan                     | Varsayılan   | Etki |
|--------------------------|--------------|------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`. |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify`               | `true`       | Sonuç üzerinde bir aradeğerleyici sadeleştiricisi çalıştırır. |
| `timeout_ms`             | `5 000`      | Sorgu başına bütçe. |
| `quantifier_elimination` | `true`       | `false` olduğunda izdüşüm QE'yi atlar — McMillan'ın `A ⇒ I` yarısı sağlam kalır; `I ∧ B ⇒ ⊥` yarısının kesinliği düşer. |
| `max_projection_vars`    | `100`        | Eleme kümesi bu sınırı aştığında MBI izdüşümünü reddeder — bazı teoriler için değişken sayısında üsteldir. |

### `StaticVerificationConfig` — sınırlar / güvenlik doğrulaması {#staticverificationconfig-bounds-safety-verification}

Çalışma zamanı denetimlerinin derleme zamanında ortadan kaldırılması için
`StaticVerifier` tarafından kullanılır.

| Alan                   | Varsayılan | Etki |
|------------------------|-----------:|------|
| `timeout_ms`           |   `30 000` | Doğrulayıcı için genel duvar saati süresi. |
| `constraint_timeout_ms`|      `100` | Kısıt başına bütçe. |
| `enable_proofs`        |     `true` | Kanıt üretimi ister. |
| `enable_unsat_cores`   |     `true` | En küçük unsat çekirdeklerini çıkarır. |
| `minimize_cores`       |     `true` | En küçük çekirdeği bulmak için yineler. |
| `enable_caching`       |     `true` | Kanıt önbelleği aramaları. |
| `max_cache_size`       |   `10 000` | Kanıt önbelleği girdi sınırı. |
| `auto_tactics`         |     `true` | Bağdaştırıcının otomatik taktik seçimini kullanır. |
| `memory_limit_mb`      |     `4096` | Süreç geneli bellek üst sınırı. |

### `SubsumptionConfig` — iyileştirme alt türü ilişkisi {#subsumptionconfig-refinement-subtyping}

`SubsumptionChecker` tarafından dahili olarak kullanılır.

| Alan             | Varsayılan | Etki |
|------------------|-----------:|------|
| `cache_size`     |   `10 000` | Kapsama sonucu önbelleğinde LRU sınırı. |
| Kapsama sorgu zaman aşımı | `100` ms | `SubsumptionConfig` üzerindeki sorgu başına bütçe; `[verify].solver_timeout_ms` veya `RefinementConfig.timeout_ms` değiştiğinde dinamik olarak güncellenir. |

### `BisimulationConfig` — eş-tümevarımlı çift-benzetim {#bisimulationconfig-coinductive-bisimulation}

Sonlu gözlem denetimleri için `BisimulationChecker` tarafından kullanılır.
Bir açılım sınırı veya çözümlenmemiş özyinelemeli kapanış `Unknown`
döndürür. Tür şemaları en büyük sabit nokta veya üretkenlik kanıtları
kurmaz. Açık türlendirilmiş modeller için bkz.
[model düzeyinde eş-tümevarım](../verification/solver-tuning.md#coinduction-over-a-typed-model).

| Alan                        | Varsayılan         | Etki |
|-----------------------------|--------------------|------|
| `max_depth`                 |              `100` | Özyinelemeli yıkıcı açılımında kesin üst sınır. |
| `timeout_ms`                |           `30 000` | Sorgu başına bütçe. |
| `generate_counterexamples`  |             `true` | `false` olduğunda biçimlendirme işinden tasarruf etmek için karşı örnek yuvasını boş bırakır. |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` değerlerinden biri. |

### `SepLogicConfig` — ayrım mantığı {#seplogicconfig-separation-logic}

Yığın biçimi doğrulaması için `SepLogicEncoder` tarafından kullanılır.

| Alan                      | Varsayılan | Etki |
|---------------------------|-----------:|------|
| `entailment_timeout_ms`   |    `5 000` | Gerektirme başına bütçe. |
| `max_unfolding_depth`     |       `10` | Özyinelemeli yüklem açılımı sınırı. |
| `enable_frame_inference`  |     `true` | `infer_frame` işlevini açıp kapatır; `false` olduğunda yalnızca gerektirme geçerliliğine gereksinim duyan çağırıcıların artık hesaplamayı atlaması için türlendirilmiş hata döndürür. |

### `UnsatCoreConfig` — en küçük unsat-çekirdeği çıkarma {#unsatcoreconfig-minimal-unsat-core-extraction}

`UnsatCoreExtractor` tarafından kullanılır.

| Alan               | Varsayılan | Etki |
|--------------------|-----------:|------|
| `minimize`         |     `true` | En küçük çekirdeği bulmak için yineler. |
| `quick_extraction` |    `false` | Hız uğruna en küçüklükten ödün verir. |
| `max_iterations`   |      `100` | En küçükleştirme yineleme sayısı sınırı. |
| `timeout_ms`       |   `10 000` | Çıkarma başına bütçe. |
| `proof_based`      |    `false` | Varsayım izleme yerine bağdaştırıcının kanıt API'sini kullanır. |

### `ParallelConfig` — portföy + böl-ve-fethet {#parallelconfig-portfolio-cube-and-conquer}

Çok stratejili / çok iş parçacıklı çözme için `ParallelSolver` tarafından
kullanılır.

| Alan                        | Varsayılan             | Etki |
|-----------------------------|------------------------|------|
| `num_workers`               | `cpus()`               | İş parçacığı sayısı. |
| `strategies`                | `default_strategies()` | İşçi başına strateji listesi. |
| `timeout_ms`                | `30 000`               | Genel zaman aşımı. |
| `enable_sharing`            | `true`                 | İşçiler arası herhangi bir değiş tokuş için ana anahtar. |
| `enable_lemma_exchange`     | `true`                 | Özellik başına anahtar; yalnızca `enable_sharing` de true olduğunda etkindir. |
| `race_mode`                 | `true`                 | İlk kesin sonuç veren işçi diğerlerini sonlandırır. |
| `lemma_exchange_interval_ms`| `500`                  | İşçilerin öğrenilmiş tümceleri ne sıklıkla takas edeceği. |
| `max_lemmas_per_exchange`   | `10`                   | Değiş tokuş turu başına yük boyutu sınırı. |
| `enable_cube_and_conquer`   | `false`                | Arama uzayı bölümleme. |
| `cubes_per_worker`          | `4`                    | Bölümleme hedefi. |

### `OptimizerConfig` — MaxSAT / Pareto eniyilemesi {#optimizerconfig-maxsat-pareto-optimisation}

Esnek kısıt eniyilemesi için `SmtOptimizer` tarafından kullanılır.

| Alan             | Varsayılan      | Etki |
|------------------|-----------------|------|
| `incremental`    | `true`          | `push` / `pop` kapsam yönetimini açıp kapatır. `false` olduğunda push / pop etkisiz işlemdir (yığının dengeli kalması için eşleştirilir). |
| `max_solutions`  | `Some(100)`     | Pareto cephesi sıralaması için üst sınır — sınırsız değil, belirli bir sınır. |
| `timeout_ms`     | `30 000`        | Sorgu başına bütçe. |
| `enable_cores`   | `true`          | Esnek kısıt hata ayıklaması için unsat çekirdeklerini çıkarır. |
| `method`         | `Lexicographic` | `Lexicographic` / `Pareto` / `Independent` / `Box` değerlerinden biri. |

### `CacheConfig` — doğrulama sonucu önbelleği {#cacheconfig-verification-result-cache}

Derlemeler arası SMT sonucu yeniden kullanımı için `VerificationCache`
tarafından kullanılır.

| Alan                    | Varsayılan | Etki |
|-------------------------|------------|------|
| `max_size`              | `2 000`    | LRU girdi üst sınırı. |
| `max_size_bytes`        | `500 MB`   | Bellek üst sınırı. |
| `ttl`                   | `30 days`  | Sonuç geçerlilik süresi. |
| `statistics_driven`     | `true`     | `false` olduğunda her şeyi önbelleğe alır; `true` olduğunda önemsiz sorguların önbelleği kirletmemesi için eklemeleri sorgu başına iş istatistiklerine (kararlar / çakışmalar / geçen süre) bağlar. |
| `min_decisions_to_cache`| `1 000`    | İstatistik odaklı anahtar eşiği. |
| `min_conflicts_to_cache`| `100`      | İstatistik odaklı anahtar eşiği. |
| `min_solve_time_ms`     | `100`      | İstatistik odaklı anahtar eşiği. |

## Bağlama katmanları {#wiring-layers}

Çağırıcılar bağımsız olarak devre dışı bırakabildiği için aynı kavramsal
ayarın birkaç katmanda bağlanması gerekebilir. Doğrulayıcı ayarlanabilir
bir seçeneği iletirken şu hiyerarşiyi izler:

```text
çağırıcı niyeti (CLI bayrağı / verum.toml / @verify niteliği)
    ↓
Oturum düzeyinde seçenekler (CompilerOptions)
    ↓
Aşama yapılandırması (ör. VerificationPhaseConfig)
    ↓
Alt sistem yapılandırması (ör. RefinementConfig)
    ↓
Bağdaştırıcı niteliği ayarlayıcıları (türlendirilmiş; asla ham çözücü parametre anahtarları değil)
```

Bir düğme belgelendiğinde ancak bu zincirdeki bir katman eksik
olduğunda, alan **etkisizdir** — yapılandırılabilir görünür ancak alt
katmanlar değişikliği yok sayar. Doğrulayıcının CI'ı her yapılandırma
alanını eşleştirilmiş tetiklememe / tetikleme dallarıyla sabitler; böylece
eksik bağlama sessizce yok sayılan bir seçenek değil, kesin bir test
hatası olur.

## Ayrıca bkz. {#see-also}

- **[Doğrulama → SMT yönlendirmesi](/tr/docs/verification/smt-routing)** —
  kullanıcıya dönük yönlendirme ilkesi.
- **[Doğrulama → iyileştirme yansıması](/tr/docs/verification/refinement-reflection)**
  — hangi fonksiyonların yansıtıldığı ve neye dönüştükleri.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — taktik DSL'si.
- **[Başvuru → verum.toml](/tr/docs/reference/verum-toml)** — bildirim
  alanlarının bu yapılandırmalarla nasıl eşleştiği.

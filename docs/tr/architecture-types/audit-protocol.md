---
sidebar_position: 13
title: "Denetim protokolü — kapıları çalıştırma"
description: "Mimari denetim kapılarının nasıl çalıştırılacağı, yorumlanacağı ve arşivleneceği. Paket toplayıcısı, kapı başına anlambilim ve ikili karar yüzeyi."
slug: "/tr/docs/architecture-types/audit-protocol"
locale: "tr"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# Denetim protokolü — kapıları çalıştırma {#audit-protocol-running-the-gates}

ATS-V'nin derleme zamanı mekanizması tanılar üretir; **denetim
protokolü** ise bu tanıları onay (sign-off) için uygun arşiv raporlarına
dönüştüren çalışma zamanı iş akışıdır. Protokol, üst düzey bir **paket
toplayıcısı** (bundle aggregator) içinde birleşen küçük bir kapı
kümesiyle tek bir CLI yüzeyi (`verum audit ...`) etrafında döner.

Bu sayfa şunları belgeler:

1. Denetim kapıları kataloğu ve her birinin neyi doğruladığı.
2. Paket toplayıcısı ve kanıtlarının kapsamı.
3. JSON çıktılarının nasıl okunacağı, arşivleneceği ve CI'a nasıl
   entegre edileceği.
4. İkili karar yüzeyi (geliştiriciye yönelik özet + denetçiye yönelik
   ayrıntı).

## 0. Bildirilmiş Purpose üzerinden sonlandırma {#purpose-termination}

Naif bir denetimin yerleşik bir sonlandırma ölçütü yoktur: her inceleme
bir iyileştirme ortaya çıkarabilir ve protokol sonsuz cilalamaya sürüklenir.
[Bildirilmiş Purpose üzerinden CVE — denetim sonlandırması](./cve/overview.md#purpose-disclosure)
uyarınca denetim, her yapıtın **bildirilmiş amacı**na (K/V/E eksenlerinde
açık eşiklerle birlikte hangi rol için oluşturulduğuna) göre kapanır.

Verum tarafındaki `Shape.declarations.purpose: Maybe<Purpose>` bu
bildirimi taşır:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

Denetim, her yapıtın yapılandırması bildirilmiş eşiklerini
karşıladığında **tamamlanmış** olur. Bildirilmiş bir `Purpose` olmayan
bir Shape'e karşı katı kipte çalıştırma, kanonik
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037)
kayıt düzeyi çarpışmasıdır: denetimin sonlandırma ölçütü yoktur ve
sürekli eleştiriye dönüşür.

**Her denetim turunun dört işlevi** ([Bildirilmiş Purpose üzerinden CVE — denetim sonlandırması](./cve/overview.md#purpose-disclosure)
uyarınca):

1. **Ayrıştırıcı** — yapıtın hangi eksende kapalı olduğunu, hangisinde
   olmadığını belirler.
2. **Hedef yönlendirici** — gözlenen yapılandırmayı bildirilmiş
   eşiklerle karşılaştırır.
3. **Çevirici** — gözlenen kusurları üç eylemden birine dönüştürür:
   tamamla (Eylem A), düşür (Eylem B), sil (Eylem C).
4. **Sonlandırıcı** — "denetim tamamlandı" veya "bir tur daha gerekli"
   kararını verir.

Dördüncü işlev, denetimi sürekli eleştiriden ayıran şeydir. Açık bir
sonlandırma işlevi olmadan ilk üçü boşa çalışır.

## 1. Denetim kapıları kataloğu — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit`, her kapıyı bir bayrak (flag) olarak sunar. Kapı bayrakları
karşılıklı dışlayıcı bir `if / else if` zinciri üzerinden yönlendirilir
(çağrı başına tek kapı; yalnızca `--format`, `--backend`, `--strict`,
`--docker`, `--no-coord`, `--details` ve `--direct-only` gibi değiştirici
bayraklar bir kapıyla birleştirilebilir). Katalog, kapılarını sekiz bantta
düzenler:

### 1.1 Çekirdek sağlamlığı bandı {#1-1-kernel-soundness-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--kernel-rules` | Güvenilir taban çıkarım kuralı listesi (her kural için atıflı bir satır) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | Projedeki her teoremi güvenilir tabana karşı yeniden denetler | stdout (`--format plain\|json`) |
| `--kernel-soundness` | Soyut kural envanteri, arka uç başına kapsam ve Lean / Coq şema dosyaları | `kernel-soundness/` (çok dosyalı) |
| `--trust-extension-report` | Her çekirdek kuralını ibra / atıf durumuna göre sınıflandıran kural başına anlık görüntü | `trust-extension/report.json` |
| `--external-prover-replay` | Çekirdek sağlamlığı şema kataloğunu Lake (Lean 4), `coqc` (Coq/Rocq) ve Isabelle üzerinden çalıştırır; `--backend` ve `--strict` destekler | `external-prover-replay.json` |
| `--differential-lean-checker` | Kanonik batarya üzerinde sertifika başına Rust ↔ Lean `ReferenceChecker` uyumu | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | Dosya sistemine karşı `kernel_v0` Verum-öz-barındırmalı bildirimi | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | Çekirdek içsel (intrinsic) kayıt defteri — her `kernel_*` dağıtım girdisi | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | İçsel kanıt envanteri; yapısal durum ve sıfır kanıt ibrası | `kernel-discharged-axioms.json` |
| `--differential-kernel` | Üç yuvalı çekirdek uyumu (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | Çekirdek kayıt defteri üzerinde mutasyon özellik bulandırıcısı (fuzzer) | `differential-kernel-fuzz.json` |
| `--reflection-tower` | Teorem yeniden oynatma olmaksızın bildirilmiş ayak izleri ve sonlu yansıma tanıları | `reflection-tower.json` |
| `--codegen-attestation` | Geçiş başına kod üretimi (codegen) çekirdek ibra durumu (6 codegen geçişi) | `codegen-attestation.json` |

### 1.2 ATS-V (mimari türler) bandı {#1-2-ats-v-architectural-types-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--arch-discharges` | 46 kalıplı anti-kalıp kataloğu ve 20 ATS-V çekirdek içseli | `arch-discharges.json` |
| `--arch-coverage` | Ek açıklama yoğunluğu + eksik Shape raporu | `arch-coverage.json` |
| `--arch-corpus` | Ek açıklamalı cog'ların Yaşam Döngüsü başına envanteri | `arch-corpus.json` |
| `--counterfactual` | Shape'ler üzerinde yıkıcı olmayan senaryo bataryası | `counterfactual.json` |
| `--adjunctions` | Mimari eklenim (adjunction) tespiti (4 kanonik çift) | `adjunctions.json` |
| `--yoneda` | Belirtim §20.7 uyarınca Yoneda-denkliği denetleyicisi | `yoneda.json` |

### 1.3 Çerçeve aksiyomu + atıf bandı {#1-3-framework-axiom-citation-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--framework-axioms` | Atıf listesi — her `@framework(name, "...")` işaretçisi | stdout (`--format plain\|json`) |
| `--framework-conflicts` | Kanıtları karşılıklı tutarsız olan atıf çiftlerini tespit eder | stdout (`--format plain\|json`) |
| `--framework-soundness` | Külliyat tarafı atıf üstveri sınıflandırıcısı; başvurular kanıtları sertifikalamaz | stdout (`--format plain\|json`) |
| `--foundation-profiles` | Cog başına temel envanteri (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 işaretçi listelemesi | stdout (`--format plain\|json`) |
| `--soundness-iou` | Kabuller, doğrulanmamış başvurular, desteklenmeyen işlemler ve eksik model yargıları için ayrı sayımlarla kategoriye göre çözümlenmemiş kurallar | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | Aşağı yönlü teorem etkisi için uygulama çizgesi gezgini | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | Bağımlılık çözümlemesi, ayrı bildirilen doğrulanmamış teorem yükümlülükleri | `apply-graph.json` |
| `--bridge-discharge` | `verum_kernel::dispatch_intrinsic` üzerinden kanıt gövdesi `apply kernel_*_strict(...)` çağrı noktası yeniden oynatması | `bridge-discharge.json` |
| `--bridge-admits` | Köprü işaretçisi kabulleri + bunların atıf borç senetleri (IOU) | stdout (`--format plain\|json`) |

### 1.4 Hijyen + tutarlılık bandı {#1-4-hygiene-coherence-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--hygiene` | İfade hijyeni denetimi: her self-X `(Φ, κ, t)` olarak çarpanlarına ayrılır | stdout (`--format plain\|json`) |
| `--hygiene-strict` | Üst düzey serbest işlevleri gezer ve çarpanlarına ayrılmamış ham `self` kullanımlarını reddeder (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | Cog başına MSFS koordinat listelemesi (Temel × Katman) | stdout (`--format plain\|json`) |
| `--coord-consistency` | Cog'lar arası MSFS koordinat tutarlılığı (atıf yapılan koordinatların supremumu kapısı) | stdout (`--format plain\|json`) |
| `--no-coord` | Yalın `verum audit` üzerinde varsayılan teorem başına koordinat denetimini atlayan değiştirici | yalın `verum audit` için değiştirici |
| `--coherent` | İşlemsel tutarlılık: α/ε çift yönlü sertifika kararları | stdout (`--format plain\|json`) |
| `--epsilon` | ε-tarafı yürürlüğe koyma denetimi (Diakrisis 108.T ikiliği) | stdout (`--format plain\|json`) |
| `--proof-honesty` | 9 kategori genelinde sözdizimsel kanıt gövdesi sınıflandırması (kanıt yeniden oynatma yok); `verum_verification::contract_honesty` (`ARH-001..004`) ile eşleşir | stdout (`--format plain\|json`) |

### 1.5 Biçimler arası + dışa aktarım bandı {#1-5-cross-format-export-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC ikiliği gidiş-dönüş (round-trip) durum sınıflandırması (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | `coqc` / `lean` ile denetlenen teorem başına Coq (`.v`) ve Lean 4 (`.lean`) üretimi (`--docker` destekler) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | Gerekli yabancı arka uçlar (`Coq`, `Lean4`, `Dedukti`) genelinde biçimler arası CI katı kapısı | stdout (`--format plain\|json`) |
| `--owl2-classify` | Külliyat için OWL 2 FS ontoloji sınıflandırma çizgesi | stdout (`--format plain\|json`) |

### 1.6 Mekanizasyon ve kapsam bandı {#16-roadmap-coverage-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--htt-roadmap` | Lurie Higher Topos Theory mekanizasyon kapsamı (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Adámek–Rosický (1994) yerel sunulabilir ve erişilebilir kategori mekanizasyon kapsamı | stdout (`--format plain\|json`) |
| `--manifest-coverage` | `Verum.toml` bildirim alanı bağlama durumu (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | Çok Düzeyli Güvenlik (MLS) sınıflandırma topolojisi (sınıflandırılmış işlevler/parametreler, `@declassify` sınırları, alıcı bağlamları) | `mls-coverage.json` |
| `--verify-ladder` | Cog başına doğrulama stratejisi merdiveni listelemesi | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | Doğrulama merdiveni üzerindeki ν-sıral sayı tekdüzelik denetimi | stdout (`--format plain\|json`) |

### 1.7 Araç tarafı bandı {#1-7-tooling-side-band}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--proof-term-library` | Kanonik kanıt terimi örnekleri envanteri | `proof-term-library.json` |
| `--signatures` | Biçimler arası gidiş-dönüş köken imzaları denetimi | `signatures.json` |
| `--attribute-registry` | Derleyici öznitelik kayıt defteri dışa aktarımı (`name`, `category`, `doc`) | `attribute-registry.json` (`--format json` ile) |
| `--stdlib-layers` | Gömülü standart kütüphane katman sınıflandırması (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | Gömülü VBC kanıt arşivi teorem alındısı ve bütünlük denetimi | `proof-archive.{md,json}` |
| `--docker` | `--cross-format-roundtrip` için kapsayıcı arka uç değiştiricisi (`coqc` / `lean` araçlarını kanonik imajlarda çalıştırır) | `--cross-format-roundtrip` için değiştirici |

### 1.8 Toplayıcı {#1-8-aggregator}

| Bayrak | Doğruladığı | Çıktı |
|------|----------|--------|
| `--bundle` | Çalıştırma ve yürütülebilir dosya kimliğiyle mevcut kapı yürütme tanıları; toplu kanıt iddiası yok | `bundle.json` |

Çalıştırmaya bağlı alındılar, girdiler değişmediğinde bile ayrı çağrı
kimliklerine sahiptir. Belirlenimci anlamsal sonuçlar iki yürütmeyi
aynı çalıştırma yapmaz.

## 2. Paket toplayıcısı {#2-the-bundle-aggregator}

`verum audit --bundle` yapılandırılmış denetim kapılarını düzenler ve
bunların yürütme sonuçlarını yeni bir çalıştırma kimliği (run ID) ve
yürütülebilir dosya özeti (hash) altında kaydeder. Girdileri ve çağrısı
bağlı olmayan eski rapor dosyalarını içe aktarmaz. `checks_passed`
yapılandırılmış kapı yürütmesini raporlar; `l4_load_bearing` değeri
`false`tır. Paket, kanıt delili veya bir depodaki her teoremin örtük
bir yeniden oynatması değildir. Tam çalıştırma kanıt alındıları için
bkz. [yerel yeniden oynatma](../tooling/native-proof-replay.md).

Başarının anlamı her kapıya özgüdür. Bağımlılık çözümlemesi, üstveri
tutarlılığı, sonlu tanı örnekleri ve sertifika yeniden oynatma farklı
soruları yanıtlar. Birindeki olumlu sonuç, diğerindeki doğrulanmamış
bir yükümlülüğü ibra etmez. `verum_kernel::verdict::VerificationVerdict::StructuralOnly`, karar
toplama sırasında bu ayrımı korur.

Bir kanıt kabulü iş akışı için tam kaynak ifadeyi, açık varsayımlarını,
ayrıntılandırma alındısını ve yerel sertifika sonucunu arşivleyin. Yeşil
bir mimari denetim veya üretilen bir iskelenin başarılı harici
derlenmesi bu yapıtların yerini tutamaz.

## 3. Kapı kapı anlambilim {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — katalog kapısı {#3-1-arch-discharges-the-catalog-gate}

20 ATS-V çekirdek ibra içselini (8 temel, 4 yüzey, 4 işlemsel motor ve
4 çekişmeli kapanış içseli) dağıtır ve
[46 kalıplı katalogdaki](./anti-patterns/overview.md) tüm 46 girdiyi
(`AP-001`..`AP-046`) kararlı RFC kodları ve belgeleme URL'leriyle
listeler; çıktıyı `target/audit-reports/arch-discharges.json` dosyasına
yazar. Listelenen içsellerden herhangi biri dağıtılamazsa kapı sıfırdan
farklı bir kodla çıkar.

Cog başına anti-kalıp denetimi derleme sırasında `phase_ats_v` içinde
ve `--arch-corpus` altında tüm külliyat genelinde çalışır. ATS-V'de
**hiçbir** bastırma özniteliği ve genel bastırma geçersiz kılması
yoktur: kasıtlı geçişler tiplenmiş köprüler veya tanıklar aracılığıyla
bildirilir (bkz.
[Açık köprüler ve tanıklar](./anti-patterns/overview.md#6-suppressions-and-exceptions)).

### 3.2 `--counterfactual` — yıkıcı olmayan senaryo bataryası {#3-2-counterfactual-non-destructive-scenario-battery}

Karşı-olgusal kapı, [11 ölçütlü temel `ArchMetric` kümesiyle](./counterfactual.md)
her kanonik [`ArchProposition`](./mtac.md) çapraz çarpımını kapsayan
sentetik bir batarya çalıştırır. Her batarya girdisi şunu sorar:

> *Bu Shape verildiğinde, bir ilkeli değiştirirsek değişmez hâlâ
> sağlanır mı?*

CLI kapısı, dört `InvariantStatus` sonucunun tümünü kasıtlı olarak sınayan
sabit 5 girdili bir sabitleme bataryası çalıştırır (1. girdide `HoldsBoth`,
2. ve 3. girdilerde `HoldsNeither`, 4. girdide `HoldsAltOnly` ve 5. girdide
`HoldsBaseOnly`) ve ancak ve ancak her girdi kendi `expected_status`
değeriyle (`pin_ok: true`) eşleştiğinde başarılı olur (`load_bearing: true`).

Çıktı JSON'u her batarya girdisinin gözlenen ve beklenen `InvariantStatus`
değerini (dört kol: `HoldsBoth` / `HoldsBaseOnly` / `HoldsAltOnly` /
`HoldsNeither`) taşır; böylece denetçiler kapıyı yeniden çalıştırmadan
dört kolun tümünün canlı kaldığını doğrulayabilir.

### 3.3 `--differential-kernel` — üç yuvalı çekirdek uyumu {#3-3-differential-kernel-two-kernel-agreement}

Kanonik sertifika bataryasını **3 yuvalı**
`verum_kernel::kernel_registry::KernelRegistry::default()` kayıt
defteri üzerinden çalıştırır:

1. **`proof_checker`** (Algoritma A) — açık yerine koyma + WHNF ile çift
   yönlü tür denetimi (`verum_proof::proof_checker`,
   `verum_kernel::proof_checker` konumunda yeniden dışa aktarılır), LCF
   tarzı güvenilir taban.
2. **`proof_checker_nbe`** (Algoritma B) — kapanışlar + düzey indeksli
   alıntı (level-indexed quote) ile bağımsız değerlendirmeyle
   normalleştirme (`verum_proof::proof_checker_nbe`,
   `verum_kernel::proof_checker_nbe` konumunda yeniden dışa aktarılır).
3. **`kernel_v0`** (Yuva C) — Algoritma A etrafındaki önyükleme üstveri
   tutarlılığı sarmalayıcısı
   (`verum_kernel::kernel_registry::KernelV0Kernel`); sertifika
   kabulünün yanı sıra bildirim temizliğini, sınırlı temel ayak izini ve
   katı içsel dağıtımını denetler (bağımsız bir terim denetleme
   gerçeklemesi değildir).

Sertifika başına kapı,
`verum_kernel::kernel_registry::AgreementVerdict` yayar:

- `Unanimous` (JSON etiketi `"unanimous_accept"`) — kayıtlı tüm
  çekirdekler sertifikayı kabul eder.
- `UnanimousReject` (JSON etiketi `"unanimous_reject"`) — kayıtlı tüm
  çekirdekler reddeder (kasıtlı negatif kontrol).
- `Disagreement` (JSON etiketi `"disagreement"`) — çekirdekler
  anlaşamaz; `accepting` ve `rejecting` çekirdek adlarını listeler
  (kapıyı başarısız kılar; bir denetleyici ayrışması hatasına işaret
  eder).
- `Incomplete` (JSON etiketi `"incomplete"`) — bir denetleyici
  işlemsel olarak tamamlayamadı veya ikiden az farklı çekirdek çalıştı.

Uyum, sağlanan sertifikalarla ilgilidir. Her kaynak teoremin
ayrıntılandırılıp denetlendiği anlamına gelmez ve denetleyicilerin kendi
sağlamlığının kanıtını oluşturmaz. Bir anlaşmazlık denetimi başarısız
kılar.

### 3.4 `--differential-kernel-fuzz` — mutasyon özellik bulandırıcılığı {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

`--differential-kernel` üzerine katmanlandırılmıştır. Kanonik sertifika
listesini alır, 11 varyantlı bir mutasyon dilbilgisi (evren yükseltmeleri,
alt terim değişimleri, bağlayıcı yeniden yazımları, uygulama enjeksiyonları,
...) uygular ve her mutanı her çekirdek üzerinden çalıştırır. Özellik
değişmezi: her mutan çekirdekler arasında oybirliğiyle uyum üretir.
Herhangi bir anlaşmazlık bir çekirdek hatasıdır.

Kampanya sınırlıdır (varsayılan 500 yineleme, belirlenimci xorshift64*
tohumu), böylece anlaşmazlıklar çalıştırmalar arasında yeniden
üretilebilir.

### 3.5 `--reflection-tower` — yapısal tanılar {#3-5-reflection-tower-structural-diagnostics}

Modelin dört adlandırılmış aşamasını inceler: `Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible` ve
`AbsoluteBoundaryEmpty`. Verileri bildirilmiş kural ayak izlerinden,
sonlu tanık örneklerinden ve atıflardan oluşur.

Rapor `proof_status: "structural_only"` ve `load_bearing: false`
taşır. Pozitif aşama ve örnek sayımları tanı olarak kullanılabilir kalır;
her iki kanıt ibrası sayımı da sıfırdır. Adlandırılmış matematiksel
yükümlülüklere ilişkin hiçbir kanıt yeniden oynatılmadığı için komut
sıfırdan farklı bir çıkış kodu döndürür.

Bildirilmiş nicel (cardinal) indeksleri karşılaştırmak bir tutarlılık
sınırı oluşturmaz. Sonlu sayıda evren indeksini denetlemek evrensel
kararlılığı kanıtlamaz. Tam alan sözleşmesi için bkz.
[Yansıma kulesi](../verification/reflection-tower.md).

### 3.6 `--codegen-attestation` — geçiş başına ibra durumu {#3-6-codegen-attestation-per-pass-discharge-status}

Verum'un kod üretimi boru hattı bir geçişler zinciridir (VBC indirgeme,
SSA oluşturma, yazmaç ayırma, doğrusal taramalı yazmaç ayırma, LLVM
üretimi, makine kodu üretimi). Her geçişin yayınlanmış bir sağlamlık
değişmezi vardır (örneğin, "yazmaç ayırma program anlambilimini korur").
Kod üretimi tasdik kapısı geçiş başına şunları raporlar:

- `Discharged` — değişmezin Verum içinde yayınlanmış bir kanıtı vardır.
- `DischargedByFramework` — değişmez, kayıtlı bir çerçevedeki
  `(lemma_path, framework, citation)` atıf yapılmış bir üst akış
  kanıtıyla çözümlenmiştir.
- `AdmittedWithIou` — değişmez, yayınlanmış dış literatüre (CompCert,
  Vellvm, CompCertELF, ...) ve eşleşen bir
  `core/verify/codegen_soundness/<tag>.vr` bildirimine atıf yapan
  adlandırılmış ancak çözümlenmemiş bir borç senediyle (IOU) kabul
  edilmiştir.
- `NotYetAttested` — değişmeze yalnızca kod incelemesiyle güvenilir,
  kayıtlı bir tasdik yoktur.

`verum_kernel::codegen_attestation::manifest()` içindeki altı geçişin
tamamı literatür atıfları ve eşleşen `.vr` bildirimleriyle birlikte
`AdmittedWithIou` taşır; benzetim kanıtları mekanize edildikçe tekil
girdiler `DischargedByFramework` veya `Discharged` düzeyine ilerler.

### 3.7 `--framework-axioms` — atıf listesi {#3-7-framework-axioms-citation-roster}

Aksiyomlar, teoremler ve yardımcı teoremler üzerindeki her
`@framework(name, "citation")` işaretçisini gezer; çerçeveye göre
gruplar; yapılandırılmış envanteri üretir. Bu, projenin harici güven
sınırını *oluşturur*.

Envanteri okuyan denetçiler, projenin kanıt sağlamlığının tam olarak
hangi harici külliyatlara dayandığını atıflara göre listeleyebilmelidir.
Temel ve atıf uyumsuzlukları
[`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)
(bildirilen temel atıf yapılan `@framework` külliyatıyla çelişir) ve
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)
(kod gövdesi köprü olmadan yabancı bir temelden yapılar kullanır)
tarafından yakalanırken, `--coord-consistency` doğrulanmış ancak
`@framework(...)` atfı eksik teoremleri işaretler.

### 3.8 `--kernel-soundness` — harici kural modelleri {#3-8-kernel-soundness-external-rule-models}

`target/audit-reports/kernel-soundness/` altına kural modeli dosyaları
üretir. Bu modeller ve varsayımları ayrı olarak gözden geçirilmelidir.
Harici bir yardımcının üretilmiş bir tanımı veya aksiyomlaştırmayı kabul
etmesi, bunun Verum'un gerçeklemesini veya bir kaynak teoremi sadık
biçimde temsil ettiğini kanıtlamaz. Bu denetim, desteklenmeyen yabancı
teorem dışa aktarımlarını reddeden herkese açık `verum export` komutundan
farklıdır. Bkz. [Kanıt dışa aktarımı](../verification/proof-export.md).


## 4. JSON şeması {#4-json-schema}

Şema sürümleri tekil rapor türlerine aittir. Tüketiciler tüm denetim
komutlarının tek bir şemayı paylaştığını varsaymak yerine rapor türüne
ve desteklenen sürümüne göre yönlendirme yapmalıdır.

| Rapor | Sürüm | Kanıt otoritesi alanları |
|---|---|---|
| `--proof-honesty` | `3` | Dokuz kanıt gövdesi kategorisi genelinde sözdizimsel sınıflandırma (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); kanıt yeniden oynatma sonucu yok. Belirtim dürüstlüğü (`ARH-001` boş/varsayılan `true` önermesi, `ARH-002` boş sonkoşul/totoloji, `ARH-003` `ensures ⊆ requires` varsayım tekrarı, `ARH-004` çelişkili önkoşul) `crates/verum_verification/src/contract_honesty.rs` içinde derinlik sınırlı gezinmeyle (`MAX_ANALYSIS_DEPTH = 256`) ayrı olarak zorlanır. |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models` soyut türleme şeması türetmelerini sayar. `external_replay` değeri `not_run`dır. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` ve `implementation_correspondence`. |
| `--trust-extension-report` | `2` | Kural sınıflandırmaları, çözümlenmemiş atıflar ve nedenler. |
| `--soundness-iou` | `3` | Her tür çözümlenmemiş kural için ayrı toplamlar ve satırlar. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, pozitif tanı sayımları ve ayrı sıfır ibra sayımları. |

Uygulama çizgesi raporu, her teorem için `dependencies_resolved`
alanını `proof_status` ve `unverified_theorems` toplamından ayrı olarak
sunar. Bilinmeyen şemalar açık bir bağdaştırıcı gerektirir; eksik kanıt
durumunu sessizce başarılı sertifikasyon olarak yorumlamayın.

İçsel (intrinsic) raporlarda `computed`, `cited` ve
`needs_structural_args` kanıt kökenini açıklar. Yansıma raporlarında
`diagnostic_holds` bir gözlemi tanımlar ve `discharges: false` bunun
kanıt sınırını belirtir. Panolarda ve arşivlerde bu ayrımları koruyun.

## 5. CI entegrasyonu {#5-ci-integration}

Tipik bir CI boru hattı her PR'da ve ana dalın ucunda
`verum audit --bundle` çalıştırır:

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

Oturum açmaya değer iki kalıp:

1. **Ana daldaki her `bundle.json` dosyasını arşivleyin.**
   `bundle.json` dosyaları projenin *denetim kroniği*ni oluşturur — her
   revizyonun kararının kronolojik olarak sıralanmış bir kaydı.
   Denetçiler yalnızca en son anlık görüntüyü değil, kroniği inceler.
2. **PR'lar arasında kapı başına karar farklarını (diff) çıkarın.**
   `arch-discharges` kapısını `ok`tan `violations`a çeviren bir PR,
   mutlak ihlal sayısından daha bilgilendiricidir. CI, farkları yüzeye
   çıkarmalıdır.

## 6. İkili karar yüzeyi {#6-the-dual-verdict-surface}

Düz çıktı özlü bir geliştirici özeti verir; JSON ise inceleme ve
arşivleme için ayrıntılı gözlemleri korur. Her ikisi de sonucun
kapsamını korumalıdır. Bir kullanıcı arayüzü, yalnızca tüm tanı
bayrakları pozitif diye `structural_only` sonucunu doğrulanmış bir
rozete dönüştürmemelidir.

## 7. "Yük taşıyıcı" (load-bearing) ne anlama gelir {#7-what-load-bearing-means}

`load_bearing` alanını, onu üreten raporun sözleşmesi altında
yorumlayın. Bir mimari tutarlılık denetimi, projedeki her teoremin
kanıtı değildir. Başarılı bir yerel yeniden oynatma, bildirilen
varsayımları altında belirli bir biçimsel yargıyı tesis eder; kaynak
karşılığı ise kaynak düzeyinde sertifikasyonun ayrı bir parçasıdır.

İçsel, yansıma ve uygulama çizgesi denetimleri, adlandırılmış
matematiksel yükümlülükleri için gereken kanıt terimlerini taşımaz.
Yapısal gözlemleri yararlı kalır, ancak bir paket özeti, bir atıf veya
farklı bir ifadenin başarılı bir denetimi yoluyla kanıt otoritesi
kazanamaz.

## 8. Canlılık iğneleri — denetimin denetimi {#8-liveness-pins-the-audit-s-audit}

Doğal bir soru: *"denetim kapılarının sessizce geçmediğini nasıl
bilirim?"* Verum'un yanıtı **canlılık iğneleri**dir (liveness pins) —
kapıyı *başarısız kılmak* üzere tasarlanmış yapay girdiler. Her kapı en
az bir canlılık iğnesiyle birlikte gelir:

- `verum_kernel` birim test paketi (`crates/verum_kernel/src/kernel_registry.rs`),
  gerçek çekirdeklerin yanında yapay bir `AlwaysAcceptKernel` sabitler;
  böylece `KernelRegistry::verify_all` içindeki herhangi bir sessiz kabul
  gerilemesi CI'yı başarısız kılar (CLI `--differential-kernel` kapısı ise
  `KernelRegistry::default()` ile üç gerçek yuvayı çalıştırır:
  `proof_checker`, `proof_checker_nbe` ve `kernel_v0`).

Bu negatif kontroller, sınanan durumlarda sessiz kabulü ve bozuk
tanıları saptar. Test kanıtlarını güçlendirirler ancak denetleyici
sağlamlığının bir kanıtını oluşturmazlar veya test edilmemiş külliyat
bildirimlerini sertifikalamazlar.

## 9. Çekişmeli tanı içselleri {#9-adversarial-diagnostic-intrinsics}

İçsel kayıt defteri, ATS-V bildirimsel yüzeyine yönelik saldırı
kalıplarını ele alan denetimleri içerir. Sonuçları, ek açıklamalı
aksiyom bildirimlerinin kanıtları değil, yapısal tanılardır. Saldırı
kataloğu için bkz. [çekişmeli tehdit modellemesi](./red-team.md):

| İçsel (Intrinsic) | Kalıp | Tanı amacı |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | Her `Capability.CustomCapability(tag)` girdisinin `tag` değeri ATS-V aşamasını geçmeden önce kayıtlı olmalıdır. Sahte yüksek ayrıcalıklı yeteneklerin enjeksiyonunu engeller. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)`, `strict` bayrağından bağımsız olarak tam CVE-kapanışı gerektirir — Teorem durumu anlamsal olarak CVE+ gerektirir. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | Bir Yoneda denkliği kararı yalnızca `agreements` listesi tam kanonik 5'li listeyi kapsadığında bağlayıcıdır. Tek gözlemci uydurmasını engeller. |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` alan girdileri `<resource>/<positive_int> <unit>` ile eşleşmelidir. Biçim ihlalleri `AP-025 DeclarationDrift` olarak yüzeye çıkar. |

AT-4 (`composes_with` çözümlemesinde bileşim yolu geçişi) modül
yükleyicisine devredilmiştir; eksiksiz olması için
[çekişmeli tehdit modellemesi](./red-team.md) içinde belgelenmiştir.

Bu adların Verum bildirimleri ve karşılık gelen `dispatch_intrinsic`
kolları vardır. `crates/verum_kernel/tests/k_arch_v_alignment.rs` dahil
taraflar arası hizalama denetimleri, bu kayıt defterleri arasındaki
sapmayı tespit edebilir. Hizalama, ek açıklamalı bir teoremin kanıtını
sağlamaz: ifadesi, öncülleri ve kanıt terimi yine de gerçek doğrulama
gerektirir.

## 10. Geçişli eş çözümleme katmanı {#10-the-transitive-peer-resolution-layer}

Çoğu ATS-V denetimi *yereldir* — tek bir cog'un bildirilen şeklini
kendi gövdesine karşı inceler. İki denetim *cog'lar arası* düzeyde
çalışır: AP-019 `FoundationDowngrade` ve AP-024
`TransitiveLifecycleRegression`. Her ikisi de `composes_with` çizgesini
gezer, ancak bu gezintiler yerel denetimlerden iki şekilde ayrılır:

1. **Çizge artımlı olarak oluşturulur.** Her cog'un ayrıştırılmış
   `@arch_module(...)` şekli derlenirken kaydedilir ve oturum kapsamlı
   bir eş kayıt defteri oluşturur. Çözümleyici çalıştığında kayıtlı
   olmayan bir eş sessizce atlanır (yanlış pozitif olmaz). Tek geçişli
   mimari korunur.
2. **Gezinti derinlik duyarlıdır.** Doğrudan tek atlamalı sapma zaten
   standart eş çözümleme denetimi tarafından yakalanır. Geçişli katman
   *daha derine* — yalnızca derinlik `≥ 2` — yürür; dolayısıyla
   kesinlikle farklı bir tanı sınıfı üretir.

### 10.1 Geçişli gezgin {#10-1-the-transitive-walker}

Derinlik öncelikli bir gezgin, başlangıç cog'undan eş çizgesini
yineleyerek döngü önleme ve **32** atlamalık bir derinlik sigortasıyla
(gözlemlenen her gerçek dünya çizgesi için yeterlidir) ulaşılabilir her
cog'u ziyaret eder. Her ziyaret, kat edilen `path`i, ziyaret edilen
cog'un `shape`ini ve geçerli `depth`i taşır; çağıranlar geçişli sınıfı
yalıtmak için `depth ≥ 2` ile filtreler.

İki ilke bağdaştırıcısı gezgini kullanır:

- `resolve_transitive_lifecycle_regressions` — `Lifecycle.rank()`
  değeri başlangıç cog'ununkinden kesinlikle **daha küçük** olan
  (`Theorem(6) > ... > Retracted(0)`) herhangi bir ulaşılabilir eşi
  raporlar ve `(intermediate, terminal, regressed_lifecycle)` demetini
  yüzeye çıkarır.
- `resolve_transitive_foundation_downgrades` — `foundation` değeri
  başlangıç cog'unun temelinden farklı olan ve karşılıklı olarak
  kapsanmayan herhangi bir ulaşılabilir eşi raporlar ve `(peer,
  peer_foundation, self_foundation)` demetini yüzeye çıkarır.

Her iki bağdaştırıcı da eş kayıt defteri anlık görüntüsü üzerinde *saf
işlevlerdir* — yeniden çalıştırılabilir, belirlenimci, eşgüçlü
(idempotent).

### 10.2 Denetim boru hattına bağlama {#10-2-wiring-into-the-audit-pipeline}

Her cog'un ATS-V aşaması, oturum eş kayıt defterine karşı iki
bağdaştırıcıyı çağırarak iki yeni tanı bağlamı alanını doldurur.
Ardından düzenli AP-019 ve AP-024 yayıcıları bunları doğrudan kenar
bulgularıyla birlikte tüketir; böylece tek bir cog'un denetim raporu
hem anlık hem de geçişli ihlalleri içerir.

Öznitelik başına hızlı yol (hiçbir eş kayıt defteri mevcut
olmadığında kullanılır) bu alanları boş bırakır: cog'lar arası iddialar
yalnızca çözümlemeden önce eş çizgesinin anlık görüntüsünü alan kayıt
defteri farkındalıklı giriş noktasında desteklenir.

### 10.3 Katmanı doğrulama {#10-3-verifying-the-layer}

Taraflar arası sabitleme paketi bu katmana ayrılmış dört sabitleme içerir;
tam sözleşme için
bkz. [Taraflar arası sabitleme testleri §7](./cross-side-pin#7-transitive-peer-walker-pins).

`verum audit --arch-discharges` komutunun 20 statik `arch_intrinsics`
içselini dağıttığını ve cog başına çizgeleri gezmeden
`AntiPatternCode::full_list()` listesini saydığını unutmayın; geçişli
yaşam döngüsü ve temel çözümlemesi oturum farkındalıklı derleme
geçişleri (`phase_ats_v`) sırasında `verum_kernel::arch_transitive`
aracılığıyla çalışırken, `verum audit --arch-corpus` ayrıştırılmış
külliyat üzerinde cog başına ihlal özetlerini (`{"code", "name", "summary"}`)
raporlar.

### 10.4 Gezgini yeniden kullanma {#10-4-reusing-the-walker}

Derinlik duyarlı gezinme gerektiren cog'lar arası anti-kalıplar, döngü
önlemenin ve 32 atlamalık derinlik sınırının denetim kataloğu boyunca
tekdüze kalması için bu gezgini paylaşabilir:

- AP-018 `MissingHandoff` — doğrudan kenarlarda `exposes` içinde eksik
  olan gerekli eş yetkinliklerini inceler; ara cog'lar boyunca geçişli
  yetenek devirleri doğrudan kenar denetiminin dışındadır.
- AP-022 `CapabilityLaundering` — geçişli eş gezginini paylaşmak yerine
  ayrıcalık zinciri üzerinde kendi çok atlamalı yürüyüşünü gerçekleştirir.

Yalnızca *ilk* ihlale ihtiyaç duyan bağdaştırıcılar gezinmeyi kısa devre
yapabilir — yüksek dallanmalı (high-fanout) eş çizgeleri için yararlı
bir eniyilemedir.

## 11. Çapraz başvurular {#11-cross-references}

- [Anti-kalıp genel bakışı](./anti-patterns/overview.md) —
  `--arch-discharges` kapısının tükettiği 46 kalıplı katalog.
- [Çekişmeli tehdit modellemesi](./red-team.md) — AT-1..AT-10 saldırı
  vektörlerinin ve kapatmalarının ayrıntılı açıklaması.
- [Taraflar arası sabitleme testleri](./cross-side-pin.md) — ibra
  kataloğundaki sapmayı önleyen çekirdek ↔ Verum hizalama disiplini.
- [İşlevselleştirme yüzeyi](./operationalisation.md) — denetim
  raporlarının atıf yaptığı salt-veri yardımcıları.
- [Karşı-olgusal akıl yürütme](./counterfactual.md) —
  `--counterfactual` kapısının temel motoru.
- [Eklenimler (Adjunctions)](./adjunctions.md) — `--adjunctions` kapısı
  için tanıyıcı.
- [Doğrulama → sağlamlık kapıları](../verification/soundness-gates.md)
  — her kapının yüklem düzeyinde biçimselleştirilmesi.
- [Doğrulama → güvenilir çekirdek](../verification/trusted-kernel.md)
  — `--kernel-recheck` ve `--differential-kernel` kapılarının kendisine
  karşı doğrulama yaptığı güvenilir taban.
- [Araçlar → CLI](../tooling/cli.md) — tam `verum audit` CLI yüzeyi.

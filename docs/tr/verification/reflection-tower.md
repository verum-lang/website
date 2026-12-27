---
sidebar_position: 9
title: "Yansıtma kulesi — yapısal tanılamalar"
description: "Bildirilen evren ayak izlerini ve sonlu yansıtma örneklerini, denetlenmiş matematiksel kanıtlarla karıştırmadan verum audit --reflection-tower ile inceleyin."
slug: "/tr/docs/verification/reflection-tower"
locale: "tr"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Yansıtma kulesi {#reflection-tower}

`verum audit --reflection-tower`, bildirilen çekirdek kuralı ayak izlerini,
dört adlandırılmış yansıtma aşaması tanımlayıcısını ve evren indisleri
üzerindeki sonlu skaler örnekleri inceler. Bir tutarlılık kanıtını,
meta-sınıflandırma kararlılaşmasını, bir kardinal sınırını veya boş bir
mutlak katmanı yeniden oynatmaz. Gözlemlenen her yapısal tanılama geçerli
olduğunda bile `proof_status` her zaman `structural_only` ve `load_bearing`
her zaman `false` değerini alır.

:::caution{title="Bir kanıt kapısı olarak her zaman sıfırdan farklı çıkış verir"}
Bu denetim tarafından hiçbir matematiksel teorem yeniden oynatılmadığı için
`verum audit --reflection-tower`, `target/audit-reports/reflection-tower.json`
dosyasını yazdıktan sonra `1` durum koduyla çıkış yapar. Olumlu yapısal
tanılamalar, `structural_only` durumundaki bir raporu geçen bir kanıt
kapısına dönüştüremez.
:::

Bu ayrım raporun nasıl kullanılacağını belirler. Rapor, üstveri sapmalarını,
ayak izi tavan ihlallerini ve örneklenmiş skaler hesaplamalardaki
gerilemeleri ortaya çıkarır. Sonlu bir indis kümesinden evrensel bir teorem
kuramaz, bir kaynakça atfını kanıta dönüştüremez veya Gödel’in eksiklik
teoremlerini aşamaz.

## Hızlı başlangıç {#quick-start}

Yansıtma kulesinin aşamaları boyunca izlenen sınırlı sabit nokta kararlılık yürüyüşünü modelleyin:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Komut çağrısı {#command-invocation}

```bash
# İnsan tarafından okunabilir tanılama tablosu (JSON raporunu da yazar)
verum audit --reflection-tower

# Standart çıktıda makine tarafından okunabilir şema v4 JSON (JSON raporunu da yazar)
verum audit --reflection-tower --format json
```

Her iki kip de tam `schema_version: 4` JSON yükünü proje bildirim
dizinine göre `target/audit-reports/reflection-tower.json` konumuna yazar,
biçimlendirilmiş raporunu standart çıktıya gönderir ve ardından bu rapor
yolunu işaret eden bir tanılama ile sıfırdan farklı çıkış kodu verir.

## Dört aşamanın tanımladıkları {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage`, her biri tarihsel bir
`MsfsCitation` etiketi ve derlem yolu ile eşleştirilmiş dört adlandırılmış
aşama tanımlayıcısını kurallı sırayla korur:

| Yapıcı | Aşama adı | Aşama etiketi | Atıf etiketi | İncelenen yapısal veri | Kurulamayan şey |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Bildirilen kural başına ZFC aksiyomları ve erişilemez kardinal ayak izi (`kernel_meta_soundness_holds()`). | Çekirdek kurallarının bu varsayımlardan türetilebilir veya anlamsal olarak sağlam olduğu. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Temel ayak izi bayrağını örneklenmiş indis tanımlayıcıları (`k ∈ {0, 1, 2, 3, 7, 42}`) ve sonlu bir kararlılık yürüyüşü (`k ∈ 0..=10`) ile birlikte yeniden kullanır. | Her evren indisinde kararlılaşma veya altta yatan kuramların kategorik eşdeğerliği. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | 7 kurallı kayıt defteri genelinde `max_inaccessible_required()` değerini yapılandırılan tavanla (`<= 3`) karşılaştırır. | Tüm bir yansıtmalı kule için göreli tutarlılık teoremi. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Modelin sabit sınır bayrağını (`true`) ve tarihsel atıf yolunu kaydeder. | Kaynak ifadeyi sağlayan bir matematiksel nesnenin var olmadığı. |

`ConstructiveMetaStabilisationWitness`, `ConstructiveDischarge` ve
`discharge` içeren alanlar gibi tarihsel API adları tüketici uyumluluğu için
korunmaktadır. Bunların Boole değerleri, model tarafından adlandırılan
önermelerin sakinleri (inhabitants) değil, skaler gözlemlerdir. Yetkili
`proof_status: "structural_only"` ve `discharges: false` alanları her aşama
ve örnek girdisinde bunlara açıkça eşlik eder.

## Örneklenmiş indisler ve sonlu kararlılık yürüyüşü {#sampled-indices-and-finite-stability-walk}

`build_tower_report()` bir `ReflectionTowerReport` oluşturduğunda, altı
yeniden üretilebilir evren indisinde `discharge_at_universe_index(k)`
işlevini değerlendirir: `k ∈ {0, 1, 2, 3, 7, 42}`.

Örneklenen her `k` indisi için:

1. `synthesize_witness(k)`, `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` ve
   `b_universe_ascent_with_theory_idempotence = (k >= 1)` ile bir
   `ConstructiveMetaStabilisationWitness` oluşturur.
2. `dispatch_intrinsic` iki skaler tanılamayı değerlendirir:
   `kernel_truncate_to_level(k, 0)` ve
   `kernel_straightening_equivalence(k)`.
3. `k = 0` için `diagnostic_holds`, `base_discharges()` ile eşittir.
   `k >= 1` için `diagnostic_holds`, tanık bayraklarının ve her iki içsel
   kararın da sağlanmasını gerektirir.

Paralel olarak `walk_stability_up_to(10)`, skaler bayrakların bu sonlu aralık
boyunca değişmez kalıp kalmadığını denetlemek için `k = 1..=10` indislerini
`k = 1` tanımlayıcısıyla karşılaştırır.

## Gömülü `base_footprint` alt bloğu {#embedded-basefootprint-sub-block}

JSON raporu, `verum_kernel::zfc_self_recognition` içindeki bildirilen
7 kurallı `KernelRuleId` ayak izini `base_footprint` altına gömer:

| Kural (`KernelRuleId`) | Bildirilen ZFC aksiyomları | Bildirilen erişilemezler |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Yedi kuralın tamamında birleşim, dokuz ZFC aksiyomunun altısını (`Pairing`,
`Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`) ve iki
erişilemez düzeyi (`κ_1`, `κ_2`) kapsayarak `max_inaccessible_required: 2`
değerini verir (`3` tavanının içindedir).

## Örnek düz metin çıktısı {#sample-plain-text-output}

`verum audit --reflection-tower` çalıştırıldığında aşama tablosunu,
örneklenmiş sayısal gözlemleri, özet sayılarını ve rapor yolunu yazdırır:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Özet satırındaki kasıtlı ayrıma dikkat edin: dört aşamanın ve altı örneğin
tümü yapısal tanılamaları için `✓ yes` raporlarken, `Stages discharged: 0/4`
ve `Constructive discharges held: 0/6` sıfır yeniden oynatılmış kanıt
olduğunu doğrular.

## JSON şeması (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json`, aşağıdaki şemayı hem
standart çıktıya hem de `target/audit-reports/reflection-tower.json`
dosyasına yazar:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Şema alan başvurusu {#schema-field-reference}

| Alan | Değer / Tür | Anlamı |
|---|---|---|
| `schema_version` | `4` | Geçerli rapor şeması sürümü. |
| `discipline` | `"reflection_structure_inspection"` | Denetim disiplinini tanımlar. |
| `proof_status` | `"structural_only"` | Bu denetim tarafından hiçbir matematiksel kanıt yeniden oynatılmadı. |
| `load_bearing` | `false` | Yapısal tanılamalar belirtilen kanıt yükümlülüklerini çözmez. |
| `structurally_consistent` | `bool` | Ancak ve ancak dört aşama tanılamasının tümü sağlanıyorsa, altı örneklenmiş indisin tümü sağlanıyorsa ve `walk_stability_up_to(10)` hiçbir sapma raporlamıyorsa `true`. |
| `structurally_positive_stage_count` | `0..=4` | `diagnostic_holds == true` olan aşama sayısı. |
| `structurally_positive_sample_count` | `0..=6` | `diagnostic_holds == true` olan örneklenmiş indis sayısı. |
| `discharged_stage_count` | `0` | Kanıtla çözülmüş aşama sayısı; asla `structurally_positive_stage_count` için bir takma ad değildir. |
| `constructive_discharged_count` | `0` | Kanıtla çözülmüş örnek sayısı; asla `structurally_positive_sample_count` için bir takma ad değildir. |
| `max_inaccessible_required` | `u32` | `KernelRuleId::full_list()` genelinde bildirilen en büyük erişilemez indisi. |
| `stages[]` | 4 nesnelik dizi | Her biri `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` ve `discharges: false` taşır. |
| `constructive_discharges_at_sampled_indices[]` | 6 nesnelik dizi | İndis bazında (`0, 1, 2, 3, 7, 42`) tanık bayrakları, içsel Boole değerleri, `diagnostic_holds`, `proof_status: "structural_only"` ve `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Bildirilen 7 kural ayak izinin birleşiminin ZFC + 2 erişilemez içinde kalıp kalmadığı. |
| `base_footprint.rules[]` | 7 nesnelik dizi | Kural başına ZFC aksiyom listesi, erişilemez listesi, atıf ve tavan denetimi. |

## Uygulamalı yorumlama örnekleri {#worked-interpretation-examples}

### 1. CI içinde yapısal tutarlılığı kanıt çözümünden ayırma {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

`target/audit-reports/reflection-tower.json` dosyasını inceleyen bir CI
ardışık düzeni, yapısal sağlığı ve kanıt yetkisini ayrı alanlardan
okumalıdır:

- `structurally_consistent == true` ve
  `base_footprint.declared_footprint_within_ceiling == true`, bildirilen 7
  kurallı ayak izinin `ZFC + 2·κ` içinde kaldığını,
  `max_inaccessible_required <= 3` tavan karşılaştırmasının sağlandığını ve
  altı örneklenmiş indis ile `0..=10` kararlılık yürüyüşünün kendi içinde
  tutarlı kaldığını doğrular.
- `proof_status == "structural_only"`, `load_bearing == false` ve
  `discharged_stage_count == 0`, bir kanıt kabul kapısı için `1` çıkış
  kodunun beklendiğini doğrular: bu komut çalıştırılarak hiçbir yansıtma
  teoremi kanıtlanmamıştır.

### 2. Ayak izi tavanı veya içsel gerileme tanılaması {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

`structurally_consistent` değeri `false` değerine düşerse raporu yukarıdan
aşağıya inceleyin:

1. `base_footprint.declared_footprint_within_ceiling` alanını ve
   `base_footprint.rules[]` içindeki her kural girdisini denetleyin.
   `ZFC + 2·κ` tavanını aşan yeni eklenmiş bir kural, `REF^0`
   (`base_discharges()`) ve `REF^≥1` aşamalarını `diagnostic_holds: false`
   durumuna çevirir.
2. `max_inaccessible_required` alanını denetleyin. `3` değerinin aşılması
   `REF^ω` (`omega_bounded_discharges()`) aşamasını `diagnostic_holds: false`
   durumuna çevirir.
3. `constructive_discharges_at_sampled_indices[]` içinde
   `kernel_truncate_to_level_holds: false` veya
   `kernel_straightening_equivalence_holds: false` olup olmadığını denetleyin;
   bu durum bir ayak izi ihlalinden ziyade `verum_kernel::intrinsic_dispatch`
   içindeki bir değişikliğe işaret eder.

### 3. Neden `k = 0` için `b_* = false` iken `diagnostic_holds = true` olur {#3-why-k-0-has-b-false-while-diagnosticholds-true}

`k = 0` konumunda `b_pi_inf_inf_plus_1_equivalent` ve
`b_universe_ascent_with_theory_idempotence` tanık bayrakları tanım gereği
`false` olur; çünkü tanımlayıcı uzlaşımı pozitif indis dalını yalnızca
`k >= 1` için etkinleştirir. `base_discharges()` sağlandığında `k = 0` satırı
yine de `diagnostic_holds: true` raporlar.

## Güven sınırı {#trust-boundary}

`VerificationVerdict::StructuralOnly`, denetim birleştirmenin (örneğin
`verum audit --bundle`) olumlu yapısal tanılamaları çözülmüş kanıtlara
yükseltmesini önler. İlgisiz bir ifade için kabul edilmiş bir yerel
sertifika, kalan bu yansıtma yükümlülüklerini çözemez.

Adlandırılmış matematiksel iddialardan herhangi birini tesis etmek için
tam biçimsel ifadesini, tüm varsayımlarını ve bu ifadeye karşı denetlenmiş
bir kanıt terimini sağlayın. Yerel kanıt yolu, `verum_proof` içindeki
yerine koyma ve normalleştirme denetleyicilerini kullanarak kapalı yargıları
yeniden oynatır. Kaynak düzeyinde sertifikasyon ayrıca seçilen kaynak
bildiriminin sadık bir biçimde detaylandırılmasını gerektirir. Her iki yol da
yansıtma modelinin bayraklarından dışsal bir metateorem türetmez.

Tanılama modeli `crates/verum_kernel/src/reflection_tower.rs` içinde yaşar
(`crates/verum_kernel/src/zfc_self_recognition.rs` modülünü tüketir); CLI
serileştirmesi, rapor yayımı ve çıkış davranışı ise
`crates/verum_cli/src/commands/audit.rs` içindedir.

## İlgili dokümantasyon {#related-documentation}

- [Kanıt dürüstlüğü denetimi](./proof-honesty.md): kanıt gövdesi biçimi ve kanıt envanterleri.
- [Kanıt dışa aktarımı](./proof-export.md): kaynak karşılığı ve sertifika sınırları.
- [Güvenilir çekirdek](./trusted-kernel.md): Katman C 7 kurallı ayak izi kayıt defteri ve meta-sağlamlık yüklemi.
- [Çekirdek modül haritası](./kernel-module-map.md): ayrı doğrulama ve denetim yüzeyleri.
- [Denetim protokolü](../architecture-types/audit-protocol.md): geçit başına raporların yorumlanması.

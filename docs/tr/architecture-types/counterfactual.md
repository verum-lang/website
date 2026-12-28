---
sidebar_position: 11
title: "Karşıolgusal akıl yürütme motoru"
description: "Mimari Shape yapıları üzerinde tahribatsız 'ne olurdu?' akıl yürütmesi — temel ve alternatif kararları 11 temel metrik ve dört ilişkisel InvariantStatus sonucu üzerinden karşılaştırın."
slug: "/tr/docs/architecture-types/counterfactual"
locale: "tr"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Karşıolgusal akıl yürütme motoru {#counterfactual-reasoning-engine}

ATS-V, **tahribatsız bir karşıolgusal değerlendirici** sunar — bir cog'un
mimari şeklini temel bir karar ve alternatif bir karar altında,
hiçbir kaynak kodunu değiştirmeden, gerçeklemeler arasında geçiş
yapmadan ve çalışan derlemeyi bozmadan değerlendiren bir akıl
yürütme motorudur.

Her iki karar da saf veri olarak kalır (çekirdek tarafında `Shape`,
Verum tarafında `ModuleShape`). Motor
`crates/verum_kernel/src/arch_counterfactual.rs` dosyasında
gerçeklenir, `core/architecture/counterfactual.vr` içinde yansıtılır
ve çıktıyı `target/audit-reports/counterfactual.json` dosyasına yazan
`verum audit --counterfactual` denetim kapısı tarafından çalıştırılır.

Bu sayfa motorun dört kollu karar sonucunu, kanonik önerme ve metrik
kataloglarını, `CounterfactualReport` şemasını, boş değişmez
sağlamlık sözleşmesini ve varsayılan denetim bataryasını belgeler.

## 1. Temel kullanım senaryoları {#1-the-motivating-use-cases}

Motorun yanıtladığı üç somut mimari soru.

### 1.1 *"Bu değişmez kırılgan mı?"* {#1-1-is-this-invariant-fragile}

Bir cog, bir `CounterfactualPair` içinde kararlılık değişmezleri
bildirir — örneğin bir arka uç kararından (`use_pgsql`) alternatif bir
karara (`use_sqlite`) geçerken temelinin değişmeden kaldığını
(`FoundationStable`) ve dışa açılan yeteneklerinin bozulmadığını
(`PublicApiUnchanged`) belirtir.

Motor, bildirilen her `ArchProposition` öğesini `(base_shape, alt_shape)`
çiftinin tamamında değerlendirir, her sonucu dört `InvariantStatus`
kolundan birine sınıflandırır ve `overall_stable` özelliğinin sağlanıp
sağlanmadığını raporlar.

### 1.2 *"Alternatif bir karar altında hangi metrikler değişir?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

Mühendis, bir depolama, ağ veya çerçeve değişikliğine kesin olarak
karar vermeden önce alternatif şekli oluşturur ve onu 11 metrikli
temel `ArchMetric` kataloğu üzerinden temel şekille karşılaştırır.
Motor her iki şekil üzerinde her metriği yansıtır, her `diverges: true`
girdisini işaretler ve hiçbir gerçeklemeyi örneklemeksizin
`diverging_metric_count` sayısını hesaplar.

### 1.3 *"Karşıolgusal değerlendiricinin kendisi etkin kalıyor mu?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Şüpheci bir gözden geçirici, karşıolgusal kapının farklı karar
sonuçlarını sessizce tek bir geçer kolda çökertip çökertemeyeceğini
sorar. `verum audit --counterfactual` kapısı, dört `InvariantStatus`
kolunun tamamını (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`) sınayan beş girdili bir sağlamlık bataryası çalıştırır.
Çekirdek motorundaki kol yönlendirmesi saparsa, en az bir girdi
sabitlemesinde başarısız olur ve kapı sıfır olmayan çıkış koduyla sonlanır.

## 2. Dört kollu karar sonucu {#2-the-four-arm-verdict}

`(base_shape, alt_shape)` çifti boyunca değerlendirilen her kararlılık
değişmezi için motor dört `InvariantStatus` varyantından birini üretir:

| Karar sonucu | Tanı etiketi | Anlamı |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | Önerme hem temel hem de alternatif şekil altında geçerlidir. Karşıolgusal kararlılığı (`is_stable() == true`) sağlayan **tek** kol budur. |
| **`HoldsBaseOnly`** | `holds_base_only` | Önerme yalnızca temel şekil altında geçerlidir ve alternatif altında bozulur — mimari bu değişim altında kırılgandır. |
| **`HoldsAltOnly`** | `holds_alt_only` | Önerme yalnızca alternatif şekil altında geçerlidir, temel altında geçerli değildir — geçiş yapmak özelliği sonradan ekleyeceğinden kararlı değil karara bağımlıdır. |
| **`HoldsNeither`** | `holds_neither` | Önerme her iki şekil altında da başarısız olur ya da ilişkisel bir değişmez (`FoundationStable` / `PublicApiUnchanged`) temel ile alternatif arasında sapar. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

Kararlılık kesinlikle ilişkisidir: `overall_stable`, ancak ve ancak
`invariant_evaluations` boş değilse ve **her** girdi `HoldsBoth`
olarak değerlendiriliyorsa `true` olur. `core/architecture/counterfactual.vr`
içindeki `invariant_status_uniqueness_pin()` sağlamlık sabitlemesi
(`crates/verum_kernel/src/arch_counterfactual.rs` içindeki
`architectural_pin_only_holds_both_is_stable` ile yansıtılır),
`HoldsBoth` varyantının kararlı olan tek kol olmasını zorunlu kılar.

## 3. İlkel türler — `ArchProposition` ve `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

Motor, iki kanonik enum ve `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`) içindeki
`CounterfactualPair` girdi kaydı üzerinde çalışır:

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — sembolik değişmezler {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (`core/architecture/mtac.vr` ve
`crates/verum_kernel/src/arch_mtac.rs` içinde tanımlıdır) dört
kanonik varyanta sahiptir:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (`"has_capability"` etiketi,
  çekirdekte `HasCapability { capability_tag }`): `shape.exposes`
  veya `shape.requires` içindeki herhangi bir yeteneğin
  `capability_tag(c)` / `c.tag()` aracılığıyla `capability_tag`
  ile eşleşip eşleşmediğini denetler. Her iki şekil üzerinde
  bağımsız değerlendirildiği için dört `InvariantStatus` kolunun
  tamamını üretebilir.
- **`FoundationStable`** (`"foundation_stable"` etiketi): çift
  üzerinde ilişkisel denetim — `base_shape.foundation == alt_shape.foundation`
  olduğunda `HoldsBoth`, aksi halde `HoldsNeither`.
- **`PublicApiUnchanged`** (`"public_api_unchanged"` etiketi): çift
  üzerinde ilişkisel denetim — `base_shape.exposes == alt_shape.exposes`
  olduğunda `HoldsBoth`, aksi halde `HoldsNeither`.
- **`CustomProposition(description)`** (`"custom"` etiketi,
  çekirdekte `Custom { name }`): yerleşik çekirdek
  değerlendiricisi olmayan genişletilebilirlik kolu; `proposition_holds`
  ihtiyatlı bir biçimde `false` (`HoldsNeither`) döndürür.

### 3.2 `ArchMetric` — nicel temel ölçüm seti {#3-2-archmetric-quantitative-baseline}

`ArchMetric`, bir `Shape` / `ModuleShape` yapısından sayısal veya
kategorik ölçümleri bir `MetricValue` değerine yansıtır (Verum
tarafında `IntegerMetric(Int)` / `FloatMetric(Float)` /
`CategoricalMetric(Text)` / `UnknownMetric`; çekirdek tarafında
`Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`).

Çağırıcı `evaluate_counterfactual` işlevine boş bir metrik dilimi
geçtiğinde, motor kanonik **11 metrikli temel ölçüm setini**
(`ArchMetric::baseline_set()`) çalıştırır:

| Varyant | Tanı etiketi | `Shape` / `ModuleShape` üzerinden yansıtılan değer |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `exposes` + `requires` içindeki `Capability.Read` girdileri |
| `WriteCapabilityCount` | `write_capability_count` | `exposes` + `requires` içindeki `Capability.Write` girdileri |
| `NetworkCapabilityCount` | `network_capability_count` | `exposes` + `requires` içindeki `Capability.Network` girdileri |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `shape.strict` `true` ise `1`, aksi halde `0` |

On ikinci genişletilebilir varyant olan `CustomMetric(Text)` (çekirdekte
`Custom { name }`, `"custom"` etiketi), kendi kendini barındıran
analiz için bir genişletme kancası olarak `UnknownMetric` /
`MetricValue::Unknown` değerine yansıtılır.

Her `MetricComparison`, `MetricValue::equivalent` kullanarak `base`
ve `alt` değerlerini karşılaştırır ve `diverges: !base.equivalent(&alt)`
değerini atar.

## 4. `CounterfactualReport` şeması {#4-the-counterfactualreport-schema}

`evaluate_counterfactual` çağrılarının tamamı bir `CounterfactualReport`
döndürür (`core/architecture/counterfactual.vr` ve
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

`schema_version: 1` ile serileştirildiğinde bir `CounterfactualReport`
aşağıdaki JSON düzenine sahip olur (burada ek açıklamasız bir şekil,
`Capability.Read(ResourceTag.Logger)` açan bir şekille karşılaştırılmaktadır):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

`verum audit --counterfactual` CLI komutu, `target/audit-reports/counterfactual.json`
dosyasına `schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` ve `entries`
(her batarya durumu için `entry`, `pair_name`, `base_decision`,
`alt_decision`, `expected_status`, `observed_statuses`,
`diverging_metric_count`, `overall_stable`, `metric_comparisons`,
`invariant_evaluations`, `pin_ok` ve `schema_version` alanlarını
taşıyan birer nesne) alanlarını içeren bir dış rapor zarfı yazar.

## 5. Boş değişmez işleme {#5-empty-invariant-handling}

`pair.stability_invariants` boş olduğunda motor, kanıt yokluğundan
olumlu bir kararlılık sonucu sentezlemeyi reddederek
`invariant_evaluations: []` ile birlikte **`overall_stable: false`**
değerini atar.

Her iki taraf da bu sözleşmeyi zorunlu kılar:

- Çekirdek tarafı (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  `report_no_invariants_is_unstable_by_default` ile sabitlenmiştir.
- Verum tarafı (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)`, `r.invariant_evaluations.len() == 0`
  olduğunda `false` döndürür; `empty_invariants_unstable_pin()` ile
  sabitlenmiştir.
- Anti-örüntü kataloğu: boş bir `stability_invariants` listesiyle
  `CounterfactualPair` göndermek
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)
  tetikler.

## 6. Beş girdili varsayılan test bataryası {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`),
her `InvariantStatus` kolunu sabitlemek için 11 metrikli temel
ölçüm setine (`ArchMetric::baseline_set()`) karşı beş girdili sentetik
bir test bataryası çalıştırır:

| # | Batarya girdisi | `pair_name` | Değişmez(ler) | Beklenen durum |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` ve `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (boş `exposes` ve `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (boş ve `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` ve boş) | `holds_base_only` (`HoldsBaseOnly`) |

Dört `InvariantStatus` kolunun tamamı sınanır. Her girdi, motorun
gözlenen durumunun `expected_status` ile eşleştiğini (`pin_ok: true`)
doğrular; `load_bearing` yalnızca bataryadaki her girdi sabitlendiğinde
`true` olur.

## 7. Bir `HoldsBaseOnly` raporunu okuma {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (ve simetrik karşılığı `HoldsAltOnly`), mimari bir
özelliğin hangi kararın seçildiğine bağlı olduğuna işaret eder:

1. Hangi `ArchProposition` öğesinin `HoldsBaseOnly` veya `HoldsAltOnly`
   döndürdüğünü (ve `overall_stable` değerinin `false` olmasına yol
   açtığını) görmek için `CounterfactualReport` içindeki
   `invariant_evaluations` alanını inceleyin.
2. `base_decision` ile `alt_decision` arasında tam olarak hangi yetenek
   sayılarının, sınır değişmezlerinin, bileşim derecesinin, tabakanın,
   CVE derecesinin veya katılık bayrağının değiştiğini görmek için
   `diverges: true` olan `metric_comparisons` girdilerini ve
   `diverging_metric_count` değerini inceleyin.
3. Bağımlılığın kasıtlı olup olmadığına karar verin:
   - **Kasıtlı** — yetenek veya API yüzeyi gerçekten tek bir dala
     aittir; kararı mimari kayıtta açık tutun.
   - **Kazara** — alternatif şekli hizalayın (veya dışa açılan/gereken
     yetenek yüzeyini daraltın) ve bildirilen her kararlılık değişmezi
     `HoldsBoth` raporlayana kadar yeniden değerlendirin.

## 8. Özel karşıolgusal senaryolar {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` yerleşik beş girdili sağlamlık
bataryasını çalıştırır; `verum.toml` dosyasından özel senaryo
tabloları yüklemez. Özel karşıolgusal karşılaştırmalar çekirdek
motoruna karşı programatik olarak oluşturulur veya Verum tarafı
veri yansımasıyla temsil edilir:

- **Tek çift (çekirdek):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — `metrics` için `&[]` geçmek 11 temel metriğin tamamını otomatik
  olarak değerlendirir.
- **Çok alternatifli toplu işlem (çekirdek):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — tek bir temel şekli `(alt_name, alt_shape)` çiftlerinden oluşan
  bir dilime karşı değerlendirir ve `pair_name` alanı
  `"{pair_name}::{alt_name}"` biçiminde biçimlendirilmiş olmak üzere
  her alternatif için bir `CounterfactualReport` döndürür.
- **Verum tarafı analiz yüzeyi:** `core.architecture.counterfactual`
  modülü `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`,
  saf veri yüklemlerini (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) ve
  `@kernel_discharge("kernel_arch_counterfactual_engine")` köprü
  aksiyomu `kernel_arch_counterfactual_engine` öğesini dışa açar.

## 9. Dağıtım tablosu — değişmez yüklemleri {#9-the-dispatch-table-invariant-predicates}

`crates/verum_kernel/src/arch_counterfactual.rs` içindeki değişmez
değerlendirmesi, `evaluate_invariant` içinde dört `ArchProposition`
varyantı üzerinden statik olarak dağıtım yapar (şekil başına yüklemler
için `proposition_holds` tarafından desteklenir):

| `ArchProposition` varyantı | `evaluate_invariant` içindeki değerlendirme kuralı | Olası `InvariantStatus` sonuçları |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | Eşitse `HoldsBoth`, farklıysa `HoldsNeither` |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | Eşitse `HoldsBoth`, farklıysa `HoldsNeither` |
| `HasCapability(tag)` | `proposition_holds` her şekil üzerinde `exposes ∪ requires` içinde `c.tag() == tag` olup olmadığını denetler | Dört kolun tamamı (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Yerleşik değerlendirici yok (`proposition_holds` her iki şekil üzerinde `false` döndürür) | `HoldsNeither` |

Verum tarafında `core/architecture/counterfactual.vr`, eşleşen saf
veri etiketi ve sağlamlık yardımcılarını sağlar; bunlardan yedisi
doğrudan `crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki
`pin_counterfactual_helpers_present` ile sabitlenmiştir:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` de bu yedi sabitlenmiş
yardımcının yanında `core/architecture/counterfactual.vr` içinde
tanımlıdır.)

## 10. Çapraz başvurular {#10-cross-references}

- [Anti-örüntü genel bakışı](./anti-patterns/overview.md) — `AP-028 CounterfactualBrittleness`
  dahil 46 örüntülük tam katalog.
- [Bitişimler (Adjunctions)](./adjunctions.md) — tersinir mimari
  yeniden düzenlemeleri (`F ⊣ G`) sınıflandıran eşlikçi çözümleyici.
- [MTAC](./mtac.md) — `CounterfactualPair`, `Decision` ve
  `ArchProposition` öğelerini tanımlayan kipsel-zamansal sözlük.
- [Denetim protokolü](./audit-protocol.md) — kapı çalıştırıcısı ve
  `verum audit --counterfactual` tümleştirmesi.
- [Doğrulama → sağlamlık kapıları](../verification/soundness-gates.md)
  — denetim kapıları genelinde yüklem düzeyinde biçimselleştirme.

---
sidebar_position: 12
title: "Mimari eşlenikler"
description: "Çözümleyicinin mimari yeniden düzenlemelerde tanıdığı dört kanonik eşlenik: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/tr/docs/architecture-types/adjunctions"
locale: "tr"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Mimari eşlenikler {#architectural-adjunctions}

Mimari anlamda bir **eşlenik (adjunction)**, `F: Old → New` ⊣ `G: New → Old` biçiminde bir yeniden düzenleme funktorları çiftidir — yani ters eşdeğeriyle eşleştirilmiş ileri yönlü bir dönüşüm ile hangi önermelerin korunduğunu ve kazanıldığını gösteren açık bir tanık (witness). ATS-V eşlenik çözümleyicisi, önce/sonra modül şekillerinden dört kanonik çifti (ve kullanıcı tarafından bildirilen özel eşlenikleri) tanır ve koruma ile kazanım iddialarını her iki şekle göre denetler.

Çözümleyici çekirdek tarafında `crates/verum_kernel/src/arch_adjunction.rs` içinde, Verum tarafındaki veri aynası ise `core/architecture/adjunction.vr` içinde uygulanmıştır ve `verum audit --adjunctions` denetim kapısı tarafından çalıştırılır.

## 1. Dört kanonik eşlenik {#1-the-four-canonical-adjunctions}

| Sol eşlenik (`Forward`) | Sağ eşlenik (`Backward`) | Şekil farkı tanıyıcısı (`Forward` yönünde) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `foundation` ve `stratum` değişmeden `after.exposes.len() <= before.exposes.len()` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

`direction` değeri `RefactoringDirection.Backward` olduğunda sınıflandırıcı, tanıyıcıları çalıştırmadan önce `(before_shape, after_shape)` çiftini yer değiştirir; böylece bir eşlenik çiftinin her iki ayağı da aynı `CanonicalAdjunction` varyantına eşlenir. Tanıyıcılar öncelik sırasıyla sınanır: `StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`, `SpecialiseGeneralise` ve dört kanonik farktan hiçbiri eşleşmediğinde son olarak `CustomAdjunction(name)`.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Koruma ve kazanım kapsamı {#2-preservation-and-gain-coverage}

Her `Refactoring`, önceki ve sonraki `ModuleShape` değerlerini (`core.architecture.mtac` içindeki) bir `AdjunctionWitness` ile eşleştirir:

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

`analyze_refactoring`, her yeniden düzenleme için dört denetim çalıştırır:

1. **Sınıflandırma** — bir `CanonicalAdjunction` (veya özel etiket) seçmek için önce/sonra şekil farkını inceler.
2. **Eşlenik çifti doğrulaması** — `is_adjoint_of` altında `(forward_name, backward_name)` yapısal ayna eşitliğini denetler (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`). Başarısızlık `AdjunctionVerdict.BrokenAdjointPair` sonucunu üretir.
3. **Koruma kapsamı (`PreservedCoverage`)** — `witness.preserved` içindeki her `ArchProposition` öğesini `before_shape` ve `after_shape` ile karşılaştırarak denetler:
   - `FoundationStable`, `before.foundation == after.foundation` olmasını gerektirir.
   - `PublicApiUnchanged`, `before.exposes == after.exposes` olmasını gerektirir.
   - `HasCapability` ve özel önermeler, önermenin her iki şekilde de geçerli olmasını gerektirir (`held_before && held_after`).
   Korunduğu iddia edilen herhangi bir önerme başarısız olursa hüküm `AdjunctionVerdict.PreservationFailure` olur.
4. **Kazanım kapsamı (`GainedCoverage`)** — `witness.gained` içindeki her `ArchProposition` öğesini denetler ve `!held_before && held_after` olmasını gerektirir. Kazanıldığı iddia edilen herhangi bir özellik önceden zaten doğruysa veya sonrasında sağlanmıyorsa hüküm `AdjunctionVerdict.GainClaimFailure` olur.

Tüm denetimler geçtiğinde hüküm boş bir `diagnostics` listesiyle `AdjunctionVerdict.Accepted` olur.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract eşleniği bileşim derecesindeki azalmayı izler:

- **Inline** (`Forward`) — yardımcı cog'ları çağırana soğurur; böylece `after.composes_with` küçülür (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — mantığı yardımcı cog'lara ayırır; böylece `composes_with` yeniden çıkarılan eş listesine doğru büyür.

**Tipik tanık**: `forward_name: "inline"`, `backward_name: "extract"`, `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**İşlenmiş örnek**:

```verum
// ÖNCE — çağıran my_app.format.user ile bileşir
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// SONRA — yardımcı modül my_app.dashboard içine satıriçi (inline) edildi
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

`composes_with` bir ortaktan sıfıra düştüğü ve `foundation` ile `exposes` birebir aynı kaldığı için çözümleyici bu adımı `InlineExtract` (`inline_extract`) olarak sınıflandırır ve `Accepted` döndürür:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise eşleniği, kararlı bir temel (`foundation`) ve tabaka (`stratum`) altında arayüz daraltmasını izler:

- **Specialise** (`Forward`) — `foundation` ve `stratum` değişmeden (ve `preserves` / `composes_with` sayıları daha yüksek öncelikli bir tanıyıcıyı tetiklemeden) `exposes` alanını korur veya daraltır (`after.exposes.len() <= before.exposes.len()`).
- **Generalise** (`Backward`) — aynı `foundation` ve `stratum` altında `exposes` alanını daha genel yetkinlik yüzeyine geri genişletir.

`SpecialiseGeneralise`, sınıflandırıcı önceliğinde `StrengthenWeaken`, `DecomposeCompose` ve `InlineExtract` sonrasında yer aldığı için `preserves` veya `composes_with` alanlarını da değiştiren bir adım daha özgül yapısal fark altında sınıflandırılır.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose eşleniği modüllerin bölünmesini ve birleştirilmesini izler:

- **Decompose** (`Forward`) — bir cog'u alt cog'lara böler; böylece `after.composes_with.len() > before.composes_with.len()` olur.
- **Compose** (`Backward`) — alt cog'ları yeniden birleştirerek bileşim derecesindeki artışı tersine çevirir.

`Backward` ayağı (Compose) çalıştırılırken sınıflandırıcı şekil farkını sınamadan önce `(before_shape, after_shape)` çiftini yer değiştirir; böylece hem bölme hem de onun tersi olan birleştirme `DecomposeCompose` (`decompose_compose`) olarak sınıflandırılır.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken eşleniği `ModuleShape.preserves` içindeki bildirilen sınır değişmezlerini izler:

- **Strengthen** (`Forward`) — `preserves` alanına bir veya daha fazla `BoundaryInvariant` girdisi ekler (`after.preserves.len() > before.preserves.len()`, örneğin `BoundaryInvariant.AllOrNothing` veya `BoundaryInvariant.AuthenticatedFirst` eklemek).
- **Weaken** (`Backward`) — bildirilen değişmezleri `preserves` alanından kaldırır.

`StrengthenWeaken`, `classify_refactoring` içinde en yüksek önceliğe sahiptir. Diğer üç kanonik çift gibi aynı dört kollu `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`) üzerinden değerlendirilir: `witness.preserved` içinde korunmayan bir önerme iddia edilirken şekli zayıflatmak `PreservationFailure` üretir.

## 7. Denetim kapısı çıktısı {#7-the-audit-gate-output}

`verum audit --adjunctions`, dört kanonik tanıyıcının her birini (`inline_extract`, `specialise_generalise`, `decompose_compose`, `strengthen_weaken`), bir negatif kontrolü (`preservation_failure_pin`; burada `foundation` `FoundationStable` altında `ZfcTwoInacc` değerinden `Hott` değerine kayar ve mutlaka `preservation_failure` üretmelidir) ve iki adımlı bir zincir bileşimi sabitlemesini (`chain_composition`) kapsayan altı girdili bir doğrulama bataryası çalıştırır. Çıktıyı `target/audit-reports/adjunctions.json` dosyasına yazar:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Komut, `preservation_failure_pin` negatif kontrolü de dâhil olmak üzere bataryadaki her sabitleme beklenen kanonik sınıflandırması veya hükmüyle eşleştiğinde ve ancak o zaman (`load_bearing: true`) başarılı olur. Herhangi bir sabitleme başarısız olursa komut sıfır olmayan bir çıkış koduyla sonlanır.

## 8. Eşlenik zincirleri {#8-adjunction-chains}

Eşlenikler ardışık olarak bileşir: eğer `F ⊣ G` ve `F' ⊣ G'` ise, o hâlde `(F ∘ F') ⊣ (G' ∘ G)` olur. Çok adımlı bir dizi `RefactoringChain` ile temsil edilir ve `analyze_chain` tarafından çözümlenir:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted`, `step_analyses` **boş olmadığında** ve her adımın hükmü `AdjunctionVerdict.Accepted` olduğunda ve yalnızca o zaman `true` değerini alır. Adım yokluğunun geçerli bir zincir gibi geçememesi için boş zincirler reddedilir (`empty_chain_rejected_pin`).

## 9. Bu neden önemlidir {#9-why-this-matters}

Yeniden düzenlemeleri açık, türlenmiş dönüşümler hâline getirmek mimari değişiklikleri denetlenebilir eserlere dönüştürür:

1. **Koruma iddiaları şekillere karşı sınanır.** Modülün `foundation` veya `exposes` yüzeyini kaydırırken `FoundationStable` veya `PublicApiUnchanged` iddiasında bulunan bir yeniden düzenleme `PreservationFailure` ile başarısız olur.
2. **Kazanım iddiaları boş olamaz.** Bir yetkinliği (`HasCapability`) kazandığını iddia eden bir yeniden düzenleme yalnızca yetkinlik önceden yoksa ve sonrasında mevcutsa geçer; aksi hâlde `GainClaimFailure` ile başarısız olur.
3. **Tek yönlü değişiklikler işaretlenir.** Eşleşen bir eşlenik karşıtı olmadan bildirilen yeniden düzenlemeler [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) olarak yüzeye çıkar.

## 10. Çapraz başvurular {#10-cross-references}

- [Karşı-olgusal akıl yürütme](./counterfactual.md) — alternatif şekiller boyunca mimari önermelerin tahribatsız değerlendirilmesi.
- [MTAC](./mtac.md) — eşlenik çözümleyicisiyle paylaşılan `AdjunctionWitness`, `ArchProposition` ve kipli-zamansal ilkeller.
- [Denetim protokolü](./audit-protocol.md) — `--adjunctions` kapı yürütücüsü.
- [Anti-kalıp genel bakışı](./anti-patterns/overview.md) — `AP-029 MissedAdjoint` dâhil 46 kalıplık katalog.

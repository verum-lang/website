---
sidebar_position: 12
title: "Kipsel-Zamansal Mimari Hesaplama (MTAC)"
description: "Mimari kararların NE ZAMAN alındığı, KİM tarafından gözlemlendiği ve HANGİ kip altında geçerli olduğu üzerine akıl yürütme. Altı MAL işleci, beş kanonik gözlemci, altı anti-örüntü."
slug: "/tr/docs/architecture-types/mtac"
locale: "tr"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Kipsel-Zamansal Mimari Hesaplama (MTAC) {#modal-temporal-architectural-calculus-mtac}

Statik mimari türlendirme *şu anda neye izin verildiğini* yanıtlar.
Gerçek sistemler ayrıca *bu karar ne zaman alındı?*, *kim tarafından
gözlemleniyor?* ve *hangi kip altında geçerli?* sorularına da yanıt
gerektirir. **Kipsel-Zamansal Mimari Hesaplama (MTAC)**, ATS-V’nin
dallanan zamana, mimari kararlara, Yoneda gözlemcilerine ve
kipsel/zamansal nitelemeye uzanan genişlemesidir.

Klasik statik gösterimler mimariyi şekil uzayında tek bir nokta
olarak ele alır. MTAC ise mimariyi bir funktor olarak ele alır:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC, `core.architecture.mtac` içine (`crates/verum_kernel/src/arch_mtac.rs`
modülünü yansıtarak) *ne* sorusundan ziyade *ne zaman*, *hangi karar
dalı altında* ve *hangi gözlemci için* sorularını içeren özel bir
anti-örüntü sınıfını zorunlu kılan temel yapı taşları ekler. Altı
MTAC anti-örüntüsü (`AP-027` .. `AP-032`) bu katmanda yer alır.

Bu sayfa temel yapı taşlarını, beş kanonik gözlemciyi, altı Kipsel
Mimari Mantık (MAL) işlecini ve denetim kapılarının bunları nasıl
tükettiğini ele alır.

## 1. Neden zamansal/kipsel bir katman? {#1-why-a-temporal-modal-layer}

Saf statik türlendirmenin yakalayamadığı üç somut hata sınıfı:

### 1.1 Zamansal tutarsızlık {#1-1-temporal-inconsistency}

Bir cog’un mimari özellikleri örneklenen zaman noktaları boyunca
kararlı kalamaz. `t₀` anında geçerli olan şey `t₁` anında sapar.

Örnek: bir cog’un `temporal_samples` alanı açık bir temel köprüsü
olmadan `TimePoint.Now` noktasında `Foundation.Hott` ve
`TimePoint.Future(...)` noktasında `Foundation.Cubical` kaydeder —
yörünge boyunca `Always(FoundationStable)` değişmezi başarısız olur.

Bu, [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027)
durumudur.

### 1.2 Karşı-olgusal kırılganlık {#1-2-counterfactual-brittleness}

Karşı-olgusal bir karar çifti, açık kararlılık değişmezleri
olmadan (`stability_invariants: []`) bildirilir veya bir kararlılık
değişmezi değiştokuşun yalnızca tek dalında geçerli olur
(`HoldsBaseOnly` / `HoldsAltOnly`).

Örnek: iki aktarım veya temel seçimi arasındaki bir değiştokuşu,
değiştokuştan sağ çıkması gereken `ArchProposition` öğelerini
(`PublicApiUnchanged` veya `FoundationStable` gibi) bildirmeden
değerlendirmek, kanıt yokluğundan kararlılık iddia etmektir.

Bu, [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)
durumudur.

### 1.3 Evrensel özellik ihlali {#1-3-universal-property-violation}

Tekillik tanığı olmadan bir evrensel özellik tekillik iddiası
yapılır (`claimed_universal_property` ayarlanmış ancak
`uniqueness_witness: None`). Tanığı sergilemeden cog, Yoneda-kanonik
bir model olarak hizmet edemez.

Örnek: bir cog, tekilliği kanıtlayarak kapatan `uniqueness_witness`
tanımlayıcısını sağlamadan bir çarpanlara ayırma için evrensel
özellik tekillik güvencesi iddia eder.

Bu, [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030)
durumudur.

## 2. MTAC temel yapı taşı kümesi {#2-the-mtac-primitive-set}

Verum’un `core.architecture.mtac` modülü (`verum_kernel::arch_mtac`
modülünü yansıtarak) kanonik MTAC türlerini tanımlar:

```verum
public type TimePoint is
    | Past(Int)              // Unix-epoch saniyesi (somut geçmiş)
    | Now                    // Şimdiki an
    | Future(Int)            // Öngörülen zaman damgası
    | Counterfactual(Text);  // Alternatif tarih dalı etiketi

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // tür
    | PeerCog(Text)          // modül_yolu
    | Stakeholder(Text)      // rol
    | Auditor(Text)          // denetim_türü
    | Adversary(Text);       // tehdit_modeli

public type ArchProposition is
    | HasCapability(Text)    // yetki_etiketi
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // pencere_saniyesi

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` doğrusal olmayan bir kısmi sıralama oluşturur (katı bir
tam sıralama değildir): `time_point_precedes` işlevi `Past(a) <=
Past(b) < Now < Future(c) <= Future(d)` biçiminde sıralar; buna
karşılık farklı `Counterfactual(branch)` etiketleri karşılaştırılamaz
(`time_counterfactual_branches_isolated()`).

Çekirdek tarafında (`verum_kernel::arch_mtac`), `ModalAssertion::Counterfactual`
ve `ArchProposition::Custom` aynı etiketlerle (`"counterfactual"`
ve `"custom"`) eşleşen adlandırılmış struct alanları kullanır ve
her iki taraf arasında `crates/verum_kernel/tests/k_arch_v_alignment.rs`
ile sabitlenmiştir.

## 3. Beşli gözlemci kümesi {#3-the-five-roster-observer-set}

MTAC’nin beş kanonik gözlemci türü tüketici niteliktedir ve
`observer_full_canonical_roster()` tarafından döndürülür (boyutu
`observer_roster_size_invariant()` ile 5’e sabitlenmiştir). Mimariye
uygulanan algoritmik Yoneda lemması gereği bir cog’un `ModuleShape`’i,
beş gözlemcinin tümüne olan izdüşümleriyle tekil olarak karakterize
edilir (bkz. `core.architecture.yoneda.ShapeObservation`):

| Gözlemci | Etiket | İzdüşüm yüzeyi |
|----------|--------|----------------|
| **`EndUser(kind)`** | `end_user` | Genel arayüz: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Bileşim üyeliği + sınır yetkileri (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Dağıtım düzeyinde profil: `at_tier`, `foundation`, `lifecycle`, kalıcılık yetkileri. |
| **`Auditor(audit_kind)`** | `auditor` | Tam `ModuleShape` izdüşümü (en katı gözlemci). |
| **`Adversary(threat_model)`** | `adversary` | Saldırı yüzeyi: `exposes` + giden ağ / yürütme yetkileri. |

Gözlemciler bir çalışma zamanı izin sistemi *değildir* — Yoneda
eşdeğerliği ve denetim atfı için kullanılan temsil edilebilir
funktor izdüşümleridir. Bir yeniden düzenleme, yalnızca tam 5’li
listedeki her gözlemci mutabık kaldığında Yoneda-eşdeğerdir (`AT-3`
kapanışı `kernel_arch_yoneda_canonical_roster_complete`, seçilmiş alt
kümeleri reddeder).

Denetim günlüğü düz metinlerindeki gözlemci-düzlem uyuşmazlıkları,
CVE-AH bandının
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
ihlalince yakalanır; bu, bir gözlemci rolü çelişen bir düzlemde
iddiada bulunduğunda tetiklenir (örneğin, bir `EndUser` gözleminin
denetçi veya mimari-yasa düzleminde bir iddia ileri sürmesi). Bu,
ters eşleniği olmadan bildirilen mimari yeniden düzenlemelerde
tetiklenen [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)
ihlalinden ayrıdır.

## 4. Altı kipsel işleç {#4-the-six-modal-operators}

Altı `ModalAssertion` işleci **Kipsel Mimari Mantığı (MAL)**
oluşturur — iki S4/S5 kipsel işlecini, üç LTL zamansal işlecini ve
bir karşı-olgusal koşul işlecini birleştirir:

| İşleç | Gösterim | Sınıflandırma | İşlemsel anlam |
|-------|----------|---------------|----------------|
| `Necessity(A)` | `□ A` | Kipsel (`modal_is_modal`) | `A`, olası her gelecek / karar dalında geçerli olmalıdır. |
| `Possibility(A)` | `◇ A` | Kipsel (`modal_is_modal`) | `A`, en az bir olası gelecek / karar dalında geçerlidir. |
| `Eventually(A)` | `◇F A` | Zamansal (`modal_is_temporal`) | `A`, gelecekteki bir `TimePoint` noktasında geçerlidir. |
| `Always(A)` | `□G A` | Zamansal (`modal_is_temporal`) | `A`, gelecekteki her `TimePoint` noktasında geçerlidir. |
| `Until(A, B)` | `A U B` | Zamansal (`modal_is_temporal`) | `A`, `B` geçerli olana dek geçerlidir. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Karşı-olgusal (ne kipsel ne zamansal) | `A` alternatif bir karar altında geçerli olsaydı, `B` geçerli olurdu; [karşı-olgusal motora](./counterfactual.md) köprü kurar. |

`modal_temporal_disjoint()` sağlamlık iğnesi, `CounterfactualImpl`
kendi kolunu işgal edecek biçimde `modal_is_modal` ile
`modal_is_temporal`’in altı varyantın tümünde kesin olarak ayrık
olmasını zorunlu kılar.

## 5. Tanı bağlamı {#5-the-diagnostic-context}

Çekirdeğin `verum_kernel::arch_anti_pattern::DiagnosticContext`
yapısı, paket-aşaması denetleyicileri tarafından tüketilen MTAC
girdi yuvalarını taşır:

| `DiagnosticContext` alanı | Tür (çekirdek) | İzlediği şey |
|---------------------------|----------------|--------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Zamansal kararlılık için zaman noktaları boyunca örneklenen şekiller. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Karar değiştokuşları ve bildirilen `stability_invariants` listeleri. |
| `refactorings_without_adjoint` | `Vec<String>` | Ters eşlenik tanığı olmadan iddia edilen yeniden düzenlemeler. |
| `claimed_universal_property` | `Option<String>` | Cog’a iliştirilen evrensel özellik tekillik iddiası. |
| `uniqueness_witness` | `Option<String>` | `claimed_universal_property` iddiasını kanıtlayarak kapatan tanık terimi. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Bildirilen gelecek evrimler ve tetikleyici dizgeleri. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Yoneda-eşdeğer olduğu iddia edilen bir yeniden düzenleme için gözlemci bazlı mutabakat bayrakları. |

Her MTAC anti-örüntüsü kendine ayrılmış yuva(lar)ı tüketirken,
CVE-AH bandındaki `AP-036`, `observer_role_register_mismatches`
alanını tüketir:

| Anti-örüntü | Tüketilen alanlar |
|-------------|-------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Eşleniklikler — türlendirilmiş dönüşüm olarak yeniden düzenleme {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness`, **dört kanonik mimari eşlenikliği** (artı
`CustomAdjunction(Text)`) tanıyan ve bunların koruma/kazanım
bildirilerini raporlayan [eşleniklik çözümleyicisinin](./adjunctions.md)
giriş noktasıdır:

- **Inline ⊣ Extract** (`InlineExtract`) — bir modülü/yardımcıyı
  satır içine katlama (sol eşlenik) ile onu kendi cog’una çıkarma
  (sağ eşlenik).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — jenerik bir
  arayüzü somutlaştırma (sol) ile somut bir arayüzü jeneriğe
  yükseltme (sağ).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — bir cog’u alt
  cog’lara bölme (sol) ile alt cog’ları tek bir cog’da birleştirme
  (sağ).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — `preserves`
  içindeki sınır değişmezlerini sıkılaştırma (sol) ile onları
  gevşetme (sağ).

Çözümleyici, tanınan her çift için ayna simetrisini
(`adjunction_witness_is_adjoint_of(f, g)`) doğrular ve bir
**koruma/kazanım bildirisi** (`PreservedCoverage` ve
`GainedCoverage`) üretir. Projenin mimari-evrim geçmişinin kendisinin
de denetlenebilir olması için denetim günlükleri bu bildirileri
arşivler.

## 7. MTAC anti-örüntü bandı {#7-the-mtac-anti-pattern-band}

Altı MTAC anti-örüntüsünün (`AP-027` .. `AP-032`) tümü **paket
aşamasında** tetiklenir — tek bir statik modül AST’si yerine proje
çizgesi boyunca sağlanan çok noktalı zamansal örnekler, karar
çiftleri, yeniden düzenleme tanıkları veya gözlemci izdüşümleri
gerektirirler.

Bir özet:

- **AP-027 TemporalInconsistency** — `temporal_samples` içinde
  örneklenen iki veya daha fazla zaman noktası boyunca temel sapar
  (hata).
- **AP-028 CounterfactualBrittleness** — bir `CounterfactualPair`
  boş bir `stability_invariants` listesi bildirir (uyarı).
- **AP-029 MissedAdjoint** — bir yeniden düzenleme, ters eşlenik
  çifti olmadan bildirilir (uyarı).
- **AP-030 UniversalPropertyViolation** — bir evrensel özellik
  tekillik iddiası `uniqueness_witness: None` ile yapılır (hata).
- **AP-031 PhantomEvolution** — bildirilen bir `ArchEvolution` boş
  veya `"never"` tetikleyicisine sahiptir (uyarı).
- **AP-032 YonedaInequivalentRefactor** — Yoneda-eşdeğer olduğu
  iddia edilen bir yeniden düzenleme, `yoneda_observer_diff` içinde
  en az bir gözlemci izdüşümünü değiştirir (hata).

Denetim günlüğü düz metinlerindeki gözlemci rol-düzlem
uyuşmazlıkları bir MTAC anti-örüntüsü tarafından değil, CVE-AH
bandının [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
ihlalince yakalanır.

Her biri [Kipsel-zamansal anti-örüntüler](./anti-patterns/mtac.md)
sayfasında eksiksiz olarak belirtilmiştir.

## 8. İşlenmiş örnek — evrim ve kipsel taahhütler {#8-worked-example-evolution-and-modal-commitments}

Çözümlenmiş bir anahtar döndürme kararını, tersine çevrilebilir bir
evrim yolunu ve karşı-olgusal bir kararlılık çiftini bildirmek
için doğrudan Verum kodunda `core.architecture.mtac` veri türlerini
kullanma:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

MTAC denetimlerinin bu veri üzerinde doğruladıkları:

- `trigger` boş değildir ve `"never"` değildir (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` tetiklenmez.
- `stability_invariants` boş değildir (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness`
  tetiklenmez.
- Her iki `Decision` değeri de bildirilen seçeneklere çözümlenir
  (`decision_is_resolved`, `true` döndürür).

Öznitelik düzeyinde `verum_kernel::arch_parse::parse_mtac_decision`,
parametresiz varyant adlarını (`TimePoint.Now`, beş `Observer`
adından herhangi biri, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` ve altı MAL kipinden herhangi biri) kullanan
yardımcı `@mtac_decision(...)` biçimini de ayrıştırır:

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. MTAC neden özellik sisteminin değil ATS-V’nin parçasıdır? {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Doğal bir soru: *MTAC neden işlev-başı değil de mimaridir?* İki
nedeni vardır:

1. **Tanelilik (Granularity).** MTAC, kararları ve evrim yollarını
   *projenin yaşam süresi* boyunca izler — v1.0’da alınan bir temel
   veya bileşim kararı v3.5’te hâlâ yük taşıyıcı olabilir.
   İşlev-başı kipsel ek açıklamalar kesinlik eklemeden ek açıklama
   yükünü katlardı.
2. **Gözlemci izdüşümleri.** Kanonik beşli gözlemci kümesi
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
   bir cog’un `ModuleShape`’ini (`exposes`, `requires`, `foundation`,
   `at_tier`, `lifecycle`, `composes_with`) izdüşürür. Bu
   izdüşümler doğası gereği cog düzeyinde ve külliyat düzeyindedir.

Bu nedenle MTAC, kararların, evrimlerin ve gözlemci eşdeğerliklerinin
şekiller üzerinde denetlendiği ve denetim günlüğüne kaydedildiği
mimari yüzeyde yaşar.

## 10. Çapraz başvurular {#10-cross-references}

- [MTAC anti-örüntüleri (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Karşı-olgusal akıl yürütme](./counterfactual.md) — `CounterfactualPair`
  ve `InvariantStatus` değerlendiren motor.
- [Eşleniklikler](./adjunctions.md) — dört kanonik mimari
  eşleniklik.
- [Denetim protokolü](./audit-protocol.md) — MTAC temel yapı
  taşlarını tüketen kapılar (`--counterfactual`, `--adjunctions`,
  `--yoneda`, `--bundle`).
- [İşlemselleştirme](./operationalisation.md) — `core.architecture.mtac`
  içindeki saf veri MTAC yardımcıları ve sağlamlık iğneleri.
- [Üç ortogonal eksen](./orthogonality.md) — MTAC’nin neden
  işlev-başı değil mimari olduğu.

---
sidebar_position: 9
title: "CVE — Kurucu / Doğrulanabilir / Yürütülebilir ilkeller"
description: "ATS-V'nin CVE tarafı: K/V/E eşikli Purpose bildirimleri, ShapeDeclarations taşıyıcısı, CognitiveSubstrate / FormalAnchoring / ExecutabilitySense sınıflandırıcıları, FixpointClass ile SelfReferenceWitness. Bir cog'un declarations: ShapeDeclarations { ... } altına koyabileceği her değer."
slug: "/tr/docs/architecture-types/primitives/cve"
locale: "tr"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Kurucu / Doğrulanabilir / Yürütülebilir ilkeller {#cve-constructive-verifiable-executable-primitives}

ATS-V'nin cog başına sekiz ilkel öğesi ([Capability](./capability.md) …
[Shape](./shape.md)) **bir cog'un ne yaptığını** betimler. Bu sayfada
anlatılan **CVE ilkelleri** ise **cog'un yükümlülüklerini nasıl
karşıladığını nasıl beyan ettiğini** — kurucu olarak neyin *mevcut*
olduğunu, doğrulanabilir biçimde neyin *denetlendiğini* ve yürütülebilir
biçimde neyin *hazır* olduğunu öne sürdüğünü betimler.

CVE mekanizması, mimari niyeti denetlenebilir yükümlülüğe dönüştüren
yapıdır. `lifecycle: Lifecycle.Theorem("v1.0")` bildiren bir cog bir
iddiada bulunmaktadır; `CveClosure` ile `ShapeDeclarations` alanları, bu
iddianın denetimini sınırlayan karşılama atıflarını ve K / V / E
eşiklerini kaydeder.

Bu sayfa CVE için **ilkel giriş noktasıdır** — `core.architecture.types`
içindeki (ve `verum_kernel::arch` içinde aynalanan) her varyant, her
akıllı kurucu ve her eşik merdiveni burada yer alır. Kavramsal çerçeve
(yedi sembollü Lifecycle taksonomisi, yedi katmanlı denetim protokolü ve
üç eksenli CVE kapanışı) için [`cve/`](../cve/overview.md) alt dizinine
bakın.

## 1. Taşıyıcı — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Her `@arch_module(...)` bildirimi en üst düzeyde bir
`declarations: ShapeDeclarations { ... }` alanı içerebilir. Taşıyıcı
kayıt türü şöyledir:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Beş alanın tümü `Maybe<...>` türündedir — esnek kipte her CVE
bildirimi **isteğe bağlıdır** (`shape_declarations_empty()` her yuvayı
`Maybe.None` ile doldurur). Erken Lifecycle aşamalarındaki (`Hypothesis`,
`Postulate`) cog'lar `declarations` alanını atlayabilir; `strict: true`
kipinde `purpose` alanının atlanması
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
uyarısını, katı bir `[T]` `Theorem` cog'u için `substrate` alanının
atlanması ise
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
uyarısını tetikler.

Beş alan, beş ayrı kaygı:

| Alan | Yanıtladığı soru |
|---|---|
| `purpose`        | Bu cog'un rolü nedir ve denetimini sonlandıran asgari K/V/E eşikleri nelerdir? |
| `substrate`      | Cog hangi bilişsel ifade biçimini benimser — analitik-ayrıştırıcı, bütüncül-ilişkisel, eylem-merkezli veya gelenek-aktarıcı? |
| `anchoring`      | Üç eksenli kapanışı hangi biçimsel gelenek temellendirir — Curry-Howard-Lawvere, otomat kuramı, kontrol kuramı, dağıtık protokoller, işlevsel sistemler veya kurumsal tasarım? |
| `e_sense`        | «Yürütülebilir» sözcüğünün hangi anlamı geçerlidir — yapısal hazırlık (CVE-E için kanonik), güncel yürütme veya sonradan oluşmuş tarihçe? |
| `self_reference` | Cog öz-göndergeli bir biçim sergiliyorsa, özyinelemeyi hangi `T_X` operatörü, `Fix(T_X)` sabit noktası ve sabit nokta teoremi (`Banach` / `Tarski` / `Adamek` / `Custom`) karşılar? |

## 2. `Purpose` — rol + K/V/E eşikleri {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose`, cog'un **denetim sonlandırma sözleşmesidir**. `role` alanı
cog'un rolü için özlü, insan tarafından okunabilir bir etikettir; üç
eşik alanı ise o rol için denetimi kapatmaya yetecek asgari K / V / E
düzeylerini belirtir. Esnek kipte atlandığında `purpose_default()`,
`(FullWitness, TypecheckPlusTests, StructurallyReady)` eşikleriyle
`role: "unspecified"` değerini sağlar.

### 2.1 K ekseni — Kurucu {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // açık, hesaplanabilir, birinci sınıf tanık
    | TypedSchema            // parametreli türlendirilmiş şema yeterlidir
    | ReferenceImplBounded;  // sınırlı referans gerçekleştirimi yeterlidir
```

Okuma: Yapıtın rolü için ne ölçüde *kurucu olarak mevcut* olması
gerekir?

| K eşiği | Anlamı | Tipik kullanım |
|---|---|---|
| `FullWitness`            | Deliksiz, açık, hesaplanabilir, birinci sınıf bir kurucu tanık. | Biçimsel tanıklara sahip teorem düzeyindeki cog'lar |
| `TypedSchema`            | Türlendirilmiş parametrelere sahip bir şema yeterlidir (örneğin tür kısıtları altında genel bir arayüz). | Çoğu üretim standart kütüphane cog'u |
| `ReferenceImplBounded`   | Belirtilen bir tanım kümesine sınırlandırılmış referans gerçekleştirimi yeterlidir. | Erken aşama veya sınırlı tanım kümesine sahip cog'lar |

### 2.2 V ekseni — Doğrulanabilir {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Okuma: Denetim V ekseninde hangi doğrulama eşiğinde kapanır?

| V eşiği | Anlamı | Tipik kullanım |
|---|---|---|
| `FullFormalProof`     | Seçilen üst-kuramda çekirdek tarafından denetlenmiş makine kanıtı cog'un iddialarını karşılar. | Kriptografik ilkeller, çekirdek sağlamlığı |
| `TypecheckPlusTests`  | Verum'un tür denetleyicisi artı bildirilen kapsama sahip adlandırılmış bir test paketi. | Çoğu standart kütüphane cog'u |
| `NamedCertification`  | Adlandırılmış bir dış denetimin veya uyumluluk paketinin (FIPS veya Common Criteria gibi) geçilmesi. | Uyumluluk düzeyindeki ilkeller |

### 2.3 E ekseni — Yürütülebilir {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Okuma: Cog E ekseninde (kanonik `StructuralReadiness` çerçevesi içinde)
yürütülebilirliğin hangi anlamında kapanmalıdır?

| E eşiği | Anlamı | Tipik kullanım |
|---|---|---|
| `StructurallyReady`  | Bildirilen sınıftaki herhangi bir ortamda konuşlandırılabilir. | Taşınabilir kütüphane ve üretim cog'ları |
| `DeployedInOneEnv`   | Belirli bir hedef ortamda konuşlandırılabilirlik yeterlidir. | Ortama bağlı hizmetler ve tümleştirmeler |
| `FunctorialOnly`     | Bir kategorideki bir funktor yeterlidir; tek başına çalışma zamanı konuşlandırması gerekmez. | Saf matematiksel veya üst-kuramsal cog'lar |

### 2.4 Üç eşiği birleştirme {#2-4-composing-the-three-thresholds}

Üç eşik birlikte denetimi sınırlayan bir **(K, V, E) üçlüsü**
oluşturur.
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
bildiren bir cog, en güçlü taşınabilir karşılamayı taahhüt eder.

Geleneksel bileşimler:

| Cog türü | Tipik (K, V, E) |
|---|---|
| Standart kütüphane üretim cog'u | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Ortama bağlı hizmet | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Kriptografik ilkel | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Saf kuram cog'u | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Keşif amaçlı cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — açıklama biçemi {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Dört kanonik alt katman. CVE'nin kendisi `AnalyticDecompositional`
altında çalışır; alternatif alt katmanlar kendi geçerlilik alanlarında
eşit haklara sahiptir ve alt katmanın öz-beyanı CVE işletim hijyeninin
bir parçasıdır:

| Alt katman | Anlamı | Denetim odağı |
|---|---|---|
| `AnalyticDecompositional` | Yapıt, hükümleri bir araya getirilen ayrı K / V / E izdüşümlerine ayrıştırılır. | Tür yapısı, ayrıştırma disiplini (CVE varsayılanı) |
| `HolisticRelational`      | Yapıt, bir ilişkiler ağındaki ayrıştırılamaz bir düğüm olarak değerlendirilir. | Cog'lar arası bileşim, gözlemci uzlaşısı |
| `ActionCentric`           | Eylemin kendisi birincil nesnedir (zanaat ustalığı, başarım). | Yetenek disiplini, gözlemlenebilir çalışma zamanı davranışı |
| `TraditionTransmitting`   | Kimlik, bir soy çizgisi boyunca çok kuşaklı yeniden üretimle korunur. | Atıf disiplini, soy çizgisi uyumu |

Varsayılan yardımcı işlev:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

Katı kipte, bildirilen bir `substrate` alanı olmayan bir `[T]`
`Lifecycle.Theorem` cog'u
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
hatasını tetikler.

## 4. `FormalAnchoring` — kanıt kuramsal temel {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Yedi varyant (altı adlandırılmış gelenek artı açık bir kaçış kapısı).
Her biri cog'un K / V / E kapanışını dayandıran biçimsel üçlü düzeneği
adlandırır:

| Dayanak | Üçlü düzenek |
|---|---|
| `CurryHowardLawvere`   | Mantık ↔ türler ↔ kategoriler — matematiksel ve yazılım mühendisliği yapıtları için kanonik dayanak |
| `AutomataTheory`       | Dilbilgileri ↔ otomatlar ↔ diller — biçimsel diller ve ayrıştırıcılar |
| `ControlTheory`        | Durum denklemleri ↔ aktarım işlevleri ↔ gerçeklemeler — dinamik sistemler |
| `DistributedProtocols` | Belirtimler ↔ yürütme modelleri ↔ gözlemlenebilir izler — dağıtık sistemler |
| `FunctionalSystems`    | Afferent sentez ↔ eylem programı ↔ sonuç kabul edicisi — davranışsal ve bilişsel fizyoloji sistemleri |
| `InstitutionalDesign`  | Normatif yapı ↔ karar yordamı ↔ kararlı hale gelmiş pratikler — toplumsal ve yönetişim kurumları |
| `CustomAnchoring(name)`| Altı adlandırılmış gelenek dışında kullanıcı tarafından kaydedilmiş dayanak |

Varsayılan:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Bir `[T]` `Lifecycle.Theorem` cog'u, altı CHL etki alanı profili
(`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`) dışında bir
`Foundation` kullanırken `anchoring` bildirmezse,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
devreye girer (katı kipte `Error`, esnek kipte `Warning`).
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
ifadesinin altı birim varyantı doğrudan serde ad çözümlemesi yoluyla
ayrıştırdığına dikkat edin.

## 5. `ExecutabilitySense` — «yürütülebilir» ne anlama gelir {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

CVE-E eksenini netleştiren üç anlam (bkz.
[CVE üç eksen §3.0](../cve/three-axes.md#three-senses)):

| Anlam | Açıklama |
|---|---|
| `StructuralReadiness`  | Yapıt, uygun bir ortamda konuşlandırılabilir çalışan bir gösterime sahiptir. CVE-E'nin **tek kanonik anlamıdır**. |
| `CurrentExecution`     | Yapıt bildirim anında üretimde hâlihazırda çalışmaktadır. E'den daha güçlüdür, ancak yapısal olarak yeniden konuşlandırılabilirlikle eşdeğer değildir. |
| `PostFactumChronicle`  | Geçmiş yürütmelerin birikmiş tarihçesi (CVE-E kanıtı değil, kırılganlık karşıtlığı tarihçesi için malzemedir). |

`executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
yardımcısı (`executability_sense_canonical_unique()` ile sabitlenmiştir)
yalnızca `StructuralReadiness` için `true` döndürür.

## 6. `SelfReferenceWitness` — sabit nokta doğrulaması {#6-selfreferencewitness-fixed-point-discharge}

Bir cog'un `ModuleShape` yapısı öz-göndergeli bir örüntü
sergilediğinde — kendi modül yolu `composes_with` içinde göründüğünde
veya kendi yolu `exposes` ya da `requires` üzerindeki bir yetenek
hedefinde yer aldığında — cog, özyinelemeyi karşılayan `T_X`
operatörünü, `Fix(T_X)` sabit noktasını ve sabit nokta teoremi
sınıfını adlandıran bir `SelfReferenceWitness` bildirmelidir:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Üç alt sınıflandırıcı, evrensel özellik üçlüsünü
`(category, endomorphism_class, theorem)` kodlar:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types`, `verum_kernel::arch::FixpointClass` ile
aynalanan dört akıllı kurucu sunar:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

`@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
içinde `verum_kernel::arch_parse::parse_fixpoint_class` bu dört akıllı
kurucu çağrısını (örneğin `fixpoint_class: fixpoint_class_banach()`)
kabul eder.

### 6.1 Üç kanonik teorem {#6-1-the-three-canonical-theorems}

| Kategori | Endomorfizma | Teorem | Akıllı kurucu | Ne zaman kullanılır |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Bir metrik uzayda daraltıcı endomorfizma (tek yakınsayan sabit nokta) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Tam bir kafes üzerinde monoton operatör (en küçük / en büyük sabit nokta) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Eş-tam bir kategoride sürekli endofunktor (başlangıç-cebiri sabit noktası) |

Özel sabit nokta teoremleri (`fixpoint_class_custom_fixpoint("...")`)
için, `verum audit --framework-axioms` komutunun alıntılanan dayanağı
listeleyebilmesi adına atfı `@framework(...)` ile eşleştirin. (Unutmayın
ki `check_self_reference_without_operator` işlevinin kendisi yalnızca
`ctx.self_module_path` boş olmadığında `d.self_reference.is_some()`
koşulunu denetler — operatör cog'unun yaşam döngüsünü incelemez veya
`@framework(...)` ile otomatik çapraz denetim yapmaz.)

### 6.2 Öz-göndergeli olmayan cog'lar {#6-2-non-self-referential-cogs}

Öz-göndergeli olmayan cog'lar `self_reference: Maybe.None` bırakır.
`verum_kernel::arch_anti_pattern` içinde, `ctx.self_module_path` boş
olmadığında ve `self_reference` değeri `Maybe.None` iken `composes_with`
içinde veya `exposes` / `requires` üzerindeki bir yetenek hedefinde
göründüğünde
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
karşıt örüntüsü tetiklenir (katı kipte `Error`, esnek kipte `Warning`).
(`ctx.self_module_path` çekirdek testleri ve `arch_probe` tarafından
çalıştırılır; henüz `phase_ats_v`, `verum arch check` veya `verum audit
--arch-corpus` tarafından doldurulmamaktadır.)

## 7. `CveAxisMode` — eksen başına varlık bayrağı {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode`, 3³ = 27 hücreli yapılandırma uzayı `CveAxisMode³`
boyunca eksen başına üç değerlemeyi modeller. Tam 27 kollu
`seven_configurations_closure_witness(c, v, e) -> Text` yardımcısı
(`seven_configurations_closure_exhaustive()` ile sabitlenmiştir), her
hücreyi kanonik üretken CVE simgesine (`"[T]"`, `"[D]"`, `"[C]"`,
`"[P]"`, `"[H]"` veya `"[I]"`; `"[✗]"` Retracted, `CveAxisMode³` dışındaki
bir geri çekme üst-durumudur) eşler.

## 8. `CveClosure` — ikili biçimli kayıt {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Üç CVE ekseni için karşılama üçlüsü:

| Alan | Taşıdığı değer |
|---|---|
| `constructive`          | Kurucu tanığı üreten işlev veya kurucu yolu |
| `verifiable_strategy`   | Kesin olarak sıralanmış dokuz basamaklı `VerifyStrategy` merdiveninden strateji: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Tanığı gösteren yürütülebilir giriş noktası veya derleme/denetim komutu |

`@arch_module(...)` içinde `verum_kernel::arch_parse::parse_arch_module`,
hem `cve_closure: CveClosure { ... }` kayıt yazımını hem de
`cve_closure_C`, `cve_closure_V_strategy` ve `cve_closure_E` adlı üç
düz alanı kabul eder. `cve_closure_degree(cve) -> Int` (0..=3) ve
`cve_closure_is_fully_closed(cve) -> Bool` yardımcıları kapanış
bütünlüğünü doğrudan inceler. Doğrulama merdiveni anlambilimi için
[dereceli doğrulama](../../verification/gradual-verification.md)
sayfasına bakın.

## 9. CVE okuma ve yazma — tam örnek {#9-reading-and-writing-cve-full-example}

Hem `cve_closure` hem de tam `ShapeDeclarations` bildiren bir kayıt
defteri işleyici cog'u:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Bildirimin okunması:

- Cog eksiksiz bir `cve_closure` (`constructive`,
  `verifiable_strategy`, `executable`) taşır; bu da `AP-010`'u ve katı
  ayrıştırma gereksinimlerini karşılar.
- `purpose` alanı `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)`
  eşiklerini taahhüt ederek `AP-037`'yi karşılar.
- `substrate` alanı `ActionCentric` değerindedir ve `AP-038`'i karşılar.
- `anchoring` alanı `DistributedProtocols` değerindedir ve protokol izi
  doğrulama disiplinini adlandırır.
- `e_sense` alanı kanonik `StructuralReadiness` değerindedir.
- `self_reference` tanığı operatör cog'unu, sabit nokta cog'unu ve
  `fixpoint_class_banach()` sınıfını adlandırarak `AP-040`'ı
  (`d.self_reference.is_some()`) karşılar.

## 10. Kararlı tanı etiketleri ve yardımcılar {#10-stable-diagnostic-tags-and-helpers}

Her CVE ilkel öğesi, `core.architecture.types` içinde (çekirdek tarafında
`verum_kernel::arch` içinde aynalanan) saf veri etiket ve kurucu
yardımcılarıyla birlikte gelir:

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Her etiket dizesi, [`cross-side-pin`](../cross-side-pin.md) aracılığıyla
taraflar arası hizalama için iğnelenerek test edilir.

## 11. Varsayılanlar — CVE atlandığında ne olur {#11-defaults-what-happens-when-cve-is-omitted}

`declarations:` alanı olmadan `@arch_module(...)` bildiren bir cog
`declarations: Maybe.None` alır. Denetim zamanında varsayılanlar ve
katı kip kuralları şöyledir:

| Alan | Atlandığında varsayılan | Katı kip / denetim davranışı |
|---|---|---|
| `purpose`        | `Maybe.None` (yedek `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `purpose` olmadan `strict: true`, `AP-037 BoundlessAudit` (`Error`) tetikler |
| `substrate`      | `Maybe.None` (varsayılan `AnalyticDecompositional`) | `substrate` olmadan `strict: true` + `Lifecycle.Theorem`, `AP-038 ImplicitSubstrate` (`Error`) tetikler |
| `anchoring`      | `Maybe.None` (varsayılan `CurryHowardLawvere`) | `anchoring` olmadan CHL dışı temel altında `Lifecycle.Theorem`, `AP-039 AnchoringOverextension` (katıda `Error`, esnekte `Warning`) tetikler; `parse_foundation` bugün yalnızca 6 CHL temelini kabul ettiğinden `AP-039` programatik olarak çalıştırılır |
| `e_sense`        | `Maybe.None` (kanonik varsayılan `StructuralReadiness`) | Kanonik olmayan anlamlar `executability_sense_is_canonical_e` ile CVE-E'den ayrılır |
| `self_reference` | `Maybe.None` (öz-göndergeli değil) | `ctx.self_module_path` sağlandığında (henüz derleyici/CLI içine bağlanmamıştır) tanık olmadan öz-göndergeli biçim `AP-040 SelfReferenceWithoutOperator` (katıda `Error`, esnekte `Warning`) tetikler |

## 12. Öz-uygulama — CVE mekanizması kendini türlendirir {#12-self-application-the-cve-machinery-types-itself}

Her ATS-V ilkel öğesi gibi CVE mekanizması da kendini türlendirir:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` bildirimini yapar —
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` ve `ShapeDeclarations`
türlerini tanımlayan cog'un kendisi de aynı mimari tür denetleyicisi
tarafından denetlenir.

ATS-V'nin kendi gerçekleştirimine nasıl ek açıklama eklediğini görmek
için [öz-uygulama](../self-application.md) sayfasına bakın.

## 13. Çapraz başvurular {#13-cross-reference}

- [CVE yedi sembollü Lifecycle taksonomisi](../cve/seven-symbols.md)
- [CVE yedi katmanlı denetim protokolü](../cve/seven-layers.md)
- [CVE yedi yapılandırma](../cve/seven-configurations.md)
- [CVE üç eksenli kapanış](../cve/three-axes.md)
- [İfade hijyeni — `FixpointClass` derinlemesine inceleme](../cve/articulation-hygiene.md)
- [Mimari revizyonlar tarihçesi](../cve/architectural-revisions.md)
- [Denetim protokolü — sonlandırma ve kapılar](../audit-protocol.md)
- [Öz-uygulama](../self-application.md)
- [Taraflar arası iğneleme testleri](../cross-side-pin.md)

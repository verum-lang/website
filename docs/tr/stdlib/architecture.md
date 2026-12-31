---
sidebar_position: 4
title: architecture
description: "ATS-V Mimari Tür Sistemi kütüphanesi — kanonik ilkeller, akıllı yapıcılar, CVE belirtim türleri, 46 örüntülü anti-kalıp kataloğu, MTAC, karşıolgusal analiz, eklenik (adjunction), Yoneda, bileşim, külliyat, yetkinlik ontolojisi ve aşama orkestrasyonu."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/architecture içindeki 11 alt modül paketinin tamamında (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus ve phase) geçer. Çekirdek boşaltma köprüleri ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/tr/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V Mimari Tür Sistemi {#core-architecture-ats-v-architectural-type-system}

`core.architecture`, **Mimari Tür Sistemi'nin (ATS-V)** Verum'a özgü
tarafıdır. `crates/verum_kernel/src/arch*.rs` içindeki kanıt çekirdeği
ilkelerini yansıtır ve `crates/verum_kernel/tests/k_arch_v_alignment.rs`
içindeki taraflar arası hizalama test paketiyle kaymaya karşı sabitlenmiştir.

- **Katman düzeyi:** `core/rings.toml` içinde Katman 5 (`domain`).
- **Bağlama yolu:** `core.architecture` (`types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase` ve `parse` alt modüllerinden türleri, saf
  yardımcıları ve çekirdek boşaltma köprülerini yeniden dışa aktarır).
- **`core.architecture` ne zaman seçilmeli:** cog düzeyindeki mimari
  sınırları, yetkinlikleri, temelleri, yaşam döngülerini ve yeniden
  düzenleme değişmezlerini bildirmek ve incelemek için `@arch_module(...)`
  ile `core.architecture` kullanın. Çalışma zamanı bağımlılık enjeksiyonu için
  [`core.context`](./context.md); kanıt sertifikaları ve taktik boşaltma için
  [`core.proof`](./proof.md) kullanın.

## İcat yerine yeniden kullanım disiplini {#reuse-over-invention-discipline}

ATS-V ayrı bir tür sistemi veya yeni dilbilgisi üretimleri getirmez. Mevcut
üç Verum mekanizmasının üzerine kurulur:

1. **Tek bir tipli öznitelik** — `@arch_module(...)` — `grammar/verum.ebnf`
   içindeki standart öznitelik-argüman sözdizimiyle ayrıştırılır.
2. **Bu kütüphane** — çekirdek tarafındaki ilkeleri yansıtan sıradan Verum
   toplam türleri, kayıtlar ve saf işlevler.
3. **Çekirdek boşaltma (discharge) köprüleri** — karar verilemeyen statik
   çözümlemeleri `core.verify.separation_soundness` ve
   `core.verify.codegen_soundness` ile aynı örüntüyü izleyerek kanıt
   çekirdeğine bağlayan `@kernel_discharge("<intrinsic>")` aksiyomları.

Altyapısal kullanım disiplini (`Linear`, `Affine`, `Relevant`, `Unrestricted`),
`Capability` varyantlarını çoğaltmak yerine bağlama noktasında `@quantity(...)`
aracılığıyla dikey olarak eklenir.

## Bir ATS-V alt modülü seçme {#choosing-an-atsv-submodule}

| Gereksinim | Başvurulacak modül | Birincil yüzey |
| --- | --- | --- |
| Modül yetkinliklerini, sınırlarını, katmanlarını, tabakalarını ve yaşam döngülerini bildirme | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Özel yetkinlikleri kaydetme veya 46 örüntülü anti-kalıp kataloğunu inceleme | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Mimari evrimi, karşıolgusal ödünleşimleri ve eklenik yeniden düzenlemeleri modelleme | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Beş gözlemcili Yoneda denkliğini, tipli `A ⊗ B` bileşimini ve külliyat değişmezlerini doğrulama | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Çalışma zamanı bağımlılık enjeksiyonu veya biçimsel kanıt sertifikası boşaltması | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Hızlı başlangıç {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Modül bildirimleri, öznitelik sözdizimi ve kapsam {#module-declarations-attribute-syntax-and-coverage}

### Zorunlu kılma kapsamı {#enforcement-scope}

- **Standart kütüphane kapsam geçidi:** `core/` genelinde `@arch_module(...)`
  tasdik kapsamı tamdır — `module core;` veya `module core.<path>;`
  dosya başlığı taşıyan her `.vr` dosyası,
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` içindeki taraflar
  arası hizalama testi `pin_universal_arch_module_coverage_in_core`
  tarafından sürekli olarak zorlanan tek bir geçerli ayrıştırılmış
  `@arch_module(...)` modül sınırı bildirir.
- **Hariç tutulan veya reddedilen durumlar:** `module core...;` başlığı
  olmayan dosyalar bu standart kütüphane kapsam geçidi tarafından denetlenmez.
  `@arch_module` ifadesinden söz eden yorumlar, işlevlere yerleştirilen
  öznitelikler ve satır içi alt modüllere yerleştirilen öznitelikler dosya
  düzeyi bildirimi sayılmaz. Aynı modül sınırında yinelenen `@arch_module(...)`
  öznitelikleri veya tek bir öznitelik içindeki yinelenen alan adları yinelenen
  bildirim olarak reddedilir.
- **Ek açıklamasız kullanıcı modülleri:** derleme sırasında `@arch_module(...)`
  bildirimi olmayan modüller `shape_default_for_unannotated()` alır ve esnek
  modda (`strict: false`) denetimlerden boşsal (vacuously) olarak geçer.
- **Denetimin kapsamı:** kapsam geçidi öznitelik varlığını ve argüman
  sözdizimini doğrular; bir modülün mimari çözümlemesinin işlevsel
  doğruluğunu veya tamlığını kanıtlamaz.

### Öznitelik argüman sözdizimi (`:` karşılık `=`) {#attribute-argument-syntax-vs}

Kurallı `@arch_module(...)` sözdizimi iki nokta üst üste ile ayrılmış
adlandırılmış argümanlar (`field: value`) kullanır:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Çekirdek öznitelik ayrıştırıcısı (`crates/verum_kernel/src/arch_parse.rs`)
eşittir ile ayrılmış adlandırılmış argümanları (`field = value`) da kabul
eder, örneğin:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Her iki biçim de aynı 13 alanlı ayrıştırıcı dağıtımına eşlenir. Alan adı
olmayan konumsal argümanlar her zaman `ArchParseError.InvalidValue` ile
reddedilir.

### Amaçlanan tasarım ve `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition`, kanıtlanmış bir teorem yerine bir tanımı belirler.
Yalnızca kapsamı karşılamak için teorem etiketleri, korunan değişmezler veya
kanıt tanıkları eklemeyin. Yalnızca modülün gerçekten sağladığı kısıtları ve
kanıtları ekleyin. Özellikle, atlanan bir `requires` veya `exposes` alanı
`ModuleShape.capability_fields` (`CapabilityFieldPresence`) içinde `false`
olarak kaydedilir ve yazılmış bir kısıt dayatmaz; buna karşılık açıkça boş
bir liste (`requires: []`) `true` olarak kaydedilir ve o yüzeyi boş olmaya
kısıtlar.

Bir bildirim yine de derleyicinin çözümlenen işlemleri, kullanılabilir
çözümleme girdileri ve bağımsız olarak denetlenen her türlü kanıtla birlikte
yorumlanmalıdır. Bildirimlerin, çıkarılan bağımlılıkların ve kanıt
yükümlülüklerinin ayrı rolleri için
[çıkarılan ve sabitlenen mimari](../architecture-types/ats-v2-direction.md)
sayfasına bakın.

## Modül listesi {#module-roster}

| Dosya | Rol |
| --- | --- |
| `types.vr` | Kanonik ilkeller (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), `capability_*` akıllı yapıcıları, CVE belirtim türleri ve saf yardımcılar |
| `parse.vr` | `@arch_module(...)` ayrıştırma hata türü (`ArchParseError`) ve 13 alanlı kurallı liste (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Özel yetkinlik kayıt defteri (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | 46 örüntülü katalog (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), saf liste yardımcıları ve çekirdek boşaltma köprüleri |
| `mtac.vr` | Kip-Zamansal Mimari Kalkülüs (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Yıkıcı olmayan karşıolgusal akıl yürütme (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Yeniden düzenleme eklenik çözümleyicisi (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Yoneda denkliği denetleyicisi (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Tipli `A ⊗ B` bileşimi (`CompositionResult`) ve birleşme özelliği köprüsü |
| `corpus.vr` | Cog'lar arası değişmezler (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Derleme aşaması orkestratör yüzeyi (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Şemsiye modül kökü ve yeniden dışa aktarmalar |

## Kurallı `@arch_module` alanları ve ayrıştırıcı hataları (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()`, `arch_module_field_count_invariant()`
tarafından sabitlenen ve `@arch_module(...)` içinde kabul edilen tam 13 alan
adını döndürür.

| Alan | Kabul edilen değer biçimi | Anlam |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Modül tarafından dışarıya sunulan yetkinlikler |
| `requires` | `List<Capability>` | Eş modüllerden gereken yetkinlikler |
| `preserves` | `List<BoundaryInvariant>` | İç çağrılar boyunca korunan sınır değişmezleri |
| `consumes` | `List<Text>` | `<resource_kind>/<positive_int> <unit>` biçiminde doğrusal/afin kaynak bütçeleri (`bytes`, `ops`, `ms` veya `ns`) |
| `at_tier` | `Tier` | İzin verilen yürütme katmanı (`Interp`, `Aot`, `Gpu`, `Check` veya `MultiTier([...])`) |
| `foundation` | `Foundation` | Meta-kuramsal temel profili (varsayılan `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | MSFS modül uzayındaki konum (varsayılan `MsfsStratum.LFnd`; `LAbs` yasaktır) |
| `lifecycle` | `Lifecycle` | Epistemik olgunlaşma aşaması |
| `cve_closure_C` | `Text` | Yapısal tanık yolu (`CveClosure`'ın K/C ekseni) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Doğrulama merdiveni adımı (`CveClosure`'ın V ekseni) |
| `cve_closure_E` | `Text` | Yürütülebilir giriş noktası veya denetim komutu (`CveClosure`'ın E ekseni) |
| `composes_with` | `List<Text>` | Bu cog ile birleştirilen eş modül yolları |
| `strict` | `Bool` | Katı kip anahtarı (`true`, eksik CVE kapanışını ve esnek uyarıları sert hataya dönüştürür) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse`, `Display`, `Debug`, `PartialEq` ve `Eq`
gerçekleyen beş varyantlı `ArchParseError` numaralandırmasını —
`arch_parse_error_tag(e: ArchParseError) -> Text` ile birlikte — sunar:

| Varyant | `arch_parse_error_tag` | Ne zaman yükseltilir |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Alan adı 13 alanlı listenin dışındadır (uygun olduğunda yakın yazım önerisi içerir) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Argüman değeri yanlış AST biçimindedir veya konumsal olarak geçirilmiştir |
| `MissingRequired { field: Text }` | `"missing_required"` | Katı kipte gerekli bir alan atlanmıştır |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` vb. için tanınmayan varyant adı |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Ayrıştırıcıya geçirilen ifade bir `@arch_module(...)` çağrısı değildir |

Çekirdek tarafında (`crates/verum_kernel/src/arch_parse.rs`), yinelenen
`@arch_module` öznitelikleri veya tek bir öznitelik içindeki yinelenen alan
adları ek olarak yinelenen-bildirim hatasıyla reddedilir.

## Kanonik ilkeller ve akıllı yapıcılar (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Yetkinlikler ve etiket aileleri {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Destekleyici etiket türleri:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (milisaniye), `OnEvent(Text)`; yardımcılar: `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` ve `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` ve muhafazakâr geri dönüş `capability_schema_inferred_default()`.

#### `Capability` akıllı yapıcıları (`capability_*`) {#capability-smart-constructors-capability}

| Yapıcı | İmza | Eşdeğer `Capability` değeri |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Sınırlar, temeller, katmanlar, tabakalar ve yaşam döngüleri {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **Sınır yardımcı türleri:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) ve `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Temel kapsaması (`foundation_directly_subsumed_by`):** tüm özel olmayan varyantlar üzerinde yansımalıdır ve köprüsüz iki kurallı içerme barındırır — `Mltt` içine `Cic` ve `Hott` içine `Cubical`. Paradigmalar arası çiftler (`ZfcTwoInacc` ve `Hott` gibi) açık bir `@framework(bridge_corpus, ...)` gerektirir. Standart Verum (`ZfcTwoInacc`) ile yazılmış koda `Foundation.Hott` veya `Foundation.Cubical` etiketi koymak `FoundationForgery` (`ATS-V-AP-023`) tetikler.
- **Katman uyumluluğu (`tier_compatible_with`):** `Interp`, `Aot` ve `Gpu` üzerinde yansımalıdır ve `MultiTier` ile küme üyeliği uygular. `Tier.Check` (yalnızca tür denetimi) hiçbir yürütülebilir katmanla uyumlu değildir.
- **Tabaka kabul edilebilirliği (`stratum_is_admissible`):** `LFnd`, `LCls` ve `LClsTop` için `true`; yalnızca `LAbs` için `false` (`LAbs` iddiası `ATS-V-AP-011` tetikler).
- **Yaşam döngüsü sıra kısmi sıralaması (`lifecycle_rank` ve `lifecycle_cve_glyph`):**
  `Theorem` (sıra 6, `"T"`) `>` `Definition` / `Conditional` (sıra 5, `"D"` / `"C"`) `>` `Postulate` (sıra 4, `"P"`) `>` `Plan` (sıra 3, `"Plan"`) `>` `Hypothesis` (sıra 2, `"H"`) `>` `Interpretation` (sıra 1, `"I"`, olgun külliyatlarda `lifecycle_is_mature_corpus_forbidden` tarafından reddedilir) `>` `Retracted` / `Obsolete` (sıra 0, `"✗"` / `"O"`).
- **CVE kapanışı (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy`, dokuz stratejiyi `verify_strategy_rank` üzerinden `Runtime` (0)'dan `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified` ve `Synthesize` (8)'e kadar sıralar. `cve_closure_degree(cve)` doldurulmuş eksenleri sayar (`0..=3`) ve `cve_closure_is_fully_closed(cve)` ancak ve ancak üç eksenin tamamı ayarlandığında sağlanır. `CveAxisMode` (`Positive`, `Partial`, `Absent`) ve `seven_configurations_closure_witness(c, v, e)` 27 hücreli yapılandırma uzayındaki her üçlüyü kanonik üretken yaşam döngüsü glifine (`"[T]"`, `"[C]"`, `"[H]"` veya `"[I]"`) eşler.

### `ModuleShape` ve saf sağlamlık sabitlemeleri {#moduleshape-and-pure-soundness-pins}

`ModuleShape`, `@arch_module(...)` üzerinden oluşturulan toplu parmak izidir
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `cve_closure`,
`lifecycle`, `composes_with`, `strict` ve `declarations: Maybe<ShapeDeclarations>`).
Saf etiket yardımcıları (`tier_tag`, `stratum_tag`, `foundation_tag`,
`lifecycle_tag`, `verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`)
ve karar verilebilir değişmez sabitlemeleri
(`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`,
`foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`,
`seven_configurations_closure_exhaustive`) çekirdeğe geçmeden doğrudan Verum
içinde çalışır.

## CVE belirtim türleri (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types`, isteğe bağlı olarak `ShapeDeclarations` içinde
paketlenen (boş olarak `shape_declarations_empty()` ile oluşturulan) CVE
mimari-yasa ilkelerini işler hâle getirir.

| Tür | Varyantlar / Alanlar | Saf yardımcılar ve anlambilim |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. CVE-E ekseninin kanonik içeriği yalnızca `StructuralReadiness`'tır. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Açık beyanı olmayan katı kip `[T]` cog'ları `ATS-V-AP-038` tetikler. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Dayanak olmadan CHL dışı iddialar `ATS-V-AP-039` tetikler. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — yeterli yapıcı eksen eşiği |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — yeterli doğrulama ekseni eşiği |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — yeterli yapısal-hazırlık eşiği |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Eşikler karşılandığında katı denetimleri sonlandırır; katı kipte atlanması `ATS-V-AP-037` (`BoundlessAudit`) tetikler. |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` mimari yasayı değiştirir; `L2Refinement` metodolojiyi inceltir) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Mimarinin kendisine karşı bildirilen kusurlar için yapılandırılmış köken kaydı |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` akıllı yapıcıları ve yardımcılarıyla evrensel-özellik sabit nokta sınıflandırıcısı |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Öz-göndergeli modül şekillerini `(T_X, Fix(T_X))` olarak yeniden eklemler; öz-göndergeli şekillerde eksikliği `ATS-V-AP-040` (`SelfReferenceWithoutOperator`) tetikler. Test yer tutucusu: `self_reference_witness_unspecified()`. |

`FixpointCategory` varyantları `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` ve `CustomCategory(Text)`; `EndomorphismClass`
varyantları `Contracting`, `Monotone`, `ContinuousFunctor` ve
`CustomEndomorphismClass(Text)`; `FixpointTheorem` varyantları ise `Banach`,
`Tarski`, `Adamek` ve `Custom(Text)` şeklindedir.

## Özel yetkinlik ontolojisi (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Bir `@arch_module(...)` bildiriminde kullanılan her `Capability.CustomCapability(name)`,
`ATS_V_CANONICAL_CAPABILITIES` içinde (veya külliyatla genişletilmiş bir
kayıt defterinde) yer almalıdır. Kayıtsız özel adlar, bir cog'un satır içi
ayrıcalıklı etiketler uyduramaması için yetkinlik-ontolojisi denetiminden
geçemez.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Açıklama |
| --- | --- | --- |
| `"logger"` | `false` | Günlük kayıtları yaymak için yapılandırılmış günlükleme havuzu |
| `"metrics"` | `false` | Sayaçlar, göstergeler ve histogramlar için metrik yayıcısı |
| `"tracing"` | `false` | Dağıtık izleme dilimi (span) yayıcısı |
| `"config_read"` | `false` | Yapılandırma deposuna salt okunur erişim |
| `"config_admin"` | `true` | Yönetici düzeyinde yapılandırma değişikliği |
| `"supervisor_spawn"` | `false` | Yapılandırılmış bir gözetim ağacında alt görev başlatma |
| `"kernel_intrinsic"` | `true` | `@kernel_discharge` aracılığıyla bir çekirdek içseli çağırma |

Tüm kanonik girdiler şu anda `deprecation: Maybe.None` taşımaktadır.

## Anti-kalıp listesi (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode`, beş bant boyunca 46 kanonik anti-kalıbı numaralandırır;
her biri `anti_pattern_code_str` tarafından kararlı bir `ATS-V-AP-NNN`
koduna ve `anti_pattern_name` tarafından kısa bir tanımlayıcıya eşlenir.
`anti_pattern_full_roster()` 46 girdinin tamamını döndürür
(`anti_pattern_roster_size_invariant()` tarafından sabitlenir) ve
`anti_pattern_is_proof_honesty` kanıt-dürüstlüğü bandını belirler.

| Bant | Kodlar | Temsili örüntüler |
| --- | --- | --- |
| Yetkinlik ve bileşim çekirdeği | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Sınır, yaşam döngüsü ve ontoloji uzantıları | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| MTAC kip-zamansal kollar | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| CVE eklemleme-hijyeni bandı | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Kanıt dürüstlüğü ve ödül istismarı karşıtı bant | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Her `AntiPatternViolation`; `code`, `severity: Severity` (`Error`, `Warning`
veya `Hint`; `severity_tag` ile etiketlenir), `summary`, `human_message` ve
`auto_fix_suggestion: Maybe<Text>` taşır. `DiagnosticContext` ise
`cog_name` ve `parent_module: Maybe<Text>` sağlar (varsayılanı
`diagnostic_context_default()` üzerinden).

## Kip-Zamansal Mimari Kalkülüs (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC, mimariyi zaman, kararlar ve gözlemcilerden modül şekillerine giden bir
funktor olarak modeller; bunun için `TimePoint` (`Past(Int)`, `Now`,
`Future(Int)`, `Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`), `CounterfactualPair` ve
`AdjunctionWitness` türlerini kullanır.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Saf yardımcılar ve sağlamlık sabitlemeleri: `time_point_tag`,
`time_point_precedes` (doğrusal olmayan kafes; ayrı karşıolgusal dallar
karşılaştırılamaz), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (`observer_roster_size_invariant` tarafından
sabitlenen tam beş gözlemcili liste), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) ve `time_counterfactual_branches_isolated`.

## Karşıolgusal akıl yürütme (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Yıkıcı olmayan "ya şöyle olsaydı" değerlendirmesi, temel ve alternatif
`ModuleShape` kararlarını 11 taban `ArchMetric` izdüşümü artı
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) boyunca karşılaştırır ve her
kararlılık önermesini bir `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`) değerine değerlendirir.

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Saf yardımcılar ve sabitlemeler: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (ancak ve ancak `invariant_evaluations`
boş değilse ve her girdi `InvariantStatus.HoldsBoth` ise `true` döndürür),
`report_diverging_metric_count_predicate`, `invariant_status_uniqueness_pin`
ve `empty_invariants_unstable_pin`.

## Eklenik çözümleyicisi (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Yeniden düzenlemeleri dört kanonik tanıyıcı (`InlineExtract`,
`SpecialiseGeneralise`, `DecomposeCompose`, `StrengthenWeaken`) artı
`CustomAdjunction(Text)` ile `RefactoringDirection` (`Forward` veya
`Backward`) üzerinde `F: Old → New ⊣ G: New → Old` eklenik funktor çiftleri
olarak modeller. Çözümleme, `PreservedCoverage`, `GainedCoverage` ve
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`, `PreservationFailure`,
`GainClaimFailure`) taşıyan bir `AdjunctionAnalysis` döndürür. Sıralı
zincirler `RefactoringChain` ve `ChainAnalysis` üzerinden birleşir; boş
zincirler `chain_acceptance_predicate` tarafından reddedilir
(`empty_chain_rejected_pin` ve `verdict_acceptance_uniqueness_pin` ile
sabitlenmiştir). Saf yardımcılar: `canonical_adjunction_tag`,
`refactoring_direction_tag`, `adjunction_verdict_tag`,
`adjunction_verdict_is_accepted`, `all_preservation_holds` ve
`all_gain_holds`.

## Yoneda denkliği denetleyicisi (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict`, kanonik beş gözlemcili liste boyunca `ShapeObservation`
izdüşümlerini (`EndUserView`, `PeerCogView`, `StakeholderView`,
`AuditorView`, `AdversaryView`) karşılaştıran `ObserverAgreement`
kayıtlarını (`AgreementStatus`: `Agree` veya `Disagree`) bir araya getirir:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate`, ancak ve ancak `agreements` boş
değilse ve `all_agreements_agree` sağlanıyorsa `true` döndürür;
`count_disagreements` `Disagree` girdilerini sayar ve çekirdek köprüsü
`kernel_arch_yoneda_canonical_roster_complete` tam beş gözlemcili listenin
bulunmasını gerektirir. Destekleyici yardımcılar ve sabitlemeler:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` ve `agreement_status_disjoint_pin`.

## Bileşim (`composition.vr`) {#composition-composition-vr}

Tipli `A ⊗ B` bileşimi, `composition_result_is_composed`,
`composition_result_tag` ve `composition_result_violation_count`
yardımcılarıyla `CompositionResult` (`Composed(ModuleShape)` veya
`Rejected(List<AntiPatternViolation>)`) döndürür. İyi biçimlendirilmiş
bileşim; yetkinlik akışını (`B.requires ⊆ A.exposes`), temel uyumluluğunu,
katman uyumluluğunu, tabaka kabul edilebilirliğini (`LAbs` yok) ve
çevrimsizliği denetler; `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` birleşme özelliği ise
`kernel_arch_composition_associative` tarafından desteklenir.

## Külliyat değişmezleri (`corpus.vr`) {#corpus-invariants-corpus-vr}

Cog'lar arası doğrulama, bağlı bağımlılık çizgesi boyunca dört kanonik
`CorpusInvariant` kuralını (`corpus_invariant_full_list` tarafından
döndürülür, `corpus_invariant_roster_size_invariant` ile sabitlenir)
denetler:

- `NoCircularDependencies` (`"no_circular_dependencies"`) — bileşim çizgesi tüm cog'lar genelinde çevrimsizdir.
- `FoundationConsistency` (`"foundation_consistency"`) — cog'lar bir temeli paylaşır veya açık bir `@framework(bridge_corpus, ...)` bildirir.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — hiçbir cog `MsfsStratum.LAbs` bildirmez.
- `CapabilityClosure` (`"capability_closure"`) — gereken her yetkinlik bir üretici cog tarafından dışa aktarılır veya `capability_ontology` içinde `transfers_privilege: true` ile kayıtlıdır.

`CorpusReport`, `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` ve `corpus_report_is_load_bearing` yardımcılarıyla
`total_cogs` ile `violations: List<CorpusViolation>` alanlarını toplar.

## Aşama orkestratörü (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase`, `crates/verum_kernel/src/arch_phase.rs` içindeki
çekirdek aşama sürücüsünü yansıtır (derleyici ardışık düzeninde tür
çıkarımı ile VBC kod üretimi arasında
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` içinde bağlanmıştır).
Aşama, tüm ayrıştırma hatalarının ve anti-kalıp ihlallerinin tek bir geçişte
ortaya çıkması için her modülü erken çıkış yapmadan dolaşır.

`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` türlerini ve saf yardımcı işlevler
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
ile `composition_verification_is_load_bearing` işlevlerini sunar.

## Çekirdek boşaltma köprüleri (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

`core.architecture` içindeki karar verilemeyen her mimari denetim, doğrudan
kanıt çekirdeğine yönlendiren bir `@kernel_discharge("<intrinsic>")` ek
açıklaması taşıyan `@framework(ats_v, ...)` aksiyomu olarak bildirilir:

| Alt modül | `@kernel_discharge` aksiyomları | Boşaltılan konu |
| --- | --- | --- |
| `anti_patterns.vr` (taban çekirdek) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Çekirdek yetkinlik, sınır, bileşim, yaşam döngüsü, temel, CVE kapanışı, tam 46 örüntü dağıtımı ve uçtan uca sağlamlık tanığı |
| `anti_patterns.vr` (sertleştirme kapanışları) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Kayıtlı özel yetkinlik doğrulaması, tam beş gözlemcili Yoneda tamlığı, `Lifecycle.Theorem` için koşulsuz CVE kapanışı ve `consumes` kaynak-dilbilgisi doğrulaması |
| `anti_patterns.vr` (CVE eklemleme hijyeni) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | `ATS-V-AP-033`'ten `ATS-V-AP-040`'a kadar örüntü başına boşaltma |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Kip-zamansal yapısal değişmezler ve `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Yıkıcı olmayan karşıolgusal metrik ve değişmez motoru |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Eklenik yeniden düzenleme sınıflandırması ve zincir çözümlemesi |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Beş gözlemcili Yoneda denkliği denetleyicisi |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | `A ⊗ B` iyi-biçimlilik ve birleşme özelliği sabitlemesi |
| `corpus.vr` | `kernel_arch_corpus_verify` | Cog'lar arası külliyat değişmezi dolaşıcısı (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Derleyici ATS-V aşama sürücüsü (`run_arch_phase`) |

## Taraflar arası hizalama {#cross-side-alignment}

Çekirdek tarafındaki ilkeler `crates/verum_kernel/src/arch*.rs` içinde yer
alır ve `crates/verum_kernel/tests/k_arch_v_alignment.rs` her iki tarafı
birbirine sabitler; böylece herhangi bir varyant, alan, etiket veya yardımcı
kayması birleştirmeden önce CI'ı başarısız kılar. Bu,
`crates/verum_common/src/well_known_types.rs` ve `core/base/primitives.vr`
ile aynı tek doğruluk kaynağı disiplinini izler.

## Durum {#status}

| Dosya | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `mod.vr` | **partial** | — (doğrulanmış alt modüllerin şemsiye yeniden dışa aktarmaları) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Ayrıca bakınız {#see-also}

- [Çıkarılan ve sabitlenen mimari](../architecture-types/ats-v2-direction.md) — yazılmış bildirimlerin, çıkarılan bağımlılıkların ve kanıt yükümlülüklerinin ayrı rolleri.
- [Standart Kütüphane → proof](./proof.md) — kanıt çekirdeği boşaltması ve sertifikalar.
- [Standart Kütüphane → math](./math.md) — `@arch_module` tarafından başvurulan MSFS tabakaları ve çerçeve kayıt defterleri.
- [Standart Kütüphane → action](./action.md) — DC tarafı icraları ve tutarlılık doğrulaması.

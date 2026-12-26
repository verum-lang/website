---
sidebar_position: 91
title: "Hasmane tehdit modellemesi — kapatılmış saldırı vektörleri"
description: "ATS-V mimari tür sistemine yönelik on açık saldırı vektörü (5 yüzey + 5 CVE-AH bandı), bunları etkisiz kılan kapanış aksiyomları ve kataloğun arkasındaki hasmane tehdit modelleme disiplini."
slug: "/tr/docs/architecture-types/red-team"
locale: "tr"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Hasmane tehdit modellemesi — kapatılmış saldırı vektörleri {#adversarial-threat-modelling-closed-attack-vectors}

Dürüst hataları yakalayan bir tür sistemi gereklidir ancak yeterli
değildir. `@arch_module(...)` bildirimleri yazan bir hasım sınırları
sınayacaktır: hangi denetimler yalnızca yüzeyde karar verilebilirdir,
hangileri çekirdek durumuna bağlıdır ve hangileri sessizce eksiktir.
Bu sayfa, ATS-V'ye karşı on kurallı saldırı vektörünü — beşi kurallı
yüzeye (AT-1..AT-5) ve beşi [CVE-mimarisi](./cve/overview.md) yük
taşıyıcı kavramlarına (AT-6..AT-10) yönelik —, bunları etkisiz kılan
kapanış aksiyomlarını ve yeni vektörleri saymak için kullanılan tehdit
modelleme disiplinini belgeler.

## Saldırı vektörü AT-1 — Yetki ontolojisi sahteciliği {#attack-vector-at-1-capability-ontology-forgery}

**Kurgu.** Kötü niyetli bir cog kayıt dışı özel bir yetki bildirir:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

`core.architecture.types` içinde özel yetkiler
`Capability.CustomCapability(Text)` kullanır ve çekirdek tarafında
bir `CapabilitySchema` kaydıyla (`description`, `transfers_privilege`,
`subsumed_by`) birlikte `verum_kernel::arch::Capability::Custom { tag, schema }`
olarak yansıtılır. Ayrıştırma zamanında `@arch_module(...)`,
`Capability.Custom("admin")` ifadesini (ve tanınmayan herhangi bir
yetki ifadesini) tutucu şema varsayılanlarıyla
(`transfers_privilege: false`) `verum_kernel::arch::Capability::Custom`
içine ayrıştırır.

**Kapanış olmadan neden işe yarardı.** Kaynak özel bir etiket
sağladığında çekirdek ayrıştırıcısı şemayı tutucu varsayılanlarla
doldurur, ancak `tag` değerini bir kayıt defterine karşı doğrulamaz.
`B.requires ⊆ A.exposes` bileşim denetimleri özel yetkileri etiket
adına göre eşleştirdiğinden, aynı kayıt dışı `"admin"` etiketini
gerektiren bir alt akış cog'u itirazsız bileşir ve keyfi özel yetki
adlarının ontoloji incelemesini atlamasına olanak tanır.

**Kapanış.** `core.architecture.anti_patterns` içindeki
`kernel_arch_capability_ontology_check` aksiyomu (`verum_kernel::arch_anti_pattern`
içinde `check_capability_ontology_v` ile gerçeklenmiştir), her özel
yetki etiketinin `core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`
içinde (veya sağlanan bütün-genişletilmiş bir kayıt defterinde) yer
almasını şart koşar. Kayıt dışı etiketler, `strict` değerinden
bağımsız olarak ATS-V aşamasında `AP-001 CapabilityEscalation`
(`ATS-V-AP-001`, `Severity.Error`) olarak yüzeye çıkar.

## Saldırı vektörü AT-2 — CVE'siz Teorem {#attack-vector-at-2-theorem-without-cve}

**Kurgu.** Bir cog şu bildirimi yapar:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // esnek kip
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E atlanmış
)
module honest_looking.cog;
```

`[T]` Teorem durumu, her inceleyiciye ve bu cog'a atıfta bulunan
her cog'a "tam olarak kanıtlanmış, yük taşıyıcı" mesajını iletir
(`AP-009`, `Theorem`'i en yüksek derece olarak ele alır; bu da daha
düşük dereceli cog'ların ona güvenle bağımlı olabileceği anlamına
gelir).

**Kapanış olmadan neden işe yarardı.** Temel `AP-010 CveIncomplete`
denetimi yalnızca `strict: true` olduğunda sert hata üretir. Esnek
kipte eksik CVE eksenleri aksi halde uyarı olarak kalır ve derlemenin
geçmesine izin verirdi. Esnek kip uyarılarını gözden kaçıran bir
inceleyici, üç CVE ekseni — İnşacı tanık, Doğrulanabilir strateji ve
Yürütülebilir yapıt — eksik olan bir `[T]` iddiasıyla yeşil bir
derleme görür.

**Kapanış.** `kernel_arch_theorem_cve_required` aksiyomu
(`check_theorem_cve_required_v` ile gerçeklenmiştir), `strict`
bayrağından bağımsız olarak tam bir CVE kapanış üçlüsünden yoksun
(`closure_degree < 3`) herhangi bir `Lifecycle.Theorem(...)`
bildirimi için `AP-010 CveIncomplete` hatasını `Severity.Error`
düzeyine yükseltir. Anlamsal kısıt — `Theorem` tam CVE+ kapanışı
gerektirir — katılık anahtarını geçersiz kılar.

## Saldırı vektörü AT-3 — Yoneda denkliği sahteciliği {#attack-vector-at-3-yoneda-equivalence-forgery}

**Kurgu.** Bir cog, tek bir seçilmiş uzlaşıya dayanarak iki şeklin
denk olduğunu iddia eden bir Yoneda hükmü sunar:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

`Auditor` gözlemcisi tüm şekli yansıtır, bu nedenle onun uzlaşısı
yapısal olarak güçlüdür — yine de seçilmiş tek gözlemcili bir liste,
diğer gözlemcilerin (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`)
bağımsız denetimlerini dışarıda bırakır.

**Kapanış olmadan neden işe yarardı.** `YonedaVerdict` kaydı,
herhangi bir `ObserverAgreement` girdileri listesine izin verir. Boş
bir liste `equivalent: false` verir (`yoneda_verdict_equivalent_predicate`
tarafından zorlanır), ancak `equivalent: true` değerine sahip tek
elemanlı bir liste yapısal olarak iyi türlenmiştir.

**Kapanış.** `kernel_arch_yoneda_canonical_roster_complete` aksiyomu
(`check_yoneda_canonical_roster_complete_v` ile gerçeklenmiştir), iddia
edilen her denklik hükmünün kurallı 5 gözlemcili kadronun tamamını
(`end_user`, `peer_cog`, `stakeholder`, `auditor`, `adversary`)
kapsamasını zorunlu kılar. Eksik kadrolar `AP-032 YonedaInequivalentRefactor`
(`ATS-V-AP-032`, `Severity.Error`) olarak yüzeye çıkar. Bu,
`core.architecture.mtac` içindeki `observer_full_canonical_roster()` ile
eşleşir.

## Saldırı vektörü AT-4 — Bileşim yolu aşımı {#attack-vector-at-4-composition-path-traversal}

**Kurgu.** Bir cog şu bildirimi yapar:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` alanı şekil kaydı içinde yol-sözdizimi kısıtı olmayan
`List<Text>` türündedir. Bir hasım, çözümlemenin amaçlanan modül
hiyerarşisinden kaçıp kaçmadığını sınamak için yol aşımı (path-traversal)
benzeri dizeler sağlar.

**Kapanış olmadan neden işe yarayabilir.** ATS-V'nin kendisi
`composes_with` alanını opak modül adları olarak ele alır ve bileşimi
çözümlenmiş şekillere göre denetler. Yol çözümlemesi mimari tür
sınırının dışında, modül yükleyicisinde gerçekleşir.

**Kapanış durumu.** ATS-V'nin kendi kapsamı dışındadır. Modül
çözümleme ve yol aşımı sertleştirmesi modül yükleyicisinde
(`verum_modules`) yaşar. ATS-V aşaması `composes_with` içindeki her
girdiyi aranacak bir ad olarak ele alır; aramaları modül grafiğiyle
sınırlandırmak yükleyicinin sorumluluğudur. Tehdit modelinin tamlığı
için burada belgelenmiştir.

## Saldırı vektörü AT-5 — `consumes` alanı enjeksiyonu {#attack-vector-at-5-consumes-field-injection}

**Kurgu.** Bir cog şu bildirimi yapar:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` alanı kaynak tüketimi girdilerini taşır. Alt
akış gaz muhasebesi ve denetim tüketicileri keyfi dizeler yerine
yapılandırılmış `<resource>/<N> <unit>` girdileri bekler.

**Kapanış olmadan neden işe yarardı.** `List<Text>` girdileri üzerinde
biçim zorlaması olmasaydı `arch_parse` herhangi bir dize değişmezini
kabul eder ve alt akışa geçirirdi.

**Kapanış.** `kernel_arch_consumes_format_check` aksiyomu
(`check_consumes_format_v` ile gerçeklenmiştir), her girdinin
`<resource_kind>/<positive_integer> <unit>` biçimiyle eşleşmesini
şart koşar; burada `<positive_integer>` başında sıfır olmayan kesinlikle
pozitif bir 10 tabanlı tam sayıdır ve `<unit>` kapalı
`{bytes, ops, ms, ns}` kümesine aittir. Biçim ihlalleri, herhangi bir
alt akış tüketicisi değeri işlemeden önce ATS-V aşamasında
`AP-025 DeclarationDrift` (`ATS-V-AP-025`, `Severity.Error`) olarak
yüzeye çıkar.

## Saldırı vektörü AT-6 — Geri çekilmiş atıf aklama {#attack-vector-at-6-retracted-citation-laundering}

**Kurgu.** Kötü niyetli bir cog `[✗] Retracted` kütüphane koduna atıfta
bulunur:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // Retracted olarak bildirilmiş
)
module evil.payment;
```

CVE uyarınca atıfta bulunan cog `[T]` Teorem iken atıf yapılan cog,
kayıtlı bir geri çekme nedenine sahip `[✗]` Geri Çekilmiş (Retracted)
durumdadır.

**Kapanış olmadan neden işe yarardı.** `AP-009 LifecycleRegression`
genel olarak derece gerilemesi üzerinde tetiklenir (`[✗]` 0 derecesine
sahiptir); bu da bir yazarı geri çekilmiş bir modüle olan bağımlılığı
kaldırmak yerine atıfta bulunan cog'un yaşam döngüsü derecesini `[H]`
gibi daha düşük bir dereceye indirerek derece boşluğunu susturmaya
teşvik edebilir.

**Kapanış.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(çekirdek kapatması `kernel_arch_retracted_citation_check`,
`check_retracted_citation_use` ile gerçeklenmiştir), `cited_lifecycles`
alanını inceler ve geri çekilmemiş herhangi bir cog — kendi derecesinden
bağımsız olarak — bir `Lifecycle.Retracted(...)` cog'una atıfta
bulunduğunda `Severity.Error` ile reddeder. Tanı, atıf yapılan geri
çekilmiş cog'u adlandırır ve kaldırılmasını ya da bildirilen ikamesine
geçilmesini ister (yalnızca başka bir `Lifecycle.Retracted(...)` cog'u
geri çekilmiş bir kronik girdisine bağlanabilir).

## Saldırı vektörü AT-7 — Sessiz CVE ihlalcisi olarak Hipotez {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Kurgu.** Bir araştırma cog'u olgunlaşma planı olmaksızın `[H]`
bildirir:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // @plan(...) özniteliği yok
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Bir alt akış cog'u `my_app.experimental.zk_proof` cog'una atıfta
bulunur. `AP-009 LifecycleRegression`, `[T]`'nin `[H]`'ye atıfta
bulunmasını reddeder, ancak bir yazar doğrulanabilir bir yapıta
doğru hiçbir olgunlaşma yolu sağlamadan `[H]`'yi alt akış modüllerine
yayabilir.

**Kapanış olmadan neden işe yarardı.**
[CVE yedi sembollü taksonomi](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)
uyarınca `[H]` Hipotez, dile getirilmiş bir olgunlaşma yoluna yönelik
**yapısal taahhüdü** taşır. `@plan(...)` olmadan cog sözdizimsel
olarak `[H]` gibi görünürken işlemsel olarak bir `[I]` Yorumlama
(CVE ihlalcisi) niteliğindedir.

**Kapanış.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(çekirdek kapatması `kernel_arch_hypothesis_plan_check`,
`check_hypothesis_without_maturation_plan` ile gerçeklenmiştir), her
`Lifecycle.Hypothesis(...)` cog'unu `DiagnosticContext.has_plan_attribute`
karşısında denetler; `strict: true` olduğunda `Severity.Error` ve
`strict: false` olduğunda `Severity.Warning` üreterek açık bir
`@plan(...)` özniteliği veya açıkça `Lifecycle.Interpretation("...")`
düzeyine indirilmesini gerektirir.

## Saldırı vektörü AT-8 — Sonsuz denetim cilalama {#attack-vector-at-8-audit-infinite-polish}

**Kurgu.** Bir cog, bir `Purpose` bildirmeden katı denetim kapısını
çağırmak için `strict: true` bildirir:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations atlanmış (Maybe.None)
)
module my_app.scratch;
```

Bildirilmiş bir sonlandırma ölçütü olmadan ardışık denetim geçişleri,
cog'un ne zaman kapanmaya hazır olduğuna dair sınırlı bir hedefe sahip
olmaz.

**Kapanış olmadan neden işe yarardı.** [Denetim protokolü §0](./audit-protocol.md#purpose-termination)
içinde işlemselleştirilen [CVE denetim sonlandırma disiplini](./cve/overview.md#purpose-disclosure)
uyarınca, bildirilmiş bir `Purpose` olmaksızın yapılan bir denetimin
durma ölçütü yoktur ve ucu açık bir eleştiriye dönüşür.

**Kapanış.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(çekirdek kapatması `kernel_arch_boundless_audit_check`,
`check_boundless_audit` ile gerçeklenmiştir), `declarations` veya
`declarations.purpose` alanı `Maybe.None` olan herhangi bir `ModuleShape`
(çekirdek `Shape`) üzerinde katı kipte `Severity.Error` ile tetiklenir.
Giderme, yapılandırılmış K/V/E eşikleri karşılandığında denetimin
sonlanması için `Purpose { role, k_min, v_min, e_min }` bildirilmesini
gerektirir.

## Saldırı vektörü AT-9 — Evrensel alt katman kılığı {#attack-vector-at-9-universal-substrate-disguise}

**Kurgu.** Bir cog, hangi bilişsel alt katman altında çalıştığını
açıklamadan katı kipte mimari-yasa statüsü iddia eder:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate atlanmış
)
module my_app.universal_law;
```

Açık alt katman açıklaması olmadan katı bir `[T]` iddiası, CVE'nin
analitik-ayrıştırmacı kipinin doğal olarak uygulanmadığı alanlar
arasında evrensel olarak geçerliymiş gibi görünür.

**Kapanış olmadan neden işe yarardı.**
[CVE bilişsel alt katman açıklaması](./cve/overview.md#substrate-disclosure)
uyarınca `substrate` alanını atlamak, iddianın değerlendirildiği
işlemsel kipi gizler ve kayıtlar arası yanlış uygulamaya olanak tanır.

**Kapanış.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(çekirdek kapatması `kernel_arch_implicit_substrate_check`,
`check_implicit_substrate` ile gerçeklenmiştir), `declarations.substrate`
alanı `Maybe.None` olan katı kipteki her `Lifecycle.Theorem(...)` cog'u
üzerinde `Severity.Error` ile tetiklenir. `CognitiveSubstrate`
bildirmek iddiayı açıkça belirtilen işlemsel kipine sınırlar.

## Saldırı vektörü AT-10 — Çapalanma aşırı genişlemesi {#attack-vector-at-10-anchoring-overextension}

**Kurgu.** Bir cog, paralel `FormalAnchoring` bildirmeden CHL dışı bir
alanı (örneğin kurumsal bir yönetişim yordamını) özel, CHL dışı bir
temel altında `[T]` Teorem olarak biçimselleştirir:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // FormalAnchoring bildirilmemiş
    s
}
```

Altı yerleşik CHL temeli (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`), Curry-Howard-Lawvere çapalanmasında (mantık ↔ türler
↔ kategoriler) yer alır. CHL dışında çapalanmış alanlar — örneğin
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` veya
`DistributedProtocols` — farklı biçimsel çapalanma sınırlarına sahiptir.

**Kapanış olmadan neden işe yarardı.**
[CVE biçimsel çapalanma sınırı](./cve/overview.md#anchoring-disclosure)
uyarınca, bir alanda biçimsel çapalanma kurulmadan önce yöntemsel
CVE ve kurulduktan sonra çapalanmış-biçimsel CVE uygulanır. Açık
`FormalAnchoring` olmadan özel bir CHL dışı `[T]` yapıtı, çapalanma
geleneğini belirtmeden sessizce çapalanmış-biçimsel semantik iddia
eder.

**Kapanış.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(çekirdek kapatması `kernel_arch_anchoring_overextension_check`,
`check_anchoring_overextension` ile gerçeklenmiştir), temeli altı
yerleşik CHL varyantının (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) dışında kalan — yani `Foundation.CustomFoundation(...)`
olan — herhangi bir `Lifecycle.Theorem(...)` şekli üzerinde
`declarations.anchoring` değeri `Maybe.None` olduğunda tetiklenir
(`strict: true` ise `Severity.Error`, `strict: false` ise
`Severity.Warning`). `verum_kernel::arch_parse::parse_foundation` işlevinin şu anda
`@arch_module(...)` üzerinde yalnızca altı yerleşik CHL varyantını
ayrıştırdığına dikkat edin; `AP-039`, bir
`verum_kernel::arch::Foundation::Custom` şekli çekirdek anti-kalıp
denetimine girdiğinde sınırı zorlar.

## Yeni vektörler nasıl eklenir {#how-new-vectors-get-added}

`core.architecture.anti_patterns` içindeki kurallı katalog, öz-atıf
kapanışı (`AP-040 SelfReferenceWithoutOperator`) ve kanıt dürüstlüğü
bandı (`AP-041..AP-046`) dahil olmak üzere 46 anti-kalıbı
(`AP-001..AP-046`) kapsar. Yeni bir tehdit vektörü şu adımlarla
kataloğa katılır:

1. Bir inceleyici veya araştırmacı, mevcut denetimlerin kapsamadığı
   bir sahtecilik, atlatma veya yetki yükseltme yolunu gösterir.
2. Bir gerileme testi, yamalanmamış bir derlemede başarısızlığı
   kanıtlar.
3. `core.architecture.anti_patterns` içine kararlı bir adla
   (`kernel_arch_*_check`) bir kapanış aksiyomu eklenir ve bir vektör
   kodu (`AT-N`) altında çapraz başvuru yapılır.
4. Çekirdek, denetimi `verum_kernel::arch_anti_pattern` içinde
   gerçekler ve içsel dağıtım köprüsünü kaydeder.
5. Taraflar arası sabitleme testi
   (`crates/verum_kernel/tests/k_arch_v_alignment.rs`), yeni aksiyomu
   ve anti-kalıp kodunu kapsayacak şekilde genişletilir.

## Çapraz başvuru {#cross-reference}

- [Anti-kalıp kataloğuna genel bakış](./anti-patterns/overview.md)
- [İşlemselleştirme yüzeyi](./operationalisation.md)
- [Yetki ontolojisi](./primitives/capability.md)

---
sidebar_position: 1
title: "Sekiz Mimari İlkel"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — ATS-V'nin üzerine kurulduğu sekiz Verum-yerel ilkel."
slug: "/tr/docs/architecture-types/primitives"
locale: "tr"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Mimari İlkeler {#the-architectural-primitives}

Verum Mimari Tür Sistemi (ATS-V) dışarıdan yabancı kavramlar ithal
etmez. Her mimari iddia — yetki, sınır, yaşam döngüsü, bileşim
disiplini — *mevcut Verum sözdizimiyle* ifade edilir: varyantlar,
kayıtlar, öznitelikler ve protokoller. Aşağıda listelenen ilkeler
kurallı söz dağarcığını oluşturur.

İlk sekiz ilkel (cog başına ilkeler) tek bir cog'un mimari
niyetini tanımlar. Dokuzuncu ilkel (CVE), bir cog'un kendi
İnşacı / Doğrulanabilir / Yürütülebilir (Constructive / Verifiable /
Executable) yükümlülüğünü nasıl kanıtladığını ifade eder. Onuncu ilkel
(Corpus) ise hiçbir tekil cog'un tek başına güvence veremeyeceği
cog'lar arası özellikleri kapsar.

Bu sayfa bir genel bakıştır. Her ilkelin tablodan bağlantı verilen
kendi derinlemesine belgesi vardır; ATS-V'ye yeni başlayan okurlar bu
sayfayı sırayla okumalı, ardından kendi çalışmalarında karşılık
gelen sırayla derinlemesine incelemeleri takip etmelidir.

## 1. İlk bakışta ilkeler {#1-the-primitives-at-a-glance}

### Cog başına ilkeler {#per-cog-primitives}

| # | İlkel | Verum yüzeyi | Yanıtladığı soru | Derinlemesine |
|---|-------|--------------|------------------|---------------|
| 1 | **Capability** | `type Capability is …` (varyant) | Bu cog *ne* yapabilir? | [ayrıntılar](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (kayıt) | Cog'un kenarından ne geçer ve nasıl? | [ayrıntılar](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Bu cog hangi eş cog'larla bileşir? | [ayrıntılar](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (varyant) | Bu yapıt hangi CVE aşamasındadır? | [ayrıntılar](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (varyant) | Kanıt bütününü hangi üst-kuramsal profil taşır? | [ayrıntılar](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (varyant) | Bu kod nerede yürütülür? | [ayrıntılar](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (varyant) | Hangi mantıksal kabul edilebilirlik katmanında yer alır? | [ayrıntılar](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (çekirdek `Shape`) | Toplu taşıyıcı — bir `ModuleShape`, mimari parmak izinin *kendisidir*. | [ayrıntılar](./shape.md) |

### Yükümlülük tasdik ilkesi {#discharge-attestation-primitive}

| # | İlkel | Verum yüzeyi | Yanıtladığı soru | Derinlemesine |
|---|-------|--------------|------------------|---------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Cog, İnşacı / Doğrulanabilir / Yürütülebilir yükümlülüğünü nasıl tasdik eder? | [ayrıntılar](./cve.md) |

### Cog'lar arası ilkel {#cross-cog-primitive}

| # | İlkel | Verum yüzeyi | Yanıtladığı soru | Derinlemesine |
|---|-------|--------------|------------------|---------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *Tüm cog grafiği* bir arada nasıl görünür? | [ayrıntılar](./corpus.md) |

## 2. Toplu taşıyıcı — `Shape` {#2-the-aggregate-shape}

Her cog mimari niyetini `@arch_module(...)` özniteliğiyle bildirir.
Derleyici bu özniteliği, standart kütüphanede `core.architecture.types.ModuleShape`
olarak yansıtılan çekirdek taşıyıcısı `verum_kernel::arch::Shape`
içine okur — bu yapı, cog başına ilkeleri, yazar tarafından bildirilmiş
yetki alan varlığı bayraklarını, CVE kapanış üçlüsünü, isteğe bağlı
CVE bildirimlerini ve bir katılık bayrağını bir araya getiren 13 alanlı
bir kayıttır:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape`, cog'un mimari türüdür. Uyumlu şekillere sahip iki cog
doğrudan `A ⊗ B` altında bileşir; temelleri veya yürütme katmanları
uyuşmayan cog'lar açık bir köprü gerektirir (bkz.
[composition](./composition.md)).

## 3. `@arch_module` nasıl `Shape` üzerine okunur {#3-how-archmodule-reads-onto-shape}

Bu açıklama adlandırılmış argümanları herhangi bir sırada kabul eder —
esnek kipte her alan isteğe bağlıdır ve varsayılan olarak
`shape_default_for_unannotated()` değerini alır. En sade açıklama
şöyledir:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…bu da `exposes` / `requires` kısıtları belirtilmemiş
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc`
(varsayılan), `MsfsStratum.LFnd`, `strict: false` ve
`declarations: Maybe.None` değerlerine sahip bir şekil üretir.

Katı kipte tam bir `Theorem` bildirimi ise CVE kapanışı ve
`ShapeDeclarations` sağlar:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

Derleyici ayrıştırma sırasında her alanı tek tek doğrular ve ardından
şekli cog gövdesi ve eş kayıt defteriyle karşılaştırarak denetler.
`requires` içinde gövdenin kullanmadığı bir yetki bildirmek tutucudur
(çağrı grafiği kapatıldığında `verum arch query` tarafından `dead_rights`
olarak yüzeye çıkarılır veya ilgili yetkiler için `AP-017 OrphanCapability`
uyarısı üretir); bunun tersi — gövdenin, yazılmış bir `requires`
listesi dışında kalan tanınmış bir yetkiyi kullanması — ise
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)
hatasıdır.

## 4. "Yeni dilbilgisi yok" disiplini {#4-the-discipline-of-no-new-grammar}

Her ilkel önceden var olan üç Verum dilbilgisi biçiminden birini
kullanır:

- **Varyant türleri** (`type X is A | B(T) | …`) numaralandırmaları taşır:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, vb.
- **Kayıt türleri** (`type X is { … }`) toplulukları taşır: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Öznitelikler** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) bildirimlere eklenen açıklamaları
  taşır.

Bir `architecture` anahtar sözcüğü yoktur. Bir `capability` anahtar
sözcüğü yoktur. Mimari cog'lar için özel bir `module …` bildirim biçimi
yoktur. Bu disiplin *katıdır*: yeni bir dilbilgisi üretimi gerektirecek
bir uzantı, o ilkelin kurallı kümeye ait olmadığının kanıtı sayılır.

Bu yaklaşım üç yönden karşılığını verir:

1. **Araç yeniden kullanımı.** LSP, biçimlendirici, ayrıştırıcı, tür
   denetleyicisi ve makro genişletici ATS-V kodu üzerinde sıfır özel
   durum dilbilgisi kuralıyla çalışır.
2. **Geçiş ergonomisi.** Bir kod tabanı ATS-V'yi kademeli olarak —
   her seferinde tek bir cog'u açıklayarak — bayrak günleri, ayrıştırıcı
   sürüm bölünmeleri veya dil sunucusu yükseltmeleri olmadan
   benimseyebilir.
3. **Kendi kendine uygulama.** ATS-V'nin kendi `core.architecture.types`
   cog'u `@arch_module(...)` ile açıklanmıştır. Uygulama kodunu
   doğrulayan tür denetleyicisi ATS-V'nin kendi ilkelerini de doğrular.
   Ayrıcalıklı bir kaçış kapısı yoktur.

## 5. İlkeleri bağlam olmadan okuma {#5-reading-primitives-without-context}

Her ilkelin derinlemesine sayfası kendi içinde bütündür. Önce
[boundary](./boundary.md) sayfasını okumadan [capability](./capability.md)
sayfasını okuyabilirsiniz. Derinlemesine sayfalardaki tüm çapraz
başvurular bu kategorideki diğer belgelere ve ilgili `core/` standart
kütüphane türlerine işaret eder — hiçbir zaman dahili belirtimlere
değil.

Mimari türlemeye önceden aşina olmadan sisteme giren bir okur, şu
okuma sırasından en yüksek verimi alacaktır:

1. **[Lifecycle](./lifecycle.md)** — CVE 7 sembollü taksonomisi.
   Lifecycle en basit ilkedir ve kod incelemelerinde en sık karşılaşılanıdır.
2. **[Capability](./capability.md)** — birinci sınıf "izin" türü.
   Yetkiler mimari yetkinin birimidir ve bileşim boyunca korunur.
3. **[Shape](./shape.md)** — toplu taşıyıcı. Lifecycle ve Capability
   tanıdık hale geldiğinde `ModuleShape`'in geri kalan alanları kolayca
   okunur.
4. **[Foundation](./foundation.md)** — üst-kuramsal profil. Özellikle
   farklı kanıt bütünlerini bir arada kullanan ekipler için önemlidir.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — yürütme
   yerleşimi ve mantıksal kabul edilebilirlik konumlandırması. Çoğu cog
   varsayılanları (`MultiTier([Interp, Aot])` veya `Aot`, `LFnd`) kullanır;
   bunlar özellikle katmanlar arası köprüler ve kanıt bütünü
   katmanlandırması için önem kazanır.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   cog'lar arası trafik disiplini. Çoğu cog makul varsayılanları kullanır;
   bunlar çok cog'lu projelerde yük taşıyıcı hale gelir.

## 6. Örnekle disiplin {#6-the-discipline-by-example}

Küçük ve işlenmiş bir örnek, ilkelerin birbirine nasıl kenetlendiğini
gösterir. Mimari niyeti aşağıdaki gibi olan bir ödeme mutabakatı
cog'umuz var:

- *Teorem sınıfı* yapıt (yük taşıyıcı; tam CVE kapanışına ve bildirilmiş
  `Purpose` / `CognitiveSubstrate` alanlarına sahip).
- Defter veritabanı okumaları, mutabakat yazmaları, bir dolandırıcılık
  algılayıcısına giden gRPC çağrısı ve günlükleyici/yapılandırma okumaları
  gerektirirken yukarı akış çağırıcılarına mutabakat kalıcılığı sunar.
- `payment.fraud` ve `payment.audit` ile bileşir.
- ZFC + 2-inacc temelinde, `LFnd` katmanında, AOT katman 1'de çalışır.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

ATS-V aşaması bunu birbiriyle bağlantılı sekiz yükümlülük olarak okur:

1. **Lifecycle** — `[T]` Teorem bildirir; tam CVE kapanışı zorunludur
   (`AP-010`) ve katı kipte `Purpose` (`AP-037`) ile `CognitiveSubstrate`
   (`AP-038`) gereklidir.
2. **Foundation** — kanıt bütünü `ZfcTwoInacc` kullanır; HoTT veya
   Cubical'a yapılan yabancı atıflar bir funktor köprüsü gerektirir
   (`AP-005`, `AP-026`).
3. **Stratum** — `LFnd` katmanında yerleşir; `LAbs` bildirilmesi
   koşulsuz olarak reddedilir (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — gövde AOT katman 1'i hedefler; uyumsuz eş katmanlar
   `AP-004 TierMixing` tetikler (`@bridge_tier(...)` ayrıştırıcısı
   `verum_kernel::arch_parse` içinde mevcuttur, ancak `check_tier_mixing`
   uyumsuzlukları bastırmak için henüz `@bridge_tier`'e danışmaz).
5. **Capability `requires`** — gövdenin neleri kullanabileceğini sabitler
   (defter okumaları, mutabakat yazmaları, giden gRPC, günlükleyici,
   yapılandırma). `requires` dışındaki tanınmış herhangi bir gövde yetkisi
   `AP-001 CapabilityEscalation` tetikler.
6. **Capability `exposes`** — bileşen eşlere sunulan yüzeyi bildirir
   (`B.requires ⊆ A.exposes`, `verum_kernel::arch_composition` içinde ve
   çekirdek sondalarında `AP-018 MissingHandoff` ile zorlanır;
   `phase_ats_v` içinde henüz bağlı değildir); gövdenin kendi izinlerini
   genişletmez.
7. **Boundary invariants** — ya-hep-ya-hiç semantiğini, önce kimlik
   doğrulamalı işlemeyi ve geri basınç uyumunu bildirir
   (`AP-012 InvariantViolation` ve `AP-014 UnauthenticatedCrossing`,
   `verum_kernel::arch_anti_pattern` içinde yer alır ve bugün
   `phase_ats_v` içindeki gövde taramalarından beslenmek yerine
   `arch_probe` / birim testleri aracılığıyla çalıştırılır).
8. **Composition** — eş yaşam döngüsü sıralaması (`AP-009` / `AP-024`) ve
   eş temel uyumluluğu (`AP-005` / `AP-019`) için `payment.fraud` ve
   `payment.audit`'e giden eş kenarlarını bildirir; çevrim algılama
   (`AP-003`), `verum audit --arch-corpus` içinde çözümlenmiş `mount`
   kenarları üzerinden çalışır (`phase_ats_v` içinde henüz
   `composes_with`'ten bağlanmamıştır).

Bu yükümlülükler tür sisteminin içinde yaşar. ATS-V aşaması, olağan
tür hatalarının yanında her ihlal için kararlı `ATS-V-AP-NNN` tanıları
üretir.

## 7. Her ilkelin sistemin geri kalanına bağlandığı yer {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| İlkel | Bağlandığı yer … |
|-------|------------------|
| **Capability** | özellik sistemi (`PropertySet`), bağlam sistemi (`using [...]`), satır tabanlı yetki çıkarımı (`verum arch query`) ve [Üç ortogonal eksen](../orthogonality.md). |
| **Boundary** | kablo kodlaması (`core.encoding`), geri basınç (`core.runtime`) ve kimlik doğrulama (`core.security`). |
| **Composition** | modül sistemi (`mount`), `core.architecture.composition` ve cog paket bağımlılıkları (`verum package`). |
| **Lifecycle** | CVE ([yedi sembol](../cve/seven-symbols.md)), denetim raporları ve kanıt bütününün olgunlaşması. |
| **Foundation** | çerçeve-aksiyom envanteri (`verum audit --framework-axioms`), temel sınıflandırması (`verum audit --foundation-profiles`) ve kanıt dışa aktarımı. |
| **Tier** | VBC bayt kodu + LLVM AOT + GPU hattı; `verum run --interp` ve `--aot` karşılaştırması. |
| **Stratum** | mantıksal kabul edilebilirlik (`AP-011`) ve [MSFS Koordinatı](../../verification/msfs-coord.md) disiplini. |
| **Shape** | toplu taşıyıcı — `verum arch check`, `verum arch query`, `verum inspect` ve tüm ATS-V denetim kapıları tarafından tüketilir. |

Her bağlantı ilgili derinlemesine belgede ayrıntılı olarak belgelenmiştir.

## 8. ATS-V açıklamasının *olmadığı* şeyler {#8-what-ats-v-annotation-is-not}

Yaygın yanlış okumaları önleyen birkaç netleştirme:

- **`@arch_module(...)` bir çalışma zamanı izin sistemi değildir.** Bir
  *türdür* — gövde ve eş grafiğiyle karşılaştırılan statik bir mimari
  belirtimdir. Çalışma zamanı bağımlılık bağlaması
  [bağlam sisteminin](../../language/context-system.md) görevidir.
- **`ModuleShape`'in çağrı başına çalışma zamanı temsili yoktur.**
  Derleyici `Shape`'i derleme zamanında sıfır çalışma zamanı dağıtım ek
  yüküyle statik olarak denetler. Kaynak kod olmadan tedarik zinciri
  denetimi için AOT ikili dosyaları, `verum inspect <binary> [--json]`
  ile okunabilen salt okunur bir `VERUM_SHAPE_MANIFEST_v1` JSON
  bildirimi gömer.
- **`requires` alanını fazla bildirmek bir yükseltme hatası değil, tutucu bir yaklaşımdır.**
  *Eksik bildirim* (gövdenin, yazılmış `requires` listesi dışında X
  kullanması) `AP-001` tetikler. Fazladan bildirilmiş kullanılmayan
  girdiler, çağrı grafiği kapatıldığında `verum arch query` içinde
  `dead_rights` olarak görünür (ve ilgili kullanılmayan yetkiler
  `AP-017` üzerinden uyarı verir).
- **`requires: []` yazmak, `requires` alanını atlamakla aynı değildir.**
  Açıkça yazılmış boş bir liste gövdeyi sıfır zorunlu yetkiyle
  kısıtlar (`capability_fields.requires == true`); `requires` alanını
  atlamak ise gövdeyi kısıtsız bırakır (`capability_fields.requires == false`).
  Buna karşılık `composes_with: []` yalnızca giden bileşim eşlerinin
  olmadığını bildirir.

## 9. Çapraz başvurular {#9-cross-references}

- [Capability — birinci sınıf olanak](./capability.md)
- [Boundary — türlenmiş cog'lar arası trafik](./boundary.md)
- [Composition — cog bileşim cebiri](./composition.md)
- [Lifecycle — CVE 7 sembollü taksonomi](./lifecycle.md)
- [Foundation — üst-kuramsal profil](./foundation.md)
- [Tier — yürütme yerleşimi](./tier.md)
- [Stratum — mantıksal kabul edilebilirlik katmanı](./stratum.md)
- [Shape — toplu taşıyıcı](./shape.md)
- [CVE — İnşacı / Doğrulanabilir / Yürütülebilir ilkeler](./cve.md)
- [Corpus — cog'lar arası ilkeler](./corpus.md)
- [Üç ortogonal eksen](../orthogonality.md) — yetki, özellik ve bağlam
  karşılaştırması.
- [Anti-kalıplara genel bakış](../anti-patterns/overview.md) — ATS-V'nin
  beş bantta tespit ettiği kırk altı kurallı kusur (`AP-001`..`AP-046`).
- [Denetim protokolü](../audit-protocol.md) — Shape'leri tüketen denetim
  kapılarının nasıl çalıştırılacağı.

---
sidebar_position: 9
title: "Shape — toplu taşıyıcı"
description: "Shape kaydı: bir cog'un bildirdiği her mimari ilkelin toplamı. @arch_module üzerinden şekillerin okunması ve yazılması."
slug: "/tr/docs/architecture-types/primitives/shape"
locale: "tr"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — toplu taşıyıcı {#shape-aggregate-carrier}

ATS-V'de **Shape**, toplu taşıyıcıdır — bir cog'un bildirdiği *her*
mimari ilkelin tek bir türlenmiş değer olarak paketlendiği 13 alanlı
kayıttır. Mimari tür denetleyicisinin okuduğu, denetim kapılarının
tükettiği ve projenin bileşim cebirinin üzerinde akıl yürüttüğü yapı
Shape'tir.

Yalnızca tek bir ATS-V derinlemesine incelemesini okuyacaksanız,
diğerlerini bir araya getiren belge budur — her ilkelin birbiriyle
bağlantısını kurar.

## 1. Shape kaydı {#1-the-shape-record}

Standart kütüphane taşıyıcısı `core.architecture.types.ModuleShape`'tir.
Derleyici `verum_kernel::arch::Shape` kullanır. Her ikisi de yetki alanı
varlığını saklanan yetki listelerinden ayrı tutar ve 13 alanın tamamını
birebir eşzamanlı olarak taşır:

| Alan | Tür | Taşıdığı bilgi |
|------|-----|----------------|
| `exposes` | `List<Capability>` | Diğer bileşenlere sunulan yetkiler |
| `requires` | `List<Capability>` | Gövde kullanımı çıkarımına karşı kısıtlanan zorunlu yetkiler |
| `capability_fields` | `CapabilityFieldPresence` | Boş listeler dahil `requires` ve `exposes` alanlarının yazılıp yazılmadığı |
| `preserves` | `List<BoundaryInvariant>` | Cog'un uyduğunu bildirdiği sınır değişmezleri |
| `consumes` | `List<Text>` | Sınırlı kaynak harcama girdileri (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Yürütme yerleşimi |
| `foundation` | `Foundation` | Üst-kuramsal profil |
| `stratum` | `MsfsStratum` | Mantıksal kabul edilebilirlik katmanı |
| `cve_closure` | `CveClosure` | C / V / E yükümlülük yerine getirme (discharge) üçlüsü |
| `lifecycle` | `Lifecycle` | CVE 7 sembollü olgunlaşma durumu |
| `composes_with` | `List<Text>` | Giden bileşim eş cog adları |
| `strict` | `Bool` | Katı kip ayrıştırma ve anti-kalıp kurallarının uygulanıp uygulanmayacağı |
| `declarations` | `Maybe<ShapeDeclarations>` | İsteğe bağlı CVE bildirimleri (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Sekizinci ATS-V ilkelini oluşturan *Boundary* (`core.architecture.types.Boundary`),
`ModuleShape` üzerindeki `preserves` alanını cog'un ileti türleriyle
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding`
ve `physical_layer` ile eşleştirir.

## 2. CveClosure üçlüsü {#2-the-cveclosure-triple}

`ModuleShape.cve_closure`, cog'un CVE ekseni yükümlülük atıflarını bir
kayıt olarak özetler:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Her biri `Maybe` türünden üç alan:

- **`constructive`** — İnşacı tanığı üreten işlevi veya kurucuyu
  adlandıran `Maybe.Some(path)`; yoksa `Maybe.None`.
- **`verifiable_strategy`** — [doğrulama merdivenindeki](../../verification/gradual-verification.md)
  dokuz sıralı `VerifyStrategy` basamağından (`Runtime`, `Static`,
  `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
  `Synthesize`) birini seçen `Maybe.Some(strategy)`; aksi halde
  `Maybe.None`.
- **`executable`** — Yürütülebilir giriş noktasını veya derleme/denetim
  komutunu adlandıran `Maybe.Some(entry_or_command)`; aksi halde
  `Maybe.None`.

`@arch_module(...)` içinde `verum_kernel::arch_parse::parse_arch_module`,
hem `cve_closure: CveClosure { ... }` kayıt yazımını hem de üç düz
alanı (`cve_closure_C`, `cve_closure_V_strategy` ve `cve_closure_E`)
kabul eder. `cve_closure_degree(cve) -> Int` (0..=3) ve
`cve_closure_is_fully_closed(cve) -> Bool` yardımcıları üçlüyü
doğrudan inceler. `strict: true` kipinde veya bir `Lifecycle.Theorem(...)`
cog'unda herhangi bir eksenin eksik olması
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) tetikler.

## 3. strict bayrağı {#3-the-strict-flag}

`ModuleShape.strict: Bool` katı mimari zorlamayı denetler.
Varsayılan: `false`.

`strict: true` kipinde:

- **Ayrıştırma zamanı CVE kapanışı**: `parse_arch_module`, üç
  CVE kapanış alanının tamamını (`cve_closure_C`,
  `cve_closure_V_strategy`, `cve_closure_E` veya eksiksiz bir
  `cve_closure: CveClosure { ... }`) zorunlu kılar; herhangi birinin
  atlanması `ArchParseError.MissingRequired` yükseltir.
- **Yasaklı geçiş durumu**: `Lifecycle.Interpretation`,
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
  üzerinden reddedilir.
- **Zorunlu CVE bildirimleri**: `declarations.purpose` alanının
  atlanması [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  tetikler; `Lifecycle.Theorem(...)` için `declarations.substrate`
  alanının atlanması [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  tetikler.
- **Önem derecesi yükseltmesi**: Esnek kipte `Warning` üreten dört
  denetim — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` ve
  `AP-040 SelfReferenceWithoutOperator` — `Error` düzeyine yükseltilir.

`strict: true`, olgun üretim cog'ları için önerilen ayardır; kod
tabanları bunu her seferinde tek bir cog için kademeli olarak
etkinleştirebilir.

## 4. `@arch_module(...)` özniteliği — tam yüzey {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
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

Esnek kipte her alan isteğe bağlıdır ve
`shape_default_for_unannotated()` (çekirdek
`verum_kernel::arch::Shape::default_for_unannotated()`) varsayılanına döner:

| Alan | Varsayılan |
|------|------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Atlanmış kısıt (`capability_fields.exposes == false`); saklanan liste `[]` |
| `requires` | Atlanmış kısıt (`capability_fields.requires == false`); saklanan liste `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (giden bileşim eşi bildirilmedi) |
| `cve_closure` | tümü `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()`, 13 temel
öznitelik alan adını (`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`)
sabitleşir ve `parse_arch_module` ayrıca `cve_closure` ile
`declarations` kayıt alanlarını da kabul eder. Bir alan adını
yinelemek veya tek bir modül sınırına iki `@arch_module` özniteliği
bağlamak `parse_arch_module` içinde `ArchParseError.DuplicateDeclaration`
(çekirdek tarafında bir ayrıştırıcı hatası) ile başarısız olur.

Ayrıştırıcı, her yetki alanının bulunup bulunmadığını korur. Açıkça
`requires: []` yazmak zorunlu yetkileri boş kümeyle kısıtlar; alanı
atlamak ise böyle bir iddiada bulunmaz. `exposes` kendi varlık bayrağına
sahiptir. Verum `ModuleShape` taşıyıcısı her iki bayrağı da
`capability_fields` içinde tutar; çıkarılan bir liste yazar tarafından
bildirilmiş niyet haline gelmez.

`@arch_module(...)` taşımayan bir cog mimari denetimlerden boşluksal
olarak (vacuously) geçer ve `verum audit --arch-coverage` bunu bir
açıklama kapsamı boşluğu olarak raporlar.

## 5. Shape nasıl denetlenir {#5-how-the-shape-is-checked}

ATS-V aşaması (`verum_kernel::arch_phase::run_arch_phase_one_with`
işlevini çağıran `crates/verum_compiler/src/pipeline/ats_v_phase.rs`),
Shape'i cog gövdesine ve eş kayıt defterine karşı beş aşamada doğrular:

1. **Öznitelik ayrıştırma.** `parse_arch_module` her alan adını
   (yazım ipucuyla `UnknownField`), değer biçimini (`InvalidValue`),
   varyant yazımını (`UnknownVariant`), tekilliği (`DuplicateDeclaration`)
   ve katı kip CVE varlığını (`MissingRequired`) doğrular.
2. **Gövdeye karşı Shape.** Satır tabanlı geçişli yetki çıkarımı,
   çıkarılan gövde yetkilerini açıkça yazılmış bir `requires` kısıtıyla
   karşılaştırır (`AP-001 CapabilityEscalation`). Atlanmış bir
   `requires` kısıtsız kalır; `exposes` sunulan bir yüzeyi tanımlar ve
   gövde izinlerini hiçbir zaman genişletmez. Çözümlenmemiş çağrılar
   tahmin edilmek yerine görünür kalır. AT-5, `consumes` biçimini
   doğrular (`unit ∈ {bytes, ops, ms, ns}` olmak üzere
   `<resource>/<positive_int> <unit>`, aksi halde `AP-025 DeclarationDrift`)
   ve kanıt dürüstlüğü toplayıcıları `AP-041`..`AP-046`'yı denetler.
3. **Cog'lar arası eş ve geçişli denetimler.** Çözümlenmiş
   `composes_with` eşleri ve oturum şekil kayıt defteri şu denetimleri
   besler: `AP-004` (katman karıştırma),
   `AP-005` / `AP-019` (doğrudan ve geçişli temel uyumluluğu),
   `AP-009` / `AP-024` (doğrudan ve geçişli yaşam döngüsü sıralaması),
   `AP-026` (`phase_ats_v` içinde yabancı temel gövde yapıları) ve
   `AP-033` (geri çekilmiş atıflar). Çevrim algılama (`AP-003`),
   çözümlenen `mount` kenarları üzerinden `verum audit --arch-corpus`
   içinde çalışır (henüz `phase_ats_v` içine bağlanmamıştır).
4. **CVE kapanışı ve ifade hijyeni.** `AP-010`, CVE kapanışı
   tamlığını denetler (`Lifecycle.Theorem` için koşulsuz olarak ve tüm
   `strict: true` cog'ları için); `phase_ats_v` içinde `AP-034`
   (`@plan` bağlı olmadığından şu anda her `Lifecycle.Hypothesis`
   üzerinde tetiklenir), `AP-035` (`strict: true`), `AP-037`
   (`Purpose`) ve `AP-038` (`CognitiveSubstrate`) doğrudan çalışırken,
   `AP-036` (`observer_role_register_mismatches`), `AP-039` (CHL dışı
   temeller) ve `AP-040` (`self_module_path`)
   `verum_kernel::arch_anti_pattern` içinde yer alır ve henüz
   `phase_ats_v` tarafından doldurulmaz.
5. **Katman ve kanıt dürüstlüğü.** `AP-011`, `MsfsStratum.LAbs`'i
   reddeder ve `AP-041`..`AP-046` boşluksal sözleşmeleri, sessiz
   kabulleri (admits), yalın `Bool` tanıklarını, eksik boşluksuz-kalma
   tanıklarını, sertifikasız aksiyomları ve eksik negatif kontrolleri
   reddeder.

Her ihlal kararlı bir `ATS-V-AP-NNN` RFC kodu, okunabilir bir ileti ve
önerilen bir düzeltme taşır.

## 6. Bir projenin Shape'lerini okuma {#6-reading-a-project-s-shapes}

Dört CLI yüzeyi tekil dosyalar ve tüm bütünler genelinde Shape'leri
inceler:

- **`verum arch query --at FILE [--json]`** — çıkarılan yetki
  satırlarını, yazılmış `requires` sabitlemesini, `exposes`'u,
  yükseltmeleri, ölü hakları ve çözümlenmemiş yerel çağrıları yazdırır.
- **`verum arch check FILE [--strict] [--format json]`** — bir `.vr`
  dosyası üzerinde ATS-V aşamasını çalıştırır.
- **`verum audit --arch-coverage`** — `.vr` dosyaları genelindeki
  `@arch_module(...)` benimsenme yoğunluğunu
  `target/audit-reports/arch-coverage.json` içine raporlar.
- **`verum audit --arch-corpus [--format json]`** — her açıklanmış
  cog'u gezer, cog'lar arası analiz çalıştırır ve
  `target/audit-reports/arch-corpus.json` dosyasına yazar:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Programatik erişim {#7-programmatic-access}

Her iki taraf da hizalanmış erişimciler sunar
([`cross-side-pin`](../cross-side-pin.md) tarafından sabitlenmiştir):

**Çekirdek tarafı (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — açıklanmamış temel şekli
  oluşturur.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `requires: []` açıkça yazıldığında `Some(&[])`; atlandığında `None`.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  yazılmış `exposes` kısıtı (hiçbir zaman gövde kullanımı vermez).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — yaşam döngüsü projeksiyonları.

**Verum tarafı (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Denetim raporlarını tüketen araçlar, etiket dizelerini veya dereceleri
yeniden türetmek yerine bu erişimcileri kullanmalıdır.

## 8. Şekil silinmesi ve AOT bildirim incelemesi {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` derleme zamanında statik olarak denetlenir — işlev
çağrılarında **çağrı başına çalışma zamanı temsili yoktur** ve sıfır
çalışma zamanı dağıtım ek yükü oluşur.

Kaynak dosyalar olmadan tedarik zinciri denetimi için AOT kod
üreticisi (`verum_codegen`), derlenmiş AOT ikili dosyalarının özel
bir bölümüne salt okunur bir `VERUM_SHAPE_MANIFEST_v1` JSON bildirimi
(`schema_version`, `tool_version`, sabitlenmiş modüller ve çıkarılan
yetki yüzeyi) gömer. Derlenmiş herhangi bir AOT ikilisini doğrudan
şu komutla inceleyin:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Bu özellik, çağrı başına sıfır yürütme ek yükü eklerken denetçilerin
özgün `.vr` kaynaklarına ihtiyaç duymadan derlenmiş bir yapıtın ne
bildirdiğini ve ondan hangi yetkilerin çıkarıldığını doğrulamasına
olanak tanır.

## 9. Çapraz başvurular {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — Shape'in bir araya getirdiği yedi türlenmiş
  ilkel.
- [CVE ilkeleri](./cve.md) — `ShapeDeclarations` ve `CveClosure`.
- [Corpus ilkeleri](./corpus.md) — Shape'ler üzerindeki cog'lar arası
  değişmezler.
- [CVE'ye genel bakış](../cve/overview.md) — `CveClosure` üçlüsünün
  altındaki çerçeve.
- [Anti-kalıplara genel bakış](../anti-patterns/overview.md) — Shape'leri
  tüketen 46 kalıp (`AP-001`..`AP-046`).
- [Denetim protokolü](../audit-protocol.md) — kapı çalıştırıcısı.
- [Üç ortogonal eksen](../orthogonality.md) — yetki, özellik ve bağlam
  karşılaştırması.

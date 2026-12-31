---
sidebar_position: 32
title: verify
description: "Kademeli doğrulama düzeyleri, kanıt denemesi ilke dağıtımı, sertifika zarfı incelemesi, AC/OC tutarlılık sertifikaları ve çekirdek sağlamlık envanterleri."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} ve core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} genelinde geçmektedir; on iki VerificationLevel varyantının tamamı, ProofAttempt ilke dağıtımı, CertificateSummary doğrulaması, AC/OC tutarlılık sertifikaları, soyut çekirdek sağlamlık şeması ve önyükleme kernel_v0 terimleri, türetimleri, türleme kuralları ile deşarj lemma yardımcıları kapsanmaktadır. Çekirdek deşarj aksiyom modülleri ve yerel AOT eşdeğerliği ayrıca izlenmektedir."
locale: "tr"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/tr/docs/stdlib/verify"
---

# `core.verify` — Doğrulama ilkesi, sertifikalar ve sağlamlık envanterleri {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify`, Verum'un derleyiciye ait doğrulama iş hattının Halka 4
(`core/rings.toml` içinde `language-services`) standart kütüphane
tamamlayıcısıdır. İki yüzeye net biçimde ayrılır:

1. **Kullanıcıya dönük ilke ve sertifika yüzeyi** — `core.verify.*` şemsiye
   kökünden yeniden dışa aktarılır:
   - `core.verify.level`: 12 düzeyli kademeli doğrulama merdiveni, sıra
     izdüşümü ve yetenek yüklemleri.
   - `core.verify.attempt`: derleyicinin denetim eleme (check-elision)
     tablosuyla eşleşen `ProofAttempt` ve `VerificationOutcome` ilke
     dağıtımı.
   - `core.verify.certificate`: salt okunur `CertificateSummary` zarfı
     incelemesi ve şema doğrulaması.
   - `core.verify.coherence`: işlemsel α-sertifika ⟺ ε-sertifika tutarlılık
     sertifikaları (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Üst-kuramsal ve sağlamlık doğrulama yüzeyi** — kullanıcıya dönük ad
   alanının sade kalması için nitelikli yolla açıkça bağlanır (`mount`):
   - `core.verify.kernel_soundness`: 38 kurallı soyut çekirdek şema envanteri.
   - `core.verify.kernel_v0`: önyükleme Calculus of Constructions (CoC)
     modeli ve 10 kurallı denetim listesi.
   - `core.verify.kernel_self_soundness`: yüklemsel yansıma kulesi
     deşarj aksiyomları.
   - `core.verify.codegen_soundness`: altı derleyici geçişi benzetim
     deşarj aksiyomu.
   - `core.verify.separation_soundness`: ayrım mantığı yüzey hizalama
     deşarj aksiyomu.

## Bir doğrulama modülü seçme {#choosing-a-verification-module}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| 12 kademeli doğrulama düzeyini (`Runtime`..`Synthesize`) ayrıştırma, karşılaştırma ve metne dönüştürme | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (`core.verify` altında yeniden dışa aktarılır) |
| Hedef bir düzeye karşı bir `ProofAttempt` için denetim eleme (check-elision) ilkesini değerlendirme | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (`core.verify` altında yeniden dışa aktarılır) |
| Üretilen kanıt sertifikası zarflarını inceleme ve şema doğrulamasından geçirme | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (`core.verify` altında yeniden dışa aktarılır) |
| İşlemsel α-sertifika ⟺ ε-sertifika tutarlılık tanıklarını doğrulama | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (`core.verify` altında yeniden dışa aktarılır) |
| Çekirdek kural listelerini, CoC önyükleme terimlerini veya deşarj aksiyomlarını denetleme | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Nitelikli `core.verify.*` alt modülleri |
| Doğrudan biçimsel teoremler, kanıt terimleri veya mantıksal birleştiriciler yazma | [`core.proof`](./proof) veya [`core.logic`](./logic) | Kardeş biçimsel yöntem modülleri |

## Düzeyleri özniteliklere ve CLI kiplerine eşleme {#level-attribute-mapping}

| `@verify(...)` ek açıklaması | `core.verify.level.VerificationLevel` | `verum verify --mode` | Güvence |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Yalnızca çalışma zamanı doğrulama denetimleri |
| `@verify(static)` | `Static` | `proof` | Ağır SMT olmadan hızlı sözdizimsel / veri akışı deşarjı |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (varsayılan) | İyileştirmelerin ve sözleşmelerin standart SMT doğrulaması |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Genişletilmiş zaman aşımı, portföy yarışı, sonlanma ve değişmezler |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Çapraz doğrulanan yükümlülükler + çekirdekçe yeniden denetlenen kanıt sertifikaları |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC işlemsel tutarlılığı (α-sertifika ⟺ ε-sertifika sembolik/çalışma zamanı/çift yönlü) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Tanık sentezi (kipli olarak dikgen üst sınır) |

:::note{title="Çalışma zamanı çözücüsü değil, ilke ve doğrulama yüzeyi"}
SMT çözümleme, kanıt çıkarımı, çekirdek yeniden oynatma ve sertifika
imzalama derleyiciye aittir. `core.verify` içindeki işlevler kütüphane
koduna verilen saf ilke ve üstveri değerleri üzerinde çalışır:
`evaluate_attempt`, `validate_schema` veya `verify_alpha_epsilon_correspondence`
çağrısı yapmak bir SMT çözücüsünü çağırmaz ya da çekirdek tarafından
denetlenmiş bir kanıt izi üretmez.
:::

## Hızlı başlangıç {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Modül haritası {#module-map}

| Alt modül | `core.verify` altında yeniden dışa aktarılır mı? | Rol |
|---|---|---|
| `core.verify.level` | Evet | 12 varyantlı `VerificationLevel`, sıra izdüşümü, ayrıştırma ve yetenek yüklemleri |
| `core.verify.attempt` | Evet | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` ve sonuç yüklemleri |
| `core.verify.certificate` | Evet | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, üstveri arama |
| `core.verify.coherence` | Evet | α-sertifika ⟺ ε-sertifika tutarlılık protokolü, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Hayır (nitelikli mount) | 38 kurallı `KernelRule` envanteri, `LemmaStatus` sınıflandırması ve sayım sorguları |
| `core.verify.kernel_v0` | Hayır (nitelikli mount) | Önyükleme 5 kuruculu CoC modeli (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) ve `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Hayır (nitelikli mount) | Yüklemsel yansıma kulesi `@kernel_discharge` aksiyomları |
| `core.verify.codegen_soundness` | Hayır (nitelikli mount) | Altı kod üretimi geçişi benzetim `@kernel_discharge` aksiyomları |
| `core.verify.separation_soundness` | Hayır (nitelikli mount) | Ayrım mantığı `.vr` ↔ çekirdek yüzeyi hizalama `@kernel_discharge` aksiyomu |

---

## Doğrulama düzeyleri {#verification-levels}

`core.verify.level`, sayılabilir bir sıra merdiveni $\nu = \omega \cdot c + k$
boyunca kesin olarak sıralanmış on iki deşarj stratejisi tanımlar. `Off`
düzeyi yoktur: `Runtime` ($\nu = 0$) taban düzeydir ve dinamik denetimleri
korur. `Refinement` ve `Termination` ayrı düzeyler değildir — arıtma
(refinement) denetimleri `Static` düzeyinde başlar, sonlandırma/değişmez
yükümlülükleri ise `Thorough` düzeyinde girer.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — dynamic check
    | Static           // ν = 1     — dataflow / CBGR / const fold
    | Fast             // ν = 2     — bounded single-solver SMT
    | Formal           // ν = ω     — full SMT portfolio
    | Proof            // ν = ω+1   — tactic proof + kernel re-check
    | Thorough         // ν = ω·2   — formal + invariant obligations
    | Reliable         // ν = ω·2+1 — thorough + cross-solver agreement
    | Certified        // ν = ω·2+2 — reliable + certificate export
    | CoherentStatic   // ν = ω·2+3 — α-cert + symbolic ε-claim
    | CoherentRuntime  // ν = ω·2+4 — α-cert + runtime ε-monitor
    | Coherent         // ν = ω·2+5 — α/ε bidirectional check
    | Synthesize;      // ν ≤ ω·3+1 — inverse search across synthesis space
```

`VerificationLevel`; `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` (kurallı
ek açıklama dizgesini işler) ve `Debug` (varyant adını işler) protokollerini
uygular.

### Sıra merdiveni ve yetenek matrisi {#ordinal-ladder-and-capability-matrix}

| Varyant | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Düzey sorgu işlevleri {#level-query-functions}

Proje doğrulama düzeyleri çevresel küresel durumdan okunmak yerine
`Verum.toml` içinde veya `@verify(<strategy>)` öznitelikleri aracılığıyla
yapılandırılır; `core.verify.level` sağlanan bir `VerificationLevel` üzerinde
saf işlevler sunar:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` büyük/küçük harfe duyarlıdır ve tanınmayan dizgeler için
  `Maybe.None` döndürür.
- `is_stricter_than(a, b)`, `(nu_omega_coeff, nu_finite_offset)` sıra
  çiftlerini sözlüksel olarak karşılaştırır.
- `allows_runtime_fallback` yalnızca `Runtime` ve `Static` için `true`
  döndürür; `Fast` ve tüm daha güçlü düzeyler başarılı bir kanıt gerektirir.

---

## Kanıt denemesi dağıtımı (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt`, araçların ve kullanıcı kütüphanelerinin derleyiciyle
birebir aynı denetim eleme ve başarısızlık ilkesini uygulayabilmesi için
`verum_verification::level` yapısını yansıtır.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### İlke karar tablosu {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` ile `Synthesize` arası (tutarlı stratejiler dahil) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check`, `EmitRuntimeCheck` ve `FallbackWithWarning(_)`
  için `true`; `ElideCheck` ve `HardFail(_)` için `false` döndürür.
- `is_hard_failure` yalnızca `HardFail(_)` için `true` döndürür.
- `is_warning` yalnızca `FallbackWithWarning(_)` için `true` döndürür.
- Hem `ProofAttempt` hem de `VerificationOutcome` türleri `PartialEq`, `Eq`,
  `Clone` ve `Debug` uygular.

---

## Sertifika zarfı özeti (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate`, çekirdeğin SMT sertifika zarfının
(`verum_kernel::SmtCertificate`) en küçük, okumaya yönelik bir görünümünü
sunar. Kullanıcı kodunun izlerde sahtecilik yapamaması için kanıt izi
baytlarıyla birlikte tam yeniden oynatılabilir bir sertifika oluşturma
çekirdekle sınırlandırılmıştır.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` ancak ve ancak
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  koşulu sağlandığında `true` döndürür (`0` sürümü eski sürüm öncesi
  zarflar için kabul edilir).
- `get_metadata`, `cert.metadata` listesini ekleme sırasıyla tarar; bir
  anahtar birden fazla kez geçiyorsa ilk eşleşen değer kazanır.
- `metadata_count`, `cert.metadata.len()` değerini döndürür.
- `has_metadata`, `cert` değerini tüketmeden başvuru üzerinden anahtar
  üyeliğini denetler.
- `CertificateSummary` türü `PartialEq`, `Eq`, `Clone` ve `Debug` uygular.
- VBC arşivleri içinde kanıt nesnelerinin içerik adresli paket depolaması
  için [`core.proof.pcc`](/tr/docs/stdlib/proof#proof-carrying-code-pcc-vr)
  bölümüne bakın.

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## İşlemsel tutarlılık (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence`, `@verify(coherent)` stratejileri altında bir
ifade etme sertifikası ($\alpha$-sertifika, `core.action.articulation.Articulation`
aracılığıyla) ile bir yürürlüğe koyma sertifikası ($\varepsilon$-sertifika,
`core.action.enactments.Enactment` aracılığıyla) arasındaki karşılığı
denetleyen **AC/OC işlemsel tutarlılığı** için standart kütüphane tanık
yüzeyini tanımlar.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};
```

### İşlevler ve başvuru örneği {#functions-and-reference-instance}

| Sembol | İmza / rol |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — yalnızca `CoherenceVerdict.Decidable` için `true` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — `"Decidable"`, `"SemiDecidable"` veya `"Undecidable"` döndürür |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — sertifikanın karar verilebilirlik yargısını okur |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — yalnızca `cert.is_round_trip_id()` ve `coherence_verdict_is_decidable(cert.verdict())` sağlandığında `true` |
| `IdentityCoherenceCert` | $\alpha$-sertifika ile $\varepsilon$-sertifikasının örtüştüğü önemsiz biçimde tutarlı teoremler için somut `@derive(Clone)` `CoherenceCert` gerçeklemesi (`round_trip_witness` `Maybe.Some(RoundTripWitness.Identity)` döndürür, `verdict` `CoherenceVerdict.Decidable` döndürür) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict`; `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) ve `Debug`
protokollerini uygular.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Üst-kuramsal ve sağlamlık doğrulama yüzeyi {#meta-theoretic-and-soundness-attestation-surface}

Aşağıdaki beş modül `core.verify` altından doğrudan yeniden dışa
aktarılmaz. Denetim gezginleri, üst-kuram incelemeleri veya çekirdek deşarj
sınırlarına atıfta bulunan kanıt derlemleri yazarken bunları nitelikli yolla
bağlayın.

### Çekirdek kuralı sağlamlık envanteri (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness`, yedi `RuleCategory` parçası (`CatStructural`,
`CatCubical`, `CatRefinement`, `CatQuotient`, `CatInductive`, `CatSmtAxiom`,
`CatDiakrisis`) genelinde `crates/verum_kernel/` ile paylaşılan 38 kural
tanımlayıcısını (`KERNEL_RULE_COUNT = 38`) yansıtır.

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Kural başına dürüst sınıflandırma {#honest-per-rule-classification}

Envanter; soyut şema sınıflandırmasını, eksik model yargılarını,
çalıştırılabilir retleri ve harici çerçeve atıflarını bilinçli olarak ayırır:

| Sınıflandırma | Sayı | Kurallar | Anlamı |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | **Soyut kural şemasında** kanıtlanmış olarak sınıflandırılmıştır; çalıştırılabilir denetleyicinin kararlarını modele bağlamak için hâlâ bir karşılık kanıtı gerekir |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Yargısı (kip derinliği eşitsizliği, bildirim kayıt defteri, katı olumluluk, dal türlemesi, yetkili aksiyom araması) soyut dışa aktarımda ifade edilemeyen çalıştırılabilir çekirdek denetimleri |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Çalıştırılabilir çekirdek tarafından açıkça **reddedilir** (kabul edilmiş varsayımlardan farklıdır) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | `core.verify.kernel_v0.lemmas.*` üzerinden yönlendirilen doğrulanmamış yukarı akış `mathlib4` veya `zfc` başvurularını korur |
| `Admitted` | 0 | (yok) | Envanterde sıfır açık kabul (admission) |

#### Genel API {#public-api}

| Modül / yeniden dışa aktarım | Semboller |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(kayıt/varyant alanları gizlidir)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(kayıt/varyant alanları gizlidir)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Önyükleme CoC modeli (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0`, en küçük 5 kuruculu bir de Bruijn Calculus of
Constructions terim dili ve 10 kurallı bir türetim modeli tanımlar. `kernel_v0`,
`kernel_v0/lemmas`, `kernel_self_soundness`, `codegen_soundness` ve
`separation_soundness` altındaki şemsiye `mod.vr` dosyalarının alt modüllerini
genel olarak yeniden dışa aktarmadığına dikkat edin; yaprak alt modülleri
doğrudan bağlayın (örneğin `core.verify.kernel_v0.soundness.soundness_roster`).
`kernel_v0.soundness` içindeki `RuleSoundnessRecord` ve `LemmaStatus` alanları
denetim incelemesi için herkese açıktır; alt düzey terim/bağlam/türetim
alanları ise modüle özel kalmaya devam eder (sağlanan kurucuları ve
erişimcileri kullanın):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, kurucular `variable`, `universe`, `type_universe`, `product`,
  `abstraction`, `application`, artı `same_term`, `substitute`,
  `is_strictly_positive` ve `occurs_in`.
- **`Context` ve `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  de Bruijn tür yığını (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` ve türleme yargısı `Judgment`.
- **`Derivation` ve `DefinitionalEquality`**: 10 durumlu `Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  kurucular `reflexivity`, `beta_step`, `eta_step`, `then_step` ile birlikte),
  `term_of`, `type_of` ve `core.verify.kernel_v0.rules.*` altındaki kural
  kurucuları.
- **Denetim listesi (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` ile 10
  `RuleSoundnessRecord` girdisi döndürür — 4 kural (`T-Var`, `T-Univ`,
  `T-FwAx`, `T-Pos`) `Proved` olarak işaretlidir ve 6 kural (`T-Pi-Form`,
  `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`)
  `core.verify.kernel_v0.lemmas.*` altındaki yaprak dosyalarda yer alan beş
  `@framework` yardımcı sav bildirimine işaret eder (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Önyükleme modeli ve üretim yerel çekirdeği"}
`core.verify.kernel_v0` Verum tarafında bir önyükleme modelidir ve
`crates/verum_kernel/` içindeki **üretim yerel denetleyicisinden ayrıdır**.
`core.verify.kernel_v0.lemmas/` içindeki beş bildirim, tek başına makine
tarafından denetlenmiş Verum kanıtları değil, harici alanyazına
(`mathlib4` / `zfc`) atıfta bulunan `@framework` aksiyomlarıdır. `kernel_v0`
modülünü çalıştırılabilir denetleyicinin bağımsız bir sağlamlık kanıtı
olarak değerlendirmeyin.
:::

### Sağlamlık doğrulama modülleri (`@kernel_discharge` aksiyomları) {#soundness-attestation-modules-kerneldischarge-axioms}

Üç özelleşmiş alt modül, kanıt derlemlerinin ve denetim alt komutlarının
üst-kuramsal ve derleyici sınırlarına açıkça atıfta bulunabilmesi için
`@framework(...)` atıflarıyla eşleştirilmiş `@kernel_discharge(...)`
aksiyomları bildirir:

| Modül | Bildirilen `@kernel_discharge` aksiyomları | Kapsam ve güven notu |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | `ZFC + 2-inacc` altında üst-kuramsal yansıma kulesi sınırını kaydeder (içsel öz-tutarlılık iddia etmek yerine Gödel eksiklik teoremini açıkça kabul eder) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | `verum audit --codegen-attestation` tarafından izlenen altı derleyici geçişini yansıtır; şu anda mekanize Verum benzetim kanıtları yerine yayımlanmış benzetim diyagramı atıflarıyla kabul edilmektedir |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) ile `crates/verum_kernel/` arasındaki yapısal hizalamayı doğrular |

---

## Uyumluluk durumu {#conformance-status}

| Alt modül | Durum | Uyumluluk paketi ve notlar |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Doğrulanmış ilke ve sertifika alt modüllerinin şemsiye yeniden dışa aktarımları |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 düzey, ayrıştırma, sıra izdüşümleri, yetenek yüklemleri |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — ilke dağıtımı (`evaluate_attempt`), sonuç yüklemleri ve `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, üstveri arama, `has_metadata` ve `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε tutarlılık protokolü ve `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — soyut yargı şeması, evren modeli düzeyleri, kural kategorileri, teorem derlemi envanteri ve `LemmaStatus` sınıflandırması (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` sözdizimi/yerine koyması, de Bruijn `Context`, `Derivation`/`DefinitionalEquality`, çalıştırılabilir türleme kuralları (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), deşarj lemma yardımcıları (`beta`, `cartesian`, `eta`, `sub`, `subst`) ve 10 kurallı `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | Yansıma kulesi `@kernel_discharge` aksiyomları |
| `core.verify.codegen_soundness` | **undocumented** | Kod üretimi geçişi benzetim `@kernel_discharge` aksiyomları |
| `core.verify.separation_soundness` | **undocumented** | Ayrım mantığı hizalama `@kernel_discharge` aksiyomu |

## Derleyici tarafı gerçeklemesi {#compiler-side-implementation}

Bu bildirimleri destekleyen derleyici doğrulama iş hattı şurada yer alır:

- `crates/verum_smt/` — çözücüden bağımsız biçimsel doğrulama dağıtımı
- `crates/verum_kernel/` — güvenilen kanıt denetleyicisi ve sertifika doğrulaması
- `crates/verum_verification/` — doğrulama koşulu üretimi ve düzey izdüşümü
- `crates/verum_compiler/src/phases/verification_phase.rs` — derleyici iş hattı tümleşimi

## Ayrıca bkz. {#see-also}

- **[Doğrulama → kademeli doğrulama](/tr/docs/verification/gradual-verification)** — `@verify(...)` düzeylerinin derlemeyi nasıl yönlendirdiği.
- **[Doğrulama → tutarlılık](/tr/docs/verification/coherence)** — işlemsel α/ε tutarlılık anlambilimi.
- **[Doğrulama → güvenilen çekirdek](/tr/docs/verification/trusted-kernel)** — yerel kanıt denetleyicisinin mimarisi.
- **[Doğrulama → çekirdek v0](/tr/docs/verification/kernel-v0)** — önyükleme CoC belirtimi.
- **[Doğrulama → kod üretimi doğrulaması](/tr/docs/verification/codegen-attestation)** — derleyici geçişi benzetim doğrulaması.
- **[Doğrulama → yansıma kulesi](/tr/docs/verification/reflection-tower)** — yüklemsel yansıma sınırı.
- **[Stdlib → kanıt](/tr/docs/stdlib/proof)** — kanıt paketleri, arıtma yansıması, sözleşmeler, taktikler ve çekirdek köprüleri.
- **[Stdlib → mantık](/tr/docs/stdlib/logic)** — Kripke kip, doğrusal ve ayrım mantığı cebirleri.

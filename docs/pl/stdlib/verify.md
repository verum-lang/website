---
sidebar_position: 32
title: verify
description: "Stopniowe poziomy weryfikacji, dyspozycja polityk prób dowodów, inspekcja kopert certyfikatów, certyfikaty spójności AC/OC oraz inwentarze poprawności jądra."
status: partial
status_detail: "Testy zgodności interpretera przechodzą dla core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} oraz core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, obejmując wszystkie dwanaście wariantów VerificationLevel, dyspozycję polityki ProofAttempt, walidację CertificateSummary, certyfikaty spójności AC/OC, abstrakcyjny schemat poprawności jądra oraz rozruchowe termy, wywody, reguły typowania i pomocnicze lematy rozładowania kernel_v0. Moduły aksjomatów rozładowania w jądrze oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/pl/docs/stdlib/verify"
---

# `core.verify` — Polityka weryfikacji, certyfikaty i inwentarze poprawności {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` jest odpowiednikiem biblioteki standardowej w Pierścieniu 4
(`language-services` w `core/rings.toml`) dla potoku weryfikacji należącego do
kompilatora Verum. Dzieli się wyraźnie na dwie powierzchnie:

1. **Powierzchnia polityk i certyfikatów dla użytkownika** — reeksportowana w
   katalogu głównym `core.verify.*`:
   - `core.verify.level`: 12-poziomowa drabina stopniowej weryfikacji, rzutowanie
     porządkowe i predykaty możliwości.
   - `core.verify.attempt`: dyspozycja polityk `ProofAttempt` i `VerificationOutcome`
     dopasowana do tabeli eliminacji sprawdzeń kompilatora.
   - `core.verify.certificate`: inspekcja koperty `CertificateSummary` tylko do
     odczytu oraz walidacja schematu.
   - `core.verify.coherence`: operacyjne certyfikaty spójności α-cert ⟺ ε-cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Powierzchnia metateoretyczna i poświadczeń poprawności** — montowana jawnie
   przez ścieżkę kwalifikowaną, aby przestrzeń nazw użytkownika pozostała przejrzysta:
   - `core.verify.kernel_soundness`: 38-regułowy abstrakcyjny inwentarz schematu jądra.
   - `core.verify.kernel_v0`: rozruchowy model Rachunku Konstrukcji (CoC) i
     10-regułowa lista audytu.
   - `core.verify.kernel_self_soundness`: aksjomaty rozładowania predykatywnej
     wieży refleksji.
   - `core.verify.codegen_soundness`: sześć aksjomatów rozładowania symulacji
     przebiegów kompilatora.
   - `core.verify.separation_soundness`: aksjomat rozładowania wyrównania
     powierzchni logiki separacji.

## Wybór modułu weryfikacji {#choosing-a-verification-module}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Parsowanie, porównywanie i renderowanie 12 poziomów stopniowej weryfikacji (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (reeksportowany w `core.verify`) |
| Ewaluacja polityki eliminacji sprawdzeń dla `ProofAttempt` względem poziomu docelowego | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (reeksportowany w `core.verify`) |
| Inspekcja i walidacja schematu wyemitowanych kopert certyfikatów dowodów | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (reeksportowany w `core.verify`) |
| Weryfikacja operacyjnych świadków spójności α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (reeksportowany w `core.verify`) |
| Audyt list reguł jądra, rozruchowych termów CoC lub aksjomatów rozładowania | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Kwalifikowane podmoduły `core.verify.*` |
| Bezpośrednie tworzenie twierdzeń formalnych, termów dowodowych lub kombinatorów logicznych | [`core.proof`](./proof) lub [`core.logic`](./logic) | Pokrewne moduły metod formalnych |

## Mapowanie poziomów na atrybuty i tryby CLI {#level-attribute-mapping}

| Adnotacja `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Gwarancja |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Wyłącznie sprawdzenia asercji w czasie wykonania |
| `@verify(static)` | `Static` | `proof` | Szybkie rozładowanie składniowe / przepływu danych bez ciężkiego SMT |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (domyślnie) | Standardowa weryfikacja SMT uściśleń i kontraktów |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Wydłużony limit czasu, wyścig portfelowy (portfolio race), terminacja i niezmienniki |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Krzyżowo zwalidowane zobowiązania + certyfikaty dowodów ponownie sprawdzone przez jądro |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Spójność operacyjna AC/OC (α-cert ⟺ ε-cert symbolicznie/w czasie wykonania/dwukierunkowo) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Synteza świadków (modalnie ortogonalne ograniczenie górne) |

:::note{title="Powierzchnia polityk i poświadczeń, a nie solwer czasu wykonania"}
Kompilator zarządza rozwiązywaniem SMT, ekstrakcją dowodów, odtwarzaniem w jądrze
oraz podpisywaniem certyfikatów. Funkcje w `core.verify` operują na czystych
wartościach polityk i metadanych przekazanych do kodu bibliotecznego: wywołanie
`evaluate_attempt`, `validate_schema` czy `verify_alpha_epsilon_correspondence`
nie uruchamia solwera SMT ani nie tworzy śladu dowodu sprawdzonego przez jądro.
:::

## Szybki start {#quick-start}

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

## Mapa modułu {#module-map}

| Podmoduł | Reeksportowany w `core.verify`? | Rola |
|---|---|---|
| `core.verify.level` | Tak | 12-wariantowy `VerificationLevel`, rzutowanie porządkowe, parsowanie oraz predykaty możliwości |
| `core.verify.attempt` | Tak | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` i predykaty wyników |
| `core.verify.certificate` | Tak | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, wyszukiwanie metadanych |
| `core.verify.coherence` | Tak | Protokół spójności α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Nie (montowanie kwalifikowane) | 38-regułowy inwentarz `KernelRule`, klasyfikacja `LemmaStatus` oraz zapytania spisowe |
| `core.verify.kernel_v0` | Nie (montowanie kwalifikowane) | Rozruchowy 5-konstruktorowy model CoC (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) i `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Nie (montowanie kwalifikowane) | Aksjomaty `@kernel_discharge` predykatywnej wieży refleksji |
| `core.verify.codegen_soundness` | Nie (montowanie kwalifikowane) | Sześć aksjomatów `@kernel_discharge` symulacji przebiegów generatora kodu |
| `core.verify.separation_soundness` | Nie (montowanie kwalifikowane) | Aksjomat `@kernel_discharge` wyrównania powierzchni logiki separacji `.vr` ↔ jądro |

---

## Poziomy weryfikacji {#verification-levels}

`core.verify.level` definiuje dwanaście strategii rozładowania uporządkowanych
ściśle wzdłuż drabiny przeliczalnych liczb porządkowych $\nu = \omega \cdot c + k$.
Nie ma poziomu `Off`: poziomem bazowym jest `Runtime` ($\nu = 0$), który
zachowuje sprawdzenia dynamiczne. `Refinement` i `Termination` nie są osobnymi
poziomami — sprawdzenia uściśleń (refinement) zaczynają się od `Static`, a
zobowiązania terminacji i niezmienników wchodzą na poziomie `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — sprawdzenie dynamiczne
    | Static           // ν = 1     — przepływ danych / CBGR / zwijanie stałych
    | Fast             // ν = 2     — ograniczone pojedynczym solwerem SMT
    | Formal           // ν = ω     — pełne portfolio SMT
    | Proof            // ν = ω+1   — dowód taktyczny + ponowne sprawdzenie w jądrze
    | Thorough         // ν = ω·2   — weryfikacja formalna + zobowiązania niezmienników
    | Reliable         // ν = ω·2+1 — wnikliwa + zgodność międzysolwerowa
    | Certified        // ν = ω·2+2 — niezawodna + eksport certyfikatu
    | CoherentStatic   // ν = ω·2+3 — α-cert + symboliczne roszczenie ε
    | CoherentRuntime  // ν = ω·2+4 — α-cert + monitor ε czasu wykonania
    | Coherent         // ν = ω·2+5 — dwukierunkowe sprawdzenie α/ε
    | Synthesize;      // ν ≤ ω·3+1 — przeszukiwanie odwrotne przestrzeni syntezy
```

`VerificationLevel` implementuje `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(renderuje kanoniczny ciąg adnotacji) oraz `Debug` (renderuje nazwę wariantu).

### Drabina porządkowa i macierz możliwości {#ordinal-ladder-and-capability-matrix}

| Wariant | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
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

### Funkcje zapytań o poziomy {#level-query-functions}

Poziomy weryfikacji projektu konfiguruje się w `Verum.toml` lub poprzez atrybuty
`@verify(<strategy>)`, a nie odczytuje z otaczającego stanu globalnego;
`core.verify.level` udostępnia czyste funkcje nad przekazanym `VerificationLevel`:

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

- `parse_level` rozróżnia wielkość liter i zwraca `Maybe.None` dla
  nierozpoznanych napisów.
- `is_stricter_than(a, b)` porównuje pary porządkowe leksykograficznie po
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` zwraca `true` wyłącznie dla `Runtime` i `Static`;
  `Fast` oraz wszystkie silniejsze poziomy wymagają udanego dowodu.

---

## Dyspozycja prób dowodów (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` odzwierciedla `verum_verification::level`, dzięki czemu
narzędzia i biblioteki użytkownika mogą stosować dokładnie tę samą politykę
eliminacji sprawdzeń i zgłaszania błędów co kompilator.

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

### Tabela decyzji polityki {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| Od `Fast` do `Synthesize` (w tym strategie spójnościowe) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` zwraca `true` dla `EmitRuntimeCheck` oraz
  `FallbackWithWarning(_)`, a `false` dla `ElideCheck` i `HardFail(_)`.
- `is_hard_failure` zwraca `true` wyłącznie dla `HardFail(_)`.
- `is_warning` zwraca `true` wyłącznie dla `FallbackWithWarning(_)`.
- Zarówno `ProofAttempt`, jak i `VerificationOutcome` implementują `PartialEq`,
  `Eq`, `Clone` oraz `Debug`.

---

## Podsumowanie koperty certyfikatu (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` udostępnia minimalny, przeznaczony do odczytu widok
koperty certyfikatu SMT jądra (`verum_kernel::SmtCertificate`). Konstruowanie
pełnego odtwarzalnego certyfikatu z bajtami śladu dowodu jest zastrzeżone dla
jądra, aby kod użytkownika nie mógł fałszować śladów.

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

- `validate_schema` zwraca `true` wtw., gdy
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (wersja `0` jest akceptowana dla starszych, niewersjonowanych kopert).
- `get_metadata` skanuje `cert.metadata` w kolejności wstawiania; jeśli klucz
  występuje wielokrotnie, wygrywa pierwsza pasująca wartość.
- `metadata_count` zwraca `cert.metadata.len()`.
- `has_metadata` sprawdza przynależność klucza przez referencję bez konsumowania
  `cert`.
- `CertificateSummary` implementuje `PartialEq`, `Eq`, `Clone` oraz `Debug`.
- Adresowane zawartością przechowywanie pakietów obiektów dowodów wewnątrz
  archiwów VBC opisano w [`core.proof.pcc`](/pl/docs/stdlib/proof#proof-carrying-code-pcc-vr).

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

## Spójność operacyjna (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` definiuje w bibliotece standardowej powierzchnię świadków
dla **spójności operacyjnej AC/OC** — sprawdzania odpowiedniości między
certyfikatem artykulacji ($\alpha$-cert, przez `core.action.articulation.Articulation`)
a certyfikatem ustanowienia ($\varepsilon$-cert, przez
`core.action.enactments.Enactment`) w ramach strategii `@verify(coherent)`.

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

### Funkcje i instancja referencyjna {#functions-and-reference-instance}

| Symbol | Sygnatura / rola |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` wyłącznie dla `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — zwraca `"Decidable"`, `"SemiDecidable"` lub `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — odczytuje werdykt rozstrzygalności certyfikatu |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` wtw., gdy `cert.is_round_trip_id()` oraz `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Konkretna implementacja `@derive(Clone)` protokołu `CoherenceCert` dla trywialnie spójnych twierdzeń, których $\alpha$-cert i $\varepsilon$-cert pokrywają się (`round_trip_witness` zwraca `Maybe.Some(RoundTripWitness.Identity)`, a `verdict` zwraca `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implementuje `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) oraz `Debug`.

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

## Powierzchnia metateoretyczna i poświadczeń poprawności {#meta-theoretic-and-soundness-attestation-surface}

Pięć poniższych modułów **nie** jest zbiorczo eksportowanych z `core.verify`.
Montuj je przez ścieżkę kwalifikowaną podczas pisania narzędzi audytu,
inspekcji metateoretycznych lub korpusów dowodowych przywołujących granice
rozładowania w jądrze.

### Inwentarz poprawności reguł jądra (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` odzwierciedla 38 identyfikatorów reguł
współdzielonych z `crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) w siedmiu
fragmentach `RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`,
`CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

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

#### Rzetelna klasyfikacja poszczególnych reguł {#honest-per-rule-classification}

Inwentarz celowo rozróżnia abstrakcyjną klasyfikację schematu, brakujące sądy
modelu, wykonywalne odmowy oraz odwołania do zewnętrznych frameworków:

| Klasyfikacja | Liczba | Reguły | Znaczenie |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Sklasyfikowane jako udowodnione w **abstrakcyjnym schemacie reguł**; nadal wymagany jest dowód odpowiedniości wiążący decyzje wykonywalnego weryfikatora z modelem |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Wykonywalne sprawdzenia jądra, których sądy (nierówność głębokości modalnej, rejestr deklaracji, ścisła dodatniość, typowanie gałęzi, autorytatywne wyszukiwanie aksjomatów) nie mogą zostać wyrażone w abstrakcyjnym eksporcie |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Jawnie **odrzucane** przez wykonywalne jądro (odróżniane od przyjętych założeń) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Zachowują niezweryfikowane nadrzędne odwołania `mathlib4` lub `zfc` kierowane przez `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (brak) | Zero jawnych przyjęć bez dowodu w inwentarzu |

#### Publiczne API {#public-api}

| Moduł / reeksport | Symbole |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(pola rekordów/wariantów są prywatne)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(pola rekordów/wariantów są prywatne)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Rozruchowy model CoC (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` definiuje minimalny, 5-konstruktorowy język termów
Rachunku Konstrukcji w indeksach de Bruijna oraz 10-regułowy model wyprowadzeń.
Zauważ, że parasolowe pliki `mod.vr` w `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness` oraz `separation_soundness` nie
reeksportują publicznie swoich podmodułów; montuj bezpośrednio podmoduły liściowe
(na przykład `core.verify.kernel_v0.soundness.soundness_roster`). Pola
`RuleSoundnessRecord` oraz `LemmaStatus` w `kernel_v0.soundness` są publiczne
na potrzeby inspekcji audytowych, natomiast pola niższego poziomu dla termów,
kontekstu i wyprowadzeń pozostają prywatne dla modułu (używaj udostępnionych
konstruktorów i akcesorów):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, z konstruktorami `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, a także `same_term`, `substitute`,
  `is_strictly_positive` oraz `occurs_in`.
- **`Context` i `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  stos typów w notacji de Bruijna (`empty`, `depth`, `extend_context`,
  `lookup`, `lookup_shifted`), `ForwardAxiomWitness` oraz sąd typowania
  `Judgment`.
- **`Derivation` i `DefinitionalEquality`**: 10-przypadkowy `Derivation` (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`,
  z konstruktorami `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` oraz konstruktory reguł w `core.verify.kernel_v0.rules.*`.
- **Lista audytu (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  zwraca 10 wpisów `RuleSoundnessRecord` o statusie
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 reguły
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) są oznaczone jako `Proved`, a 6 reguł
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`)
  wskazuje na pięć deklaracji lematów `@framework` w plikach liściowych w
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Model rozruchowy a produkcyjne jądro natywne"}
`core.verify.kernel_v0` jest modelem rozruchowym po stronie Verum i **różni się
od produkcyjnego natywnego weryfikatora** w `crates/verum_kernel/`. Pięć
deklaracji w `core.verify.kernel_v0.lemmas/` to aksjomaty `@framework`
cytujące literaturę zewnętrzną (`mathlib4` / `zfc`), a nie samodzielne dowody
zweryfikowane maszynowo w Verum. Nie traktuj `kernel_v0` jako niezależnego
dowodu poprawności wykonywalnego weryfikatora.
:::

### Moduły poświadczeń poprawności (aksjomaty `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Trzy wyspecjalizowane podmoduły deklarują aksjomaty `@kernel_discharge(...)` w
parze z cytowaniami `@framework(...)`, aby korpusy dowodowe i podpolecenia audytu
mogły jawnie przywoływać granice metateoretyczne oraz granice kompilatora:

| Moduł | Zadeklarowane aksjomaty `@kernel_discharge` | Zakres i uwaga o zaufaniu |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Rejestruje metateoretyczną granicę wieży refleksji w `ZFC + 2-inacc` (jawnie uznając twierdzenie Gödla o niezupełności zamiast twierdzić o wewnętrznej samospójności) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Odzwierciedla sześć przebiegów kompilatora śledzonych przez `verum audit --codegen-attestation`; obecnie przyjęte z cytowaniami opublikowanych diagramów symulacji zamiast zmechanizowanych dowodów symulacji w Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Poświadcza strukturalną zgodność między `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) a `crates/verum_kernel/` |

---

## Status zgodności {#conformance-status}

| Podmoduł | Status | Zestaw zgodności i uwagi |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Zbiorcze reeksporty zweryfikowanych podmodułów polityk i certyfikatów |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 poziomów, parsowanie, rzutowania porządkowe, predykaty możliwości |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — dyspozycja polityki (`evaluate_attempt`), predykaty wyników oraz `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, wyszukiwanie metadanych, `has_metadata` oraz `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protokół spójności α/ε i `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — abstrakcyjny schemat osądów, poziomy modelu uniwersów, kategorie reguł, inwentarz korpusu twierdzeń oraz klasyfikacja `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — składnia/podstawianie `CoreTerm`, `Context` de Bruijna, `Derivation`/`DefinitionalEquality`, wykonywalne reguły typowania (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), pomocnicze lematy rozładowania (`beta`, `cartesian`, `eta`, `sub`, `subst`) oraz 10-regułowa funkcja `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | Aksjomaty `@kernel_discharge` wieży refleksji |
| `core.verify.codegen_soundness` | **undocumented** | Aksjomaty `@kernel_discharge` symulacji przebiegów generatora kodu |
| `core.verify.separation_soundness` | **undocumented** | Aksjomat `@kernel_discharge` wyrównania logiki separacji |

## Implementacja po stronie kompilatora {#compiler-side-implementation}

Potok weryfikacji kompilatora stojący za tymi deklaracjami znajduje się w:

- `crates/verum_smt/` — niezależna od solwera wysyłka weryfikacji formalnej
- `crates/verum_kernel/` — zaufany weryfikator dowodów i weryfikacja certyfikatów
- `crates/verum_verification/` — generowanie warunków weryfikacji i rzutowanie poziomów
- `crates/verum_compiler/src/phases/verification_phase.rs` — integracja z potokiem kompilatora

## Zobacz także {#see-also}

- **[Weryfikacja → stopniowa weryfikacja](/pl/docs/verification/gradual-verification)** — jak poziomy `@verify(...)` sterują kompilacją.
- **[Weryfikacja → spójność](/pl/docs/verification/coherence)** — semantyka operacyjnej spójności α/ε.
- **[Weryfikacja → zaufane jądro](/pl/docs/verification/trusted-kernel)** — architektura natywnego weryfikatora dowodów.
- **[Weryfikacja → kernel v0](/pl/docs/verification/kernel-v0)** — specyfikacja rozruchowego modelu CoC.
- **[Weryfikacja → poświadczenie generatora kodu](/pl/docs/verification/codegen-attestation)** — poświadczenie symulacji przebiegów kompilatora.
- **[Weryfikacja → wieża refleksji](/pl/docs/verification/reflection-tower)** — granica predykatywnej refleksji.
- **[Stdlib → proof](/pl/docs/stdlib/proof)** — pakiety dowodów, refleksja uściśleń, kontrakty, taktyki i mostki jądra.
- **[Stdlib → logic](/pl/docs/stdlib/logic)** — modalne algebry Kripkego, logika liniowa i logika separacji.

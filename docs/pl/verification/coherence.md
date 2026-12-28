---
title: "Spójność operacyjna (powierzchnia VVA-6 w stdlib)"
sidebar_position: 20
description: "Nośniki biblioteki standardowej, trójwartościowe werdykty rozstrzygalności oraz poziomy weryfikacji dla spójności operacyjnej alpha-cert / epsilon-cert."
locale: "pl"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/pl/docs/verification/coherence"
---

# Spójność operacyjna (powierzchnia VVA-6 w stdlib) {#operational-coherence-vva-6-stdlib-surface}

Rozdział **VVA-6** w VVA Part B specyfikuje dyscyplinę spójności operacyjnej
wiążącą certyfikaty α i certyfikaty ε (dualność AC/OC z MSFS §10 oraz
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Podczas gdy pełna reguła rozstrzygania na
poziomie jądra pozostaje oczekująca, biblioteka standardowa dostarcza typowany
protokół nośnika, reprezentację świadka podróży w obie strony (round-trip),
trójwartościowy werdykt rozstrzygalności oraz powierzchnię poziomów weryfikacji,
z których korzystają zarówno kod użytkownika, jak i procedura audytu.

## Szybki start {#quick-start}

Udowodnij wieloklauzulowy warunek końcowy (`result >= a`, `result >= b`,
`result >= 0`) pod `@verify(formal)`, tak aby ten sam kontrakt zamykał się
spójnie w różnych strategiach weryfikacji:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Strategie spójne na drabince weryfikacji {#coherent-strategies-on-the-verification-ladder}

Trzy strategie spójności operacyjnej są współdzielone między drzewem
AST kompilatora (`verum_ast::attr::VerificationMode`) a biblioteką
standardową (`core.verify.level.VerificationLevel`):

| Strategia | ν | Zachowanie |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + symboliczne twierdzenie ε. Czas wielomianowy; budżet CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor wykonawczy ε. Ograniczony śladem; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Dwukierunkowe sprawdzenie α/ε (ścisłe). Jednowykładnicze; ≤ 30 min |

`core.verify.level.VerificationLevel` udostępnia 12 wariantów (`Runtime`,
`Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), natomiast
AST kompilatora `verum_ast::attr::VerificationMode` definiuje 14 wariantów
(te same 12 plus `ComplexityTyped` dla `@verify(complexity_typed)` oraz
`Assume` dla `@verify(assume)`).

Predykat `requires_coherence_checker(level)` zwraca `true` wtedy i tylko wtedy,
gdy `level` jest jednym z trzech wariantów `Coherent`, co pozwala dyspozycji
weryfikacji odróżniać zobowiązania spójności operacyjnej od standardowego
portfolio SMT.

## `core/verify/coherence.vr` — powierzchnia biblioteki standardowej {#core-verify-coherence-vr-stdlib-surface}

Moduł `core.verify.coherence` eksportuje świadka podróży w obie strony,
klasyfikator werdyktów, dwukierunkowy protokół nośnika, projekcje pomocnicze
oraz referencyjną instancję identycznościową:

```verum
mount core.verify.coherence;

// Konstruktywny świadek tożsamości podróży w obie strony z Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α oraz dualnie ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Trójwartościowy klasyfikator odpowiedniości α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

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

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` implementuje również `PartialEq`, `Eq`, `Display` oraz
`Debug`.

### Warianty `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — trywialny konstruktywny świadek
  identycznościowy, gdy α-cert i ε-cert pokrywają się z konstrukcji (na
  przykład automatycznie indukowane realizacje `epsilon(α)`).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — jawny świadek
  przenoszący sparowane znaczniki artykulacji i realizacji ustanawiające
  równoważność podróży w obie strony.

### Warianty `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — twierdzenie skończenie zaksjomatyzowane;
  zarówno α, jak i ε kończą się w czasie jednowykładniczym zgodnie z
  Diakrisis 18.T₂. Jest to werdykt oczekiwany dla wiersza spójności gotowego
  do produkcji.
* **`CoherenceVerdict.SemiDecidable { bound }`** — istnieje procedura
  półrozstrzygająca bez jednostajnego ograniczenia terminacji (na przykład
  aksjomatyzacje frameworka obejmujące nieosiągalną liczbę kardynalną, takie
  jak Lurie HTT czy Schreiber DCCT). `bound` przenosi tekst cytowania opisujący
  kształt procedury półrozstrzygającej.
* **`CoherenceVerdict.Undecidable { reason }`** — odpowiedniość α-cert /
  ε-cert jest w ogólności nierozstrzygalna (na przykład twierdzenia MSFS
  świadome stosu klasyfikującego, gdzie sprawdzanie równoważności cechowania
  jest co-RE).

`coherence_verdict_is_decidable` zwraca `true` wyłącznie dla
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` renderuje `"Decidable"`,
`"SemiDecidable"` albo `"Undecidable"` na potrzeby ustrukturyzowanego wyjścia
audytu.

### Akcesory `CoherenceCert` {#coherencecert-accessors}

Każdy akcesor pożycza certyfikat; referencje do jego artykulacji i realizacji
pozostają powiązane z tym pożyczeniem. Zarówno konkretne certyfikaty, jak i
pożyczone wartości `dyn CoherenceCert` obsługują klasyfikację. Implementacje
muszą utrzymywać `round_trip_witness`, `is_round_trip_id` oraz `verdict` jako
czyste.

`verify_alpha_epsilon_correspondence` zwraca zadeklarowany werdykt
certyfikatu, a `cert_is_production_ready` wymaga zarówno obecnego świadka
podróży w obie strony (`is_round_trip_id()`), jak i werdyktu
`CoherenceVerdict.Decidable`.

| Akcesor | Zwraca | Co poświadcza |
|---|---|---|
| `theorem_identifier()` | `Text` | Stabilny identyfikator certyfikowanego twierdzenia (używany przez procedury audytu do odniesień krzyżowych) |
| `articulation_witness()` | `&Articulation` | Projekcja α-cert strony AC (framework + cytowanie) |
| `enactment_witness()` | `&Enactment` | Projekcja ε-cert strony DC (wywnioskowane α + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Konstruktywny świadek dla `α(ε(α)) ≃ α` oraz `ε(α(ε)) ≃ ε`; `Maybe.None`, gdy nie ustanowiono świadka podróży w obie strony |
| `is_round_trip_id()` | `Bool` | Zapytanie pochodne: `true` wtedy i tylko wtedy, gdy `round_trip_witness()` ma postać `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Trójwartościowa klasyfikacja rozstrzygalności |

## Konkretna instancja referencyjna {#concrete-reference-instance}

`IdentityCoherenceCert` jest gotową instancją dla trywialnie spójnego
przypadku identycznościowego — twierdzeń, których α-cert i ε-cert pokrywają
się (na przykład twierdzeń, których ε jest automatycznie indukowanym
`epsilon(α)` zgodnie z VVA §11.3, gdzie `α(epsilon(α)) = α` stanowi
automatycznie indukowaną podróż w obie strony z Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` zwraca `Maybe.Some(RoundTripWitness.Identity)` z
`round_trip_witness()`, `true` z `is_round_trip_id()` oraz
`CoherenceVerdict.Decidable` z `verdict()`.

## Procedura audytu i granica reguły jądra {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (oraz `--format json`) skanuje deklaracje projektu
w poszukiwaniu adnotacji `@verify(coherent)`, `@verify(coherent_static)` i
`@verify(coherent_runtime)`. Dopóki reguła dwukierunkowej odpowiedniości na
poziomie jądra pozostaje oczekująca, procedura audytu wypisuje każdą pasującą
deklarację ze statusem `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Kod użytkownika może już dziś konstruować konkretne instancje `CoherenceCert`
poprzez `core.verify.coherence`, a `verify_alpha_epsilon_correspondence`
udostępnia stabilną sygnaturę miejsca wywołania, do której dokuje ponowne
sprawdzanie odpowiedniości przez jądro.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` udostępnia wszystkie 12 strategii
weryfikacji w monotonicznym porządku liczb porządkowych ν:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Wszystkie funkcje projekcji w `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` oraz `is_stricter_than`) obsługują wszystkie 12
wariantów:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

W funkcji `emits_certificate`:

* `VerificationLevel.Coherent` zwraca `true` (emituje dwukierunkowego świadka
  `CoherenceCert`).
* `VerificationLevel.CoherentStatic` i `VerificationLevel.CoherentRuntime`
  zwracają `false` (wyłącznie symboliczny werdykt SMT lub monitorowanie
  ograniczone śladem w czasie wykonania).

## Powiązane powierzchnie {#related-surfaces}

* **[Weryfikacja stopniowa](./gradual-verification.md)** — pełna dokumentacja
  drabinki strategii weryfikacji z uwzględnieniem wariantów `Coherent`.
* **[Protokół audytu](../architecture-types/audit-protocol.md)** — katalog
  bramek `verum audit`, w tym `verum audit --coherent`.
* **[Warstwa dualna AC/OC](./actic-dual.md)** — nośniki `Articulation` /
  `Enactment` z `core.action.*` leżące u podstaw świadka dwukierunkowego.
* **[Współrzędna MSFS](./msfs-coord.md)** — projekcja `(Framework, ν, τ)`
  dla twierdzeń noszących poziomy weryfikacji `Coherent`.

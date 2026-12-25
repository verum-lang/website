---
title: "Spójność operacyjna (zapowiedź VVA-6 w stdlib)"
sidebar_position: 20
description: "Dokumentacja Verum: Spójność operacyjna (zapowiedź VVA-6 w stdlib)."
locale: "pl"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/pl/docs/verification/coherence"
---

# Spójność operacyjna (zapowiedź VVA-6 w stdlib, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Rozdział **VVA-6** w VVA Part B wymaga reguły jądra rozstrzygającej
odpowiedniość α-cert ⟺ ε-cert (dualność AC/OC z MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Pełna reguła jądra jest zablokowana
przez zależność preprintową na warstwie jądra; **M4.E** dostarcza
powierzchnię po stronie biblioteki standardowej, do której ta reguła
zadokuje po jej wdrożeniu.

## Trójstrategiowa drabinka weryfikacji {#three-strategy-verify-ladder}

Odpowiadające strategie `@verify(...)` zostały już wdrożone po
stronie Rusta (`verum_ast::attr::VerificationMode`), a teraz są
odzwierciedlone w bibliotece standardowej Verum
(`core/verify/level.vr::VerificationLevel`):

| Strategia | ν | Zachowanie |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + symboliczne twierdzenie ε. Czas wielomianowy; budżet CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor wykonawczy ε. Ograniczony śladem; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Dwukierunkowe sprawdzenie α/ε (ścisłe). Jednowykładnicze; ≤ 30 min |

Przed M4.E typ `VerificationLevel` w bibliotece standardowej miał
jedynie 9 bazowych strategii; trójka `Coherent` żyła wyłącznie po
stronie Rusta, powodując rozjazd między stdlib a Rustem. Po M4.E obie
strony zgadzają się co do 12 wariantów (`Runtime` / `Static` / `Fast` /
`Formal` / `Proof` / `Thorough` / `Reliable` / `Certified` /
**`CoherentStatic` / `CoherentRuntime` / `Coherent`** / `Synthesize`).

Nowy predykat `requires_coherence_checker(level)` zwraca `true` wtedy
i tylko wtedy, gdy poziom jest jednym z trzech wariantów `Coherent` —
wykorzystywany przez rozgałęzienie dyspozycji SMT
`verum_smt::coherence` do kierowania do sprawdzarki spójności
operacyjnej zamiast standardowego portfolio.

## `core/verify/coherence.vr` — powierzchnia biblioteki standardowej {#core-verify-coherence-vr-stdlib-surface}

Moduł udostępnia:

```verum
mount core.verify.coherence;

// Three-valued classifier for α-cert ⟺ ε-cert correspondence.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Warianty `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — twierdzenie skończenie zaksjomatyzowane; zarówno α,
  jak i ε kończą się w czasie jednowykładniczym zgodnie z Diakrisis
  18.T₂. Jest to werdykt, jakiego korpus `audit-reports/round-trip.json`
  oczekuje dla wiersza „gotowego do produkcji".
* **`SemiDecidable { bound }`** — istnieje procedura półrozstrzygająca,
  ale brak jednostajnego ograniczenia terminacji. Częsty przypadek:
  aksjomatyzacja frameworka obejmuje nieosiągalną liczbę kardynalną
  (Lurie HTT, Schreiber DCCT). `bound` jest tekstem cytowania
  opisującym kształt procedury półrozstrzygającej.
* **`Undecidable { reason }`** — odpowiedniość α-cert / ε-cert jest
  w ogólności nierozstrzygalna. Częsty przypadek: twierdzenia MSFS
  świadome stosu klasyfikującego, gdzie sprawdzarka równoważności
  cechowania jest co-RE.

### Akcesory `CoherenceCert` {#coherencecert-accessors}

Każdy akcesor pożycza certyfikat. Referencje do jego artykulacji oraz
realizacji pozostają powiązane z tym pożyczeniem. Zarówno konkretny
certyfikat, jak i pożyczony `dyn CoherenceCert` obsługują
klasyfikację. Implementacje muszą utrzymywać funkcje `is_round_trip_id`
oraz `verdict` jako czyste. Pierwsza funkcja weryfikacyjna zwraca
zadeklarowany werdykt certyfikatu. Sprawdzenie gotowości wymaga
zarówno tożsamości podróży w obie strony (round-trip), jak i
rozstrzygalnego werdyktu.

| Akcesor | Zwraca | Co poświadcza |
|---|---|---|
| `theorem_identifier()` | `Text` | Stabilny identyfikator certyfikowanego twierdzenia (używany przez procedury audytu do odniesień krzyżowych) |
| `articulation_witness()` | `&Articulation` | Projekcja α-cert strony AC (framework + cytowanie) |
| `enactment_witness()` | `&Enactment` | Projekcja ε-cert strony DC (wywnioskowane α + ε) |
| `is_round_trip_id()` | `Bool` | `true` wtedy i tylko wtedy, gdy `α(ε(α)) ≃ α` ORAZ `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Trójwartościowa klasyfikacja rozstrzygalności |

## Konkretna instancja referencyjna {#concrete-reference-instance}

`IdentityCoherenceCert` jest gotową instancją dla trywialnie
spójnego przypadku identycznościowego — twierdzeń, których α-cert i
ε-cert są identyczne (np. twierdzeń, których ε jest automatycznie
indukowanym `epsilon(α)` zgodnie z VVA §11.3, gdzie `α(epsilon(α)) = α`
stanowi automatycznie indukowaną podróż w obie strony z Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Instancja zawsze zgłasza `is_round_trip_id() == true` oraz
`verdict() == Decidable` — automatycznie indukowane realizacje są
skończenie zaksjomatyzowane na mocy Diakrisis 18.T₂.

## Uwaga architektoniczna — dokowanie reguły jądra {#architectural-note-kernel-rule-docking}

Przed M4.E odpowiadające znaczniki `@verify(coherent)` w korpusie
MSFS / Diakrisis przechodziły przez `verum audit --coherent`, które
zgłaszało `Status::Pending` dla każdego wiersza — powierzchnia audytu
pojawiła się przed nośnikiem w bibliotece standardowej. Po M4.E:

1. Protokół nośnika jest na miejscu.
2. Kod użytkownika może konstruować konkretne instancje.
3. Procedura audytu może właściwie klasyfikować rozstrzygalność, gdy
   reguła jądra zostanie wdrożona.

Gdy pełna reguła jądra VVA-6 zostanie wdrożona (zależność
preprintowa), czysta funkcja `verify_alpha_epsilon_correspondence`
stanie się sądem ponownie sprawdzanym przez jądro. Przed wdrożeniem
reguły stanowi powierzchnię ukształtowaną w bibliotece standardowej, do
której kieruje procedura audytu; po wdrożeniu pozostaje tą samą
funkcją, ale z ponownym sprawdzeniem przez jądro w każdym miejscu
wywołania.

## `core/verify/level.vr` — rozszerzony typ `VerificationLevel` {#core-verify-level-vr-extended-verificationlevel}

Wyliczenie `VerificationLevel` w bibliotece standardowej Verum zostało
w M4.E rozszerzone z 9 do 12 wariantów:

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
    | CoherentStatic   // ν = ω·2+3  (NEW M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NEW M4.E)
    | Coherent         // ν = ω·2+5  (NEW M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Wszystkie bloki `match` w `level.vr` zostały uzupełnione pod kątem
zupełności (`parse_level`, `to_annotation`, `nu_omega_coeff`,
`nu_finite_offset`, `emits_certificate`). Nowy predykat
`requires_coherence_checker` zwraca `true` dla trzech wariantów
`Coherent`:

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

Zaktualizowano także `emits_certificate` — `Coherent` zwraca teraz
`true` (emituje `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
zwracają `false` (wyłącznie werdykt SMT / ograniczony śladem).

## Powiązane powierzchnie {#related-surfaces}

* **[Weryfikacja stopniowa](./gradual-verification.md)** — pełna
  dokumentacja 9-strategiowej drabinki (rozszerzonej obecnie do 12
  o warianty `Coherent`).
* **[`verum audit --coherent`](./actic-dual)** — procedura audytu
  spójności operacyjnej (konsument `CoherenceCert`).
* **[Warstwa dualna AC/OC](./actic-dual)** — nośniki `Articulation` /
  `Enactment` z `core.action.*` leżące u podstaw świadka
  dwukierunkowego.
* **[Współrzędna MSFS](./msfs-coord)** — projekcja `(Framework, ν, τ)`
  dla twierdzeń noszących poziomy weryfikacji `Coherent`.

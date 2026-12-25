---
sidebar_position: 32
title: verify
description: Pierwszorzędne API weryfikacji dla kodu użytkownika — osadzaj wewnętrzną weryfikację kompilatora w programach Verum jako ergonomiczne typy, makra i zapytania.
status: regression-only
locale: "pl"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/pl/docs/stdlib/verify"
---

# `core.verify` — API osadzania weryfikacji {#core-verify-verification-embedding-api}

`core.verify` jest dostępnym dla użytkownika punktem wejścia do osadzania
weryfikacji w programach Verum. Stanowi uzupełnienie ze strony biblioteki
standardowej dla wewnętrznego potoku weryfikacji kompilatora (wysyłka SMT,
ekstrakcja dowodów, odtwarzanie w jądrze, eksport certyfikatów).

## Filozofia projektowania {#design-philosophy}

Kompilator zarządza potokiem weryfikacji; ten moduł udostępnia na jego
wierzchu wąskie, ergonomiczne API, dzięki któremu kod użytkownika może:

1. **Wywoływać weryfikację na poziomie wartości** — `assert_verified!(x > 0)`
   sprawdza w czasie kompilacji w semantyce `@verify(proof)`.
2. **Przenosić świadki statusu weryfikacji w typach** — adnotacje `Verified<T>` /
   `Proven<P>` kodują informację „udowodniono, że ta wartość spełnia P”.
3. **Odpytywać bieżący poziom / strategię weryfikacji** — kod biblioteczny,
   który powinien zachowywać się inaczej na poziomie dowodowym niż w czasie
   wykonania, może rozgałęziać się na tej podstawie.
4. **Dołączać dyrektywy weryfikacji w pozycji wartości** —
   `@verify(strategy)` / `@trigger(pattern)` / atrybuty
   dające się komponować z kodu użytkownika.

## Układ modułu {#layout}

| Plik | Zawartość |
|---|---|
| `mod.vr` | reeksporty + interfejs dostępny dla użytkownika |
| `level.vr` | wyliczenie `VerificationLevel` + predykaty świadome poziomu |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + dyspozycja polityki i predykaty wyników |
| `certificate.vr` | certyfikaty dowodowe (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | sprawdzanie spójności implementacji (nakładanie się, reguła sierot) |
| `kernel_v0/` | deklaracje reguł startowych i sprawdzane konstruktory derywacji |
| `kernel_soundness/` | rejestr metateoremów — dowody poprawności samych reguł jądra |
| `codegen_soundness/` | rejestr metateoremów — dowody poprawności przebiegów generowania kodu |
| `separation_soundness/` | rejestr metateoremów — poprawność logiki separacji |
| `kernel_self_soundness/` | rejestr metateoremów — samopoprawność jądra |
| `proof_term_examples/` | korpus kanonicznych termów dowodowych |

## Poziomy weryfikacji {#verification-levels}

```verum
// Dwanaście poziomów na jednej drabinie porządkowej, nie cztery. Nie ma `Off`:
// `Runtime` (ν = 0) stanowi poziom bazowy i nadal wykonuje sprawdzenia — dynamicznie.
public type VerificationLevel is
    | Runtime          // ν = 0     — sprawdzenie dynamiczne
    | Static           // ν = 1     — przepływ danych / CBGR / zwijanie stałych
    | Fast             // ν = 2     — ograniczony pojedynczy solwer SMT
    | Formal           // ν = ω     — pełne portfolio SMT
    | Proof            // ν = ω+1   — dowód taktyczny + ponowne sprawdzenie w jądrze
    | Thorough         // ν = ω·2   — formalny + zobowiązania niezmienników
    | Reliable         // ν = ω·2+1 — dokładny + zgodność między solwerami
    | Certified        // ν = ω·2+2 — niezawodny + eksport certyfikatów
    | CoherentStatic   // ν = ω·2+3 — α-cert + symboliczne twierdzenie ε
    | CoherentRuntime  // ν = ω·2+4 — α-cert + monitor ε czasu wykonania
    | Coherent         // ν = ω·2+5 — dwukierunkowe sprawdzanie α/ε
    | Synthesize;      // ν ≤ ω·3+1 — wyszukiwanie odwrotne w 𝔐
```

`Refinement` oraz `Termination` nie są poziomami — sprawdzanie uściśleń
odbywa się od poziomu `Static` wzwyż, a zobowiązania terminacji pojawiają
się wraz z `Thorough`.

Poziom jest ustawiany w warstwie manifestu (`[verification].level = "proof"`).
Nie istnieje funkcja `current_level()` pozwalająca odczytać go z kodu
użytkownika; zamiast tego `core.verify.level` oferuje zestaw predykatów
nad wartością poziomu, którą biblioteka OTRZYMUJE:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // liczba porządkowa,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // jako ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` zwraca `true` dla `Runtime` oraz
`Static`. `Fast`, `Formal`, `Proof` i wszystkie pozostałe strategie dowodowe
lub koherentne wymagają pomyślnego dowodu. `is_stricter_than` porównuje
rangi porządkowe; użyj `evaluate_attempt`, aby zdecydować, na co pozwala
konkretny wynik dowodu.

## Świadki na poziomie typów {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` koduje „liczbę `Int`, dla której udowodniono `> 0`”.
Świadek jest konstruowany przez `try_verify`, które wysyła zapytanie do
backendu SMT w semantyce `@verify(proof)`. Programy przyjmujące argumenty
`Verified<...>` mogą POMINĄĆ nadmiarowe sprawdzenia w czasie wykonania,
ponieważ sam typ poświadcza daną własność.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` jest fantomowym świadkiem tego, że `P` posiada dowód. Bazowy
term dowodowy jest przechowywany w pamięci podręcznej certyfikatów; `proof_term`
odzyskuje go do dalszej kompozycji; `replay` sprawdza go ponownie wobec
zaufanego jądra bez ponownego uruchamiania solwera SMT.

## API prób weryfikacji {#verification-attempt-api}

```verum
// Co ustalił PROVER:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Co KOMPILATOR powinien z tym zrobić. Nie jest generyczny i nie stanowi
// raportu z dowodu — to jest decyzja.
public type VerificationOutcome is
    | ElideCheck                    // udowodniono; pomiń sprawdzenie w czasie wykonania
    | EmitRuntimeCheck              // nie udowodniono; zachowaj sprawdzenie
    | FallbackWithWarning(Text)     // nie udowodniono; zachowaj je i poinformuj o tym
    | HardFail(Text);               // nie udowodniono, a poziom tego zabrania

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Te typy i funkcje są dostępne przez `core.verify` oraz
`core.verify.attempt`. `ProofAttempt` rejestruje wynik pracy provera;
`evaluate_attempt` odwzorowuje ten wynik oraz przekazany poziom na decyzję.

| Poziom | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Wszystkie pozostałe strategie, w tym `Fast` i tryby koherentne | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Nieudany dowód zachowuje podany powód. Próba niepodjęta otrzymuje
komunikat diagnostyczny wyjaśniający, że nie doszło do próby ze strony solwera.
Ta funkcja polityki nie wywołuje solwera ani nie weryfikuje dowodu; to
wywołujący dostarcza wynik próby.

## Spójność {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Funkcje te odzwierciedlają egzekwowanie spójności przez kompilator i są
udostępnione narzędziom (regułom lintera, integracji z IDE), które muszą
odpytywać te same rejestry.

## Pamięć podręczna certyfikatów {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Certyfikaty są adresowane treścią na podstawie skrótu ich termu dowodowego
oraz serializowane do archiwizacji / odtwarzania między maszynami.
`load_certificate + Proven::replay` to kanoniczny sposób ponownej
weryfikacji dowodu w czasie wdrażania bez ponownego uruchamiania solwera SMT.

## Status {#status}

| Plik | Status | Uwagi |
|---|---|---|
| `mod.vr` | **undocumented** | reeksporty — brak jeszcze zestawu testów zgodności |
| `level.vr` | **regression-only** | predykaty świadome poziomu — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` stabilne; funkcje pomocnicze ponawiania TBD — brak jeszcze zestawu testów zgodności |
| `certificate.vr` | **undocumented** | pełny zapis/odczyt + adresowanie treścią — brak jeszcze zestawu testów zgodności |
| `coherence.vr` | **unverified** | sprawdzanie nakładania się + reguły sierot — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | startowy model reguł z nieprzezroczystymi derywacjami — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | rejestr metateoremów (wszystkie dowody poprawności zarejestrowane) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | rejestr metateoremów — brak jeszcze zestawu testów zgodności |
| `separation_soundness/` | **undocumented** | rejestr metateoremów — brak jeszcze zestawu testów zgodności |
| `kernel_self_soundness/` | **undocumented** | dowody samopoprawności — brak jeszcze zestawu testów zgodności |
| `proof_term_examples/` | **undocumented** | kanoniczny korpus — brak jeszcze zestawu testów zgodności |

## Odniesienie po stronie kompilatora {#compiler-side-reference}

`core.verify` udostępnia ergonomiczne typy + makra nad potokiem weryfikacji
kompilatora. Sam potok jest zaimplementowany w:

  * `crates/verum_smt/` — niezależna od solwera wysyłka weryfikacji formalnej
  * `crates/verum_kernel/` — minimalne zaufane jądro do odtwarzania dowodów
  * `crates/verum_verification/` — generowanie VC, orkiestracja jądra
  * `crates/verum_compiler/src/phases/verification_phase.rs` — integracja z potokiem

Zobacz `docs/verification/`, aby zapoznać się ze specyfikacją; `core.verify`
jest widoczną w czasie wykonania i w bibliotece projekcją tego potoku.

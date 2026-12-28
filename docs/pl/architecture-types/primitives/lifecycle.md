---
sidebar_position: 5
title: "Lifecycle — siedmiosymbolowa taksonomia CVE"
description: "Jak Verum koduje dojrzałość każdego artefaktu architektonicznego: dziewięć wariantów odwzorowanych na siedem kanonicznych glifów CVE."
slug: "/pl/docs/architecture-types/primitives/lifecycle"
locale: "pl"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — siedmiosymbolowa taksonomia CVE {#lifecycle-cve-7-symbol-taxonomy}

Każdy cog Verum deklaruje swój `ModuleShape.lifecycle` (po stronie
jądra `Shape.lifecycle`) — pozycję artefaktu w
[siedmiosymbolowej taksonomii CVE](../cve/seven-symbols.md). Deklaracja
ta jest odczytywana przez mechanizm audytu, przez linter, przez katalog
antywzorców kompilatora oraz przez dwuodbiorcową powierzchnię
renderującą zarówno widoki dla programistów, jak i dla audytorów.

Niniejsza strona jest dokumentacją operacyjną. Koncepcyjną historię
stojącą za siedmioma symbolami zawiera
[CVE — Konstruktywne / Weryfikowalne / Wykonywalne](../cve/overview.md),
natomiast kanoniczną tabelę glifów —
[CVE — siedem kanonicznych symboli](../cve/seven-symbols.md). Niniejsza
strona zakłada znajomość obu.

## 1. Wariant Lifecycle {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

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

Dziewięć wariantów — siedem z nich odpowiada kanonicznym glifom CVE;
dwa (`Plan` i `Obsolete`) to starsze warianty ATS-V zachowane dla
zgodności wstecznej.

| Wariant | Glif CVE (`lifecycle_cve_glyph`) | Znacznik (`lifecycle_tag`) | Ranga (`lifecycle_rank`) | Dopuszczalny w dojrzałym korpusie? |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]` (`"T"`) | `"theorem"` | 6 | tak (wymaga pełnego domknięcia CVE) |
| `Definition` | `[D]` (`"D"`) | `"definition"` | 5 | tak |
| `Conditional(conditions)` | `[C]` (`"C"`) | `"conditional"` | 5 | tak |
| `Postulate(citation)` | `[P]` (`"P"`) | `"postulate"` | 4 | tak |
| `Plan(target_completion)` | `"Plan"` (starszy) | `"plan"` | 3 | starsza wartość domyślna bez adnotacji |
| `Hypothesis(confidence)` | `[H]` (`"H"`) | `"hypothesis"` | 2 | jądro wymaga `@plan(...)` (`AP-034`, obecnie uruchamia się bezwarunkowo w kompilatorze/CLI) |
| `Interpretation(reason)` | `[I]` (`"I"`) | `"interpretation"` | 1 | nie — zabronione przy `strict: true` (`AP-035`; flaga korpusu niepodpięta) |
| `Retracted(reason, repl)` | `[✗]` (`"✗"`) | `"retracted"` | 0 | nie — cytowanie wywołuje `AP-033` |
| `Obsolete(reason, repl)` | `[O]` (`"O"`, starszy) | `"obsolete"` | 0 | nie — należy zastąpić przed usunięciem |

## 2. Miejsca deklaracji {#2-declaration-sites}

Cog deklaruje Lifecycle raz, w atrybucie `@arch_module(...)` przy
swojej instrukcji `module …;`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

Dwa wnioski:

1. **Jeden Lifecycle na cog.** Lifecycle jest twierdzeniem na poziomie
   modułu, a nie atrybutem na poziomie funkcji. Granularność weryfikacji
   na poziomie funkcji wyraża się poprzez `@verify(strategy)` (drabina
   weryfikacji). (W `verum_kernel::arch_parse::parse_lifecycle` wariant
   `Hypothesis(...)` normalizuje się obecnie do `ConfidenceLevel.Medium`,
   `Conditional(...)` normalizuje swoją listę warunków do pustej, a
   `Retracted(...)` normalizuje `replacement` do `Maybe.None`;
   `@plan(...)` nie jest jeszcze parsowany do
   `DiagnosticContext.has_plan_attribute`.)
2. **Wartości domyślne i ścisłość.** Gdy `lifecycle` zostanie pominięte
   w `@arch_module(...)`, `shape_default_for_unannotated()` przyjmuje
   domyślnie `Lifecycle.Plan("unspecified")`. Gdy ustawiono `strict: true`,
   parser wymaga pełnego domknięcia CVE (`cve_closure` albo trzech
   płaskich pól `cve_closure_*`), `AP-035` odrzuca
   `Lifecycle.Interpretation`, `AP-037` wymaga `declarations.purpose`,
   a dla `Lifecycle.Theorem(...)` `AP-038` wymaga
   `declarations.substrate`.

## 3. Porządek Lifecycle i dyscyplina cytowań {#3-lifecycle-ordering-and-citation-discipline}

Częściowy porządek na `Lifecycle` pełni *nośną* rolę w kontrolerze
architektonicznym.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
egzekwuje pojedynczą ostrą nierówność rang dla każdego bezpośredniego
cytowania:

> Cog o Lifecycle rangi `R` może cytować wyłącznie cogi o Lifecycle
> rangi `≥ R` (naruszenie występuje zawsze, gdy
> `citing.lifecycle.rank() > cited.lifecycle.rank()`).

Uporządkowanie rang ma postać:

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

Konsekwencje porządku rang:

- Cog `[T]` `Theorem` (ranga 6) może cytować cogi `[T]` (ranga 6);
  cytowanie dowolnego coga o ściśle niższej randze (takiego jak
  `[D]`/`[C]` rangi 5, `[P]` rangi 4 lub `[H]` rangi 2) wyzwala
  `AP-009`.
- Cog `[D]` `Definition` lub `[C]` `Conditional` (ranga 5) może
  cytować `[T]` (6), `[D]` (5) lub `[C]` (5), ale nie `[P]` (4),
  `Plan` (3), `[H]` (2), `[I]` (1) ani `[✗]`/`[O]` (0).
- Cog `[P]` `Postulate` (ranga 4) może cytować rangę `≥ 4`, i tak dalej
  w dół porządku.

Częstą pułapką jest *przechodnia* regresja cyklu życia: cog `A` (ranga 6)
cytuje cog `B` (ranga 6), który z kolei cytuje cog `C` (ranga 2 `[H]`).
Bezpośrednia krawędź `A → B` spełnia `AP-009`, lecz 2-skokowy łańcuch
`A → B → C` wyzwala
[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)
poprzez `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`.

## 4. Przewodnik operacyjny po wariantach {#4-variant-by-variant-operational-guide}

Każdy wariant ma zalecaną dyscyplinę określającą *kiedy go używać*,
*jakie dodatkowe atrybuty dodać* oraz *jak doprowadzić go do dojrzałości*.

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**Kiedy:** cog jest w pełni udowodniony, jego twierdzenia
weryfikacyjne rozstrzygają się na zadeklarowanym poziomie
`VerifyStrategy`, a wszystkie trzy osie CVE (Konstruktywna,
Weryfikowalna, Wykonywalna) są domknięte.

**Towarzyszące atrybuty:** `@verify(certified)` (lub inna silna
strategia) na funkcjach publicznych, pełne `cve_closure` (zarówno rekord
`cve_closure: CveClosure { ... }`, jak i płaskie `cve_closure_C` /
`cve_closure_V_strategy` / `cve_closure_E`), oraz opcjonalnie znaczniki
`@framework(...)` dla cytowanych wyników zewnętrznych. W **trybie
ścisłym** cog musi także zadeklarować:

- `declarations.purpose: Maybe.Some(Purpose { ... })` — zadeklarowane
  progi wyznaczające granice audytu
  ([`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)).
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` —
  ujawnienie substratu poznawczego
  ([`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)).
- `declarations.anchoring: Maybe.Some(...)` — wymagane zawsze, gdy
  `Foundation` leży **poza** sześcioma profilami dziedziny CHL
  `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`
  ([`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)).

**Sens osi E.** Twierdzenie `[T]` wymaga osi E w sensie
**`StructuralReadiness`**, zgodnie z
[trzy osie CVE §3.0](../cve/three-axes.md#three-senses). „Obecnie działa
na produkcji” (`CurrentExecution`) oraz „działało w przeszłości”
(`PostFactumChronicle`) to odrębne pojęcia; mylenie ich ze strukturalną
gotowością stanowi kolizję rejestrów.

**Egzekwowanie.** Zadeklarowanie `Lifecycle.Theorem(...)` bez w pełni
domkniętej trójki CVE wyzwala
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) na
poziomie `Error` w `verum_kernel::arch_anti_pattern` **niezależnie od
flagi `strict`** (domknięcie AT-2 `check_theorem_cve_required_v`).
Ponieważ `CveIncomplete` jest klasyfikowane jako niespełnione
zobowiązanie (`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`), zwykła
kompilacja zgłasza je jako ostrzeżenie opatrzone `ATS-V-AP-010`, aby
dług dowodowy nie rozlewał się kaskadowo po zależnościach, podczas gdy
`verum arch check --strict` oraz `verum audit` traktują je jako błąd
kończący się niepowodzeniem (a `strict: true` wymaga wszystkich trzech
pól CVE na etapie parsowania). Dlatego nagłówki biblioteki standardowej
domyślnie używają `Lifecycle.Definition`: moduł definiujący swoją
powierzchnię bez zgłaszania twierdzenia komunikuje to rzetelnie i
awansuje do `Theorem` wraz ze swoim domknięciem CVE.

**Ścieżka dojrzewania:** brak — `[T]` jest statusem końcowym. Aby
*wycofać* `[T]`, należy przejść do `Lifecycle.Retracted(reason, Maybe.Some(replacement))`.

**Przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**Kiedy:** cog ustanawia *granicę* — typy, wpisy ontologii uprawnień,
stałe konfiguracyjne. Nie ma tu twierdzenia do udowodnienia; same
definicje stanowią treść.

**Towarzyszące atrybuty:** `@derive(...)` dla derywacji protokołów,
`@repr(C)` dla rekordów istotnych dla FFI.

**Ścieżka dojrzewania:** brak — `Definition` jest końcowe. Jeśli
granica zyska twierdzenia wymagające formalnego uzasadnienia, należy
awansować do `Conditional` lub `Theorem` wraz z pełnym domknięciem CVE.

**Przykład:**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**Kiedy:** cog jest udowodniony *przy podanych założeniach*. Poza tymi
założeniami twierdzenia coga nie mają zastosowania. Przydatne, gdy
dowody opierają się na zewnętrznych niezmiennikach (gwarancjach systemu
operacyjnego, zachowaniu sprzętu lub jawnych warunkach wstępnych
protokołu).

**Towarzyszące atrybuty:** `@verify(formal)` (lub silniejszy) na
funkcjach uzasadniających własności warunkowe.

**Ścieżka dojrzewania:** rozstrzygnąć warunki (przejść do `[T]`) albo
zdegradować do `[H]`, jeśli warunków nie da się spełnić.

**Przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*(Uwaga: `parse_lifecycle` akceptuje obecnie `Lifecycle.Conditional(...)`
i zapisuje pustą listę warunków w sparsowanym `Shape`.)*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**Kiedy:** cog jest akceptowany *bez* wewnętrznego dowodu, na mocy
zewnętrznego cytowania: recenzowanej pracy naukowej, opublikowanego
korpusu dowodowego lub aksjomatu rozstrzygnięcia jądra.

**Towarzyszące atrybuty:** `@framework(name, "citation")` lub
`@kernel_discharge("...")` na postulowanych aksjomatach, aby
`verum audit --framework-axioms` i `verum audit --arch-discharges`
mogły je wyliczyć.

**Ścieżka dojrzewania:** zwykle końcowe. Aby zwewnętrznić postulat
(zastąpić zaufanie zewnętrzne wewnętrznym dowodem), należy awansować do
`[C]` lub `[T]` i usunąć cytowanie aksjomatu ram.

**Przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *(starszy wariant)* {#4-5-plan-targetcompletion-text-legacy}

**Kiedy:** zobowiązana praca, jeszcze niezaimplementowana. Odrębne od
postulatu `[P]` (który posiada oparcie w zewnętrznym cytowaniu).
Używane także jako domyślne `lifecycle` w
`shape_default_for_unannotated()` (`Lifecycle.Plan("unspecified")`).

**Dlaczego zachowane.** Istniejące deklaracje
`@arch_module(lifecycle: Lifecycle.Plan(...))` pozostają obsługiwane dla
zgodności wstecznej.

**Zalecenia dotyczące zastąpienia.** Nowy kod powinien preferować
`Lifecycle.Hypothesis(ConfidenceLevel.Medium)` w parze z jawnym planem
dojrzewania (przy czym `@plan(...)` nie jest jeszcze podpięty do
`DiagnosticContext.has_plan_attribute`), `Postulate` dla cytowanych
założeń oraz `Conditional` dla dowodów warunkowych.

**Traktowanie w audycie.** `Plan` ma rangę `3` (powyżej `Hypothesis` o
randze 2 i poniżej `Postulate` o randze 4) oraz znacznik `"plan"` /
glif `"Plan"`. Samo w sobie nie wyzwala błędu, choć cogi wyższej rangi
(`Theorem`, `Definition`, `Conditional`, `Postulate`) nie mogą cytować
coga `Plan` bez wywołania `AP-009 LifecycleRegression`.

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**Kiedy:** spekulacja lub aktywne projektowanie bez dowodu ani testów. W
predykacie jądra `check_hypothesis_without_maturation_plan` cog `[H]`
bez `ctx.has_plan_attribute` wyzwala
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)
(`Error` w trybie ścisłym, `Warning` w trybie miękkim). W obecnym
przebiegu kompilatora i CLI atrybut `@plan(...)` nie jest jeszcze
parsowany do `has_plan_attribute`, więc `AP-034` uruchamia się dla
każdego coga `Lifecycle.Hypothesis` (a `parse_lifecycle` normalizuje
sparsowany poziom pewności do `ConfidenceLevel.Medium`).

**Towarzyszące atrybuty:** `@plan(target: "...", milestones: [...])`
(konwencja dokumentacyjna do czasu podpięcia do `has_plan_attribute`).

**Ścieżka dojrzewania:** w miarę dojrzewania coga należy przejść do:

- `Conditional(...)`, gdy istnieje dowód przy jawnych hipotezach,
- `Theorem(...)`, gdy istnieje dowód bezwarunkowy z pełnym domknięciem CVE, lub
- `Retracted(...)`, jeśli hipoteza została porzucona bądź obalona.

**Przykład:**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**Kiedy:** cog został zapisany przy nieobecności wszystkich trzech osi
CVE oraz braku planu dojrzewania. *Wyłącznie status przejściowy*.
Dojrzały korpus zawiera zero wpisów `[I]` — każda Interpretation musi
albo dojrzeć do wyższego statusu, albo zostać usunięta przed wydaniem.

W trybie `strict: true` (lub gdy w sprawdzeniach jądra ustawiono
`ctx.in_mature_corpus` — `phase_ats_v` oraz `verum audit --arch-corpus`
pozostawiają obecnie `in_mature_corpus` jako `false`, więc na ścieżce
kompilatora/CLI wywołuje je wyłącznie `strict: true`) zadeklarowanie
`Lifecycle.Interpretation(...)` wyzwala
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
(`Error`), a `lifecycle_is_mature_corpus_forbidden` zwraca `true`
wyłącznie dla `Interpretation`.

**Ścieżka dojrzewania:** udowodnić (`→ [T]` / `[C]`), zdegradować z
planem (`→ [H]` + `@plan(...)`) albo usunąć.

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**Kiedy:** artefakt został celowo wycofany — obalony, oznaczony jako
przestarzały lub usunięty z zakresu. Zapis jest zachowywany w kronice
audytu jako *przykład negatywny*.

Cytowanie coga `[✗]` z dowolnego niewycofanego cyklu życia wyzwala
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)
na poziomie `Error` niezależnie od rangi coga cytującego. (Cytowanie
innego coga `[✗]` przez cog `[✗]` jest dozwolone w celu powiązania
kroniki).

**Przykład:**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*(Uwaga: `parse_lifecycle` przechwytuje obecnie pierwszy argument napisowy
jako `reason` i ustawia `replacement` na `Maybe.None`.)*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *(starszy wariant)* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**Kiedy:** przestarzały i zaplanowany do usunięcia. Mniej rygorystyczny
niż `[✗]` Retracted: artefakt nadal działa podczas migracji wywołujących,
a jego cytowanie nie wyzwala `AP-033` (choć cogi wyższej rangi cytujące
cog `Obsolete` rangi 0 nadal wyzwalają `AP-009 LifecycleRegression`).

**Zalecenia dotyczące zastąpienia.** Nowy kod powinien preferować
`Lifecycle.Retracted(reason, Maybe.Some(replacement))` dla jawnych
wycofań oraz `Lifecycle.Definition` dla modułów granicznych `[D]`.

## 5. Podsumowanie sprawdzeń w czasie kompilacji {#5-compile-time-checks-summary}

Kontroler typów architektonicznych egzekwuje w
`verum_kernel::arch_anti_pattern` oraz `verum_kernel::arch_parse`
następujące sprawdzenia związane z Lifecycle:

| Sprawdzenie | Kod / Błąd | Kiedy się uruchamia |
|-------|--------------|---------------|
| Cog cytujący ma ściśle wyższą rangę niż cog cytowany | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) (`ATS-V-AP-009`) | bezpośrednie cytowanie |
| Łańcuch przechodni (`depth ≥ 2`) dociera do coga niższej rangi | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024) (`ATS-V-AP-024`) | przechodnie przejście po sąsiadach |
| `Lifecycle.Theorem(...)` bez pełnego domknięcia CVE (lub `strict: true` z brakującymi osiami CVE) | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) (`ATS-V-AP-010`) / `ArchParseError.MissingRequired` | deklaracja / sprawdzanie architektury |
| Aktywny cog cytuje wycofany cog `[✗]` `Retracted` | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) (`ATS-V-AP-033`) | bezpośrednie cytowanie |
| `[H]` `Hypothesis` bez `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) (`ATS-V-AP-034`) | miejsce deklaracji (`@plan` niepodpięty, więc uruchamia się obecnie dla wszystkich cogów `Hypothesis`) |
| `[I]` `Interpretation` w `strict: true` (lub jądrowe `in_mature_corpus`) | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) (`ATS-V-AP-035`) | miejsce deklaracji (`strict: true` w kompilatorze/CLI) |
| Ścisły `[T]` `Theorem` bez `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) (`ATS-V-AP-038`) | miejsce deklaracji |
| `[T]` `Theorem` pod fundamentem spoza CHL bez `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) (`ATS-V-AP-039`) | miejsce deklaracji |

Wszystkie powyższe sprawdzenia działają statycznie w czasie kompilacji
lub audytu przy zerowym narzucie w czasie wykonania.

## 6. Wyliczanie w czasie audytu {#6-audit-time-enumeration}

Polecenie `verum audit --arch-corpus` przechodzi przez każdy adnotowany
cog, uruchamia wszystkie 46 sprawdzeń antywzorców w całym korpusie,
wypisuje tabelę per cog oraz zapisuje
`target/audit-reports/arch-corpus.json` (który rejestruje
`lifecycle_tag`, `foundation`, `stratum`, `mount_count` oraz
`violations` każdego coga):

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

Przekaż `--format json`, aby wypisać ustrukturyzowany wynik JSON
bezpośrednio na standardowe wyjście na potrzeby późniejszej archiwizacji
lub zapytań o rozkład cyklu życia.

## 7. Dostęp programowy {#7-programmatic-access}

Obie strony udostępniają spójne akcesory czystych danych przypięte przez
[`cross-side-pin`](../cross-side-pin.md):

**Strona Verum (`core.architecture.types`):**

- `lifecycle_tag(lc: Lifecycle) -> Text` — pojedynczy token znacznika
  (`"theorem"`, `"definition"`, `"conditional"`, `"postulate"`,
  `"plan"`, `"hypothesis"`, `"interpretation"`, `"retracted"`,
  `"obsolete"`).
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — kanoniczny glif
  (`"T"`, `"D"`, `"C"`, `"P"`, `"Plan"`, `"H"`, `"I"`, `"✗"`, `"O"`).
- `lifecycle_rank(lc: Lifecycle) -> Int` — całkowitoliczbowa ranga
  `0..=6` używana przez `AP-009` oraz `AP-024`.
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` —
  `true` wtedy i tylko wtedy, gdy `Interpretation(_)`.

**Strona jądra (`verum_kernel::arch::Lifecycle`):**

- `lifecycle.meta() -> LifecycleMeta` — pojedyncze źródło prawdy
  zwracające `{ tag, cve_glyph, rank }`.
- `lifecycle.tag()`, `lifecycle.cve_glyph()`, `lifecycle.rank()` oraz
  `lifecycle.is_mature_corpus_forbidden()` — projekcje nad `meta()`.

## 8. Odsyłacze {#8-cross-references}

- [Przegląd CVE](../cve/overview.md) — uniwersalna rama poprawności.
- [CVE — siedem kanonicznych symboli](../cve/seven-symbols.md) —
  zestawienie glifów.
- [CVE — siedem warstw](../cve/seven-layers.md) — miejsce Lifecycle w
  warstwowym stosowaniu CVE.
- [Shape](./shape.md) — zagregowany nośnik, którego jednym z pól jest
  Lifecycle.
- [Antywzorzec AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [Antywzorzec AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [Antywzorzec AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [Antywzorzec AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [Antywzorzec AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [Antywzorzec AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)

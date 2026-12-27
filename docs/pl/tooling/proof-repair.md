---
sidebar_position: 13
title: Naprawa dowodów
description: "Dokumentacja Verum: Naprawa dowodów."
locale: "pl"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/pl/docs/tooling/proof-repair"
---

# `verum proof-repair` — Ustrukturyzowane sugestie naprawy {#verum-proof-repair-structured-repair-suggestions}

Gdy jądro odrzuca term lub sprawdzacz typów zawodzi na zobowiązaniu,
narzędzia niższego szczebla (IDE / REPL / CLI) potrzebują czegoś więcej
niż samego komunikatu błędu — potrzebują **praktycznych sugestii naprawy**
uszeregowanych według prawdopodobieństwa, wraz ze wskazówkami dotyczącymi
powiązanych twierdzeń, bezpośrednimi linkami do dokumentacji oraz
ustrukturyzowanymi polami odpowiednimi dla akcji kodu w IDE.

`verum proof-repair` to interfejs CLI dla tego silnika.

## Szybki start {#quick-start}

Zweryfikowana funkcja pokazująca wzmocniony warunek wstępny, który `verum proof-repair` sugeruje, gdy kontrakt odejmowania nie przechodzi weryfikacji:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Model pojęciowy {#mental-model}

Niepowodzenie dowodu lub sprawdzenia w jądrze jest klasyfikowane jako
jeden z dziewięciu typowanych **rodzajów błędów**:

| Rodzaj | Przyczyna |
|---|---|
| `refine-depth`  | Reguła K-Refine odrzuciła term: komprehensja o ścisłej głębokości nie spełnia `dp(P) < dp(A) + 1`. |
| `positivity`    | Reguła K-Pos odrzuciła term: naruszenie ścisłej pozytywności w typie indukcyjnym. |
| `universe`      | Reguła K-Univ odrzuciła term: niespójność poziomów uniwersów. |
| `fwax-not-prop` | Reguła K-FwAx odrzuciła term: ciało aksjomatu szkieletu nie należy do `Prop`. |
| `adjunction`    | Reguły K-Adj-Unit / K-Adj-Counit odrzuciły term: niepowodzenie przejścia tam i z powrotem. |
| `type-mismatch` | Niepowodzenie unifikacji typów. |
| `unbound-name`  | Odwołanie do niezwiązanej nazwy. |
| `apply-mismatch`| Sygnatura celu wywołania `apply` nie pasuje do bieżącego celu. |
| `tactic-open`   | Taktyka zwróciła `Open` — nie zdołała zamknąć zobowiązania. |

Dla każdego rodzaju silnik emituje od 1 do 4 uszeregowanych **sugestii
naprawy**. Każda sugestia zawiera:

- `snippet` — gotowy do wstawienia fragment kodu (IDE stosuje go jako akcję kodu).
- `rationale` — jednowierszowe uzasadnienie.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — prawdopodobieństwo z przedziału `[0, 1]`.
- `doc_link` — opcjonalny symboliczny URI odniesienia (`null`, gdy pominięty).

## Podpolecenie {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Flaga `--field` może być powtarzana. Wymagane pola dla każdego rodzaju
są walidowane na wstępie, a komunikat błędu podaje nazwę brakującego
klucza.

### Schemat pól dla poszczególnych rodzajów {#field-schema-per-kind}

| Rodzaj | Wymagane klucze `--field` |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (musi przyjąć `unit` lub `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Przykłady {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Zastępcze identyfikatory URI w doc_link"}
Napisy `doc_link` emitowane przez `DefaultRepairEngine` (na przykład
`https://docs.verum.lang/kernel/k-refine`) są symbolicznymi identyfikatorami
URI odwołującymi się do reguł, a nie aktywnymi adresami URL tej witryny.
Aktualną dokumentację reguł jądra Verum znajdziesz w rozdziale
[Weryfikacja → Zaufane jądro](/pl/docs/verification/trusted-kernel).
:::

## Kontrakt walidacji — `verum proof-repair` {#validation-contract}

| Reguła | Komunikat błędu |
|---|---|
| Nieznane `--kind` | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Brak wymaganego `--field` | `--kind X requires --field <key>=<value>` |
| `--field` źle sformułowane (brak `=`) | `--field must be 'key=value', got '...'` |
| `--field` pusty klucz | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` inny niż `plain`/`json` | `--format must be 'plain' or 'json'` |

## Kontrakt rankingowy {#ranking-contract}

Sugestie są sortowane malejąco według oceny; remisy rozstrzyga
kolejność źródłowa. Każdy rodzaj produkuje ≥ 1 sugestię, dzięki czemu
konsumenci IDE nigdy nie widzą pustej listy.

## Katalog sugestii według rodzaju błędu {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

Reguła K-Refine odrzuca uściślenie o ścisłej głębokości, gdy głębokość
modalna predykatu nie jest ostro mniejsza niż głębokość typu nośnego + 1.
Naprawa proponuje:

1. **Zmniejszenie głębokości predykatu** (ocena 0.85, `has_placeholders`) —
   pryncypialne rozwiązanie; przeformułuj predykat tak, aby spełniał
   `dp(P) < dp(A) + 1`.
2. **Włączenie K-Refine-omega** (ocena 0.45, `speculative`) — gdy
   skończona głębokość jest rzeczywiście zbyt restrykcyjna, zażądaj
   reguły głębokości o wartościach porządkowych przez `@require_extension(vfe_7)`.

### `positivity` {#positivity}

Reguła K-Pos odrzuca rekurencję nieściśle pozytywną (Berardi 1998
wyprowadza `False` z dowolnego wystąpienia negatywnego).

1. **Przeniesienie odwołania rekurencyjnego** (ocena 0.9,
   `has_placeholders`) — przenieś typ rekurencyjny na pozycję ściśle
   pozytywną (na prawo od każdej strzałki, nigdy wewnątrz argumentu o
   typie funkcyjnym).
2. **Zadeklaruj typ jako koindukcyjny** (ocena 0.35, `speculative`) — jeśli
   chcesz produktywnego (zamiast dobrze ufundowanego) odwołania do
   samego siebie, użyj słowa kluczowego `coinductive`
   (`type T is coinductive { ... };`) zamiast deklaracji indukcyjnej.

### `universe` {#universe}

Reguła K-Univ wymaga, aby uniwersum źródłowe było ≤ oczekiwanego.

1. **Dodanie jawnego podniesienia uniwersum** (ocena 0.8) — opakuj w
   `Lift<T>(_)` lub opatrz typ adnotacją podnoszącą poziom uniwersum.

### `fwax-not-prop` {#fwax-not-prop}

Reguła K-FwAx dopuszcza jedynie ciała aksjomatów szkieletu typu `Prop`.
Cokolwiek innego pozwoliłoby użytkownikom postulować dowolne funkcje
obliczalne.

1. **Przeformułowanie na predykat o wartościach w `Prop`** lub
2. **Użycie zwykłego wiązania definicyjnego** (`fn`, `const` lub `type`)
   zamiast deklaracji `axiom`, jeśli chcesz definicji obliczalnej.
   (Uwaga: surowy fragment komentarza emitowany przez `DefaultRepairEngine`
   używa `@def` jako skrótu opisowego; Verum nie posiada atrybutu `@def`.)

### `adjunction` {#adjunction}

Reguły K-Adj-Unit / K-Adj-Counit wymuszają tożsamość przejścia tam i z
powrotem α ⊣ ε.

1. **Sprawdzenie tożsamości przejścia tam i z powrotem** (ocena 0.7) —
   zweryfikuj `alpha_of(epsilon(α)) ≡ α` (lub dualną po stronie
   kounitarności) z dokładnością do równoważności cechowania.

### `type-mismatch` {#type-mismatch}

Typ wywnioskowany i typ oczekiwany różnią się.

1. **Dodanie jawnej konwersji / koercji** (ocena 0.75) lub poprawienie
   otaczającego termu.

### `unbound-name` {#unbound-name}

Wskazany identyfikator nie rozwiązuje się w bieżącym zasięgu.

1. **Dodanie instrukcji `mount`** (ocena 0.8) — `mount <module>.{name};`.
2. **Odpytanie `verum proof-draft`** (ocena 0.5, `speculative`) o
   uszeregowane propozycje lematów/taktyk za pomocą
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (uwaga: surowy fragment komentarza emitowany przez `DefaultRepairEngine`
   wypisuje zastępczą wskazówkę `verum proof-draft --suggest`, która nie
   jest poprawną flagą CLI; zobacz [Szkicowanie dowodów](/pl/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Konkluzja zastosowanego lematu nie unifikuje się z bieżącym celem.

1. **Instancjacja lematu jawnymi argumentami** (ocena 0.78,
   `has_placeholders`) — zobacz `apply X with [a, b]`.
2. **Powrót do `apply auto;`** (ocena 0.35, `maybe_incorrect`) —
   portfelowe przeszukiwanie SMT może automatycznie zamknąć cel.

### `tactic-open` {#tactic-open}

Taktyka nie zdołała zamknąć celu; połącz w łańcuch alternatywy albo
przejdź do dowodu ręcznego.

1. **Połączenie bardziej rygorystycznej strategii** (ocena 0.55,
   `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Typowa integracja z IDE {#typical-ide-integration}

```bash
# Gdy przebieg verify kończy się odrzuceniem przez regułę jądra, IDE
# wywołuje CLI z ustrukturyzowanymi danymi o błędzie i renderuje
# najlepsze sugestie jako akcje kodu.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Każda sugestia zawiera pole `doc_link` (`null` lub symboliczny URI odniesienia
do reguły) obok pól `snippet`, `rationale`, `applicability` oraz `score`
na potrzeby renderowania akcji kodu w IDE.

## Komponowanie własnych silników naprawczych {#composing-custom-repair-engines}

Lokalne dla projektu silniki wpinają się obok domyślnego katalogu —
adaptery naprawcze LLM, adaptery świadome korpusu MSFS, lokalne
katalogi skrótów projektowych. Interfejs CLI pozostaje taki sam;
połączone sugestie są ponownie szeregowane według oceny, a remisy
rozstrzyga kolejność źródłowa.

## Zakres wywołań {#future-integration}

`verum proof-repair` przyjmuje jawnie w wierszu poleceń parametry
`--kind` oraz ustrukturyzowane `--field key=value`, emitując
uszeregowane sugestie naprawy w postaci zwykłego tekstu lub
wersjonowanego JSON (`schema_version: 1`). Integracje IDE oraz skrypty
automatyzacji wywołują to polecenie bezpośrednio, korzystając z
metadanych błędu wyodrębnionych z diagnostyki kompilatora lub
weryfikacji, zamiast automatycznej projekcji śródliniowej wewnątrz
`verum verify`.

## Odsyłacze {#cross-references}

- **[Weryfikacja → kontrprzykłady](/pl/docs/verification/counterexamples)**
  — gdy SMT zwraca SAT, model jest szczegółem błędu; ten silnik
  naprawczy stanowi jego *konstruktywne* dopełnienie.
- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — wiele
  fragmentów naprawczych odwołuje się do wywołania taktyki
  (`apply auto;`, `mount X;`); katalog jest źródłem prawdy dla
  kształtów taktyk.
- **[Dokumentacja → słownik](/pl/docs/reference/glossary)** —
  odsyłacze do opisów kodów błędów.

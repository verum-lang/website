---
sidebar_position: 9
title: "Diagnostyka podsystemu meta"
description: "Pełne zestawienie kodów błędów podsystemu meta (M0xx–M6xx), błędów metafunkcji w pozycji wyrażenia (E0410, E0441–E0446), ostrzeżeń atrybutów (W0400–W0403), ostrzeżeń etapów (W1000–W1002) oraz zaleceń lintera meta."
locale: "pl"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/pl/docs/language/meta/error-codes"
---

# Diagnostyka podsystemu meta {#meta-subsystem-diagnostics}

Podsystem metaprogramowania emituje ustrukturyzowaną diagnostykę poprzez
standardowy potok diagnostyczny kompilatora (`verum build`, `verum check`
oraz LSP).

Ta strona dokumentuje każdy kod emitowany przez:

1. **Walidację metafunkcji i atrybutów** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Ewaluator meta, piaskownicę, cytowanie i higienę**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Linter meta** (`crates/verum_compiler/src/meta/linter/`) — kontrole
   bezpieczeństwa i poprawności ciał `meta fn`.

## Szybki start {#quick-start}

Wywołuj zaimplementowane metafunkcje w pozycji wyrażenia (`@file()`,
`@stringify(...)`), których dokładna arność jest walidowana przez rejestr
kompilatora:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Błędy metafunkcji w pozycji wyrażenia (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Walidowane względem jednego źródła prawdy `verum_ast::meta_fn::REGISTRY` przed
inferencją typów:

| Kod | Warunek |
|-----|---------|
| `E0410` | Nieznana metafunkcja: `@name(...)` nie nazywa ani zarejestrowanej metafunkcji kompilatora, ani `@builtin_*`, ani deklaracji `meta` w zasięgu. |
| `E0441` | `@name(...)` nazywa zadeklarowane makro `meta` w zasięgu, ale rozwijanie makr na poziomie wyrażeń nie ma jeszcze obniżania (lowering). |
| `E0442` | `@name(...)` jest zarejestrowane ze statusem `Status::Unimplemented` (zarezerwowane przez język, nie istnieje obniżanie). |
| `E0443` | Metafunkcja wywołana z błędną liczbą argumentów (naruszenie `Arity`). |
| `E0444` | Argument metafunkcji narusza swój `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`) albo znacznik typu kubicznego został użyty w pozycji wartości. |
| `E0445` | Błąd czasu kompilacji zgłoszony przez własne wywołanie `@error("...")` programu. |
| `E0446` | Metafunkcja o niezerowej arności przywołana bezpośrednio bez nawiasów (nie może być przekazana jako wartość; owiń w wyrażenie lambda). |
| `E0000` / `W0000` | Diagnostyka zgłoszona wewnątrz funkcji `meta fn` poprzez wbudowane operacje `compile_error` / `compile_warning` (`using [CompileDiag]`); w pozycji wyrażenia użyj `@error("...")` (`E0445`) lub `@warning("...")`. |

## Ostrzeżenia atrybutów deklaracji, wyprowadzeń i etapów {#declaration-attribute-derive-and-stage-warnings}

| Kod | Kategoria | Znaczenie |
|-----|-----------|-----------|
| `W0400` | Atrybut | Nieznany atrybut (akceptowany jako ostrzeżenie bez efektu w domyślnym trybie walidacji). |
| `W0401` | Atrybut | Poprawny atrybut umieszczony na nieobsługiwanym celu (uwaga: `@repr` na funkcji jest bezwarunkowym błędem kompilacji). |
| `W0402` | Atrybut | Kolidujące atrybuty na jednym elemencie (np. `@cold` + `@hot`) lub nieznany atrybut odrzucony w trybie ścisłym (`allow_unknown = false`). |
| `W0403` | Atrybut | Zduplikowany niepowtarzalny atrybut na jednym elemencie (np. dwa atrybuty `@verify` lub dwa `@inline`). |
| `W0507` | Wyprowadzenie | `@derive(...)` zostało zaakceptowane składniowo, ale nie generuje implementacji dla żądanego protokołu na tym typie. |
| `W1000` | Etapowanie | Niezgodność etapu w wyrażeniu `quote`. |
| `W1001` | Etapowanie | Nieużywany etap meta. |
| `W1002` | Etapowanie | Ostrzeżenie o obniżeniu etapu. |

## Kody błędów ewaluatora meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) grupuje błędy ewaluacji
czasu kompilacji w siedem numerowanych rodzin. Wybrane kody posiadają również
równoważny standardowy sufiks kodu `E` (podany w nawiasach) dla zgodności z
narzędziami.

### `M0xx` — Podstawowe błędy meta {#m0xx-core-meta-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Nie znaleziono funkcji meta w zasięgu |
| `M002` | `MetaArityMismatch` | Błędna liczba argumentów funkcji meta |
| `M003` | `TypeMismatch` (`E101`) | Niezgodność typów w wyrażeniu meta |
| `M004` | `MetaEvaluationFailed` | Ogólne niepowodzenie ewaluacji czasu kompilacji |
| `M005` | `CircularDependency` | Cykliczna zależność wywołań między funkcjami meta |
| `M006` | `InvalidMetaStage` | Nieprawidłowy poziom etapu w `meta(N)` lub `quote(M)` |
| `M007` | `MetaStageMismatch` | Naruszenie spójności etapów (`current` względem `target`) |
| `M008` | `MetaFunctionNotPure` | Funkcja meta ma efekty uboczne niedozwolone w czasie kompilacji |

### `M1xx` — Błędy wbudowanych funkcji meta {#m1xx-meta-builtin-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M101` | `UnknownBuiltin` | Nieznana nazwa wbudowanej funkcji meta |
| `M102` | `ArityMismatch` | Błędna liczba argumentów wbudowanej funkcji meta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Typ argumentu nie pasuje do sygnatury funkcji wbudowanej |
| `M104` | `BuiltinEvalError` | Niepowodzenie wykonania wbudowanej funkcji meta |
| `M105` | `BuiltinNotAvailable` | Funkcja wbudowana nie jest dostępna na bieżącym etapie |
| `M106` | `AssertionFailed` | Niepowodzenie asercji podczas wykonania w czasie kompilacji |

### `M2xx` — Błędy kontekstów meta {#m2xx-meta-context-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M201` | `MissingContext` (`E100/E101`) | Funkcja wbudowana wymaga kontekstu niezadeklarowanego w `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nieznana nazwa kontekstu w klauzuli `using` |
| `M203` | `ContextCapabilityDenied` | Operacja odrzucona przez uprawnienia aktywnego kontekstu |
| `M204` | `ContextScopeViolation` | Kontekst meta użyty poza jego prawidłowym zakresem |
| `M205` | `DuplicateContext` | Ten sam kontekst wymieniony więcej niż raz w `using [...]` |

### `M3xx` — Błędy piaskownicy i limitów zasobów {#m3xx-sandbox-and-resource-limit-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M301` | `ForbiddenOperation` (`E103`) | Operacja zabroniona w piaskownicy meta (zegar, RNG, uruchamianie procesów, FFI, mutowalna zmienna globalna) |
| `M302` | `MemoryLimitExceeded` | Przekroczony budżet pamięci (domyślnie w piaskownicy: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Przekroczona głębokość rekurencji (domyślnie w piaskownicy: `1_000`) |
| `M304` | `IterationLimitExceeded` | Przekroczony budżet iteracji pętli (domyślnie w piaskownicy: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Przekroczony budżet czasu wykonania (domyślnie w piaskownicy: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Próba wykonania operacji I/O plikowego lub sieciowego w kontekście meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Próba użycia konstrukcji `unsafe` w kontekście meta |
| `M308` | `PathTraversalBlocked` | Ścieżka bezwzględna, przejście `..` lub uciekające dowiązanie symboliczne zablokowane w `BuildAssets` |

Po napotkaniu `M301` lub `M306` przełącz się na zatwierdzoną alternatywę czasu
kompilacji: `BuildAssets.load_text` / `BuildAssets.load` dla plików tylko do
odczytu w obrębie projektu, `ProjectInfo.package_version()` /
`ProjectInfo.target_triple()` dla deterministycznych metadanych kompilacji oraz
`Hygiene.gensym(...)` dla unikalnych identyfikatorów.

### `M4xx` — Błędy cytowania i higieny {#m4xx-quote-and-hygiene-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M400` | `InvalidQuoteSyntax` | Zniekształcona składnia wewnątrz bloku `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Wstawka `$` użyta poza jakimkolwiek otaczającym blokiem `quote` |
| `M402` | `HygieneViolation` | Przypadkowe przechwycenie nazwy wykryte przez sprawdzanie higieny |
| `M403` | `GensymCollision` | Wewnętrzna kolizja wygenerowanego symbolu |
| `M404` | `ScopeResolutionFailed` | Nie można rozwiązać wiązania w wygenerowanym kodzie |
| `M405` | `QuoteStageError` | Nieprawidłowy etap docelowy (`quote(target)`, gdzie `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` wywołane na typie bez reprezentacji tokenowej w czasie kompilacji |
| `M407` | `InvalidTokenTree` | Zniekształcone drzewo tokenów wewnątrz cytatu |
| `M408` | `CaptureNotDeclared` | Identyfikator przechwycony bez jawnego wiązania lub wstawki parametru |
| `M409` | `RepetitionMismatch` | Niezgodne długości sekwencji w rozwinięciu `$[for ...]` |

### `M5xx` — Błędy obliczeń na poziomie typów {#m5xx-type-level-computation-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M501` | `TypeReductionFailed` | Obliczenia na poziomie typów nie zdołały się zredukować |
| `M502` | `NormalizationDiverged` | Normalizacja typu przekroczyła granicę iteracji |
| `M503` | `SMTVerificationFailed` | Solver SMT nie zdołał zweryfikować ograniczenia typu |
| `M504` | `ProofConstructionFailed` | Nie udało się skonstruować termu dowodu dla celu |
| `M505` | `RefinementViolation` | Predykat uściślający naruszony w czasie kompilacji |
| `M506` | `MetaWhereUnsatisfied` | Ograniczenie `where meta` niespełnione |

### `M6xx` — Błędy ewaluacji stałych {#m6xx-const-evaluation-errors}

| Kod | Wariant | Znaczenie |
|-----|---------|-----------|
| `M601` | `NonConstExpression` | Wyrażenie nie może zostać wyliczone w czasie kompilacji |
| `M602` | `ConstOverflow` | Przepełnienie liczby całkowitej podczas ewaluacji stałych |
| `M603` | `DivisionByZero` | Dzielenie przez zero podczas ewaluacji stałych |
| `M604` | `ConstTypeMismatch` | Niezgodność typów w wyrażeniu stałym |
| `M605` | `IndexOutOfBounds` | Indeks tablicy lub wycinka poza zakresem podczas ewaluacji stałych |
| `M606` | `PatternNotExhaustive` | Niewyczerpujące wzorce w stałym `match` |
| `M607` | `NoMatchingArm` | Brak pasującego ramienia w stałym `match` |

## Emitowanie diagnostyki z funkcji meta (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Autorzy kodu meta zgłaszają diagnostykę skierowaną do wywołującego za
pośrednictwem `core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Nie ma metody `abort`: emituj diagnostykę i zwróć `TokenStream.empty()`, aby
kompilacja zgłosiła wszystkie wykryte problemy w jednym przebiegu.
`CompileDiag.has_errors()`, `.error_count()` i `.warning_count()` pozwalają
sprawdzić zgromadzone liczniki.

Dla diagnostyki wielozakresowej z podpowiedziami poprawek użyj `DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("nieobsługiwany wariant")
    .primary_span(v.span, "ten wariant ma kształt krotki")
    .secondary_span(t.span, "ten generator obsługuje wyłącznie rekordy")
    .help("przekonwertuj wariant na rekord lub napisz jawny blok implement")
    .emit();
```

## Zalecenia lintera meta (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) sprawdza
ciała `meta fn` względem osiemnastu wzorców bezpieczeństwa i poprawności:

- **Błędy bezpieczeństwa (zawsze `error`):** wstrzykiwanie SQL, wstrzykiwanie
  poleceń, przechodzenie ścieżek, dynamiczne wykonywanie kodu, niebezpieczny
  dostęp do pamięci, ukryte I/O, mutacja globalna oraz ujawnienie wrażliwych danych.
- **Ostrzeżenia poprawności i wydajności (domyślnie `warning`):** konkatenacja
  napisów z danymi zewnętrznymi, niebezpieczna interpolacja formatowania,
  pomylenie typów, niesprawdzane rzutowania, potencjalne paniki czasu kompilacji
  (`panic` / `unwrap`), nieograniczona rekurencja, nieograniczone pętle, dostęp do
  API czasu wykonania, operacje niedeterministyczne, nadmierne zużycie zasobów
  oraz złożoność cyklomatyczna powyżej progu.
- **Egzekwowanie adnotacji:** funkcja oznaczona `@safe`, która uruchamia
  którykolwiek z niebezpiecznych wzorców, kończy się błędem lintingu; funkcja bez
  adnotacji z niebezpiecznymi wzorcami otrzymuje ostrzeżenie i jest automatycznie
  oznaczana jako `@unsafe`.

## Odczytywanie diagnostyki {#reading-a-diagnostic}

Każda diagnostyka raportuje poziom ważności, kod, komunikat, zakres główny oraz
opcjonalne zakresy pomocnicze, notatki i wiersze pomocy:

```text
error[M402]: Naruszenie higieny dla 'x': przypadkowe przechwycenie wiązania wywołującego
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ rozwiązuje się do `x` wywołującego bez wstawienia
   |
   = help: przekaż `x` jako parametr do funkcji meta i wstaw go przez `$x`
```

`verum build` oraz `verum check` renderują diagnostykę w formie czytelnej dla
człowieka na strumieniu stderr (żadne z tych poleceń nie akceptuje obecnie
flagi `--format json`). Czytelna maszynowo diagnostyka JSON jest dostępna
przez LSP oraz w poleceniach obsługujących wyjście JSON, takich jak
`verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json` oraz
`verum verify --lsp-mode`.

## Zobacz także {#see-also}

- **[Model kompilacji](./compilation-model)** — reguły piaskownicy i budżety
  zasobów.
- **[Cytowanie i higiena](./quote-and-hygiene)** — higiena zbiorów zakresów oraz
  `M400`–`M409`.
- **[Etapowanie](./staging)** — arytmetyka etapów oraz `M006` / `M007` / `M405` /
  `M406`.
- **[Dokumentacja → metafunkcje](/pl/docs/reference/meta-functions)** — `E0410`
  oraz `E0441`–`E0446`.
- **[stdlib → meta](/pl/docs/stdlib/meta)** — dokumentacja API `CompileDiag`.

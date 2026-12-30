---
sidebar_position: 1
title: base
description: "Preludium Verum — Maybe, Result, Iterator, protokoły operatorów, panic, env, komórki."
status: partial
status_detail: "Zestawy testów zgodności w interpreterze przechodzą w podmodułach core.base (z base/env i base/coercion oznaczonymi jako complete oraz typami podstawowymi jako partial w INVENTORY.md); parytet natywnego AOT oraz pozostałe przypadki brzegowe iteratorów, danych i wyświetlania pozostają śledzone dla poszczególnych podmodułów."
locale: "pl"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/pl/docs/stdlib/base"
---

# `core.base` — Podstawowe typy i protokoły {#core-base-foundational-types-and-protocols}

`core.base` dostarcza podstawowe słownictwo, protokoły operatorów i możliwości,
model iteracji, komórki mutowalności wewnętrznej, inteligentne wskaźniki, funkcje
pomocnicze paniki i asercji, dostęp do środowiska, dynamiczne dane JSON, kontrakty
serializacji, logowanie, wersjonowanie, dopasowywanie wzorców, kombinatory ponowień
oraz algorytmy odległości napisów.

### Wybór prymitywu podstawowego {#choosing-a-core-primitive}

| Potrzeba | Typ / Podmoduł | Dlaczego |
|---|---|---|
| Wartość opcjonalna | `Maybe<T>` (`core.prelude`) | Jawna obecność (`Some(v)`) lub brak (`None`) bez wskaźników null |
| Odwracalny błąd | `Result<T, E>` (`core.prelude`) | Typowana propagacja błędów za pomocą `?` oraz `try { ... } recover` |
| Alokacja na stercie z jednym właścicielem lub uchwyt współdzielony | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Deterministyczna własność na stercie lub współdzielenie z zliczaniem referencji |
| Jednowątkowa mutowalność wewnętrzna | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Kontrolowana mutacja lub leniwa jednorazowa inicjalizacja |
| Dynamiczne drzewo wartości JSON | `Data`, `parse_json`, `to_json` (`core.base.data`) | Parsowanie, konstruowanie i przechodzenie ścieżek JSON bez schematu |
| Ponowienia, logowanie, semver, wzorce glob, dopasowanie rozmyte | `core.base.{retry, log, semver, glob, string_distance}` | Narzędzia Pierścienia 2 montowane jawnie w razie potrzeby |

## Szybki start {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List i assert znajdują się w core.prelude;
    // podmoduły wyższych pierścieni, takie jak core.base.semver, montujemy jawnie.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Układ wielopierścieniowy i `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` obejmuje cztery pierścienie zależności w `core/rings.toml`:

| Pierścień | Warstwa | Składniki `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (niezależne od zależności protokoły serializacji) |
| **1** | `platform` | `base.env` (argumenty procesu, zmienne środowiskowe, zapytania o system operacyjny) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Co core.prelude importuje automatycznie"}
`core.prelude` (zdefiniowane w linii w `core/mod.vr`) jest **ściśle wyselekcjonowane** na mocy prawa włączania języka (Language Inclusion Law) — **nie** jest to wzorzec katalogowy `core.base.*`. Automatycznie wprowadza do zakresu wyłącznie to, czego wymagają gramatyka, kontroler typów oraz `@derive(...)`: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, podstawowe protokoły/zakresy/konstruktory `iterator` (bez wszystkich nazw struktur adapterów), `panic`, `memory`, `cell`, `primitives`, `coercion`, a także `Text`, `List`, `Map` i `Set` z ich modułów definiujących Pierścienia 0. Podmoduły spoza Pierścienia 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) muszą być montowane jawnie w miejscu użycia.
:::

### Ściągawka kombinatorów `Result` i `Maybe` {#result-maybe-cheat-sheet}

| Operacja | `Maybe<T>` | `Result<T, E>` | Zastosowanie |
|---|---|---|---|
| Przekształcenie wartości wewnętrznej | `m.map(f)` | `r.map(f)` | Zastosuj `f` dla `Some`/`Ok`, pozostaw `None`/`Err` bez zmian |
| Przekształcenie wartości błędu | — | `r.map_err(f)` | Konwertuj typ błędu `E` na `E2` |
| Łączenie zawodnych kroków | `m.and_then(f)` | `r.and_then(f)` | Flat-map zwracający kolejne `Maybe`/`Result` |
| Odzyskiwanie z wartością zapasową | `m.or_else(f)` | `r.or_else(f)` | Oblicz zastępcze `Maybe`/`Result` dla `None`/`Err` |
| Wydobycie z wartością domyślną | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Uzyskaj `T` bez wywoływania paniki |
| Konwersja `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Przekształcaj między brakiem wartości a typowanym błędem |
| Propagacja wczesnego powrotu | `m?` | `r?` | Propaguj `None` lub `Err(e)` do otaczającej funkcji |
| Odzyskiwanie zakresowe | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Obsługuj ustrukturyzowane błędy w obrębie bloku |

### Indeks podmodułów {#submodule-index}

| Plik | Pierścień | Zawartość |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Protokoły operatorów, porównań, formatowania, numeryczne, atomowe oraz możliwości (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, leniwe adaptery, zakresy oraz transduktory (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, pomocniki surowych wskaźników i alokacji |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Wbudowane stałe i metody typów `Int`, `Float`, `Bool`, `Char`, `Byte` oraz prymitywów całkowitych i zmiennoprzecinkowych o stałym rozmiarze |
| `coercion.vr` | 0 | Protokoły znacznikowe koercji unifikatora (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Argumenty procesu, zmienne środowiskowe (`var`, `set_var`, `VarError`), kod wyjścia, zapytania o platformę i standardowe lokalizacje |
| `data.vr` | 2 | Dynamiczne drzewo wartości w stylu JSON `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, protokół kontekstu `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Parser `SemVer` Semantic Versioning 2.0.0 i komparator pierwszeństwa |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, dopasowywanie zakresów z obsługą wersji przedpremierowych |
| `glob.vr` | 2 | Dopasowywanie wzorców w stylu powłoki (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Analiza produktywności korekursywnej i bisymulacji (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(identyfikatory)* | 2 | Generatory unikalnych identyfikatorów (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) znajdują się w [`core.id`](/pl/docs/stdlib/id). |

## Status modułów {#module-status}

Każdy moduł `core.base.*` ma jawny status zgodności pokazujący, co
zostało zweryfikowane, a co pozostaje częściowe. Status stanowi tabelę
prawdy dla publicznej powierzchni API modułu testowanej w
`core-tests/base/<module>/` zarówno pod `verum test --interp`
(interpreter VBC Poziomu 0), jak i `verum test --aot` (kompilacja AOT
LLVM Poziomu 1). Ten sam plik źródłowy MUSI przechodzić oba tryby —
rozbieżność między interpreterem a AOT sama w sobie jest błędem testu
(zobacz [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests),
aby poznać kontrakt wykrywania testów).

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, plus próg pokrycia wyznaczony przez inwentarz zgodności dla najwyższej oceny: prawa algebraiczne przypięte testami własnościowymi, zweryfikowana integracja międzymodułowa w bibliotece standardowej oraz wdrożone lub rozpisane ustalenia z audytu modułu. Moduł **stable** awansuje do **complete** po ich spełnieniu — te dwa pojęcia nie są synonimami. |
| **stable** | Każda publiczna metoda jest objęta testami zgodności w `--interp` i `--aot`. Prawa algebraiczne są przypięte wyczerpującymi lub wielkodomenowymi testami własnościowymi. Integracja między modułami biblioteki standardowej jest zweryfikowana. Bezpieczny do użycia w produkcji. |
| **partial** | Podzbiór publicznego API jest objęty testami zgodności i stabilny. Reszta jest sprawdzana w `regression_test.vr` za pomocą testów oznaczonych `@ignore`, przypinających konkretne defekty blokujące pokrycie. Nieignorowana powierzchnia API jest bezpieczna; cała reszta jest udokumentowana dla danego modułu w sekcji „Otwarte defekty”. |
| **regression-only** | Moduł jest zablokowany przez nadrzędne defekty biblioteki standardowej lub języka (remapowanie identyfikatorów funkcji, wywołania metod domyślnych sterowane archiwum, śledzenie generacji CBGR dla zwracanego `&Text`, …). Testy publicznego API nie przechodzą — istnieją wyłącznie regresje `@ignore` blokujące kształt błędów. Należy unikać w produkcji do czasu awansu. |
| **undocumented** | Dokumentacja w tym odniesieniu jest autorytatywna, ale moduł nie został jeszcze włączony do zestawu testów zgodności `core-tests/`. Strona jest przybliżonym obrazem kodu źródłowego i może odbiegać od zachowania w czasie wykonania. |
| **unverified** | Zestaw testów zgodności nie został uruchomiony dla tego modułu, więc nic w tym wierszu nie jest pomiarem. W odróżnieniu od **undocumented**, moduł JEST wpięty w `core-tests/`, ale nie zarejestrowano żadnego wyniku od czasu wprowadzenia sprawdzenia żywotności, które go wymaga. |

| Moduł | Status | Zestaw zgodności |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — zestawy jednostkowe, własnościowe i integracyjne przechodzą pod `--interp`. `Maybe<T>` implementuje `Deref`, a gołe `None` jest rozwiązywane względem oczekiwanego typu, a nie typu nadrzędnego zarejestrowanego jako pierwszy. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — zestawy jednostkowe, własnościowe, integracyjne, bloków try oraz protokołu try przechodzą pod `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — dyspozytor rozwija w linii `Int.cmp`, `Float.cmp` (NaN porównuje się jako Equal), `Bool.cmp` (false &lt; true) oraz `Text.cmp`. Porównania przez referencję — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — przechodzą tą samą ścieżką co porównania wartości. `f"{x}"` kieruje wywołanie przez zdefiniowane przez użytkownika `implement Display for T`, gdy takie istnieje. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując powierzchnię `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — zestawy jednostkowe, własnościowe, integracyjne i niezależne od protokołu przechodzą pod `--interp`, obejmując `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` oraz od `Add` do `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — zestawy podstawowe, własnościowe, integracyjne, niezależne od protokołu i regresyjne przechodzą pod `--interp`; zestaw jednostkowy zachowuje udokumentowany ogon odroczonych przypadków. **Transduktory działają od końca do końca:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` i `.compose2` działają przez `.transduce(…)`, a `.take`, `.drop`, `.drop_while` i `.dedupe` przez `.transduce_stateful(…)`. `Range.reduce_with` działa bezpośrednio; **ograniczenie:** `reduce_with` na odbiornikach `Iterator` z innych modułów (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) wymaga adaptera pośredniego (takiego jak `.map`, `.take`, `.rev` lub `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` i `LazyCell` przechodzą pod `--interp`. Dereferencja strażnika `RefCell` (`*rc.borrow()`) oraz `LazyCell` (`*cell`) daje bezpośrednio wartość wewnętrzną; wywołanie metod na wartości wewnętrznej przez strażnika `Ref` / `RefMut` wymaga jawnego wyłuskania `*`. |
| `memory.vr`          | **partial** | Interpreter i backend natywny sprawdzają konstrukcję `Heap<T>`, pożyczenia i mutacje zawartości, surowe transfery własności oraz destrukcję. [Testy cyklu życia sterty](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Zestaw zgodności pamięci](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując `panic`, `abort`, `exit`, `unreachable`, `todo`, rodzinę `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` oraz `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując argumenty procesu (`args`, `arg`, `args_count`), zmienne środowiskowe (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), pomocniki kodu wyjścia i akcesory standardowych katalogów (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując siedmiowariantowy ADT `Data` (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` oraz przechodzenie ścieżek. Rozwiązywanie metod na wartości zwracanej przez łańcuchowe `.new().set(...).build()` pozostaje częściowe; w razie potrzeby zwiąż zbudowaną wartość `Data` z typowaną zmienną lokalną. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując fabryki `SerdeError`, `SerdeResult<T>` oraz protokoły `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Pełne cykle serializacji i deserializacji formatów przewodowych są testowane w `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, równość i formatowanie przechodzą; formatowanie ładunków wariantów oraz wywoływanie formaterów `Display`/`Debug` przez `f"{...}"` pozostają częściowe. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując `LogLevel` (`Trace`..`Error`), konstruktory `level_*()`, `LogRecord`, `LogRecordBuilder` i `NullLogger`. Bezpośredni odczyt pól na wartości zwracanej przez łańcuchowe `LogRecordBuilder.new()...build()` pozostaje częściowy; najpierw zwiąż zbudowany rekord z typowaną zmienną lokalną. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując `CorecursiveCall`, `ProductivityResult`, `Observation` oraz `ObservationTrace`. Bezpośredni dostęp do zagnieżdżonego pola przez `t.steps[i].payload` wymaga uprzedniego związania `t.steps[i]` z typowaną zmienną lokalną. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, rodziny `wrapping_*` i `saturating_*` oraz stałe numeryczne (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) przechodzą. Metoda wywołana na rzutowanym odbiorniku, `(n as Byte).count_ones()`, zachowuje semantykę typu docelowego rzutowania. **Ograniczenia:** parytet AOT konwersji kolejności bajtów podlega [ograniczeniom konwersji bajtów](/pl/docs/stdlib/intrinsics#byte-conversion-limitations); propagacja szerokości przez `saturating_add` na całkowitych o stałym rozmiarze oraz zwijanie rzutowań związanych przez `let` pozostają częściowe. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując `compile`, `compile_with` i `GlobPattern.matches_path` dla `*`, `**`, `?`, klas znaków (`[abc]`, `[a-z]`, `[!abc]`), sekwencji ucieczki i trybów wrażliwości na wielkość liter. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — zestawy jednostkowe, własnościowe i integracyjne przechodzą pod `--interp`, obejmując protokoły znacznikowe `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` i `BytewiseFfi` oraz kratę koercji typów numerycznych i opakowujących. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — zestawy jednostkowe, własnościowe, integracyjne, preludium i regresyjne przechodzą pod `--interp`, obejmując reeksporty preludium (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), aliasy typów (`Byte`, `Bytes`, `TextResult`), stałe wersji oraz dostępność `Eq`/`Ord`/`Clone`. Znane ograniczenia: domknięte `(1..=10).sum()` oraz semantyka zerowania `take(&mut x)` pozostają częściowe. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując pełną i ograniczoną odległość Levenshteina, podobieństwo Jaro i Jaro-Winklera oraz `closest_text` / `closest_n`. Bezpośredni dostęp do składowych krotki przez `List<(Text, Int)>[i].0` wymaga najpierw destrukturyzacji przez typowaną zmienną lokalną. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Kolejność wersji](#semver-semantic-versioning-2-0-0) i dostęp tylko do odczytu do składowych wersji. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Wymagania dotyczące wersji](#version-requirements) dla publikacji oraz wyrażeń rozszerzonych. `SemVerConstraint.Comparator` rejestruje, które składowe zostały pominięte. |
| `retry.vr`           | **partial** | [Testy zgodności ponawiania](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Funkcje pomocnicze ponawiania zwracają pierwszy sukces albo błąd z próby, która przerwała operację. Typy błędów mogą być używane bez implementacji `Clone`. |

Tabela statusów odzwierciedla pokrycie zgodności w czasie wykonania, podczas gdy
metadane źródłowe każdego modułu (`lifecycle: Lifecycle.Definition`) rejestrują
cykl życia jego deklaracji w bibliotece standardowej. Aktualne pokrycie
backendów należy sprawdzać w powyższej tabeli.

## Ponawianie z wycofywaniem (`core.base.retry`) {#retry-behavior}

Pierścień 2 (`data`). Zamontuj jawnie przez `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // próba indeksowana od 0
}
```

| Wariant | Wzór opóźnienia (w milisekundach) |
|---|---|
| `None` / `Immediate` | `0` (brak oczekiwania między próbami) |
| `Linear { delay_ms }` | Stałe `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Wykładnicze wycofywanie `2.0^attempt` ze współczynnikiem rozproszenia `0.5`, ograniczone przez `max_ms` |

### `RetryOptions<E>` i kombinatory {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

Argument `max_attempts` obejmuje pierwsze wywołanie i musi wynosić co najmniej
jeden (sprawdzane asercją na wejściu). `retry_with_strategy` wywołuje `should_retry`
z referencją do bieżącego błędu, gdy dostępna jest kolejna próba. Wynik
fałszywy natychmiast zwraca ten błąd bez usypiania. Wynik prawdziwy usypia na
`delay_for_attempt(attempt)` milisekund (zaczynając od indeksu próby `0`) i
ponownie wywołuje operację. Przy ostatniej nieudanej próbie funkcja pomocnicza
zwraca bezpośrednio błąd tej próby; typ `E` nie musi implementować `Clone`.

Natywna kompilacja operacji ponawiania może zawieść, gdy kompilator utraci
konwencję wywołania wywołania zwrotnego podczas specjalizacji.

## Ślady obserwacji {#observation-traces}

`ObservationTrace.prefix(n)` zwraca posiadany na własność ślad zawierający do
`n` pierwszych obserwacji. Każda wybrana obserwacja ma własną etykietę i
tekst ładunku. Ślad źródłowy może zostać ponownie odczytany lub opuścić zakres,
podczas gdy prefiks pozostaje w użyciu. Prefiks o długości zero nie zawiera
żadnych obserwacji.

## Powierzchnia wywołań metod {#method-dispatch-surface}

Przepływ wywołań metod w interpreterze łączy kilka mechanizmów — każdy z nich
zapewnia pewną klasę zachowań, na których polega kod użytkownika. Znajomość
tego, który mechanizm uruchamia się w danym miejscu wywołania, pomaga zawęzić
komunikaty diagnostyczne „method not found” w czasie wykonania.

| Warstwa | Co wywołuje | Przykład |
|---|---|---|
| **Zadeklarowane ciało numeryczne** | Dokładnie rozwiązana metoda numeryczna z ciałem źródłowym zachowuje kontrakt swojej deklaracji przed rozwiązaniem według szerokości typu prymitywnego. | `USize` i `UInt64` mogą deklarować różne typy zwracane dla tej samej nazwy metody. |
| **Rozwinięcie w linii Poziomu 0** | Wbudowane metody prymitywne (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) obsługiwane przez interpreter, gdy pierwszeństwa nie ma wybrane numeryczne ciało źródłowe. | `42.cmp(&43) == Less` |
| **Kwalifikowane wyszukiwanie po typie odbiornika** | `<TypeName>.<method>` w tabeli funkcji; używa `TypeId` z nagłówka sterty odbiornika do odzyskania nazwy typu. | `MyError.message(&err)` |
| **Zapasowe mapowanie wbudowanego TypeId → nazwa kanoniczna** | Gdy odbiornik ma na stałe zakodowany wbudowany `TypeId` (Range/List/Map/Set/Maybe/Result/...), ale w `self.types` nie ma `TypeDescriptor`, dyspozytor mapuje `TypeId` na nazwę kanoniczną (`Range` dla `TypeId(517)` itd.) i ponawia wyszukiwanie. | `range.collect()`, gdzie `range` ma `TypeId` zakresu |
| **Nadpisanie typu odbiornika (niezgodność kwalifikowana)** | Gdy generator kodu emituje `T.method`, ale odbiornik w czasie wykonania jest faktycznie innego typu (dryft aliasu lub wnioskowania), dyspozytor ponawia próbę z `<actual>.<bare>`. | `r.is_err()` wygenerowane jako `Text.is_err` na odbiorniku `Result` |
| **Zapasowa metoda domyślna protokołu** | Przechodzi `TypeDescriptor.protocols` odbiornika; dla każdej implementacji próbuje domyślnego ciała protokołu (`<ProtocolName>.<method>`). | `err.message()` na typie użytkownika `MyError`, który ma `implement ErrorProtocol` bez nadpisania `message` |
| **Automatyczna dereferencja protokołu Deref** | Gdy wywołanie metody na odbiorniku ze sterty zawiedzie, przechodzi łańcuch `Deref` (ograniczony do głębokości 4), wywołując `deref()` w celu rozpakowania wartości wewnętrznych, po czym ponawia wywołanie po nazwie kwalifikowanej. | `refmut.push(item)` na `RefMut<List<T>>` |
| **Przepisanie `.into()` świadome typu docelowego** | W czasie generowania kodu `let x: T = expr.into()` jest przepisywane na `T.from(expr)`, gdy `T.from` istnieje w tabeli funkcji. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Unikalne dopasowanie gołego sufiksu** | Ostateczność, gdy goła nazwa metody jest unikalna w tabeli funkcji (pojedyncza funkcja kończąca się na `.<name>`); pomijane przy niejednoznaczności. | niekwalifikowane `it.next()` rozwiązujące się do unikalnego `*.next` |

Szerokość pamięciowa typu numerycznego nie wybiera deklaracji jego metody.
Na przykład `USize.to_be_bytes` deklaruje `List<Byte>`, podczas gdy
`UInt64.to_be_bytes` deklaruje `[Byte; 8]`. Deklaracja wyprzedzająca bez
ciała źródłowego zachowuje istniejącą ścieżkę wbudowaną. Te reguły deklaracji
zachowują kontrakt zwracania dla każdego wybranego wywołania. Kontrole LLVM/JIT
dla kodu źródłowego i zdekodowanego kodu bajtowego obejmują zarówno rozszerzalne
listy, jak i upakowane tablice stałego rozmiaru; zwykłe wsparcie AOT nadal
podlega [ograniczeniom konwersji bajtów](/pl/docs/stdlib/intrinsics#byte-conversion-limitations).

Tabela podsumowuje mechanizmy wywołania; ich kolejność zależy także od
odbiornika i wywołania wybranego przez kompilator. Domyślne metody protokołów
oraz przekazywanie `Deref` obsługują nierozwiązane wywołania. Komunikat
diagnostyczny „method not found” może oznaczać, że wymagany moduł nie został
załadowany, brakuje implementacji protokołu lub nazwa wywołania nie zgadza się
ze zarchiwizowaną deklaracją.

---

## `Maybe<T>` — wartość opcjonalna {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Odpowiednik typu `Option` w Verum. Używany wszędzie tam, gdzie wartość może być nieobecna.

### Konstruowanie {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // lub "42".try_to_int()
```

### Sprawdzanie {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // wymaga T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Rozpakowywanie {#unwrapping}

```verum
m.unwrap()                 // panikuje przy None
m.expect("must exist")     // panikuje z komunikatem
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // wymaga T: Default
```

Jeśli `Maybe<&T>` zawiera referencję, `expect` zwraca tę referencję.
Jej czas życia pochodzi z przechowywanej wartości; `expect` oznacza swój
parametr komunikatu jako `@noescape msg: &Text`, dzięki czemu lokalny
komunikat błędu `Text` może wyjść poza zakres, zanim wywołujący użyje
zwróconej referencji.

### Przekształcanie {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | wiązanie monadyczne (`flat_map` jest udostępnione jako alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Brak którejkolwiek z warstw daje `None`. |

### Łączenie {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // wyłączne: Some/None lub None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Współpraca z Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutowanie {#mutating}

```verum
m.take()                       // -> Maybe<T>, zostawia *self = None
m.replace(value)               // -> Maybe<T>, ustawia *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Przechowywana referencja zachowuje swój pierwotny obiekt docelowy po wywołaniu
`take()`. Jeśli umieścisz zasób afiniczny z powrotem w gnieździe, zniszczenie
`Maybe` uruchomi destruktor tego zasobu dokładnie raz.

### Iteracja {#iteration}

```verum
for x in m.iter() { ... }       // 0 lub 1 element
for x in m.iter_mut() { ... }
```

### Funkcje pomocnicze na poziomie modułu {#module-level-helpers}

`collect_maybe` konsumuje `ConsumingIterator<Item = Maybe<T>>`. Zwraca
`None` przy pierwszym nieobecnym elemencie. Pusty kursor daje `Some` z pustą
listą. `flatten_maybe_iter` konsumuje ten sam rodzaj kursora do wyczerpania,
pomija brakujące elementy i zachowuje kolejność obecnych wartości. Przekaż
`items.into_iter()`, aby przenieść listę do dowolnej z tych funkcji pomocniczych.

`flatten_maybe(&items)` pożycza `List<Maybe<T>>` i klonuje każdy obecny
element do listy wynikowej. Wymaga `T: Clone`.

### Operator `?` {#operator}

Poza lokalnym `try`, `?` propaguje `None` z najbliższej funkcji lub
domknięcia zwracającego `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // zwraca None wcześniej
    Maybe.Some(text.slice(0, space))
}
```

### Pułapka — przypadkowe tłumienie braku wartości {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` gubi informację o tym, że wartość była nieobecna.
Gdy brak wartości może oznaczać błąd, preferuj `expect` (z precyzyjnym
komunikatem), aby panika niosła wartość diagnostyczną.

---

## `Result<T, E>` — wartość zawodna {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Kanoniczny typ błędu. Konwencjonalnie `E` jest dedykowanym typem sumarycznym
błędu (`type ParseError is …`) albo, w szybkim kodzie, `Text`.

### Konstruowanie {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Sprawdzanie {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Konwersja {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Rozpakowywanie {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; panikuje przy Err |
| `r.unwrap_err()` | T: Debug; panikuje przy Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; nie wiąże zwracanych pożyczeń z `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; nie wiąże zwracanych pożyczeń z `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Przekształcanie {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap na Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap na Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Obie warstwy zagnieżdżonego `Result` muszą używać tego samego typu błędu, aby
wywołać `flatten()`. Błąd z którejkolwiek warstwy przechodzi bez zmian.

### Pożyczanie i podgląd {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // przepuszcza wartość z efektem ubocznym na Ok
r.inspect_err(|e| log(e))  // przepuszcza wartość z efektem ubocznym na Err
```

### Iteracja {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elementów przy Err, 1 przy Ok
for v in r.iter_mut() { ... }
```

### `Error` (lekki typ ogólny) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implementuje `Debug + Display + Describable + Eq + Clone`. Przydatny przed
wprowadzeniem typowanej hierarchii błędów. Gdy tryby awarii się ustabilizują,
zastąp go dedykowanym typem sumarycznym błędów (`type MyError is | NotFound | Timeout(Duration)`).

### Operator `?` {#operator-1}

W funkcji lub domknięciu zwracającym `Result<_, E>`, `?` rozpakowuje `Ok`
albo, poza lokalnym `try`, zwraca błąd wcześniej. Operand o typie błędu
`F` wymaga `E: From<F>`, gdy potrzebna jest konwersja; zwracany błąd to
`E.from(error)`. Podpowiedzi typów z pól rekordów oraz innych wyrażeń nie
zmieniają typu zwracanego obejmującego obiektu wywoływalnego.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Pułapka — `unwrap` w bibliotekach {#pitfall-unwrap-in-libraries}

`unwrap` sprawdza się w testach i prototypach. W kodzie bibliotecznym
preferuj `?` i pozwól zdecydować wywołującemu. `expect("invariant: …")` jest
akceptowalne wtedy, gdy potrafisz uzasadnić, dlaczego panika jest jedyną
rozsądną reakcją.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Wynik `cmp`. Prymitywy porządku całkowitego.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // łańcuch leksykograficzny
o.then_with(|| compute())   // łańcuch leniwy
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // parsowanie z -1/0/1
```

Idiom porównania leksykograficznego:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` i `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Protokół stojący za operatorem `?`. Rzadko pisze się go bezpośrednio, ale
napędza własne typy wczesnego powrotu:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` oddziela pomyślny wynik od rezyduum porażki. Do wczesnego powrotu
typ zwracany najbliższej obejmującej funkcji lub domknięcia musi zapewniać
pasującą konwersję `FromResidual`. Samo zaimplementowanie `Try` dla operanda
nie dostarcza tej konwersji.

Biblioteka standardowa deklaruje te konwersje błędów w
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
oraz [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operand | Typ zwracany obiektu wywoływalnego | Propagowana porażka | Wymagane ograniczenie |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; błąd jest odrzucany | — |

Blok `try` w tym samym obiekcie wywoływalnym zapewnia lokalną granicę
odzyskiwania. Zagnieżdżone domknięcia zachowują własny typ zwracany oraz
procedury obsługi; nie dziedziczą zakresu odzyskiwania obejmującego obiektu
wywoływalnego. Zobacz
[zagnieżdżone obiekty wywoływalne i odzyskiwanie](/pl/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) to typ dolny; można go niejawnie przekształcić w dowolny
typ. Zwracany przez `panic`, `exit`, nieskończone pętle itd.

---

## Protokoły operatorów {#operator-protocols}

Ich implementacja sprawia, że Twój typ współpracuje z odpowiednią składnią.
Z pliku `protocols.vr`:

| Protokół | Składnia | Metody |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (znacznik) | rozszerza `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (sortowalne) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | haszowanie | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | niejawne kopiowanie | rozszerza `Clone`; tylko znacznik |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | wyjście z zakresu | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | arytmetyka | analogicznie |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | operacje bitowe | analogicznie |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | przypisanie złożone w miejscu |
| `Length` | `len(x)`, `is_empty(x)` | protokół długości kontenera + funkcje pomocnicze UFCS |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-dereferencja | `deref(&self) -> &Self.Target` |
| `DerefMut` | mutowalna auto-dereferencja | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | warianty zawodne | z typem skojarzonym `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | pożyczanie klucza haszowania | `borrow(&self) -> &B` |

Przypisanie takie jak `target = source.clone()` sprawdza, czy poprzednia
wartość może zostać odrzucona. Aby zachować własność tej wartości, wywołaj
`core.base.memory.replace(&mut target, replacement)` i użyj wyniku;
bezpośrednie wywołania `@intrinsic("replace", slot, replacement)` wymuszają
te same kontrole proweniencji zapisu gniazda, wyłączności mutowalnego gniazda,
typowania zamiennika, pożyczenia w wywołaniu, konsumpcji afinicznej oraz
pochodzenia starego ładunku. Dla istniejącego bufora `Text`,
`target.clone_from(&source)` ponownie wykorzystuje jego alokację, gdy pojemność
jest wystarczająca.

Klonowanie `TypeId` zachowuje pełny 64-bitowy identyfikator. Spełnia również
ograniczenie `Clone` dla elementu w `List<TypeId>`.
Krotki o arności 2, 3 i 4 — `(A, B)`, `(A, B, C)` oraz `(A, B, C, D)` —
implementują `PartialEq`, `Eq` i `Clone`, o ile implementują je wszystkie typy składowe.

### Protokoły numeryczne {#numeric-protocols}

| Protokół | Rodzice | Znaczenie |
|---|---|---|
| `Zero` | — | Element neutralny dodawania: `zero()` i `is_zero()` |
| `One` | — | Element neutralny mnożenia: `one()` i `is_one()` |
| `Numeric` | `Copy + Sized` | Prymitywna arytmetyka całkowita i zmiennoprzecinkowa |
| `SignedNumeric` | `Numeric` | Arytmetyka ze znakiem |
| `Integer` | `Numeric` | Arytmetyka całkowita, w tym 128-bitowe liczby całkowite |
| `SignedInteger` | `Integer` | Arytmetyka całkowita ze znakiem |
| `Atomic` | `Copy + Sized` | Reprezentacje dopuszczane przez operacje atomowe |

`Integer` nie implikuje `Atomic`. Generyczne operacje arytmetyczne i bitowe
atomowe wymagają obu ograniczeń: `T: Atomic + Integer`. Wsparcie dla platformy
docelowej pozostaje oddzielne: użyj `target_has_atomic<T>()` dla wybranej
platformy wykonania.

### Protokoły możliwości {#capability-protocols}

| Protokół | Znaczenie |
|---|---|
| `Sized` | Jawna możliwość stałego układu w pamięci |
| `Send` | Bezpieczny do przenoszenia między wątkami |
| `Sync` | Bezpieczny do współdzielenia `&Self` między wątkami |
| `Unpin` | Nie jest strukturalnie przypięty |
| `Any` | Identyczność typu w czasie wykonania przez `type_id(&self) -> TypeId` |

`Send` i `Sync` są wyprowadzane automatycznie; zrezygnuj przez `!Send` / `!Sync`
w ograniczeniach generycznych (`fn f<T: Send + !Sync>(x: T)`).

Implementacje `Sized` są deklarowane wraz z typami prymitywnymi. Rekord nie
nabywa tego protokołu tylko dlatego, że jego pola mają znane rozmiary.

### Protokoły błędów {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementacje zapewniane przez bibliotekę standardową {#implementations-the-stdlib-provides}

| Protokół | Dla |
|---|---|
| `Numeric` | każda prymitywna liczba całkowita + każdy `Float*` |
| `Integer` | każda prymitywna liczba całkowita |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8-, 16-, 32- i 64-bitowe prymitywne liczby całkowite, ich aliasy oraz `Bool`; wyklucza 128-bitowe liczby całkowite |
| `Hasher` | `DefaultHasher` (oparty na FxHash, jądro `wrapping_mul`) |

Własny `Hasher` implementuje `write_byte` do aktualizacji swojego stanu oraz
`finish` do odczytu skrótu. Domyślne `write` przetwarza wycinek bajtów w
kolejności. Domyślne `write_int` podaje wszystkie osiem bajtów w kolejności
little-endian. Implementacja blokowa może wyspecjalizować `write`, zachowując
wynik kolejnych wywołań `write_byte`.

### Trójka Display + Debug + Eq — kontrakt typu błędu {#the-display-debug-eq-triple-error-type-contract}

Każdy publiczny typ biblioteki standardowej o nazwie kończącej się na `Error`
(oraz każdy typ automatu stanów / statusu / wyniku, którego wartości przekraczają
granice modułów) implementuje **wszystkie trzy** protokoły: `Display`, `Debug` i `Eq`.
Kontrakt jest egzekwowany w ~280 typach błędów biblioteki standardowej obejmujących
async, base, collections, compress, database/{common,sqlite,mysql,postgres},
encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Dlaczego wszystkie trzy:

  * **`Display`** — komunikat dla użytkownika kierowany przez `print(...)`,
    `panic(...)`, renderery błędów, wiersze logów, ciała błędów protokołów
    sieciowych. Komunikat małymi literami lub z wielką pierwszą literą; bez
    wewnętrznych nazw symboli. Np. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — ustrukturyzowany ładunek logów kierowany przez
    `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, serializatory
    migawek, zrzuty przyjazne dla gdb. Reprezentacja symboliczna w formie
    pozwalającej odtworzyć dosłowny konstruktor źródłowy.
    Np. `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — dyscyplina testów wzorców: `assert_eq(err, ExpectedKind)`
    w testach, `if err == NetworkError.Timeout { … }` w logice ponawiania,
    `Set<MyError>` w przepływach deduplikacji.

Przepis według kształtu typu błędu (cztery kanoniczne wzorce):

```verum
// Wzorzec 1 — Wszystkie warianty jednostkowe. Pomocnik tag-int unika
// pomyłki ścieżki i typu, która psuje dopasowanie par dla typów
// jednowariantowych.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Wzorzec 2 — Warianty mieszane: jednostkowe + z ładunkiem. Bezpośrednie
// dopasowanie pary ze zmianą nazw pól w gałęziach z ładunkiem; gałąź domyślna
// dla różnych wariantów.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Wzorzec 3 — Typ jednowariantowy jednostkowy. Trywialne Eq; celowo
// unika formy `(SoleVariant, SoleVariant) => true`, którą narzędzie do
// kontroli typów interpretuje jako wyszukiwanie ścieżki-typu dla gołej nazwy wariantu.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Wzorzec 4 — Błąd w formie rekordu z wieloma polami. Porównuj
// każde pole; równość strukturalna.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Kiedy **nie** dodawać `Eq`:

  * Błąd opakowuje obiekt protokołu (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Protokół `Error` celowo nie rozszerza `Eq` —
    porównywanie dwóch obiektów protokołu przez tekst `.message()` byłoby
    wyciekiem wyroczni udającym równość strukturalną. Odłóż `Eq`, dodając
    komentarz z uzasadnieniem.

  * Błąd niesie ładunek typu `Span` (lub dowolny inny typ, którego
    implementacja `Eq` jest niestabilna / zależna od pozycji), a
    strukturalne porównanie zakresów powodowałoby fałszywe negatywy między
    kolejnymi parsowaniami. Porównuj wyłącznie znaczące pola i udokumentuj
    pominięcie.

---

## `Iterator` i adaptery {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... ponad 60 metod domyślnych
}
```

### Metody konsumujące (końcowe) {#consuming-methods-terminal}

Domyślne `collect<C>()` konsumuje kursor i wywołuje wybraną implementację
`C.from_iter`. Kolejka dwustronna (`Deque`) zachowuje kolejność, w jakiej kursor
zwraca elementy. Na przykład zebranie 12, 40 i 21 do `Deque<Int>` daje te
wartości w dokładnie tej kolejności. Kolekcja referencji może przeżyć swój
kursor, gdy oryginalne obiekty docelowe pozostają żywe. Fabryka zachowująca
element nie może zwracać referencji do pola skonsumowanego kursora. Fabryka
ignorująca kursor może zwrócić własną pustą kolekcję.

`last()` konsumuje swój kursor. Pusty kursor zwraca `Maybe.None`. Dla listy
takiej jak `[8, 13]`, `list.iter().last()` zwraca referencję do ostatniego
elementu, czyli 13. Lista musi pozostać żywa, dopóki ta referencja jest
używana. Własny kursor może podobnie zwrócić referencję otrzymaną od
wywołującego. Referencja do pamięci posiadanej przez skonsumowany kursor
nie może przeżyć wywołania. Funkcja generyczna może przekazać tę operację
przez granicę modułu. Wywołujący musi utrzymać przy życiu pamięć, która
dostarczyła ostatni element.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Domyślne `fold(initial, step)` zwraca `initial` dla pustego kursora. Dla
każdego elementu wywołuje `step` z bieżącym akumulatorem i elementem, po
czym przekazuje zwróconą wartość do kolejnego wywołania. Zwijanie (`fold`)
może zatem zwrócić referencję z początkowego akumulatora, z elementu lub z
wartości przechwyconych przez wywołanie zwrotne. Pamięć dostarczająca tę
referencję musi pozostać żywa, dopóki wynik jest używany.

Dla kursora typu `OneItem`, który zwraca referencję dostarczoną przez
wywołującego, to zwijanie wybiera ostatni element.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Domyślne `reduce(step)` wywołuje `next()` raz. Jeśli kursor jest pusty,
wynikiem jest `Maybe.None`. W przeciwnym razie przekazuje pierwszy element i
`step` do `fold` kursora i zwraca `Maybe.Some` z wynikiem. Kursor
implementujący własne `fold` kontroluje sposób łączenia pozostałych elementów.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Domyślne `try_fold(initial, step)` zwraca `Result.Ok(initial)` dla pustego
kursora. Pomyślny krok dostarcza kolejny akumulator. Przy pierwszym
`Result.Err` metoda natychmiast zwraca ten błąd, nie żądając kolejnego
elementu. Błąd może nieść referencję z elementu, gdy jego obiekt docelowy
przeżywa zwrócony wynik.

Domyślne `partition(predicate)` tworzy dwa akumulatory za pomocą
`Default.default()`. Pierwszy akumulator otrzymuje elementy spełniające
predykat. Drugi otrzymuje pozostałe elementy. Każdy zaakceptowany element
jest dodawany za pomocą `extend_one`.

Domyślne `unzip()` uruchamia dwa akumulatory za pomocą `Default.default()`.
Dla każdej pary wywołuje `extend_one` na lewym akumulatorze z pierwszą
wartością i na prawym akumulatorze z drugą. Oba akumulatory otrzymują swoje
elementy w kolejności kursora.

Wolna funkcja `unzip(cursor)` zwraca dwie listy. Odpytuje kursor
bezpośrednio i przenosi każdą składową do jej listy w kolejności wejściowej.
Wywołanie `cursor.unzip()` używa implementacji wybranej dla tego kursora.
Dla posiadającego własność kursora listy nad parami takimi jak `(Int, &Int)`,
pierwsza lista zawiera liczby całkowite, a druga zawiera oryginalne
referencje. Ich obiekty docelowe muszą pozostać żywe, dopóki te referencje
są używane.

Domyślne `try_collect()` wywołuje `extend_one` dla każdego elementu
`Result.Ok` i zwraca akumulator w `Result.Ok`, gdy kursor się wyczerpie.
Zbieranie zatrzymuje się na pierwszym błędzie. Jego wartość jest zwracana w
`Result.Err`.

Domyślne `sum()` zaczyna od `Self.Item.zero()` i dodaje każdy element po
kolei. Domyślne `product()` zaczyna od `Self.Item.one()` i mnoży każdy
element po kolei. Pusty kursor zwraca odpowiedni element neutralny. Obie
metody wywołują `next()` bezpośrednio, również na kursorach nadpisujących
`fold`.

Domyślne `sum_by(map)` i `product_by(map)` wywołują `map` raz ze
współdzieloną referencją do każdego elementu, w kolejności kursora.
Zaczynają od elementu neutralnego dodawania lub mnożenia typu wynikowego.
Dla kursora zwracającego 4, 3, 2, 1 poniższa funkcja mapująca daje sumę 14
oraz iloczyn 120. Pusty kursor liczb całkowitych daje odpowiednio 0 i 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Funkcja mapująca może przekazać dalej referencję już przechowywaną w
elemencie, gdy jej obiekt docelowy przeżywa wynik. Referencja do własnego
pola tymczasowego elementu nie może uciec poza wywołanie. Własny rekord
akumulatora przenoszący współdzieloną referencję może zgłosić typowany błąd
destrukcji w interpreterze podczas `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> dowolne C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (skraca przy false)
.any(|x| pred(x))        // -> Bool (skraca przy true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Predykat przekazany do `try_find` pożycza każdy element raz, w kolejności
wejściowej. Wynik prawdziwy zwraca `Result.Ok(Maybe.Some(item))`. Gdy kursor
się wyczerpie, wynik to `Result.Ok(Maybe.None)`. Pierwszy błąd zatrzymuje
wyszukiwanie. Błąd może nieść referencję już przechowywaną w elemencie,
dopóki jej cel pozostaje żywy. Kompilator odrzuca błąd pożyczający pole
wbudowane tymczasowego elementu, nawet jeśli wywołujący natychmiast
odczytuje ten błąd.

Metody zwracające jedno ekstremum oddają pierwszy element o zwycięskiej
wartości lub kluczu. Pusty kursor zwraca `Maybe.None`. Singleton zwraca
swój element bez wywoływania komparatora ani funkcji klucza. Dla każdego
kolejnego elementu `min_by` i `max_by` przekazują kandydata jako pierwszego,
a bieżącego zwycięzcę jako drugiego. Metody z kluczem obliczają klucz każdego
z tych dwóch elementów na potrzeby porównania.

Na przykład rozważ pięć rekordów o kluczach 2, 1, 4, 1, 4 w tej kolejności.
Przy tych kluczach jako zwykłym porządku, `min()` zwraca drugi rekord, a
`max()` zwraca trzeci. Komparator porządkujący klucze od największego do
najmniejszego odwraca te wyniki. Komparator uruchamia się cztery razy dla
tych pięciu rekordów.

Kursor może zwracać rekord zawierający referencję do danych zewnętrznych.
Metoda ekstremum może zwrócić ten rekord, gdy obiekt docelowy przeżywa wynik.
Kontroler typów odrzuca zwracanie elementu pożyczającego pole samego
skonsumowanego kursora.

`List<Int>.iter()` zwraca `&Int`, więc funkcja klucza dla tego kursora
otrzymuje `&&Int`. Wyłuskaj dwukrotnie, aby porównać liczby całkowite. Dla
poniższej listy `low` wynosi 1, a `high` wynosi 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Komparator dla tego samego kursora przyjmuje dwa argumenty `&&Int`. Na
przykład `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` porównuje bazowe liczby
całkowite i zwraca referencję do `l`. Lista musi przeżyć tę referencję.

Na iteratorze dwukierunkowym `items.rev().fold(initial, combine)` wywołuje
`items.rfold(initial, combine)`. W drugą stronę `items.rev().rfold(initial, combine)`
wywołuje `items.fold(initial, combine)`. Odwrócony iterator przekazuje wartość
początkową i wywołanie zwrotne do wybranej metody. Dla iteratora po cyfrach
1, 2, 3 z domyślnymi zwijaniami, zwijanie odwróconego iteratora z wartością
początkową 0 i funkcją `|acc, digit| acc * 10 + digit` daje 321.

Domyślne `is_sorted()`, `is_sorted_by(compare)` i `is_sorted_by_key(key)`
zatrzymują się na pierwszej nieuporządkowanej parze. Pusty iterator jest
posortowany. Komparator otrzymuje wcześniejszy element jako pierwszy. Funkcja
klucza wykonuje się dla obu elementów każdej sąsiedniej pary, więc dla
wejścia `1, 3, 2` zobaczy `1, 3, 3, 2`. Domyślne `is_partitioned(predicate)`
zatrzymuje się na pierwszym pasującym elemencie następującym po elemencie
niepasującym.

Domyślne `min_max_by_key(f)` porównuje buforowane klucze za pomocą ich
metody `Ord.cmp`. Równe klucze zachowują pierwszy element w kolejności
wejściowej. Dla niepustego kursora wywołuje `f` dwa razy dla pierwszego
elementu i raz dla każdego kolejnego elementu. Pusty kursor nie wykonuje
żadnych wywołań `f`. Każda referencja w buforowanym kluczu musi pozostać
ważna podczas przesuwania kursora. Dla rekordu z polami `score: &Int` i
`serial: Int`, klucz zawierający `reading.score` zachowuje oryginalną
referencję. Wyszukiwanie odrzuca klucz zawierający `&reading.serial`,
ponieważ może zachować ten klucz po zniszczeniu elementu.

Domyślne `min_max()` znajduje oba ekstrema w jednym przebiegu. Dla liczb
całkowitych 7, 2, 6, 9, 1, 4 zwraca `Maybe.Some((1, 9))`. Kursor
zawierający tylko 7 zwraca `Maybe.Some((7, 7))`, a pusty kursor zwraca
`Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Metody adapterów (leniwe — zwracają nowe iteratory) {#adapter-methods-lazy-return-new-iterators}

Konstrukcja cyklu wywołuje `clone()` kursora i przechowuje oryginalny kursor
obok kopii. Kursor może kopiować referencję do danych zewnętrznych. Jeśli
jego klon pobiera adres wbudowanego pola oryginalnego kursora, kompilator
odrzuca konstrukcję. Generyczny krok restartu nie przechodzi ścisłej kontroli
typów, gdy zastępuje aktywny kursor.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — elementy zewnętrzne implementują IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — zwraca (Int, Item)
.peekable()                   // PeekableIter — dodaje .peek()
.dedup()                      // DedupIter — usuwa kolejne równe elementy
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — przepuszcza z efektem ubocznym
.fuse()                       // FuseIter — None pozostaje None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — nienakładające się grupy do n
.windows(n)                   // WindowsIter — okno przesuwne
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — zwraca (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — zatrzymuje się na None
.by_ref()                     // ByRef — iteracja bez konsumowania
```

`take_while` odrzuca pierwszy element niespełniający predykatu i kończy w
tym miejscu. Kończy również, jeśli źródło zwróci `Maybe.None`. `skip_while`
zwraca pierwszy element niespełniający predykatu oraz każdy kolejny element.
Chwilowy koniec podczas pomijania pozostawia predykat aktywnym.

`successors(first, f)` zwraca elementy zaczynając od `first`. W każdym kroku
wywołuje `f` raz ze współdzieloną referencją do bieżącego elementu, zapisuje
następnik i zwraca bieżący element przez wartość. Pusty zalążek nie
produkuje żadnych elementów. Późniejsze odpytywanie wyczerpanego kursora nie
wywołuje funkcji zwrotnej. Zniszczenie częściowo skonsumowanego kursora
niszczy jego oczekujący element. Następnik może nieść referencję już
przechowywaną w poprzedniku, dopóki cel jest żywy.

`dedup()` zwraca pierwszy element każdego ciągu kolejnych równych wartości.
Zapisuje klon do porównania i niszczy każdy pominięty element. Po zwróceniu
pierwszego elementu dolne ograniczenie rozmiaru wynosi zero, ponieważ każdy
pozostały element mógłby być równy zapisanemu.

`pairwise()` odpytuje swoje źródło raz podczas konstrukcji. Każda para
zawiera zapisany poprzedni element oraz kolejny element ze źródła. Kursor
zapisuje klon tego kolejnego elementu na potrzeby następnej pary. Źródła
puste i jednoelementowe nie produkują żadnych par.

`map_while(f)` kończy na pierwszym pustym wyniku ze źródła lub wywołania
zwrotnego. Późniejsze odpytania pozostają puste i nigdy ponownie nie wywołują
źródła ani wywołania zwrotnego.

Gdy `chain` osiągnie koniec pierwszego kursora podczas ruchu do przodu,
niszczy ten kursor i kontynuuje z drugim. Od końca najpierw odpytuje drugi
kursor. `fuse` niszczy swój kursor wewnętrzny przy pierwszym pustym
odpytaniu z któregokolwiek końca. Późniejsze odpytania pozostają puste.

`peekable().peek()` pożycza następny element, a `peek_mut()` pozwala
wywołującemu go zmienić. Kolejne podglądy ponownie używają tego samego
elementu. Następne wywołanie `next()` zabiera buforowany element z jego
bieżącą wartością. Puste odpytanie również jest buforowane. Po tym jak
`next()` dostarczy ten pusty wynik, późniejsze odpytanie wznawia bazowy
kursor. Zniszczenie adaptera niszczy każdy element pozostający w buforze.

`chunks(n)` przenosi kolejne elementy do list o rozmiarze do `n`. Zwraca
końcową częściową grupę raz. Po pierwszym zwróceniu `Maybe.None` przez
źródło kursor pozostaje wyczerpany. Rozmiar musi być dodatni.

Użyj `windows(n)`, aby odczytywać nakładające się grupy po `n` elementów z
kursora, którego typ elementu implementuje `Clone`. Każde pełne okno
klonuje swoje elementy do nowej listy. Po pierwszym oknie każdy nowy element
źródłowy przesuwa okno o jedną pozycję. Źródło krótsze niż okno zwraca
`Maybe.None`.

`zip_longest(other)` odpytuje oba kursory niezależnie. Gdy jedna strona się
skończy, jej miejsce w każdej późniejszej parze zajmuje `Maybe.None`.
Połączony kursor kończy, gdy obie strony się zakończą.

`step_by(n)` zwraca pierwszy element i niszczy elementy pomijane między
kolejnymi wartościami. `inspect(f)` udostępnia każdy zwrócony element
wywołaniu zwrotnemu raz, w kolejności odczytu przez wywołującego. Wywołujący
otrzymuje ten sam element po powrocie z funkcji zwrotnej.

`cloned()` wywołuje `Clone.clone` elementu raz dla każdej referencji
zwróconej z któregokolwiek końca. Puste odpytanie pomija klonowanie.
`cycle()` zapisuje klon swojego kursora startowego. Gdy bieżący kursor się
kończy, niszczy go i odpytuje świeży klon raz. Jeśli to odpytanie jest
puste, wywołanie zwraca `Maybe.None`.

`enumerate().next_back()` odczytuje dokładną długość kursora wewnętrznego
przed odpytaniem jego końca, w tym na pustym kursorze. Odczyty od końca
zachowują te same indeksy liczone od zera co odczyty od początku.

`scan(state, f)` wywołuje `f`, gdy kursor wewnętrzny zwraca element. Wywołanie
zwrotne może zmienić przechowywany stan i zwrócić `Maybe.None`. Późniejsze
odpytanie kontynuuje od zaktualizowanego stanu.

`filter(predicate)` testuje elementy, dopóki nie znajdzie jednego do
zwrócenia. Predykat otrzymuje współdzieloną referencję do każdego
odwiedzanego elementu. Na kursorze dwukierunkowym `next_back()` testuje
elementy w odwrotnej kolejności.

Gdy kursor wewnętrzny jest dwukierunkowy i ma dokładny rozmiar,
`take(n).next_back()` zwraca ostatni pozostały element spośród pierwszych `n`
elementów. Przed powrotem niszczy wszelkie elementy wykraczające poza ten
prefiks. Jeśli `skip(n)` napotka `Maybe.None` podczas pomijania, to
odpytanie wlicza się do `n`. Późniejsze wywołanie kontynuuje z pozostałą
liczbą pominięć.

`flat_map(f)` odczytuje każdy kursor zwrócony przez `f` w kolejności.
Wywołanie zwrotne uruchamia się raz na każdy osiągnięty element zewnętrzny.
Odczytuje kolejny element zewnętrzny po tym, jak bieżący kursor wewnętrzny
po raz pierwszy zwróci `Maybe.None`. Gdy kursor zewnętrzny jest połączony
(`fused`), wynikowy kursor również taki jest.

`flatten()` wywołuje `into_iter()` na każdym elemencie zewnętrznym i zwraca
elementy wewnętrzne w kolejności. Pierwsze `Maybe.None` z kursora
wewnętrznego kończy ten kursor. Połączony (`fused`) kursor zewnętrzny sprawia,
że spłaszczony kursor jest połączony, nawet jeśli jego kursory wewnętrzne
mogą wznawiać działanie po `Maybe.None`.

Kursor zwracany przez `intersperse(separator)` klonuje swój przechowywany
separator raz między każdą parą kolejnych elementów.
`intersperse_with(make_separator)` wywołuje dostarczoną fabrykę w tych
samych miejscach. Wejścia puste i jednoelementowe nie używają separatora.
Oba adaptery odczytują następny element przed zwróceniem separatora i
zachowują ten element na potrzeby kolejnego wywołania.

`interleave` odczytuje z pierwszego kursora, następnie z drugiego, na
przemian, dopóki oba zwracają elementy. Gdy jeden kursor się wyczerpie,
drugi dostarcza pozostałe elementy. Dwa połączone (`fused`) kursory o tym
samym typie elementu tworzą połączony kursor. Na przykład przeplatanie
`1, 2, 3` z `7` daje `1, 7, 2, 3`.

### Idiomatyczne łańcuchy {#idiomatic-chains}

```verum
// suma kwadratów liczb nieparzystych w 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// pierwsza liczba pierwsza > 1000
let p = count_from(1001).find(|n| is_prime(n));

// usuń duplikaty z posortowanej listy i połącz przecinkami
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// utwórz Map<Int, List<Text>> pogrupowaną według długości
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Transduktory (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Transduktory komponują przekształcenia sekwencji niezależnie od źródła
danych i akumulatora, wykonując się w jednym przebiegu z polimorficznymi
funkcjami kroku rzędu 2 (`fn<R>(...)`). Wszystkie cztery typy — wraz z
konstruktorami `Continue` i `Reduced` — są reeksportowane z `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Metody: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* polimorficzne przekształcenie kroku rzędu 2 */ };
public type StatefulTransducer<A, B, S> is { /* stan początkowy + stanowe przekształcenie rzędu 2 */ };
```

#### Fabryki transduktorów bezstanowych i stanowych (moduł `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Fabryka | Typ wynikowy | Zachowanie |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Opakowuje własne przekształcenie kroku rzędu 2. |
| `Transducer.identity()` | `Transducer<A, A>` | Przepuszcza wszystkie elementy bez zmian. |
| `Transducer.map(f)` | `Transducer<A, B>` | Aplikuje `f: fn(A) -> B` do każdego elementu. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Zachowuje elementy, dla których `pred(&item)` daje `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Mapuje przez `f: fn(A) -> Maybe<B>` i odrzuca `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Przepuszcza elementy, dopóki zachodzi `pred(&item)`, po czym sygnalizuje `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Wywołuje `f(&item)` bez zmieniania strumienia. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Składa `first: Transducer<A, B>`, a następnie `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Zwija `List<Transducer<A, A>>` od lewej do prawej. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Zwraca co najwyżej `n` elementów, po czym zatrzymuje się wcześniej. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Pomija pierwsze `n` elementów. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Pomija początkowe elementy spełniające `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Usuwa kolejne duplikaty (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Łączy każdy element w parę z jego indeksem liczonym od zera. |

Własne transduktory stanowe można tworzyć przez `StatefulTransducer.new(initial, transform)`
oraz rozpakowywać przez `into_parts()`. Uruchamiaj transduktory poprzez `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (przerywa wcześniej przy `ReduceResult.Reduced`; pamiętaj, że odbiorniki `Iterator` z innych modułów wymagają obecnie adaptera pośredniego przed wywołaniem `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Pułapka — ponowne użycie skonsumowanego iteratora {#pitfall-re-using-a-consumed-iterator}

Iteratory są jednorazowe, chyba że implementują `Clone`. Użyj `.by_ref()`,
gdy chcesz skonsumować tylko część iteratora i kontynuować iterację później.

### Konstruktory iteratorów i adapter odwracający {#iterator-constructors-and-reverse-adapter}

`core.base` reeksportuje samodzielne konstruktory i typy iteratorów z
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` oraz
dwukierunkowy adapter odwracający `Rev`.

---

## Komórki (mutowalność wewnętrzna) {#cells-interior-mutability}

### `Cell<T>` — oparta na kopiowaniu, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // wymaga T: Clone
c.replace(100);      // zwraca starą wartość
c.take();            // zwraca wartość, zostawia Default (T: Default)
c.update(|v| v + 1); // stosuje funkcję w miejscu
```

### `RefCell<T>` — sprawdzanie pożyczeń w czasie wykonania, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panikuje przy jakimkolwiek aktywnym pożyczeniu
    w.push(1);
}
{
    let r = rc.borrow();           // panikuje przy aktywnym pożyczeniu mutowalnym
    print(f"{r.len()}");
}

// Warianty niepanikujące:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — jednokrotnego zapisu {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — leniwe obliczanie {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // oblicza przy pierwszym wywołaniu, buforuje
```

### Implementacje protokołów {#protocol-implementations}

| Typ | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutowalność wewnętrzna) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutowalność wewnętrzna) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | tak | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` i `RefCell` celowo **pomijają `Hash`** — mutowalność wewnętrzna
pozwoliłaby zawartej wartości (a tym samym skrótowi) zmienić się między
wstawieniem a wyszukaniem w `Map<Cell<T>, V>`, łamiąc niezmiennik mapy.
`OnceCell<T>` ma zapis jednokrotny: gdy `set()` się powiedzie, zarówno `Eq`,
jak i `Hash` widzą tę samą wartość na zawsze, więc niezmiennik `Hash`–`Eq`
jest spełniony, a `Map<OnceCell<T>, V>` jest poprawne.

`Display` dla `Cell` / `OnceCell` deleguje przezroczyście do `Display`
wartości wewnętrznej; opakowanie jest niewidoczne podczas formatowania dla
użytkownika. `Display` dla `RefCell` robi to samo, gdy nie jest aktywne
żadne pożyczenie mutowalne, a w przeciwnym razie używa wartownika
`<borrowed>` (ponieważ wydanie współdzielonego pożyczenia dla `fmt`
równolegle z pożyczeniem mutowalnym naruszyłoby dynamiczne sprawdzanie
pożyczeń; wypisanie wartownika jest lepsze niż panika wewnątrz mechanizmu
formatera).

Odpowiedniki bezpieczne wątkowo opisano w [`core.sync`](/pl/docs/stdlib/sync)
(`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Typ | Semantyka |
|---|---|
| `Heap<T>` | unikalna alokacja na stercie; śledzona przez CBGR |
| `Shared<T>` | atomowe zliczanie referencji; `Send + Sync`, jeśli `T: Send + Sync` |
| `Weak<T>` | nieposiadająca referencja do `Shared<T>` (przerywa cykle) |
| `Cow<T>` | kopiowanie przy zapisie (clone-on-write) — pożyczone `&T` do wywołania `.to_mut()` |
| `Pin<T>` | opakowuje wartość i zapewnia do niej współdzielony dostęp |
| `ManuallyDrop<T>` | opakowuje `T`, aby zapobiec automatycznemu zniszczeniu |
| `MaybeUninit<T>` | opakowuje pamięć potencjalnie niezainicjalizowaną; bezpieczna inicjalizacja |

### `Heap<T>` {#heap}

`Heap<T>` posiada jedną alokację. Przekazanie właściciela przez wartość
przenosi własność. Aby pożyczyć ładunek, `as_ref()` i `as_mut()` porównują
zapisaną generację i epokę właściciela z nagłówkiem alokacji. Niezgodność
wywołuje panikę.

**Konstrukcja**

```verum
Heap.new(value: T) -> Heap<T>                          // panikuje przy OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // wzorzec bitowy 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // niepanikujący
```

`Heap.new_default()` oraz implementacja `Default` dla `Heap<T>` alokują
wartość zwróconą przez `T.default()`. Rekord może dostarczyć własne
początkowe wartości pól poprzez swoją implementację `Default`.

**Dereferencja (sprawdzana przez CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // niejawna dereferencja przez protokół Deref — to samo sprawdzenie CBGR
```

**Zabieranie lub przenoszenie ładunku**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` przenosi wartość na zewnątrz i zwalnia alokację.
`into_raw()` utrzymuje alokację przy życiu i przenosi odpowiedzialność za
nią na wywołującego. Aby odzyskać własność, wywołaj `Heap.from_raw(p)` raz
wewnątrz bloku `unsafe` ze wskaźnikiem zwróconym przez `into_raw()`.
`leak()` konsumuje właściciela i zwraca referencję mutowalną. Alokacja
pozostaje żywa po opuszczeniu zakresu przez właściciela.

**Introspekcja CBGR**

Użyj poniższych metod do inspekcji właściciela i jego nagłówka alokacji.

```verum
h.generation()         -> UInt32     // zbuforowana wartość z konstrukcji
h.epoch()              -> UInt16     // zbuforowana wartość z konstrukcji
h.is_valid()           -> Bool       // zarówno gen, jak i epoka zgadzają się z nagłówkiem
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // ponowny atomowy odczyt nagłówka (Acquire)
h.current_epoch()      -> UInt16     // ponowny odczyt epoki z nagłówka
h.header_epoch()       -> UInt32     // alias current_epoch (kształt UInt32)
h.capabilities()       -> UInt16     // bity uprawnień nagłówka
h.header_size()        -> Int        // rozmiar nagłówka CBGR w bajtach (32)
```

`generation()` i `epoch()` odczytują wartości zapisane na właścicielu.
`header_generation()` i `current_epoch()` odczytują odpowiednie wartości
z nagłówka alokacji z porządkowaniem acquire.

**Implementacje protokołów**

| Protokół | Ograniczenie | Zachowanie |
|---|---|---|
| `Deref` / `DerefMut` | zawsze | `*h` wywołuje `as_ref` / `as_mut` (sprawdzane przez CBGR) |
| `Drop` | zawsze | Szybka ścieżka do zniszczenia ładunku i `cbgr_dealloc`, gdy nie jest aktywna żadna domena hazardu; w przeciwnym razie deleguje do `core.mem.hazard.retire_cbgr_with_drop`, natychmiast unieważniając generację i odraczając zniszczenie ładunku oraz dealokację, dopóki dowolny `HazardGuard` / `ThinRefGuard<T>` przypina blok. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — niezależna alokacja |
| `Debug` | `T: Debug` | opakowuje jako `Heap(<inner>)` |
| `Display` | `T: Display` | przezroczyste — deleguje do `T.fmt`, opakowanie niewidoczne |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` i `Weak<T>` {#shared-and-weak}

```verum
// `new` jest tu jedyną funkcją skojarzoną; reszta to METODY.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Kopia przez wartość słabego uchwytu oraz jawne `clone()` dodają po jednym
słabym obserwatorze. Przechowanie uchwytu w rekordzie daje temu rekordowi
własnego obserwatora. Po zniszczeniu ostatniego silnego właściciela
istniejący obserwatorzy nadal mogą być kopiowani, a ich wywołania
`upgrade()` zwracają `Maybe.None`.

`Weak<T>` ma **`Eq`** i **`Hash`** oparte na tożsamości — dwa `Weak<T>`
porównują się jako równe wtedy i tylko wtedy, gdy zostały utworzone z tej
samej alokacji `Shared<T>` (zgodny `pointer + generation + epoch`). Jest to
jedyna poprawna równość dla słabych uchwytów: porównanie wartości wewnętrznych
wymagałoby podniesienia i dereferencji, lecz podniesienie może zawieść w
trakcie porównania, jeśli inny wątek zniszczy ostatnie `Shared`, łamiąc
przechodniość. Równość tożsamościowa pozwala działać `Map<Weak<T>, V>`
(pamięci podręczne przerywające cykle, rejestry obserwatorów z kluczami
słabymi). `Debug` na `Weak<T>` wypisuje `Weak { gen: N, epoch: M, alive }`
albo `… dropped }` dla zrzutów poawaryjnych bez ujawniania surowych wskaźników.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // klonuje, jeśli Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) posiada swój
ładunek w alokacji `Heap<T>` pod stabilnym adresem przy przenoszeniu
opakowania. Dostęp współdzielony przez `get_ref()` / `as_ref()` utrzymuje
ładunek na miejscu dla dowolnego `T`.

`pin.set(value)` wymaga `T: Unpin`. Zapisuje zamiennik i zwraca poprzednią
wartość. Wywołujący przejmuje własność tej wartości i musi ją skonsumować,
gdy `T` jest liniowe. Wywołanie `pin.into_inner()` wydobywa ładunek
(również wymagając `T: Unpin`).

### Pomocniki surowych wskaźników i pamięci {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // wycieki pamięci
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // zamiana wartości w miejscu
copy(dst, src, count)                          // kopiowanie bezpieczne przy nakładaniu
copy_nonoverlapping(dst, src, count)           // kopiowanie bez nakładania
memcmp(a, b, count)                            // surowe porównanie bajtów
slice_from_raw_parts(ptr, len)                 // unsafe &[T]
slice_from_raw_parts_mut(ptr, len)             // unsafe &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // alokacja zawodna
try_realloc(ptr, old_layout, new_size)
```

### Implementacje protokołów — Display jest przezroczyste, Debug jest opakowane {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Typy inteligentnych wskaźników w `core.base.memory` stosują zamierzoną
asymetrię między **Display** a **Debug**:

| Typ | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — niewidoczne opakowanie | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — niewidoczne opakowanie | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — niewidoczne | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Uzasadnienie**:

  * `Display` służy do **renderowania dla użytkownika** — `print(x)`,
    `f"…{x}…"`, ciała błędów protokołów sieciowych, wiersze logów.
    Wskaźniki pudełkowe są w tej warstwie pojęciowo niewidoczne:
    `print(Heap.new(42))` powinno wypisać `42`, a nie `Heap(42)`.

  * `Debug` służy do **ustrukturyzowanego ładunku logów** —
    `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, zrzuty w
    stylu gdb, serializatory migawek. Tutaj opakowanie JEST informacją:
    rozróżnienie `Heap("hello")` od surowego `"hello"` odróżnia „posiadane na
    stercie” od wartości na stosie podczas analizy incydentów.

Ten podział wpisuje się w szerszy
[kontrakt trójki Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
powyżej — każdy publiczny typ wskaźnika biblioteki standardowej zapewnia
`Display + Debug + Eq + Hash + Clone + Default + Ord` (bramkowane
ograniczeniami typu wewnętrznego).

Pełny zestaw prymitywów pamięci opisano w [`mem`](/pl/docs/stdlib/mem).

---

## `panic` i asercje {#panic-and-assertions}

### Wywoływanie paniki {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // natychmiastowe; bez odwijania stosu
exit(code) -> !
```

### Asercje {#assertions}

Podstawowe asercje — zawsze włączone, panikują przy porażce:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Rozszerzone asercje (dodane na potrzeby testów referencyjnej jakości — zobacz
**[Narzędzia → Testowanie](/pl/docs/tooling/testing)**):

```verum
// Porównanie liczb Float z tolerancją — używaj tego ZAMIAST assert_eq
// dla dowolnej wartości typu Float; bezpośrednia równość IEEE-754 prawie nigdy
// nie jest tym, czego oczekujesz po operacjach arytmetycznych.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Sprawdzenie przedziału domkniętego: zawodzi, jeśli v < lo lub v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Sprawdzenie posortowania rosnącego dla &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Sprawdzenie przynależności. Przeszukiwanie liniowe O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Oczekuje, że domknięcie spanikuje. Kończy się sukcesem wtw., gdy tak się stanie;
// zawodzi, jeśli domknięcie powróci normalnie. Zaimplementowane przez catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Warianty tylko dla trybu debug — usuwane w kompilacjach release:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Znaczniki {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Przechwytywanie panik {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Użyj `catch_unwind_async`, gdy wywołanie zwrotne oczekuje (`await`) na pracę.
Normalny powrót daje `Result.Ok(value)`. Panika rozwijająca się przez to
wywołanie zwrotne daje ten sam komunikat i lokalizację źródłową co operacja
synchroniczna.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Pomocniki czasu kompilacji {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Przy włączonym odwijaniu stosu `catch_unwind` zwraca `Result.Err(PanicInfo)`,
gdy wywołanie zwrotne spanikuje. Dla paniki zgłoszonej przez `panic_at`,
`info.location()` zwraca zarejestrowany plik, wiersz i kolumnę w `Maybe.Some`.
Dla `panic(message)` zwraca `Maybe.None`. `resume_unwind` zachowuje oryginalny
komunikat i lokalizację.

Niebezpieczna funkcja [`core.sys.init.set_panic_handler`](./sys.md#initialization)
instaluje funkcję zwrotną uruchamianą raz w momencie rozpoczęcia paniki.
Otrzymuje ona komunikat, plik, wiersz i kolumnę poprzez `&SysInitPanicInfo`.
Kompilator musi być w stanie udowodnić, że zarówno wywołanie, jak i
czyszczenie dowolnych przechwyconych wartości kończą się bez zawieszania
wykonania. Domyślna procedura obsługi zapisuje szczegóły paniki na standardowe
wyjście błędów.

### `dbg` — wypisanie i przepuszczenie wartości {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — środowisko procesu {#env-process-environment}

### Argumenty wiersza poleceń {#cli-arguments}

`args()` zwraca nazwę programu wraz z jego argumentami jako `List<Text>`.
W interpreterze indeks zero to ścieżka wejściowa. W natywnym pliku
wykonywalnym jest to nazwa programu dostarczona przez system operacyjny.
Puste argumenty oraz dosłowne wartości `--` przekazane do programu zajmują
po jednej pozycji.

`args_count()` zwraca liczbę wpisów. `arg(i)` odczytuje jeden wpis jako
`Maybe<Text>` i zwraca `Maybe.None` dla indeksu spoza listy. `args_os()`
zwraca iterator `Args` po tych samych wpisach jako tekście. Na granicy systemu operacyjnego
niepoprawny UTF-8 jest dekodowany za pomocą standardowego znaku zastępczego.

### Zmienne środowiskowe {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator po (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` to `NotPresent | NotUnicode(List<Byte>)`.

`vars()` wykonuje migawkę środowiska procesu. Każda para zawiera nazwę oraz
jej wartość, w tym wartość pustą lub dowolne znaki `=` wewnątrz wartości.
Zmiany dokonane po wywołaniu są widoczne dla nowego iteratora.

### Standardowe lokalizacje {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME lub USERPROFILE
user() -> Maybe<Text>           // USER lub USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL lub COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP lub /tmp
```

### Informacje o platformie {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" lub "windows"
```

### Zakończenie procesu {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Narzędzia ścieżek {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // dzieli napis w formacie PATH
```

---

## `Data` — wartość typowana dynamicznie {#data-dynamic-typed-value}

Gdy naprawdę nie znasz schematu (np. odczytując dowolną konfigurację JSON),
`Data` jest dynamiczną wartością w stylu JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Konstrukcja i parsowanie {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Predykaty typów i akcesory {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Dostęp do obiektów i tablic {#object-and-array-access}

Obiekt używa klucza `Text`, a tablica indeksu `Int`. Nawiasy kwadratowe
wybierają przechowywaną wartość `Data`, dzięki czemu wyrażenia takie jak
`root["items"][0]` mogą przechodzić przez zagnieżdżone wartości. Brakujący
klucz, indeks poza zakresem lub niewłaściwy rodzaj kontenera wywołuje panikę.

Na macOS kod natywny może przerwać działanie podczas konstruowania obiektu
`Data` zawierającego tablicę i drugie pole, jeszcze przed pierwszym
wyszukaniem. Interpreter potrafi skonstruować i indeksować ten sam obiekt.

| Operacja | Wynik |
|---|---|
| `value.get(key)`, `value.at(index)` | Współdzielona referencja w `Maybe.Some`, gdy gniazdo istnieje. |
| `value.get_mut(key)`, `value.at_mut(index)` | Mutowalna referencja w `Maybe.Some`. Zapis przez nią aktualizuje kontener. |
| `value.keys()`, `value.values()` | Opcjonalna lista kluczy lub wartości z obiektu. |

Wyszukiwania opcjonalne zwracają `Maybe.None` dla brakującego klucza,
ujemnego lub wychodzącego poza zakres indeksu albo innego rodzaju kontenera.
Gniazdo zawierające `Data.Null` nadal zwraca `Maybe.Some`.

### Łączenie i wyjście tekstowe {#merging-and-text-output}

`value.merge(&other)` i `value.deep_merge(&other)` łączą wartości.
`value.to_json()` renderuje JSON, a `value.to_json_pretty()` dodaje
wcięcia. Klucze obiektów i wartości tekstowe są ujmowane w cudzysłów oraz
odpowiednio eskejpowane. `value.to_string()` zwraca oryginalne znaki
wartości tekstowej, a dla pozostałych wariantów używa zwartej postaci JSON.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

W przypadku schematów typowanych preferuj dedykowane typy rekordowe z
`@derive(Serialize, Deserialize)` — zobacz [`serde.vr`](#serialisation-serialize-deserialize) poniżej.

---

## Serializacja — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Format jest dostarczany przez implementację bliźniaczych protokołów
`Serializer` / `Deserializer` (po jednej dla formatu: JSON, TOML, YAML, …).
Większość typów użytkownika po prostu używa `@derive(Serialize, Deserialize)`
i pozwala sterownikowi formatu w [`core.encoding`](/pl/docs/stdlib/encoding)
lub [`core.configuration`](/pl/docs/stdlib/configuration) obsługiwać serializację.

Konstruktory pomocnicze:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Sterownik formatu pożycza swój aktywny serializator, gdy rozpoczyna rekord. |
| `RecordSerializer.serialize_field(name, &value)` | Zapisuje nazwę pola, a następnie prosi wartość o zserializowanie samej siebie do tego samego formatu. |
| `RecordSerializer.end()` | Konsumuje pisarza i zwraca wynik metody `serialize_none()` formatu. |

Błąd nazwy zatrzymuje zapis pola, zanim format otrzyma jego wartość. Błąd
wartości jest zwracany wywołującemu po zapisaniu nazwy. Format przechowujący
wyłącznie skalarne liczniki może zakończyć tego samego pisarza przez `end()`
po udanym zapisie pola lub po obsłużeniu błędu pola. Jeśli format zachowuje
referencję do wartości pola, wartość ta musi żyć tak długo, jak długo format
z niej korzysta.

`SerdeError` jest wspólnym typem błędu: konstruktory obejmują
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — ślady stosu i łańcuchy błędów {#error-backtraces-and-chains}

`StackFrame` udostępnia nazwę funkcji, nazwę pliku, numer wiersza i kolumnę.
Ramki z `Backtrace` odczytujesz przez `frames()` w kolejności od najbardziej
wewnętrznej do najbardziej zewnętrznej.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Metoda | Wynik |
|---|---|
| `Backtrace.capture()` | Przechwytuje bieżący stos wywołań VBC w interpreterze. Kod natywny zwraca pusty ślad. |
| `Backtrace.from_frames(frames)` | Zachowuje przekazane ramki w podanej kolejności. |
| `bt.frames()` | Pożycza listę ramek. |
| `bt.is_empty()`, `bt.len()` | Informują, czy lista jest pusta oraz ile ramek zawiera. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Renderowanie łańcucha błędów {#chain-rendering}

`format_error_chain(&error)` zwraca pierwszy opis, po którym następuje
jeden wiersz zaczynający się od `caused by: ` dla każdego źródła.
`ErrorChain.new(&error)` implementuje zarówno `Iterator`, jak i `IntoIterator`
oraz zwraca te same opisy w kolejności, dzięki czemu można go użyć bezpośrednio
w pętli `for cause in ErrorChain.new(&error)` lub sterować nim ręcznie przez
`next()`. Gdy iterator zwróci `Maybe.None`,
dalsze wywołania również zwracają `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protokół logowania strukturalnego {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* nieprzezroczyste */ };
```

### Konstruktory poziomów (wolne funkcje) {#level-constructors-free-functions}

Dla miejsc importu `mount`, które preferują styl wolnych funkcji zamiast
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

Sam typ `LogLevel` implementuje `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (domyślnie `Info`); podstawowymi akcesorami są
`severity()` → `0..4` oraz `name()` → `"TRACE".."ERROR"`.

### Konstrukcja `LogRecord` {#logrecord-construction}

*Łańcuchowe metody budujące (każda zwraca nowy rekord):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | kanoniczne 3-argumentowe |
| `LogRecord.simple(level, message)` | skrót, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — budowniczy imperatywny {#logrecordbuilder-imperative-builder}

Dla miejsc, w których rekord jest składany w różnych gałęziach przepływu
sterowania (np. warunkowe dołączanie pól przed finalizacją):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Wartości domyślne: `Info` / pusty komunikat / brak pól / brak lokalizacji źródłowej.

### Logowanie z dostawcą kontekstu {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` i `error` przekazują swój poziom oraz
komunikat do loggera w bieżącym zakresie. Zadeklaruj `using [Logger]` na
funkcjach korzystających z tych operacji i dostarcz backend za pomocą
`provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` odrzuca komunikaty. Aby dostarczyć backend aplikacji,
zaimplementuj `Logger.log` i `Logger.is_enabled` na jego typie.
Zagnieżdżony blok `provide Logger` wybiera wewnętrzny backend dla tego bloku
i przywraca zewnętrzny backend po jego zakończeniu. [Dostawcy kontekstu](./context.md)

---

## `coinductive` — analiza produktywności i bisymulacji {#coinductive-productivity-bisimulation-analysis}

Użyj `corec_call`, aby zarejestrować wywołanie rekurencyjne oraz jego
głębokość strażnika. `check_productivity` zgłasza nazwy wywołań
niestraszonych. Dla obserwowanego zachowania zbuduj ślad z etykietowanych
obserwacji za pomocą `trace`.

`bisimilar_up_to(left, right, depth)` porównuje etykiety oraz ładunki w
kolejności. `Distinct.divergence_at` to indeks liczony od zera pierwszej
różniącej się obserwacji, w tym obserwacji obecnej tylko po jednej stronie.
`Bisimilar.observed_depth` zlicza, ile obserwacji było zgodnych w zadanym
ograniczeniu. Ograniczenie równe zero nie sprawdza żadnego ze śladów.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Protokoły znacznikowe koercji (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Pierścień 0 (`primitive`, reeksportowany przez `core.prelude`). `core.base.coercion` zastępuje zakodowane na stałe listy nazw typów w kontrolerze typów pustymi protokołami znacznikowymi, do których typy przystępują poprzez bloki `implement`.

| Protokół | Reguła koercji unifikatora | Typowi implementujący |
|---|---|---|
| `IntCoercible` | Dwukierunkowa koercja `Self ↔ Int` w kontekstach arytmetycznych, porównań i indeksowania (konwersja w czasie wykonania nadal zależy od `Cast` / `From<Int>`). | Uchwyty FFI, `FileDesc`, `Duration`, flagi bitowe |
| `TensorLike` | Dwukierunkowa koercja `Float ↔ Tensor<Float>` w wyrażeniach matematycznych. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Wyłącznie znacznik deklaratywny** — nie jest czytany przez unifikator; dokumentuje obsługę indeksowania `[i: Int]` dla czytelników. | `List<T>`, wycinki, `Range` |
| `RangeLike` | Akceptuje wartości przedziałowe tam, gdzie oczekiwany jest kształt zakresu wycinka `(Maybe<USize>, Maybe<USize>)`. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Dwukierunkowa koercja `[Byte]` ↔ spakowany rekord FFI ponad granicami OS/ABI. | `Sockaddr`, `SockaddrIn`, rekordy `sockaddr` danej platformy |
| `SizedNumeric` | Koercja krzyżowa między typami numerycznymi o stałym rozmiarze i opakowaniami skalarów; **oddzielna od `Numeric`** (nie wymaga metod arytmetycznych). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Dopuszcza literały tablic stałego rozmiaru `[T; N]` tam, gdzie oczekiwany jest uporządkowany jednoparametrowy kontener `C<T>`. | `List<T>` (**nie** implementuj dla nieuporządkowanych zbiorów ani map) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Metody prymitywów (`primitives.vr`) {#primitive-methods-primitives-vr}

Wbudowane metody dla wbudowanych typów numerycznych, logicznego i znakowych (`core/base/primitives.vr`).
Wybrane najważniejsze elementy — pełną macierz typów o stałym rozmiarze (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) zawiera kod źródłowy.

Dla odbiorników całkowitych ze znakiem i bez znaku `x.min(y)` i `x.max(y)`
wybierają mniejszy lub większy operand przy użyciu porządku całkowitego
odbiornika. Przy `lo <= hi`, `x.clamp(lo, hi)` zwraca `lo` poniżej
przedziału, `hi` powyżej niego oraz `x` wewnątrz niego. Wszystkie trzy
metody zachowują pełną szerokość liczby całkowitej, w tym dla `Int128` i
`UInt128`.

Numeryczne `value.format_width(width, fill)` renderuje domyślny tekst
dziesiętny i dopełnia go z lewej strony. Znak liczy się do szerokości. Na
przykład szerokość cztery ze znakiem wypełnienia `.` renderuje `-7` jako
`..-7`. Szerokość równa lub mniejsza niż długość liczby zachowuje wszystkie
cyfry.

Metody numeryczne `to_ne_bytes` i `from_ne_bytes` używają kolejności bajtów
docelowej platformy kompilacji. Każda wartość zajmuje pełną szerokość
pamięciową. Na przykład `Int` daje ośmioelementową `List<Byte>`, a `UInt128`
daje 16-elementową `List<Byte>`. Listy te są niezależnie posiadane na
własność i mutowalne. `Int32`, `UInt32` oraz typy zmiennoprzecinkowe używają
tablic bajtów stałego rozmiaru. `ISize` i `USize` używają `List<Byte>` o
długości równej szerokości wskaźnika platformy docelowej w bajtach. Lista
przekazana do `from_ne_bytes` musi zawierać dokładnie tyle bajtów, ile wymaga
typ odbiornika.

### `Int` (64-bitowa ze znakiem) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Użyj `n.unsigned_abs()`, gdy wartość bezwzględna musi zmieścić się dla
każdego `Int`. Jej wynik `UInt64` reprezentuje wartość bezwzględną `Int.MIN`
dokładnie jako `9223372036854775808_u64`. Aby sparsować tekst dziesiętny, użyj `text.parse_int()` (w `core.text`) lub `FromStr`.

### `Float` (64-bitowa IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

Aby sparsować tekst dziesiętny do `Float`, użyj `text.parse_float()` (w `core.text`) lub `FromStr`.

`Float32` używa precyzji IEEE 754 binary32. Rzutowanie z `Float`, literał
`_f32` oraz literał przypisany do wiązania `Float32` zaokrąglają się do tej
precyzji. Na przykład `16777217.0 as Float32` po rozszerzeniu z powrotem daje
`16777216.0`. `Float32.to_bits()` zwraca `UInt32`. Kodowaniem `1.0_f32` jest
`0x3f800000`, a `1e-40` jest liczbą subnormalną w binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 lub 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` implementuje `Display`, `Debug` oraz `ToString` (dając `"true"` / `"false"`). Aby sparsować wartość logiczną z tekstu, wywołaj `text.parse_bool()` (w `core.text`).

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Dodatkowa klasyfikacja Unicode (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, pomocniki ASCII oraz `CharPattern`) znajduje się w [`core.text`](/pl/docs/stdlib/text#char).

### `Byte` (alias typu `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Ponieważ `Byte` jest aliasem typu dla `UInt8`, dostępne są również wszystkie stałe (`MIN = 0`, `MAX = 255`, `BITS = 8`) oraz metody numeryczne i bitowe typu `UInt8` (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix` itd.). Konwersję z `Int` wykonuj za pomocą jawnego rzutowania (`n as Byte`) lub sprawdzanego `TryFrom`.

---

## Wersjonowanie, dopasowywanie wzorców i odległość napisów {#ids-and-versioning}

:::info{title="Unikalne identyfikatory znajdują się w core.id"}
Generatory identyfikatorów UUID (RFC 9562 v4/v7), ULID, NanoID oraz Snowflake należą do Pierścienia 2 [`core.id`](/pl/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` udostępnia pola publiczne (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) obok metod dostępowych
`major()`, `minor()`, `patch()` (zwracających `UInt64`) oraz `prerelease_identifiers()`
(zwracającej `&List<Text>`, pustej dla wydania). `SemVer.parse` odczytuje pełny
ciąg wersji. `SemVer` implementuje `Display` (wraz z metadanymi kompilacji), `Debug`
(`SemVer(...)`), `Eq`, `Ord`, `Clone` oraz `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` porządkuje wersje według major, minor, a następnie patch. Dla tych
samych liczb wersja przedpremierowa poprzedza wydanie. Porównuj identyfikatory
przedpremierowe w kolejności, przy czym identyfikatory numeryczne występują
przed alfanumerycznymi. Dla wspólnego prefiksu krótsza lista jest pierwsza.
Metadane kompilacji nie wpływają na pierwszeństwo.

`compare_prerelease` porównuje samą część przedpremierową ze sparsowanym
`&List<Text>` i zwraca `Ordering` bez walidacji identyfikatorów. Numeryczne
identyfikatory przedpremierowe mogą przekraczać `UInt64`.

### Wymagania dotyczące wersji {#version-requirements}

Dla [publikowanych zależności](/pl/docs/reference/verum-toml#version-requirements)
użyj `core.base.semver_constraint.parse_cargo`. `parse_extended` oraz jego
alias `parse` dopuszczają ponadto alternatywy `||` oraz spacje lub tabulatory
między porównaniami. Każda alternatywa pozwala na maksymalnie 32 porównania.
Zakresy z łącznikiem i nawiasy nie są obsługiwane.

Oba parsery zwracają `Result<SemVerConstraint, SemVerConstraintError>`.
Numeryczne składowe wersji muszą mieścić się w `UInt64`. Wiodące zera są
nieprawidłowe w tych składowych oraz w numerycznych identyfikatorach
przedpremierowych. Sufiksy przedpremierowe i kompilacji wymagają pełnej
wersji `major.minor.patch`.

`matches_default` akceptuje wersję przedpremierową tylko wtedy, gdy pasująca
alternatywa jawnie wymienia wersję przedpremierową o tych samych major, minor
i patch. `matches_allow_prerelease` znosi ten warunek, ale nadal sprawdza
porównania. Metadane kompilacji nie mają wpływu na dopasowanie.

### `glob` — dopasowanie wzorców w stylu powłoki {#glob-shell-style-pattern-matching}

Pierścień 2 (`data`). Zamontuj przez `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * nie przechodzi przez /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Funkcja / Typ | Sygnatura / Warianty |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (z rozróżnianiem wielkości liter) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (jednorazowa kompilacja + dopasowanie; zwraca `false` dla nieprawidłowego wzorca) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Forma | Dopasowuje |
| ---- | ------- |
| `*` | ciąg znaków niebędących separatorem |
| `**` | dowolną liczbę segmentów ścieżki |
| `?` | pojedynczy znak niebędący separatorem |
| `[abc]` / `[a-z]` / `[!abc]` | klasę / zakres / negację (akceptowane jest też `^`) |
| `\c` | dosłowne `c` |

`**` podąża za `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — standardową konwencją `.gitignore` i manifestów przestrzeni roboczych. Dopasowywanie działa iteracyjnie po pojedynczym wierszu wartości logicznych w pesymistycznym czasie `O(|pattern| * |path|)` i bez rekurencyjnego nawracania.

### `string_distance` — Levenshtein i Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Pierścień 2 (`data`). Odległość edycyjna na poziomie bajtów oraz funkcje podobieństwa do podpowiedzi literówek, wyszukiwania rozmytego i łączenia rekordów. Zamontuj przez `mount core.base.string_distance;`.

| Funkcja | Sygnatura | Uwagi |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Dokładna odległość edycyjna (wstawienie/usunięcie/zamiana); czas `O(m * n)`, pamięć `O(min(m, n))` z użyciem przesuwnego wiersza. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Przerywa wcześniej z `Maybe.None`, gdy każda komórka w wierszu przekroczy `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Podobieństwo Jaro w przedziale `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro ze wzmocnieniem dla wspólnego prefiksu o długości do 4 bajtów (`0.1 * prefix * (1 - jaro)`), gdy bazowe podobieństwo wynosi co najmniej `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Zwraca `(best_index, distance)` w granicach `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Wygodna nakładka na `levenshtein` dla `Text`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Wygodna nakładka na `jaro` dla `Text`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Wygodna nakładka na `jaro_winkler` dla `Text`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Zwraca klon najbliższego kandydata w granicach `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Najlepsze `n` par `(candidate, distance)` posortowanych rosnąco według odległości (remisy rozstrzygane według kolejności wejściowej). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Główne aliasy wyników i stałe wersji {#root-result-aliases-and-version-constants}

`core.base` eksportuje również pomocnicze aliasy wyników `TextResult<T>`
(`Result<T, Text>`) oraz `StdResult<T>` (`Result<T, Error>`), a także stałe
wersji biblioteki standardowej: `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` i `VERSION_PATCH` /
`PATCH_VERSION`.

---

## Zobacz także {#see-also}

- **[collections](/pl/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/pl/docs/stdlib/text)** — `Text` (napis UTF-8), `Char`, formater, wyrażenia regularne, literały znakowane.
- **[mem](/pl/docs/stdlib/mem)** — alokator CBGR oraz implementacja pod `Heap` / `Shared`.
- **[sync](/pl/docs/stdlib/sync)** — bezpieczne wątkowo odpowiedniki `Cell`, operacje atomowe, `Mutex`, `RwLock`.
- **[Język → wzorce](/pl/docs/language/patterns)** — składnia wzorców używana z `Maybe` / `Result`.
- **[Język → obsługa błędów](/pl/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.

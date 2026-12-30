---
sidebar_position: 1
title: base
description: Das Verum-Präludium — Maybe, Result, Iterator, Operatorprotokolle, panic, env, Zellen.
status: partial
status_detail: "Interpreter-Konformitätssuiten bestehen über alle Submodule von core.base hinweg (wobei base/env und base/coercion in INVENTORY.md als complete und Kerntypen als partial markiert sind); native AOT-Parität sowie verbleibende Randfälle bei Iterator, Data und Display werden weiterhin pro Submodul verfolgt."
locale: "de"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/de/docs/stdlib/base"
---

# `core.base` — Fundamentale Typen und Protokolle {#core-base-foundational-types-and-protocols}

`core.base` stellt das grundlegende Vokabular, Operator- und Fähigkeitsprotokolle, das Iterationsmodell, Zellen für innere Veränderbarkeit, Smart Pointer, Panic-/Assertion-Hilfsfunktionen, Umgebungszugriff, dynamische JSON-Daten, Serialisierungsverträge, Logging, Versionierung, Musterabgleich, Retry-Kombinatoren sowie String-Distanz-Algorithmen bereit.

### Ein Kernprimitiv wählen {#choosing-a-core-primitive}

| Bedarf | Typ / Submodul | Warum |
|---|---|---|
| Optionaler Wert | `Maybe<T>` (`core.prelude`) | Explizites Vorhandensein (`Some(v)`) oder Fehlen (`None`) ohne Nullzeiger |
| Behebbarer Fehler | `Result<T, E>` (`core.prelude`) | Typisierte Fehlerpropagierung mit `?` und `try { ... } recover` |
| Heap-Box mit Alleineigentum oder geteiltes Handle | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Deterministische Heap-Eigentümerschaft oder referenzgezählte gemeinsame Nutzung |
| Innere Veränderbarkeit in einem Thread | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Kontrollierte Mutation oder verzögerte einmalige Initialisierung |
| Dynamischer JSON-Wertbaum | `Data`, `parse_json`, `to_json` (`core.base.data`) | Schemafreies JSON-Parsing, Konstruktion und Pfadtraversierung |
| Retries, Logging, SemVer, Globs, Fuzzy-Suche | `core.base.{retry, log, semver, glob, string_distance}` | Ring-2-Hilfsmittel, die bei Bedarf explizit eingebunden werden |

## Schnellstart {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List und assert sind in core.prelude;
    // Submodule höherer Ringe wie core.base.semver werden explizit eingebunden.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Multi-Ring-Aufbau und `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` erstreckt sich über vier Abhängigkeitsringe in `core/rings.toml`:

| Ring | Schicht | `core.base`-Mitglieder |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (abhängigkeitsfreie Serialisierungsprotokolle) |
| **1** | `platform` | `base.env` (Prozessargumente, Umgebungsvariablen, OS-Abfragen) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Was core.prelude automatisch importiert"}
`core.prelude` (inline definiert in `core/mod.vr`) wird gemäß dem Language Inclusion Law **streng kuratiert** — es ist **kein** Verzeichnis-Glob über `core.base.*`. Es bringt automatisch nur das in den Gültigkeitsbereich, was Grammatik, Typprüfer und `@derive(...)` erfordern: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, die zentralen `iterator`-Protokolle/-Bereiche/-Konstruktoren (nicht alle Adapter-Struct-Namen), `panic`, `memory`, `cell`, `primitives`, `coercion` sowie `Text`, `List`, `Map` und `Set` aus ihren jeweiligen Ring-0-Modulen. Submodule außerhalb von Ring 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) werden explizit an der Verwendungsstelle per `mount` eingebunden.
:::

### Kombinator-Spickzettel für `Result` und `Maybe` {#result-maybe-cheat-sheet}

| Operation | `Maybe<T>` | `Result<T, E>` | Zweck |
|---|---|---|---|
| Inneren Wert transformieren | `m.map(f)` | `r.map(f)` | `f` auf `Some`/`Ok` anwenden, `None`/`Err` unverändert lassen |
| Fehlerwert transformieren | — | `r.map_err(f)` | Fehlertyp `E` in `E2` konvertieren |
| Fehlbaren Schritt verketten | `m.and_then(f)` | `r.and_then(f)` | Flat-Map, das ein weiteres `Maybe`/`Result` zurückgibt |
| Mit Fallback wiederherstellen | `m.or_else(f)` | `r.or_else(f)` | Ersatz-`Maybe`/`Result` bei `None`/`Err` berechnen |
| Mit Standardwert extrahieren | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | `T` ohne Panic erzeugen |
| Zwischen `Maybe` ↔ `Result` vermitteln | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Zwischen fehlendem Wert und typisiertem Fehler konvertieren |
| Frühzeitige Rückgabe-Propagierung | `m?` | `r?` | `None` oder `Err(e)` an die umschließende Funktion weiterreichen |
| Geltungsbereichs-Wiederherstellung | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Strukturierte Fehler über einen Block hinweg behandeln |

### Submodul-Index {#submodule-index}

| Datei | Ring | Inhalt |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Operator-, Vergleichs-, Formatierungs-, numerische, atomare und Fähigkeitsprotokolle (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, verzögerte Adapter, Bereiche sowie Transducer (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, Rohzeiger- und Allokationshelfer |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Inhärente Konstanten und Methoden auf `Int`, `Float`, `Bool`, `Char`, `Byte` sowie dimensionierten Ganzzahl-/Gleitkomma-Primitiven |
| `coercion.vr` | 0 | Unifier-Koerzions-Marker-Protokolle (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Prozessargumente, Umgebungsvariablen (`var`, `set_var`, `VarError`), Exit-Status, Plattformabfragen und Standardorte |
| `data.vr` | 2 | Dynamischer JSON-ähnlicher Wertbaum `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, Kontextprotokoll `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Semantic-Versioning-2.0.0-Parser `SemVer` und Rangfolge-Komparator |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, vorabversionsbewusster Bereichsabgleich |
| `glob.vr` | 2 | Musterabgleich im Shell-Stil (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Korekursive Produktivitäts- und Bisimulationsanalyse (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(Bezeichner)* | 2 | Generatoren für eindeutige Bezeichner (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) befinden sich in [`core.id`](/de/docs/stdlib/id). |

## Modulstatus {#module-status}

Jedes `core.base.*`-Modul trägt einen expliziten Konformitätsstatus, der
zeigt, was verifiziert ist und was partiell bleibt. Der
Status ist die Wahrheitstabelle über die öffentliche API-Oberfläche des Moduls,
wie sie durch `core-tests/base/<module>/` sowohl unter `verum test --interp`
(Stufe-0-VBC-Interpreter) als auch `verum test --aot` (Stufe-1-LLVM-AOT)
ausgeführt wird. Dieselbe Quelldatei MUSS beide bestehen — eine Abweichung
zwischen Interpreter und AOT ist selbst ein Testfehler (siehe [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
für den Erkennungsvertrag).

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, plus die Abdeckungsschwelle, die das Konformitätsinventar für die Bestnote festlegt: algebraische Gesetze durch Property-Tests abgesichert, modulübergreifende Standardbibliotheks-Integration verifiziert und alle Audit-Befunde behoben oder weitergeleitet. Ein **stable**-Modul steigt zu **complete** auf, wenn diese Punkte erfüllt sind — beide Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode ist unter `--interp` und `--aot` konformitätsgetestet. Algebraische Gesetze sind durch erschöpfende oder großskalige Property-Tests abgesichert. Modulübergreifende Standardbibliotheks-Integration ist verifiziert. Sicher für den Produktiveinsatz. |
| **partial** | Eine Teilmenge der öffentlichen API ist konformitätsgetestet und stabil. Der Rest wird in `regression_test.vr` über `@ignore`-markierte Tests abgedeckt, welche die spezifischen Defekte festhalten, die eine vollständige Abdeckung blockieren. Die nicht-ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Offene Defekte“ dokumentiert. |
| **regression-only** | Das Modul wird durch vorgelagerte Defekte in der Standardbibliothek oder auf Sprachebene blockiert (Neuzuordnung von Funktions-IDs, archivgesteuerter Dispatch von Standardmethoden, CBGR-Generationsverfolgung bei zurückgegebenem `&Text`, …). Tests der öffentlichen API bestehen nicht — es existieren lediglich `@ignore`-markierte Regressionstests, um die Fehlerformen festzuhalten. Bis zur Hochstufung im Produktiveinsatz vermeiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul wurde nicht durch die `core-tests/`-Konformitätssuite geleitet. Diese Seite ist eine bestmögliche Momentaufnahme des Quellcodes; sie kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul noch nicht ausgeführt, daher ist kein Eintrag in dieser Zeile eine Messung. Unterschied zu **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit Einführung der Liveness-Prüfung, die ein Ergebnis verlangt, wurde keines aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — Unit-, Property- und Integrationssuiten bestehen unter `--interp`. `Maybe<T>` implementiert `Deref`, und ein alleinstehendes `None` wird anhand des erwarteten Typs aufgelöst, statt anhand des zuerst registrierten Elterntyps. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — Unit-, Property-, Integrations-, Try-Block- und Try-Protokollsuiten bestehen unter `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — der Dispatcher bettet `Int.cmp`, `Float.cmp` (NaN wird als `Equal` verglichen), `Bool.cmp` (false &lt; true) und `Text.cmp` inline ein. Vergleiche über eine Referenz — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — nehmen denselben Pfad wie Vergleiche auf Werten. `f"{x}"` wird über ein benutzerdefiniertes `implement Display for T` geleitet, sofern eines existiert. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` ab. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — Unit-, Property-, Integrations- und protokollagnostische Suiten bestehen unter `--interp` und decken `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` und `Add` bis `Shr` ab. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — Basis-, Property-, Integrations-, protokollagnostische und Regressionssuiten bestehen unter `--interp`; die Unit-Suite behält eine dokumentierte Liste zurückgestellter Fälle. **Transducer funktionieren Ende-zu-Ende:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` und `.compose2` laufen über `.transduce(…)`, und `.take`, `.drop`, `.drop_while` sowie `.dedupe` über `.transduce_stateful(…)`. `Range.reduce_with` funktioniert direkt; **Einschränkung:** `reduce_with` auf modulübergreifenden `Iterator`-Empfängern (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) erfordert einen Zwischenadapter (z. B. `.map`, `.take`, `.rev` oder `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` und `LazyCell` bestehen unter `--interp`. Das Dereferenzieren eines `RefCell`-Guards (`*rc.borrow()`) und eines `LazyCell` (`*cell`) liefert direkt den inneren Wert; Methodenaufrufe auf dem inneren Wert über einen `Ref`- / `RefMut`-Guard erfordern ein explizites `*`. |
| `memory.vr`          | **partial** | Der Interpreter und das native Backend prüfen die Konstruktion von `Heap<T>`, Payload-Ausleihen und -Mutation, rohe Besitzübertragungen und die Zerstörung. [Heap-Lebenszyklus-Tests](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Memory-Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `panic`, `abort`, `exit`, `unreachable`, `todo`, die `assert*`-Familie, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` und `PanicHook` ab. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken Prozessargumente (`args`, `arg`, `args_count`), Umgebungsvariablen (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), Exit-Status-Helfer und Standardverzeichnisse (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`) ab. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken den siebenvariantigen `Data`-ADT (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` und Pfaddurchläufe ab. Die Methodenauflösung auf Rückgabewerten verketteter `.new().set(...).build()`-Aufrufe bleibt partiell; binden Sie den erzeugten `Data`-Wert bei Bedarf an eine typisierte lokale Variable. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `SerdeError`-Fabriken, `SerdeResult<T>` sowie die Protokolle `Serialize` / `Deserialize` / `Serializer` / `Deserializer` ab. Wire-Format-Roundtrips werden unter `core-tests/encoding/` geprüft. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, Gleichheit und Formatierung bestehen; Varianten-Payload-Formatierung und `Display`/`Debug`-Formatter-Dispatch über `f"{...}"` bleiben partiell. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `LogLevel` (`Trace`..`Error`), `level_*()`-Konstruktoren, `LogRecord`, `LogRecordBuilder` und `NullLogger` ab. Der direkte Feldzugriff auf den Rückgabewert einer `LogRecordBuilder.new()...build()`-Kette bleibt partiell; binden Sie den erzeugten Record zuerst an eine typisierte lokale Variable. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `CorecursiveCall`, `ProductivityResult`, `Observation` und `ObservationTrace` ab. Der direkte Zugriff auf ein verschachteltes Feld über `t.steps[i].payload` erfordert, `t.steps[i]` zuerst an eine typisierte lokale Variable zu binden. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, die `wrapping_*`- und `saturating_*`-Familien sowie numerische Konstanten (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) bestehen. Eine Methode auf einem gecasteten Empfänger, `(n as Byte).count_ones()`, behält die Semantik des Cast-Typs. **Einschränkungen:** AOT-Parität bei Endian-Konvertierungen unterliegt weiterhin den [Einschränkungen bei der Byte-Konvertierung](/de/docs/stdlib/intrinsics#byte-conversion-limitations); Breitenpropagierung durch `saturating_add` auf Ganzzahlen fester Breite sowie das Falten von `let`-gebundenen Casts bleiben partiell. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken `compile`, `compile_with` sowie `GlobPattern.matches_path` für `*`, `**`, `?`, Zeichenklassen (`[abc]`, `[a-z]`, `[!abc]`), Maskierungen und Groß-/Kleinschreibungsmodi ab. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — Unit-, Property- und Integrationssuiten bestehen unter `--interp` und decken die Marker-Protokolle `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` und `BytewiseFfi` sowie das Koerzionsgitter für Zahlen und Wrapper ab. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — Unit-, Property-, Integrations-, Präludium- und Regressionssuiten bestehen unter `--interp` und decken Präludium-Re-Exporte (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), Typaliase (`Byte`, `Bytes`, `TextResult`), Versionskonstanten und `Eq`/`Ord`/`Clone`-Zugänglichkeit ab. Bekannte Einschränkungen: inklusives `(1..=10).sum()` und die Rücksetzsemantik von `take(&mut x)` bleiben partiell. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken vollständige und begrenzte Levenshtein-Distanz, Jaro- und Jaro-Winkler-Ähnlichkeit sowie `closest_text` / `closest_n` ab. Der direkte Zugriff auf Tupelkomponenten über `List<(Text, Int)>[i].0` erfordert zuerst eine Destrukturierung über eine typisierte lokale Variable. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Versionsrangfolge](#semver-semantic-versioning-2-0-0) und Lesezugriff auf Versionsbestandteile. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Versionsanforderungen](#version-requirements) für die Veröffentlichung und erweiterte Ausdrücke. Ein `SemVerConstraint.Comparator` merkt sich ausgelassene Bestandteile. |
| `retry.vr`           | **partial** | [Retry-Konformitätstests](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Die Retry-Hilfsfunktionen geben den ersten Erfolg oder den Fehler des Versuchs zurück, der die Operation beendet hat. Fehlertypen können ohne eine `Clone`-Implementierung verwendet werden. |

Die Statustabelle spiegelt die Laufzeit-Konformitätsabdeckung wider, während die Quellmetadaten jedes Moduls (`lifecycle: Lifecycle.Definition`) seinen Deklarationslebenszyklus in der Standardbibliothek festhalten. Konsultieren Sie die obige Tabelle für die aktuelle Backend-Abdeckung.

## Retry mit Backoff (`core.base.retry`) {#retry-behavior}

Ring 2 (`data`). Explizit mit `mount core.base.retry.{...};` einbinden.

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
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0-basierter Versuch
}
```

| Variante | Verzögerungsformel (Millisekunden) |
|---|---|
| `None` / `Immediate` | `0` (keine Wartezeit zwischen Versuchen) |
| `Linear { delay_ms }` | Konstant `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Exponentielles Backoff `2.0^attempt` mit Jitter-Faktor `0.5`, begrenzt auf `max_ms` |

### `RetryOptions<E>` und Kombinatoren {#retryoptions-and-combinators}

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

Das Argument `max_attempts` schließt den ersten Aufruf ein und muss mindestens eins
betragen (beim Eintritt per Assertion geprüft).
`retry_with_strategy` ruft `should_retry` mit einer Referenz auf den aktuellen
Fehler auf, wenn ein weiterer Versuch verfügbar ist. Ein falsches Ergebnis gibt diesen
Fehler sofort ohne Wartezeit zurück. Ein wahres Ergebnis schläft `delay_for_attempt(attempt)`
Millisekunden (beginnend bei Versuchsindex `0`) und ruft die Operation erneut auf.
Beim letzten fehlgeschlagenen Versuch gibt die Hilfsfunktion den Fehler dieses Versuchs
direkt zurück; `E` muss `Clone` nicht implementieren.

Die native Kompilierung einer Retry-Operation kann fehlschlagen, wenn der Compiler
während der Spezialisierung die Aufrufkonvention des Callbacks verliert.

## Beobachtungsspuren {#observation-traces}

`ObservationTrace.prefix(n)` gibt eine besessene Spur zurück, die bis zu den
ersten `n` Beobachtungen enthält. Jede ausgewählte Beobachtung hat ihr eigenes
Label und ihren eigenen Payload-Text. Die Quellspur kann erneut gelesen werden
oder den Gültigkeitsbereich verlassen, während das Präfix weiterhin verwendet wird.
Ein Präfix der Länge null enthält keine Beobachtungen.

## Oberfläche des Method-Dispatch {#method-dispatch-surface}

Der Method-Dispatch-Ablauf des Interpreters kombiniert mehrere Mechanismen — jeder
steuert eine Klasse von Verhaltensweisen bei, auf die sich Benutzercode verlässt. Zu
wissen, welcher Mechanismus für eine gegebene Aufrufstelle greift, hilft bei der
Eingrenzung von „method not found“-Diagnosen zur Laufzeit.

| Ebene | Was sie dispatcht | Beispiel |
|---|---|---|
| **Deklarierter numerischer Rumpf** | Eine exakt aufgelöste numerische Methode mit Quellrumpf behält den Vertrag ihrer Deklaration vor dem primitiven Breiten-Dispatch. | `USize` und `UInt64` können für denselben Methodennamen unterschiedliche Rückgabetypen deklarieren. |
| **Stufe-0-Inline** | Eingebaute primitive Methoden (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...), die vom Interpreter behandelt werden, wenn kein ausgewählter numerischer Quellrumpf Vorrang hat. | `42.cmp(&43) == Less` |
| **Empfängertyp-qualifizierte Suche** | `<TypeName>.<method>` gegen die Funktionstabelle; verwendet die `TypeId` des Empfänger-Heap-Headers, um den Typnamen wiederherzustellen. | `MyError.message(&err)` |
| **Eingebaute TypeId → kanonischer-Name-Fallback** | Wenn der Empfänger eine hartcodierte eingebaute `TypeId` trägt (`Range`/`List`/`Map`/`Set`/`Maybe`/`Result`/...), aber kein `TypeDescriptor` in `self.types` existiert, bildet der Dispatcher die `TypeId` auf den kanonischen Namen ab (`Range` für `TypeId(517)` usw.) und wiederholt die Suche. | `range.collect()`, wobei `range` die Range-`TypeId` hat |
| **Empfängertyp-Überschreibung (qualifizierte Abweichung)** | Wenn der Codegen `T.method` emittiert, der Laufzeitempfänger aber tatsächlich ein anderer Typ ist (Alias-/Inferenz-Drift), versucht es der Dispatcher erneut mit `<actual>.<bare>`. | `r.is_err()`, generiert als `Text.is_err` auf einem `Result`-Empfänger |
| **Protokoll-Standardmethoden-Fallback** | Durchläuft `TypeDescriptor.protocols` des Empfängers; probiert für jede Implementierung den Standardrumpf des Protokolls (`<ProtocolName>.<method>`). | `err.message()` auf einem benutzerdefinierten `MyError`, der `implement ErrorProtocol` ohne Überschreiben von `message` nutzt |
| **Deref-Protokoll-Auto-Deref** | Wenn der Method-Dispatch auf einem Heap-Empfänger fehlschlägt, durchläuft er die `Deref`-Kette (begrenzte Tiefe 4), ruft `deref()` zum Entpacken innerer Werte auf und wiederholt dann den Dispatch über den qualifizierten Namen. | `refmut.push(item)` auf `RefMut<List<T>>` |
| **Zieltypbewusstes `.into()`-Umschreiben** | Zur Codegen-Zeit wird `let x: T = expr.into()` in `T.from(expr)` umgeschrieben, wenn `T.from` in der Funktionstabelle existiert. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Eindeutige reine Suffix-Übereinstimmung** | Letztes Mittel, wenn der reine Methodenname in der Funktionstabelle eindeutig ist (eine einzige Funktion endet auf `.<name>`); bei Mehrdeutigkeit übersprungen. | unqualifiziertes `it.next()`, das auf ein eindeutiges `*.next` auflöst |

Die Speicherbreite eines numerischen Typs wählt nicht seine Methodendeklaration aus.
Beispielsweise deklariert `USize.to_be_bytes` den Typ `List<Byte>`, während
`UInt64.to_be_bytes` `[Byte; 8]` deklariert. Eine Vorwärtsdeklaration ohne
Quellrumpf behält den bestehenden Builtin-Fallback bei. Diese Deklarationsregeln
bewahren den Rückgabevertrag jedes ausgewählten Aufrufs. Quell- und decodierte
Bytecode-LLVM/JIT-Kontrollen decken sowohl wachsende Listen als auch gepackte
feste Arrays ab; reguläre AOT-Unterstützung unterliegt weiterhin den
[Einschränkungen bei der Byte-Konvertierung](/de/docs/stdlib/intrinsics#byte-conversion-limitations).

Die Tabelle fasst die Dispatch-Mechanismen zusammen; ihre Reihenfolge hängt auch vom
Empfänger und dem vom Compiler ausgewählten Aufruf ab. Protokoll-Standardwerte und
`Deref`-Weiterleitung behandeln unaufgelöste Aufrufe. Eine „method not found“-Diagnose
kann darauf hinweisen, dass ein erforderliches Modul nicht geladen wurde, eine
Protokollimplementierung fehlt oder der Name des Aufrufs nicht mit der archivierten
Deklaration übereinstimmt.

---

## `Maybe<T>` — optionaler Wert {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Das Verum-Äquivalent zu `Option`. Wird überall dort verwendet, wo ein Wert fehlen kann.

### Konstruktion {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // oder "42".try_to_int()
```

### Inspektion {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // erfordert T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Entpacken {#unwrapping}

```verum
m.unwrap()                 // gerät in Panic, wenn None
m.expect("must exist")     // gerät mit Nachricht in Panic
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // erfordert T: Default
```

Wenn ein `Maybe<&T>` eine Referenz enthält, gibt `expect` diese Referenz zurück.
Ihre Lebensdauer stammt vom gespeicherten Wert; `expect` markiert seinen
Nachrichtenparameter mit `@noescape msg: &Text`, sodass eine lokale `Text`-Fehlermeldung
den Gültigkeitsbereich verlassen kann, bevor der Aufrufer die zurückgegebene Referenz nutzt.

### Transformation {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | monadisches Bind (`flat_map` steht als Alias bereit) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Jede fehlende Ebene liefert `None`. |

### Kombination {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exklusiv: Some/None oder None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Result-Interoperabilität {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutation {#mutating}

```verum
m.take()                       // -> Maybe<T>, setzt *self = None
m.replace(value)               // -> Maybe<T>, setzt *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Eine gespeicherte Referenz behält ihren ursprünglichen Referenten über `take()` hinweg. Wenn Sie eine affine Ressource zurück in den Slot legen, führt das Verwerfen des `Maybe` den Destruktor dieser Ressource einmal aus.

### Iteration {#iteration}

```verum
for x in m.iter() { ... }       // 0 oder 1 Element
for x in m.iter_mut() { ... }
```

### Hilfsfunktionen auf Modulebene {#module-level-helpers}

`collect_maybe` konsumiert einen `ConsumingIterator<Item = Maybe<T>>`. Es gibt
beim ersten fehlenden Element `None` zurück. Ein leerer Cursor liefert `Some` mit einer
leeren Liste. `flatten_maybe_iter` konsumiert dieselbe Art von Cursor vollständig,
überspringt fehlende Elemente und bewahrt die Reihenfolge vorhandener Werte. Übergeben
Sie `items.into_iter()`, um eine Liste an eine der beiden Hilfsfunktionen zu übergeben.

`flatten_maybe(&items)` leiht eine `List<Maybe<T>>` aus und klont jedes vorhandene
Element in die Ausgabeliste. Dies erfordert `T: Clone`.

### Der `?`-Operator {#operator}

Außerhalb eines lokalen `try` propagiert `?` `None` aus der nächstgelegenen
Funktion oder Closure, die `Maybe` zurückgibt:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // gibt frühzeitig None zurück
    Maybe.Some(text.slice(0, space))
}
```

### Fallstrick — versehentliches Verschlucken {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` verwirft die Information, dass der Wert gefehlt hat.
Wenn das Fehlen auf einen Programmfehler hindeuten könnte, bevorzugen Sie `expect`
(mit einer präzisen Nachricht), damit die Panic diagnostischen Wert trägt.

---

## `Result<T, E>` — fehlbarer Wert {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Der kanonische Fehlertyp. Konventionsgemäß ist `E` ein dedizierter Fehler-Summentyp
(`type ParseError is …`) oder, für schnellen Code, `Text`.

### Konstruktion {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Inspektion {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Konvertierung {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Entpacken {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; gerät bei Err in Panic |
| `r.unwrap_err()` | T: Debug; gerät bei Ok in Panic |
| `r.expect("must succeed")` | `@noescape msg: &Text`; bindet zurückgegebene Ausleihen nicht an `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; bindet zurückgegebene Ausleihen nicht an `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformation {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // Flatmap auf Ok (Alias: r.flat_map(...))
r.or_else(|e| recover(e))              // Flatmap auf Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Beide Ebenen eines verschachtelten `Result` müssen denselben Fehlertyp verwenden, um `flatten()` aufzurufen. Ein Fehler aus einer der beiden Ebenen wird unverändert durchgereicht.

### Ausleihen & Inspektion {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // Durchreichen mit Seiteneffekt auf Ok
r.inspect_err(|e| log(e))  // Durchreichen mit Seiteneffekt auf Err
```

### Iteration {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 Elemente bei Err, 1 bei Ok
for v in r.iter_mut() { ... }
```

### `Error` (leichtgewichtiger Sammeltyp) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implementiert `Debug + Display + Describable + Eq + Clone`. Nützlich vor der
Einführung einer typisierten Fehlerhierarchie. Ersetzen Sie ihn durch einen
dedizierten Fehler-Summentyp (`type MyError is | NotFound | Timeout(Duration)`),
sobald sich die Fehlerfälle stabilisiert haben.

### Der `?`-Operator {#operator-1}

In einer Funktion oder Closure, die `Result<_, E>` zurückgibt, entpackt `?` ein `Ok`
oder gibt außerhalb eines lokalen `try` frühzeitig einen Fehler zurück. Ein Operand
mit Fehlertyp `F` erfordert `E: From<F>`, wenn eine Konvertierung nötig ist; der
zurückgegebene Fehler ist `E.from(error)`. Hinweise zu Record-Feldern und anderen
Ausdruckstypen ändern den Rückgabetyp des umschließenden Callables nicht.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Fallstrick — `unwrap` in Bibliotheken {#pitfall-unwrap-in-libraries}

`unwrap` ist in Tests und Prototypen in Ordnung. In Bibliothekscode sollten Sie
`?` bevorzugen und den Aufrufer entscheiden lassen. `expect("invariant: …")` ist
akzeptabel, wenn Sie begründen können, warum eine Panic die einzig sinnvolle Antwort ist.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Das Ergebnis von `cmp`. Primitive für totale Ordnung.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // lexikographische Kette
o.then_with(|| compute())   // verzögerte Kette
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // Parsen aus -1/0/1
```

Idiom für lexikographischen Vergleich:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` und `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Das Protokoll hinter `?`. Sie schreiben es selten direkt, aber es treibt
benutzerdefinierte Early-Return-Typen an:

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

`Try.branch` trennt eine erfolgreiche Ausgabe von einem Fehler-Residual.
Für eine vorzeitige Rückgabe muss der Rückgabetyp der nächstgelegenen
umschließenden Funktion oder Closure die passende `FromResidual`-Konvertierung
bereitstellen. Die Implementierung von `Try` allein für einen Operanden stellt
diese Konvertierung nicht bereit.

Die Standardbibliothek deklariert diese Fehlerkonvertierungen in
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
und [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operand | Callable-Rückgabetyp | Propagierter Fehler | Erforderlicher Bound |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; der Fehler wird verworfen | — |

Ein `try` im selben Callable bietet eine lokale Wiederherstellungsgrenze. Verschachtelte
Closures behalten ihren eigenen Rückgabetyp und ihre eigenen Handler; sie erben nicht
den Wiederherstellungsbereich des umschließenden Callables. Siehe
[verschachtelte Callables und Wiederherstellung](/de/docs/language/error-handling#nested-callables-and-recovery).

`Never` (Alias `!`) ist der Bottom-Typ; er kann in jeden beliebigen Typ
konvertiert werden. Wird von `panic`, `exit`, Endlosschleifen usw. zurückgegeben.

---

## Operatorprotokolle {#operator-protocols}

Wenn Sie diese implementieren, funktioniert Ihr Typ mit der entsprechenden
Syntax. Aus `protocols.vr`:

| Protokoll | Syntax | Methoden |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (Marker) | erweitert `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (sortierbar) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | Hashing | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | implizite Kopie | erweitert `Clone`; nur Marker |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | Verlassen des Gültigkeitsbereichs | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | Arithmetik | analog |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bitweise | analog |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | In-Place-Verbundzuweisung |
| `Length` | `len(x)`, `is_empty(x)` | Container-Längenprotokoll + UFCS-Hilfsfunktionen |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | Auto-Deref | `deref(&self) -> &Self.Target` |
| `DerefMut` | veränderbares Auto-Deref | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | fehlbare Varianten | mit assoziiertem Typ `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | Ausleihe von Hash-Schlüsseln | `borrow(&self) -> &B` |

Eine Zuweisung wie `target = source.clone()` prüft, ob der vorherige Wert verworfen werden darf. Um den Besitz dieses Werts zu behalten, rufen Sie `core.base.memory.replace(&mut target, replacement)` auf und verwenden Sie das Ergebnis; direkte `@intrinsic("replace", slot, replacement)`-Aufrufe setzen dieselben Prüfungen für geprüfte Slot-Schreibherkunft, exklusiven veränderlichen Slot, Typisierung des Ersatzwerts, Aufrufausleihen, affinen Verbrauch und Herkunft der alten Nutzlast durch. Bei einem vorhandenen `Text`-Puffer verwendet `target.clone_from(&source)` dessen Allokation wieder, wenn die Kapazität ausreicht.

Das Klonen einer `TypeId` bewahrt den vollständigen 64-Bit-Bezeichner.
Es erfüllt außerdem den `Clone`-Bound für Elemente von `List<TypeId>`.
Tupel der Stelligkeit 2, 3 und 4 — `(A, B)`, `(A, B, C)` und `(A, B, C, D)` —
implementieren `PartialEq`, `Eq` und `Clone`, sofern alle Komponententypen dies tun.

### Numerische Protokolle {#numeric-protocols}

| Protokoll | Eltern | Bedeutung |
|---|---|---|
| `Zero` | — | Additives neutrales Element: `zero()` und `is_zero()` |
| `One` | — | Multiplikatives neutrales Element: `one()` und `is_one()` |
| `Numeric` | `Copy + Sized` | Primitive Ganzzahl- und Gleitkommaarithmetik |
| `SignedNumeric` | `Numeric` | Vorzeichenbehaftete Arithmetik |
| `Integer` | `Numeric` | Ganzzahlarithmetik, einschließlich 128-Bit-Ganzzahlen |
| `SignedInteger` | `Integer` | Vorzeichenbehaftete Ganzzahlarithmetik |
| `Atomic` | `Copy + Sized` | Für atomare Operationen zugelassene Repräsentationen |

`Integer` impliziert nicht `Atomic`. Generische atomare Arithmetik- und bitweise
Operationen erfordern beide Bounds, `T: Atomic + Integer`. Die Zielunterstützung
bleibt separat: verwenden Sie `target_has_atomic<T>()` für das ausgewählte Ausführungsziel.

### Fähigkeitsprotokolle {#capability-protocols}

| Protokoll | Bedeutung |
|---|---|
| `Sized` | Explizite Fähigkeit für festes Speicherlayout |
| `Send` | Sicher über Threads hinweg zu verschieben |
| `Sync` | Sicher als `&Self` über Threads hinweg zu teilen |
| `Unpin` | Nicht strukturell gepinnt |
| `Any` | Laufzeit-Typidentität über `type_id(&self) -> TypeId` |

`Send` und `Sync` werden automatisch abgeleitet; mit `!Send` / `!Sync` in
generischen Bounds können Sie sie ausschließen (`fn f<T: Send + !Sync>(x: T)`).

`Sized`-Implementierungen werden zusammen mit den primitiven Typen deklariert. Ein Record
erwirbt dieses Protokoll nicht bloß deshalb, weil seine Felder bekannte Größen haben.

### Fehlerprotokolle {#error-protocols}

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

### Implementierungen der Standardbibliothek {#implementations-the-stdlib-provides}

| Protokoll | Für |
|---|---|
| `Numeric` | jede primitive Ganzzahl + jedes `Float*` |
| `Integer` | jede primitive Ganzzahl |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | 8-, 16-, 32- und 64-Bit-Primitive-Ganzzahlen, ihre Aliase sowie `Bool`; schließt 128-Bit-Ganzzahlen aus |
| `Hasher` | `DefaultHasher` (FxHash-basiert, `wrapping_mul`-Kern) |

Ein benutzerdefinierter `Hasher` implementiert `write_byte`, um seinen Zustand zu
aktualisieren, und `finish`, um den Hash auszulesen. Die Standardimplementierung von
`write` verarbeitet ein Byte-Slice der Reihe nach. Die Standardimplementierung von
`write_int` speist alle acht Bytes in Little-Endian-Reihenfolge ein. Eine
Bulk-Implementierung kann `write` spezialisieren und dabei das Ergebnis aufeinanderfolgender
`write_byte`-Aufrufe bewahren.

### Das Tripel aus Display + Debug + Eq — Fehlertyp-Vertrag {#the-display-debug-eq-triple-error-type-contract}

Jeder öffentliche Typ der Standardbibliothek, dessen Name auf `Error` endet (sowie
jeder Zustandsmaschinen-, Status- oder Ergebnistyp, dessen Werte Modulgrenzen
überschreiten), implementiert **alle drei** Protokolle: `Display`, `Debug` und `Eq`.
Der Vertrag wird über ~280 Fehlertypen der Standardbibliothek hinweg durchgesetzt,
darunter async, base, collections, compress, database/{common,sqlite,mysql,postgres},
encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal}, text und time.

Warum alle drei:

  * **`Display`** — benutzerorientierte Nachricht, die über `print(...)`,
    `panic(...)`, Fehler-Renderer, Logzeilen und Fehlerkörper von Netzwerkprotokollen
    geleitet wird. Nachricht in Kleinschreibung / Satzschreibung; keine internen
    Symbolnamen. z. B. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — strukturierte Log-Payload, die über `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, Snapshot-Serialisierer und gdb-freundliche Dumps geleitet wird.
    Repräsentation in Symbolform, die zum literalen Quellkonstruktor zurückführt.
    z. B. `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — Disziplin bei Mustervergleichen: `assert_eq(err, ExpectedKind)`
    in Tests, `if err == NetworkError.Timeout { … }` in Retry-Logik,
    `Set<MyError>` in Deduplizierungs-Workflows.

Rezept nach Form des Fehlertyps (die vier kanonischen Muster):

```verum
// Muster 1 — Reine Unit-Varianten. Die Tag-Int-Hilfsfunktion vermeidet
// Pfadtyp-Verwechslungen, die beim paarweisen match auf Einvariantentypen auftreten.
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

// Muster 2 — Gemischte Unit- und Payload-Varianten. Direktes Match-Paar
// mit Feldumbenennung in Payload-Armen; variantenübergreifender Fall-Through.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Muster 3 — Einvarianten-Unit-Typ. Triviales Eq; vermeidet bewusst die Form
// `(SoleVariant, SoleVariant) => true`, die der Type-Checker als Pfadtyp-Suche
// für den bloßen Variantennamen interpretiert.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Muster 4 — Fehler in Record-Form mit mehreren Feldern. Jedes Feld vergleichen;
// strukturelle Gleichheit.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Wann `Eq` **nicht** hinzugefügt werden sollte:

  * Der Fehler umschließt ein Protokollobjekt (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Das Protokoll `Error` erweitert bewusst
    nicht `Eq` — der Vergleich zweier Protokollobjekte über `.message()`-Text
    wäre ein als strukturelle Gleichheit getarntes Orakel-Leck.
    Verzichten Sie auf `Eq` mit einem Inline-Begründungskommentar.

  * Der Fehler trägt eine Payload vom Typ `Span` (oder einen anderen Typ,
    dessen `Eq`-Implementierung instabil / positionsabhängig ist) und ein
    struktureller `Span`-Vergleich würde über erneutes Parsen hinweg falsch
    negative Ergebnisse liefern. Vergleichen Sie nur die aussagekräftigen
    Felder und dokumentieren Sie die Auslassung.

---

## `Iterator` und Adapter {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... über 60 Standardmethoden
}
```

### Konsumierende Methoden (terminal) {#consuming-methods-terminal}

Das standardmäßige `collect<C>()` konsumiert den Cursor und ruft die ausgewählte `C.from_iter`-Implementierung auf. Eine Deque bewahrt die Reihenfolge, in der der Cursor seine Elemente liefert. Beispielsweise ergibt das Sammeln von 12, 40 und 21 in `Deque<Int>` diese Werte in genau dieser Reihenfolge. Eine Sammlung von Referenzen kann ihren Cursor überleben, solange die ursprünglichen Referenten lebendig bleiben. Eine Factory, die ein Element behält, kann keine Referenz auf ein Feld des konsumierten Cursors zurückgeben. Eine Factory, die den Cursor ignoriert, kann ihre eigene leere Sammlung zurückgeben.

`last()` konsumiert seinen Cursor. Ein leerer Cursor gibt `Maybe.None` zurück. Bei einer Liste wie `[8, 13]` gibt `list.iter().last()` eine Referenz auf das letzte Element, 13, zurück. Die Liste muss lebendig bleiben, solange diese Referenz verwendet wird. Ein benutzerdefinierter Cursor kann ebenso eine Referenz zurückgeben, die er von seinem Aufrufer erhalten hat. Eine Referenz in Speicher, der dem konsumierten Cursor gehört, kann den Aufruf nicht überleben. Eine generische Funktion kann diese Operation über eine Modulgrenze hinweg weiterleiten. Der Aufrufer muss den Speicher, der das letzte Element geliefert hat, am Leben erhalten.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Das standardmäßige `fold(initial, step)` gibt für einen leeren Cursor `initial` zurück. Für jedes Element ruft es `step` mit dem aktuellen Akkumulator und dem Element auf und überträgt dann den zurückgegebenen Wert in den nächsten Aufruf. Ein Fold kann daher eine Referenz aus dem Anfangsakkumulator, einem Element oder den erfassten Werten des Callbacks zurückgeben. Der Speicher, der diese Referenz bereitstellt, muss am Leben bleiben, solange das Ergebnis verwendet wird.

Für einen Cursor vom Typ `OneItem`, der eine vom Aufrufer bereitgestellte Referenz liefert, wählt dieser Fold das letzte Element aus.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Das standardmäßige `reduce(step)` ruft `next()` einmal auf. Ist der Cursor leer, ist das Ergebnis `Maybe.None`. Andernfalls übergibt es das erste Element und `step` an das `fold` des Cursors und gibt `Maybe.Some` des Ergebnisses zurück. Ein Cursor, der sein eigenes `fold` implementiert, steuert, wie die verbleibenden Elemente kombiniert werden.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Das standardmäßige `try_fold(initial, step)` gibt für einen leeren Cursor `Result.Ok(initial)` zurück. Ein erfolgreicher Schritt liefert den nächsten Akkumulator. Beim ersten `Result.Err` gibt die Methode diesen Fehler sofort zurück, ohne ein weiteres Element anzufordern. Ein Fehler kann eine Referenz aus einem Element tragen, wenn sein Referent das zurückgegebene Ergebnis überlebt.

Das standardmäßige `partition(predicate)` erzeugt zwei Akkumulatoren mit `Default.default()`. Der erste Akkumulator erhält die Elemente, die das Prädikat erfüllen. Der zweite erhält die übrigen Elemente. Jedes akzeptierte Element wird mit `extend_one` hinzugefügt.

Das standardmäßige `unzip()` startet zwei Akkumulatoren mit `Default.default()`. Für jedes Paar ruft es `extend_one` auf dem linken Akkumulator mit dem ersten Wert und auf dem rechten Akkumulator mit dem zweiten Wert auf. Beide Akkumulatoren erhalten ihre Elemente in Cursor-Reihenfolge.

Die freie Funktion `unzip(cursor)` gibt zwei Listen zurück. Sie fragt den Cursor direkt ab und verschiebt jede Komponente in Eingabereihenfolge in ihre Liste. Ein Aufruf von `cursor.unzip()` verwendet die für diesen Cursor ausgewählte Implementierung. Bei einem besitzenden List-Cursor über Paare wie `(Int, &Int)` enthält die erste Liste die Ganzzahlen und die zweite die ursprünglichen Referenzen. Deren Referenten müssen lebendig bleiben, solange diese Referenzen verwendet werden.

Das standardmäßige `try_collect()` ruft `extend_one` für jedes `Result.Ok`-Element auf und gibt den Akkumulator in `Result.Ok` zurück, sobald der Cursor erschöpft ist. Das Sammeln stoppt beim ersten Fehler. Dessen Wert wird in `Result.Err` zurückgegeben.

Das standardmäßige `sum()` beginnt mit `Self.Item.zero()` und addiert jedes Element der Reihe nach. Das standardmäßige `product()` beginnt mit `Self.Item.one()` und multipliziert jedes Element der Reihe nach. Ein leerer Cursor gibt das jeweilige neutrale Element zurück. Beide Methoden rufen `next()` direkt auf, auch bei Cursorn, die `fold` überschreiben.

Die Standardmethoden `sum_by(map)` und `product_by(map)` rufen `map` einmal mit einer geteilten Referenz auf jedes Element in Cursor-Reihenfolge auf. Sie beginnen mit dem additiven bzw. multiplikativen neutralen Element des Ergebnistyps. Für einen Cursor, der 4, 3, 2, 1 liefert, ergibt der untenstehende Mapper eine Summe von 14 und ein Produkt von 120. Ein leerer Ganzzahl-Cursor ergibt 0 bzw. 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Ein Mapper kann eine bereits im Element gespeicherte Referenz weiterleiten, wenn ihr Referent das Ergebnis überlebt. Eine Referenz auf ein eigenes Feld eines temporären Elements kann dem Aufruf nicht entkommen. Ein benutzerdefinierter Akkumulator-Record, der eine geteilte Referenz trägt, kann im Interpreter während `sum_by` einen typisierten Destruktionsfehler auslösen.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> beliebiges C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (bricht bei false kurzschlüssig ab)
.any(|x| pred(x))        // -> Bool (bricht bei true kurzschlüssig ab)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Das an `try_find` übergebene Prädikat leiht jedes Element einmal in Eingabereihenfolge aus. Ein wahres Ergebnis gibt `Result.Ok(Maybe.Some(item))` zurück. Wenn der Cursor erschöpft ist, lautet das Ergebnis `Result.Ok(Maybe.None)`. Der erste Fehler stoppt die Suche. Ein Fehler kann eine bereits im Element gespeicherte Referenz tragen, solange ihr Ziel lebendig bleibt. Der Compiler weist einen Fehler zurück, der ein Inline-Feld des temporären Elements ausleiht, selbst wenn der Aufrufer den Fehler sofort liest.

Die Extrema-Methoden mit Einzel-Ergebnis geben das erste Element mit dem gewinnenden Wert oder Schlüssel zurück. Ein leerer Cursor gibt `Maybe.None` zurück. Ein Singleton gibt sein Element zurück, ohne den Komparator oder die Schlüsselfunktion aufzurufen. Bei jedem weiteren Element übergeben `min_by` und `max_by` den Kandidaten zuerst und den aktuellen Gewinner als zweites. Die schlüsselbasierten Methoden berechnen für den Vergleich den Schlüssel jedes dieser beiden Elemente.

Betrachten Sie beispielsweise fünf Records mit den Schlüsseln 2, 1, 4, 1, 4 in dieser Reihenfolge. Mit diesen Schlüsseln als gewöhnlicher Ordnung gibt `min()` den zweiten Record und `max()` den dritten zurück. Ein Komparator, der Schlüssel vom größten zum kleinsten ordnet, kehrt diese Ergebnisse um. Der Komparator läuft über diese fünf Records viermal.

Ein Cursor darf einen Record liefern, der eine Referenz auf externe Daten enthält. Eine Extrema-Methode kann diesen Record zurückgeben, wenn der Referent das Ergebnis überlebt. Der Type-Checker weist die Rückgabe eines Elements zurück, das ein Feld des konsumierten Cursors selbst ausleiht.

`List<Int>.iter()` liefert `&Int`, sodass eine Schlüsselfunktion für diesen Cursor `&&Int` erhält. Dereferenzieren Sie zweimal, um die Ganzzahlen zu vergleichen. Bei der untenstehenden Liste ist `low` gleich 1 und `high` gleich 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Ein Komparator für denselben Cursor nimmt zwei `&&Int`-Argumente entgegen. Beispielsweise vergleicht `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` die zugrunde liegenden Ganzzahlen und gibt eine Referenz in `l` zurück. Die Liste muss diese Referenz überleben.

Auf einem doppelseitigen Iterator ruft `items.rev().fold(initial, combine)` die Methode `items.rfold(initial, combine)` auf. In der anderen Richtung ruft `items.rev().rfold(initial, combine)` die Methode `items.fold(initial, combine)` auf. Der umgekehrte Iterator übergibt den Anfangswert und den Callback an die ausgewählte Methode. Für einen Iterator über die Ziffern 1, 2, 3 mit den Standard-Folds ergibt das Falten des umgekehrten Iterators mit Anfangswert 0 und dem Callback `|acc, digit| acc * 10 + digit` den Wert 321.

Die Standardmethoden `is_sorted()`, `is_sorted_by(compare)` und `is_sorted_by_key(key)` stoppen beim ersten falsch geordneten Paar. Ein leerer Iterator ist sortiert. Der Komparator erhält das frühere Element zuerst. Die Schlüsselfunktion läuft auf beiden Elementen jedes benachbarten Paares, sodass sie bei der Eingabe `1, 3, 2` die Folge `1, 3, 3, 2` sieht. Das standardmäßige `is_partitioned(predicate)` stoppt beim ersten passenden Element, das auf ein nicht passendes Element folgt.

Das standardmäßige `min_max_by_key(f)` vergleicht zwischengespeicherte Schlüssel über deren Methode `Ord.cmp`. Gleiche Schlüssel behalten das erste Element in Eingabereihenfolge. Bei einem nicht-leeren Cursor ruft es `f` zweimal auf dem ersten Element und einmal auf jedem späteren Element auf. Ein leerer Cursor ruft `f` nicht auf. Jede Referenz in einem zwischengespeicherten Schlüssel muss gültig bleiben, während der Cursor voranschreitet. Bei einem Record mit den Feldern `score: &Int` und `serial: Int` behält ein Schlüssel mit `reading.score` die ursprüngliche Referenz. Die Suche weist einen Schlüssel mit `&reading.serial` zurück, da sie diesen Schlüssel möglicherweise behält, nachdem das Element verworfen wurde.

Das standardmäßige `min_max()` findet beide Extrema in einem Durchlauf. Für die Ganzzahlen 7, 2, 6, 9, 1, 4 gibt es `Maybe.Some((1, 9))` zurück. Ein Cursor, der nur 7 enthält, gibt `Maybe.Some((7, 7))` zurück, und ein leerer Cursor gibt `Maybe.None` zurück.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Adaptermethoden (verzögert — geben neue Iteratoren zurück) {#adapter-methods-lazy-return-new-iterators}

Das Konstruieren eines Zyklus ruft `clone()` des Cursors auf und speichert den ursprünglichen Cursor zusammen mit der Kopie. Ein Cursor kann eine Referenz auf externe Daten kopieren. Wenn sein `clone` die Adresse eines Inline-Feldes des ursprünglichen Cursors nimmt, weist der Compiler die Konstruktion zurück. Der generische Neustartschritt schlägt bei der strikten Typprüfung fehl, wenn er den aktiven Cursor ersetzt.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — äußere Elemente implementieren IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — liefert (Int, Item)
.peekable()                   // PeekableIter — ergänzt .peek()
.dedup()                      // DedupIter — entfernt aufeinanderfolgende Gleiche
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — Durchreichen mit Seiteneffekt
.fuse()                       // FuseIter — None bleibt None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — nicht-überlappende Gruppen bis Größe n
.windows(n)                   // WindowsIter — gleitendes Fenster
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — liefert (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — stoppt bei None
.by_ref()                     // ByRef — iterieren ohne zu konsumieren
```

`take_while` verwirft das erste Element, das sein Prädikat nicht erfüllt, und endet dort. Es endet auch, wenn seine Quelle `Maybe.None` zurückgibt. `skip_while` liefert das erste Element, das sein Prädikat nicht erfüllt, sowie jedes darauf folgende Element. Ein vorübergehendes Ende während des Überspringens lässt das Prädikat aktiv.

`successors(first, f)` liefert die Elemente beginnend bei `first`. In jedem Schritt ruft es `f` einmal mit einer geteilten Referenz auf das aktuelle Element auf, speichert den Nachfolger und liefert das aktuelle Element per Wert. Ein leerer Startwert erzeugt keine Elemente. Spätere Abfragen eines erschöpften Cursors rufen den Callback nicht auf. Das Verwerfen eines teilweise konsumierten Cursors verwirft sein ausstehendes Element. Ein Nachfolger kann eine bereits in seinem Vorgänger gespeicherte Referenz tragen, solange das Ziel lebendig ist.

`dedup()` liefert das erste Element jeder Serie aufeinanderfolgender gleicher Elemente. Es speichert einen Klon zum Vergleich und verwirft jedes übersprungene Element. Sobald ein Element geliefert wurde, ist die untere Größenschranke null, da jedes verbleibende Element dem gespeicherten gleichen könnte.

`pairwise()` fragt seine Quelle bei der Konstruktion einmal ab. Jedes Paar enthält das gespeicherte vorherige Element und das nächste Element aus der Quelle. Der Cursor speichert einen Klon dieses nächsten Elements für das folgende Paar. Leere und einelementige Quellen erzeugen keine Paare.

`map_while(f)` endet beim ersten leeren Ergebnis der Quelle oder des Callbacks. Spätere Abfragen bleiben leer und rufen weder Quelle noch Callback jemals wieder auf.

Wenn `chain` beim Vorwärtsgehen das Ende seines ersten Cursors erreicht, verwirft es diesen Cursor und fährt mit dem zweiten fort. Vom Ende her fragt es zuerst den zweiten Cursor ab. `fuse` verwirft seinen inneren Cursor bei der ersten leeren Abfrage von einem der beiden Enden. Spätere Abfragen bleiben leer.

`peekable().peek()` leiht das nächste Element aus und `peek_mut()` lässt den Aufrufer es ändern. Wiederholte Peeks verwenden dasselbe Element erneut. Der nächste Aufruf von `next()` entnimmt das zwischengespeicherte Element mit seinem aktuellen Wert. Auch eine leere Abfrage wird zwischengespeichert. Nachdem `next()` dieses leere Ergebnis geliefert hat, nimmt eine spätere Abfrage den zugrunde liegenden Cursor wieder auf. Das Verwerfen des Adapters verwirft jedes noch in seinem Cache befindliche Element.

`chunks(n)` verschiebt aufeinanderfolgende Elemente in Listen von bis zu `n` Elementen. Es liefert die letzte Teilgruppe einmal. Nachdem die Quelle zum ersten Mal `Maybe.None` zurückgegeben hat, bleibt der Cursor erschöpft. Die Größe muss positiv sein.

Verwenden Sie `windows(n)`, um überlappende Gruppen von `n` Elementen aus einem Cursor zu lesen, dessen Elementtyp `Clone` implementiert. Jedes volle Fenster klont seine Elemente in eine neue Liste. Nach dem ersten Fenster schiebt jedes neue Quellelement das Fenster um eine Position weiter. Eine Quelle, die kürzer als das Fenster ist, liefert `Maybe.None`.

`zip_longest(other)` fragt die beiden Cursor unabhängig voneinander ab. Sobald eine Seite endet, ist ihr Platz in jedem späteren Paar `Maybe.None`. Der gezippte Cursor endet, wenn beide Seiten fertig sind.

`step_by(n)` liefert das erste Element und verwirft die Elemente, die es zwischen den Ausgaben überspringt. `inspect(f)` verleiht jedes gelieferte Element einmal an den Callback, in der Reihenfolge, in der der Aufrufer es liest. Der Aufrufer erhält dasselbe Element nach der Rückkehr des Callbacks.

`cloned()` ruft `Clone.clone` des Elements einmal für jede von einem der beiden Enden gelieferte Referenz auf. Eine leere Abfrage überspringt das Klonen. `cycle()` speichert einen Klon seines Startcursors. Wenn der aktuelle Cursor endet, verwirft es diesen Cursor und fragt einen frischen Klon einmal ab. Ist diese Abfrage leer, gibt der Aufruf `Maybe.None` zurück.

`enumerate().next_back()` liest die exakte Länge des inneren Cursors, bevor es sein Ende abfragt, einschließlich bei einem leeren Cursor. Rückwärtslesevorgänge behalten dieselben nullbasierten Indizes wie Vorwärtslesevorgänge.

`scan(state, f)` ruft `f` auf, wenn der innere Cursor ein Element liefert. Der Callback kann den gespeicherten Zustand ändern und `Maybe.None` zurückgeben. Eine spätere Abfrage fährt mit dem aktualisierten Zustand fort.

`filter(predicate)` prüft Elemente, bis es eines zum Ausgeben findet. Das Prädikat erhält eine geteilte Referenz auf jedes besuchte Element. Auf einem doppelseitigen Cursor prüft `next_back()` die Elemente in umgekehrter Reihenfolge.

Wenn der innere Cursor doppelseitig ist und eine exakte Größe hat, liefert `take(n).next_back()` das letzte verbleibende Element in den ersten `n` Elementen. Es verwirft alle Elemente jenseits dieses Präfixes, bevor es zurückkehrt. Wenn `skip(n)` beim Überspringen auf `Maybe.None` trifft, zählt diese Abfrage auf `n` an. Ein späterer Aufruf fährt mit dem verbleibenden Überspringzähler fort.

`flat_map(f)` liest jeden von `f` zurückgegebenen Cursor der Reihe nach. Der Callback läuft einmal pro erreichtem äußeren Element. Er liest das nächste äußere Element, nachdem der aktuelle innere Cursor zum ersten Mal `Maybe.None` zurückgegeben hat. Wenn der äußere Cursor gefused ist, ist der resultierende Cursor ebenfalls gefused.

`flatten()` ruft `into_iter()` auf jedem äußeren Element auf und liefert die inneren Elemente der Reihe nach. Das erste `Maybe.None` eines inneren Cursors beendet diesen Cursor. Ein gefuster äußerer Cursor macht den abgeflachten Cursor selbst dann gefused, wenn seine inneren Cursor nach `Maybe.None` fortfahren können.

Der von `intersperse(separator)` zurückgegebene Cursor klont seinen gespeicherten Separator einmal zwischen jedem Paar aufeinanderfolgender Elemente. `intersperse_with(make_separator)` ruft die bereitgestellte Factory an denselben Positionen auf. Leere und einelementige Eingaben verwenden keinen Separator. Beide Adapter lesen das nächste Element, bevor sie einen Separator liefern, und behalten dieses Element für den folgenden Aufruf.

`interleave` liest abwechselnd vom ersten Cursor und dann vom zweiten, solange beide Elemente liefern. Sobald ein Cursor erschöpft ist, liefert der andere die verbleibenden Elemente. Zwei gefuste Cursor mit demselben Elementtyp erzeugen einen gefusten Cursor. Beispielsweise ergibt das Verzahnen von `1, 2, 3` mit `7` die Folge `1, 7, 2, 3`.

### Idiomatische Ketten {#idiomatic-chains}

```verum
// Summe der Quadrate ungerader Zahlen in 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// erste Primzahl > 1000
let p = count_from(1001).find(|n| is_prime(n));

// sortierte Liste deduplizieren und mit Kommas verbinden
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// eine Map<Int, List<Text>> gruppiert nach Länge erzeugen
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Transducer (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Transducer setzen Sequenztransformationen unabhängig von der zugrunde liegenden Quelle oder dem Akkumulator zusammen und laufen in einem einzigen Durchgang mit rank-2-polymorphen Schrittfunktionen (`fn<R>(...)`). Alle vier Typen — sowie die Konstruktoren `Continue` und `Reduced` — werden aus `core.base` re-exportiert.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Methoden: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* rank-2-polymorphe Schritttransformation */ };
public type StatefulTransducer<A, B, S> is { /* Anfangszustand + zustandsbehaftete Rank-2-Transformation */ };
```

#### Zustandslose und zustandsbehaftete Transducer-Fabriken (`Transducer`-Modul) {#stateless-and-stateful-transducer-factories-transducer-module}

| Fabrik | Ergebnistyp | Verhalten |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Kapselt eine benutzerdefinierte Rank-2-Schritttransformation. |
| `Transducer.identity()` | `Transducer<A, A>` | Leitet alle Elemente unverändert durch. |
| `Transducer.map(f)` | `Transducer<A, B>` | Wendet `f: fn(A) -> B` auf jedes Element an. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Behält Elemente, für die `pred(&item)` `true` ist. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Wandelt mit `f: fn(A) -> Maybe<B>` um und verwirft `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Leitet Elemente durch, solange `pred(&item)` gilt, und signalisiert dann `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Ruft `f(&item)` auf, ohne den Strom zu verändern. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Verkettet `first: Transducer<A, B>` mit `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Faltet eine `List<Transducer<A, A>>` von links nach rechts. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Liefert höchstens `n` Elemente und bricht dann vorzeitig ab. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Überspringt die ersten `n` Elemente. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Überspringt führende Elemente, die `pred` erfüllen. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Entfernt aufeinanderfolgende Duplikate (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Paart jedes Element mit seinem nullbasierten Index. |

Benutzerdefinierte zustandsbehaftete Transducer lassen sich mit `StatefulTransducer.new(initial, transform)` erstellen und mit `into_parts()` entpacken. Treiben Sie Transducer über `Iterator` an:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (bricht bei `ReduceResult.Reduced` kurzschlüssig ab; beachten Sie, dass modulübergreifende `Iterator`-Empfänger derzeit einen Zwischenadapter benötigen, bevor `reduce_with` aufgerufen wird)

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

### Fallstrick — Wiederverwendung eines verbrauchten Iterators {#pitfall-re-using-a-consumed-iterator}

Iteratoren sind nur einmal verwendbar, sofern sie nicht `Clone` implementieren. Verwenden Sie `.by_ref()`,
wenn Sie nur einen Teil eines Iterators konsumieren und später weiteriterieren möchten.

### Iteratorkonstruktoren und Reverse-Adapter {#iterator-constructors-and-reverse-adapter}

`core.base` re-exportiert eigenständige Iteratorkonstruktoren und -typen aus
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` sowie
den doppelseitigen Reverse-Adapter `Rev`.

---

## Zellen (innere Veränderbarkeit) {#cells-interior-mutability}

### `Cell<T>` — kopiebasiert, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // erfordert T: Clone
c.replace(100);      // gibt alten Wert zurück
c.take();            // gibt Wert zurück, hinterlässt Default (T: Default)
c.update(|v| v + 1); // Funktion In-Place anwenden
```

### `RefCell<T>` — zur Laufzeit auf Ausleihen geprüft, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // gerät in Panic, wenn Ausleihe aktiv
    w.push(1);
}
{
    let r = rc.borrow();           // gerät in Panic, wenn mut-Ausleihe aktiv
    print(f"{r.len()}");
}

// Nicht-panickende Varianten:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — einmalig beschreibbar {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — verzögerte Berechnung {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // berechnet beim ersten Aufruf, cacht
```

### Protokollimplementierungen {#protocol-implementations}

| Typ | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (innere Veränderbarkeit) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (innere Veränderbarkeit) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | ja | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` und `RefCell` **lassen `Hash` bewusst aus** — innere
Veränderbarkeit würde zulassen, dass sich der enthaltene Wert (und damit
der Hash) zwischen Einfügungen und Suchvorgängen in einer `Map<Cell<T>, V>`
ändert und die Map-Invariante bricht. `OnceCell<T>` ist einmalig
beschreibbar: sobald `set()` erfolgreich war, sehen sowohl `Eq` als auch
`Hash` für immer denselben Wert, sodass die Hash–Eq-Invariante gilt und
`Map<OnceCell<T>, V>` sound ist.

`Display` für `Cell` / `OnceCell` delegiert transparent an das `Display`
des inneren Werts; der Wrapper ist für die benutzerorientierte Darstellung
unsichtbar. `Display` für `RefCell` tut dasselbe, wenn keine veränderbare
Ausleihe aktiv ist, und fällt andernfalls auf den Sentinel `<borrowed>`
zurück (da das Herausgeben einer geteilten Ausleihe für `fmt` gleichzeitig
mit einer veränderbaren Ausleihe die dynamische Ausleihprüfung verletzen
würde; das Ausgeben des Sentinels ist dem Auslösen einer Panic innerhalb
der Formatiermaschinerie vorzuziehen).

Für threadsichere Entsprechungen siehe [`core.sync`](/de/docs/stdlib/sync) (`AtomicInt`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Typ | Semantik |
|---|---|
| `Heap<T>` | eindeutige Heap-Allokation; CBGR-verfolgt |
| `Shared<T>` | atomar referenzgezählt; `Send + Sync`, wenn `T: Send + Sync` |
| `Weak<T>` | nicht-besitzende Referenz auf ein `Shared<T>` (bricht Zyklen auf) |
| `Cow<T>` | Clone-on-Write — ausgeliehenes `&T`, bis Sie `.to_mut()` aufrufen |
| `Pin<T>` | umschließt einen Wert und gewährt geteilten Zugriff darauf |
| `ManuallyDrop<T>` | umschließt `T`, um automatisches Drop zu verhindern |
| `MaybeUninit<T>` | umschließt möglicherweise uninitialisierten Speicher; sichere Initialisierung |

### `Heap<T>` {#heap}

Ein `Heap<T>` besitzt eine Allokation. Die Übergabe des Besitzers per Wert
überträgt den Besitz. Um die Payload auszuleihen, vergleichen `as_ref()` und
`as_mut()` die gespeicherte Generation und Epoche des Besitzers mit dem
Allokations-Header. Eine Abweichung löst eine Panic aus.

**Konstruktion**

```verum
Heap.new(value: T) -> Heap<T>                          // gerät bei OOM in Panic
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // Bitmuster 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // nicht-panickend
```

`Heap.new_default()` und die `Default`-Implementierung für `Heap<T>`
allozieren den von `T.default()` zurückgegebenen Wert. Ein Record kann seine
eigenen anfänglichen Feldwerte über seine `Default`-Implementierung bereitstellen.

**Deref (CBGR-geprüft)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // implizites Deref über das Deref-Protokoll — dieselbe CBGR-Prüfung
```

**Entnehmen oder Übertragen der Payload**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` bewegt den Wert heraus und gibt die Allokation frei.
`into_raw()` hält die Allokation am Leben und überträgt die Verantwortung
dafür an den Aufrufer. Um den Besitz zurückzuerlangen, rufen Sie `Heap.from_raw(p)`
einmal innerhalb eines `unsafe`-Blocks mit dem von `into_raw()` zurückgegebenen
Zeiger auf. `leak()` konsumiert den Besitzer und gibt eine veränderbare Referenz
zurück. Die Allokation bleibt lebendig, nachdem der Besitzer den Gültigkeitsbereich
verlässt.

**CBGR-Introspektion**

Verwenden Sie die folgenden Methoden, um einen Besitzer und seinen Allokations-Header zu inspizieren.

```verum
h.generation()         -> UInt32     // bei Konstruktion zwischengespeicherter Wert
h.epoch()              -> UInt16     // bei Konstruktion zwischengespeicherter Wert
h.is_valid()           -> Bool       // sowohl gen als auch epoch stimmen mit Header überein
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // Header atomar neu lesen (Acquire)
h.current_epoch()      -> UInt16     // Epoche aus Header neu lesen
h.header_epoch()       -> UInt32     // Alias von current_epoch (UInt32-Form)
h.capabilities()       -> UInt16     // Header-Capability-Bits
h.header_size()        -> Int        // CBGR-Header-Bytegröße (32)
```

`generation()` und `epoch()` lesen die am Besitzer gespeicherten Werte.
`header_generation()` und `current_epoch()` lesen die entsprechenden Werte
mit Acquire-Ordnung aus dem Allokations-Header.

**Protokollimplementierungen**

| Protokoll | Bound | Verhalten |
|---|---|---|
| `Deref` / `DerefMut` | immer | `*h` ruft `as_ref` / `as_mut` auf (CBGR-geprüft) |
| `Drop` | immer | Geht auf dem Schnellpfad direkt zu Nutzlast-Drop und `cbgr_dealloc`, wenn keine Hazard-Domäne aktiv ist; delegiert andernfalls an `core.mem.hazard.retire_cbgr_with_drop`, widerruft die Generation sofort und schiebt Nutzlast-Drop und Freigabe auf, solange ein `HazardGuard` / `ThinRefGuard<T>` den Block schützt. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — unabhängige Allokation |
| `Debug` | `T: Debug` | kapselt als `Heap(<inner>)` |
| `Display` | `T: Display` | transparent — delegiert an `T.fmt`, Wrapper unsichtbar |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` und `Weak<T>` {#shared-and-weak}

```verum
// `new` ist hier die einzige assoziierte Funktion; der Rest sind METHODEN.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Eine Wertkopie eines Weak-Handles und ein explizites `clone()` fügen jeweils
einen schwachen Beobachter hinzu. Das Speichern des Handles in einem Record gibt
diesem Record seinen eigenen Beobachter. Nachdem der letzte starke Besitzer
verworfen wurde, können bestehende Beobachter weiterhin kopiert werden und
ihre `upgrade()`-Aufrufe geben `Maybe.None` zurück.

`Weak<T>` trägt identitätsbasiertes **`Eq`** und **`Hash`** — zwei `Weak<T>`
sind genau dann gleich, wenn sie aus derselben `Shared<T>`-Allokation erzeugt
wurden (übereinstimmende `pointer + generation + epoch`). Dies ist die einzig
sounde Gleichheit für Weak-Handles: das Vergleichen innerer Werte würde
Upgrade-dann-Deref erfordern, aber das Upgrade kann mitten im Vergleich
fehlschlagen, wenn ein anderer Thread das letzte `Shared` verwirft, was die
Transitivität bricht. Identitätsgleichheit ermöglicht `Map<Weak<T>, V>`
(zyklenbrechende Caches, schwach-schlüsselige Beobachter-Registries).
`Debug` auf `Weak<T>` rendert `Weak { gen: N, epoch: M, alive }` oder
`… dropped }` für Post-Mortem-Dumps, ohne rohe Zeiger preiszugeben.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // klont, falls Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) besitzt seine Payload in einer `Heap<T>`-Allokation an einer über Verschiebungen des Wrappers hinweg stabilen Adresse. Geteilter Zugriff über `get_ref()` / `as_ref()` belässt die Payload für jedes `T` an Ort und Stelle.

`pin.set(value)` erfordert `T: Unpin`. Es speichert den Ersatz und gibt den vorherigen Wert zurück. Der Aufrufer übernimmt die Eigentümerschaft dieses Werts und muss ihn konsumieren, wenn `T` linear ist. Der Aufruf von `pin.into_inner()` extrahiert die Payload (erfordert ebenfalls `T: Unpin`).

### Hilfsfunktionen für Rohzeiger und Speicher {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsicher (unsafe)
drop_in_place(p)   forget(value)               // erzeugt Speicherlecks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // Werte direkt vor Ort tauschen
copy(dst, src, count)                          // überlappungssichere Kopie
copy_nonoverlapping(dst, src, count)           // nicht-überlappende Kopie
memcmp(a, b, count)                            // roher Byte-Vergleich
slice_from_raw_parts(ptr, len)                 // unsicheres &[T]
slice_from_raw_parts_mut(ptr, len)             // unsicheres &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // fehlbare Allokation
try_realloc(ptr, old_layout, new_size)
```

### Protokollimplementierungen — Display ist transparent, Debug ist gekapselt {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Smart-Pointer-Typen in `core.base.memory` folgen einer bewussten
Asymmetrie zwischen **Display** und **Debug**:

| Typ | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — unsichtbarer Wrapper | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — unsichtbarer Wrapper | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — unsichtbar | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Begründung**:

  * `Display` dient der **benutzerorientierten Darstellung** — `print(x)`,
    `f"…{x}…"`, Fehlerkörper von Netzwerkprotokollen, Logzeilen. Box-artige
    Zeiger sind auf dieser Ebene konzeptionell unsichtbar:
    `print(Heap.new(42))` soll `42` ausgeben, nicht `Heap(42)`.

  * `Debug` dient der **strukturierten Log-Payload** — `core.base.log.{trace,debug,info,warn,error}`,
    `f"…{x:?}…"`, gdb-artige Dumps, Snapshot-Serialisierer. Hier IST der
    Wrapper Information: `Heap("hello")` gegenüber rohem `"hello"` zu sehen,
    unterscheidet bei der Vorfallsanalyse „besessen-auf-dem-Heap“ von einem
    Stack-Wert.

Diese Aufteilung stimmt mit dem breiteren
[Vertrag des Tripels Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
oben überein — jeder öffentliche Zeigertyp der Standardbibliothek bietet
`Display + Debug + Eq + Hash + Clone + Default + Ord` (gesteuert durch die
Bounds des inneren Typs).

Für vollständige Speicherprimitive siehe [`mem`](/de/docs/stdlib/mem).

---

## `panic` und Zusicherungen {#panic-and-assertions}

### Panicking {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // sofortig; kein Unwinding
exit(code) -> !
```

### Zusicherungen {#assertions}

Kernzusicherungen — immer aktiv, geraten bei Fehlschlag in Panic:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Erweiterte Zusicherungen (hinzugefügt für Tests in Referenzqualität — siehe
**[Tooling → Testen](/de/docs/tooling/testing)**):

```verum
// Float-Vergleich mit Toleranz — verwenden Sie dies ANSTELLE von assert_eq
// bei jedem Wert vom Typ Float; direkte IEEE-754-Gleichheit ist nach Arithmetik
// fast nie das, was Sie wollen.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Prüfung auf inklusiven Bereich: schlägt fehl, wenn v < lo oder v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Aufsteigend-sortiert-Prüfung über &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Mitgliedschaftsprüfung. Lineare Suche in O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Erwartet, dass die Closure in Panic gerät. Gelingt genau dann, wenn dies
// geschieht; die Zusicherung schlägt fehl, wenn die Closure normal zurückkehrt.
// Implementiert über catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Nur-Debug-Varianten — werden in Release-Builds entfernt:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Markierungen {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Panics abfangen {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Verwenden Sie `catch_unwind_async`, wenn der Callback Arbeit erwartet (`await`). Eine normale Rückgabe liefert
`Result.Ok(value)`. Eine Panic, die durch diesen Callback abwickelt, liefert dieselbe
Nachricht und Quellposition wie die synchrone Operation.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Compile-Time-Hilfsfunktionen {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Bei aktiviertem Unwinding gibt `catch_unwind` `Result.Err(PanicInfo)` zurück, wenn
der Callback in Panic gerät. Bei einer von `panic_at` ausgelösten Panic gibt `info.location()`
die aufgezeichnete Datei, Zeile und Spalte in `Maybe.Some` zurück. Bei
`panic(message)` gibt es `Maybe.None` zurück. `resume_unwind` bewahrt die ursprüngliche Nachricht und Position.

Die unsichere Funktion [`core.sys.init.set_panic_handler`](./sys.md#initialization)
installiert einen Callback, der einmal läuft, wenn eine Panic beginnt. Er erhält
Nachricht, Datei, Zeile und Spalte über `&SysInitPanicInfo`. Der Compiler muss
beweisen können, dass sowohl der Aufruf als auch das Aufräumen aller erfassten
Werte ohne Unterbrechung (`suspend`) abgeschlossen werden. Der Standard-Handler
schreibt die Panic-Details auf die Standardfehlerausgabe.

### `dbg` — ausgeben und durchreichen {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — Prozessumgebung {#env-process-environment}

### CLI-Argumente {#cli-arguments}

`args()` gibt den Programmnamen gefolgt von seinen Argumenten als `List<Text>` zurück.
Im Interpreter ist Index null der Eingabepfad. In einer nativen ausführbaren Datei ist
es der vom Betriebssystem bereitgestellte Programmname. Leere Argumente und
literale `--`-Werte, die an das Programm übergeben werden, belegen jeweils eine Position.

`args_count()` gibt die Anzahl der Einträge zurück. `arg(i)` liest einen Eintrag als
`Maybe<Text>` und gibt `Maybe.None` für einen Index außerhalb der Liste zurück.
`args_os()` gibt einen `Args`-Iterator über dieselben Einträge als Text zurück. An der Betriebssystemgrenze
wird fehlerhaftes UTF-8 mit dem Standard-Ersetzungszeichen decodiert.

### Umgebungsvariablen {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // Iterator über (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` ist `NotPresent | NotUnicode(List<Byte>)`.

`vars()` erstellt eine Momentaufnahme der Prozessumgebung. Jedes Paar enthält
den Namen und seinen Wert, einschließlich eines leeren Werts oder beliebiger `=`-Zeichen
innerhalb des Werts. Änderungen nach dem Aufruf sind für einen neuen Iterator sichtbar.

### Standardorte {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME oder USERPROFILE
user() -> Maybe<Text>           // USER oder USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL oder COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP oder /tmp
```

### Plattforminformationen {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" oder "windows"
```

### Beenden {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Pfad-Hilfsfunktionen {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // teilt einen String im PATH-Format
```

---

## `Data` — dynamisch typisierter Wert {#data-dynamic-typed-value}

Wenn Sie das Schema wirklich nicht kennen (z. B. beim Lesen beliebiger
JSON-Konfiguration), ist `Data` der JSON-ähnliche dynamische Wert:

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

### Konstruktion & Parsing {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Typprädikate und Zugriffsfunktionen {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Objekt- und Array-Zugriff {#object-and-array-access}

Ein Objekt verwendet einen `Text`-Schlüssel und ein Array einen `Int`-Index. Klammern
wählen den gespeicherten `Data`-Wert aus, sodass Ausdrücke wie `root["items"][0]`
verschachtelten Werten folgen können. Ein fehlender Schlüssel, ein Index außerhalb des
Bereichs oder eine falsche Containerart löst eine Panic aus.

Unter macOS kann nativer Code beim Konstruieren eines `Data`-Objekts, das ein Array
und ein zweites Feld enthält, noch vor der ersten Suche abbrechen. Der Interpreter kann
dasselbe Objekt konstruieren und indizieren.

| Operation | Ergebnis |
|---|---|
| `value.get(key)`, `value.at(index)` | Eine geteilte Referenz in `Maybe.Some`, wenn der Slot existiert. |
| `value.get_mut(key)`, `value.at_mut(index)` | Eine veränderbare Referenz in `Maybe.Some`. Schreiben darüber aktualisiert den Container. |
| `value.keys()`, `value.values()` | Eine optionale Liste von Schlüsseln oder Werten aus einem Objekt. |

Optionale Suchen geben `Maybe.None` bei einem fehlenden Schlüssel, einem negativen oder
außerhalb des Bereichs liegenden Index oder einer anderen Containerart zurück. Ein Slot,
der `Data.Null` enthält, liefert dennoch `Maybe.Some`.

### Zusammenführen und Textausgabe {#merging-and-text-output}

`value.merge(&other)` und `value.deep_merge(&other)` kombinieren Werte.
`value.to_json()` rendert JSON und `value.to_json_pretty()` fügt Einrückungen hinzu.
Objektschlüssel und Textwerte werden in Anführungszeichen gesetzt und maskiert.
`value.to_string()` gibt die ursprünglichen Zeichen eines Textwerts zurück und
verwendet für andere Varianten die kompakte JSON-Form.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Für typisierte Schemas bevorzugen Sie dedizierte Record-Typen mit `@derive(Serialize,
Deserialize)` — siehe [`serde.vr`](#serialisation-serialize-deserialize) unten.

---

## Serialisierung — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Das Format wird durch eine Implementierung der dualen Protokolle `Serializer` /
`Deserializer` bereitgestellt (eines pro Format: JSON, TOML, YAML, …). Die meisten
Benutzertypen nutzen einfach `@derive(Serialize, Deserialize)` und überlassen die
Formatsteuerung einem Formattreiber in [`core.encoding`](/de/docs/stdlib/encoding) oder
[`core.configuration`](/de/docs/stdlib/configuration).

Hilfs-Builder:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Ein Format-Treiber leiht seinen aktiven Serializer aus, wenn er einen Record beginnt. |
| `RecordSerializer.serialize_field(name, &value)` | Schreibt den Feldnamen und fordert dann den Wert auf, sich in dasselbe Format zu serialisieren. |
| `RecordSerializer.end()` | Konsumiert den Writer und gibt die Ausgabe von `serialize_none()` des Formats zurück. |

Ein Namensfehler stoppt das Schreiben des Feldes, bevor das Format seinen Wert erhält.
Ein Wertfehler wird an den Aufrufer zurückgegeben, nachdem der Name geschrieben wurde.
Ein Format, das nur skalare Zähler speichert, kann denselben Writer nach einem
erfolgreichen Feldschreibvorgang oder nach Behandlung eines Feldfehlers mit `end()`
abschließen. Wenn das Format eine Referenz auf einen Feldwert behält, muss dieser
Wert so lange leben, wie das Format ihn verwendet.

`SerdeError` ist der gemeinsame Fehler: Konstruktoren umfassen
`unexpected_type(expected, found)`, `missing_field(name)` und
`unknown_field(name)`.

---

## `error` — Backtraces und Fehlerketten {#error-backtraces-and-chains}

Ein `StackFrame` stellt seinen Funktionsnamen, Dateinamen, die Zeile und die Spalte bereit. Lesen Sie die
Frames eines `Backtrace` über `frames()` in der Reihenfolge vom innersten zum äußersten.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Methode | Ergebnis |
|---|---|
| `Backtrace.capture()` | Erfasst den aktuellen VBC-Aufrufstack im Interpreter. Nativer Code gibt eine leere Spur zurück. |
| `Backtrace.from_frames(frames)` | Behält die übergebenen Frames in ihrer Reihenfolge bei. |
| `bt.frames()` | Leiht die Liste der Frames aus. |
| `bt.is_empty()`, `bt.len()` | Melden, ob die Liste leer ist und wie viele Frames sie enthält. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Darstellung von Fehlerketten {#chain-rendering}

`format_error_chain(&error)` gibt die erste Beschreibung gefolgt von einer
Zeile beginnend mit `caused by: ` für jede Ursache zurück. `ErrorChain.new(&error)`
implementiert sowohl `Iterator` als auch `IntoIterator` und liefert dieselben
Beschreibungen der Reihe nach, sodass Sie es direkt in einer
`for cause in ErrorChain.new(&error)`-Schleife durchlaufen oder manuell mit
`next()` weiterschalten können. Sobald der Iterator `Maybe.None` zurückgibt,
geben weitere Aufrufe weiterhin `Maybe.None` zurück.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — Protokoll für strukturiertes Logging {#log-structured-logging-protocol}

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

type LogRecordBuilder is { /* opak */ };
```

### Level-Konstruktoren (freie Funktionen) {#level-constructors-free-functions}

Für `mount`-Importstellen, die freie Funktionen gegenüber
`LogLevel.Trace` bevorzugen:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` selbst implementiert `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (Standard ist `Info`); `severity()` →
`0..4` und `name()` → `"TRACE".."ERROR"` sind die zentralen Zugriffsfunktionen.

### Konstruktion von `LogRecord` {#logrecord-construction}

*Verkettbare Builder-Methoden (jede gibt einen neuen Record zurück):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | kanonisch mit 3 Argumenten |
| `LogRecord.simple(level, message)` | Kurzform, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — imperativer Builder {#logrecordbuilder-imperative-builder}

Für Stellen, an denen ein Record über Kontrollflusspfade hinweg zusammengesetzt wird
(z. B. bedingtes Anhängen von Feldern vor dem Abschließen):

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

Standardwerte: `Info` / leere Nachricht / keine Felder / keine Quellposition.

### Logging mit einem Provider {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` und `error` leiten ihr Level und ihre Nachricht
an den Logger im aktuellen Gültigkeitsbereich weiter. Deklarieren Sie `using [Logger]`
an Funktionen, die diese Operationen verwenden, und stellen Sie mit `provide` ein Backend bereit.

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

`NullLogger` verwirft Nachrichten. Um ein Anwendungs-Backend bereitzustellen, implementieren
Sie `Logger.log` und `Logger.is_enabled` auf dessen Typ. Ein verschachteltes `provide Logger`
wählt für diesen Block das innere Backend aus und stellt das äußere Backend wieder her, wenn
der Block endet. [Kontext-Provider](./context.md)

---

## `coinductive` — Produktivitäts- & Bisimulationsanalyse {#coinductive-productivity-bisimulation-analysis}

Verwenden Sie `corec_call`, um einen rekursiven Aufruf und seine Guard-Tiefe aufzuzeichnen. `check_productivity` meldet die Namen ungeschützter Aufrufe. Für beobachtetes Verhalten erstellen Sie mit `trace` eine Spur aus beschrifteten Beobachtungen.

`bisimilar_up_to(left, right, depth)` vergleicht Beschriftungen und Payloads der Reihe nach. `Distinct.divergence_at` ist der nullbasierte Index der ersten abweichenden Beobachtung, einschließlich einer Beobachtung, die nur auf einer Seite vorhanden ist. `Bisimilar.observed_depth` zählt, wie viele Beobachtungen innerhalb der angeforderten Schranke übereinstimmten. Eine Schranke von null inspiziert keine der beiden Spuren.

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

## Koerzions-Marker-Protokolle (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Ring 0 (`primitive`, re-exportiert durch `core.prelude`). `core.base.coercion` ersetzt hartcodierte Typnamenslisten im Typprüfer durch leere Marker-Protokolle, denen Typen über `implement`-Blöcke beitreten.

| Protokoll | Unifier-Koerzionsregel | Typische Implementierer |
|---|---|---|
| `IntCoercible` | Bidirektionale `Self ↔ Int`-Koerzion in Arithmetik-, Vergleichs- und Indexierungskontexten (die Laufzeitkonvertierung hängt weiterhin von `Cast` / `From<Int>` ab). | FFI-Handles, `FileDesc`, `Duration`, Bitflags |
| `TensorLike` | Bidirektionale `Float ↔ Tensor<Float>`-Koerzion in mathematischen Ausdrücken. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Nur deklarativer Marker** — wird vom Unifier nicht ausgewertet; dokumentiert `[i: Int]`-Indexierungsunterstützung für Leser. | `List<T>`, Slices, `Range` |
| `RangeLike` | Akzeptiert Intervallwerte dort, wo eine Slice-Bereichsform `(Maybe<USize>, Maybe<USize>)` erwartet wird. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Bidirektionale `[Byte]` ↔ gepackter FFI-Record-Koerzion über OS-/ABI-Grenzen hinweg. | `Sockaddr`, `SockaddrIn`, plattformspezifische `sockaddr`-Records |
| `SizedNumeric` | Kreuzkoerzion zwischen dimensionierten numerischen Typen und skalaren Wrappern; **unterschieden von `Numeric`** (keine arithmetischen Methoden erforderlich). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Lässt Array-Literale fester Größe `[T; N]` zu, wo ein geordneter einparametriger Container `C<T>` erwartet wird. | `List<T>` (**nicht** für ungeordnete Sets/Maps implementieren) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Primitive Methoden (`primitives.vr`) {#primitive-methods-primitives-vr}

Inhärente Methoden auf den eingebauten numerischen, booleschen und Zeichentypen (`core/base/primitives.vr`). Ausgewählte
Schwerpunkte — die vollständige Matrix für dimensionierte Ganzzahlen (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`) finden Sie im Quellcode.

Für vorzeichenbehaftete und vorzeichenlose Ganzzahl-Empfänger wählen `x.min(y)` und `x.max(y)`
den kleineren bzw. größeren Operanden anhand der Ganzzahlordnung des Empfängers aus. Bei
`lo <= hi` gibt `x.clamp(lo, hi)` unterhalb des Intervalls `lo`, oberhalb `hi` und innerhalb
`x` zurück. Alle drei Methoden bewahren die volle Ganzzahlbreite, einschließlich für
`Int128` und `UInt128`.

Numerisches `value.format_width(width, fill)` rendert den Standard-Dezimaltext und
füllt ihn links auf. Das Vorzeichen zählt zur Breite. Beispielsweise rendert eine Breite
von vier mit `.` als Füllzeichen `-7` als `..-7`. Eine Breite kleiner oder gleich der
Länge der Zahl bewahrt jede Ziffer.

Die numerischen Methoden `to_ne_bytes` und `from_ne_bytes` verwenden die Byte-Reihenfolge
des Kompilierungsziels. Jeder Wert belegt seine volle Speicherbreite. Beispielsweise erzeugt
`Int` eine achtelementige `List<Byte>` und `UInt128` eine 16-elementige `List<Byte>`. Diese
Listen sind unabhängig besessen und veränderbar. `Int32`, `UInt32` und die Gleitkommatypen
verwenden feste Byte-Arrays. `ISize` und `USize` verwenden eine `List<Byte>`, deren Länge der
Zeigerbreite des Ziels in Bytes entspricht. Eine an `from_ne_bytes` übergebene Liste muss
genau die Anzahl an Bytes enthalten, die der Empfängertyp benötigt.

### `Int` (64-Bit mit Vorzeichen) {#int-64-bit-signed}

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

Verwenden Sie `n.unsigned_abs()`, wenn der Betrag für jedes `Int` passen muss.
Das `UInt64`-Ergebnis stellt den Betrag von `Int.MIN` exakt als
`9223372036854775808_u64` dar. Um Basis-10-Text zu parsen, verwenden Sie `text.parse_int()` (in `core.text`) oder `FromStr`.

### `Float` (64-Bit IEEE 754) {#float-64-bit-ieee-754}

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

Um Dezimaltext in `Float` zu parsen, verwenden Sie `text.parse_float()` (in `core.text`) oder `FromStr`.

`Float32` verwendet IEEE-754-binary32-Genauigkeit. Ein Cast von `Float`, ein `_f32`-Literal
und ein einer `Float32`-Bindung zugewiesenes Literal runden alle auf diese Genauigkeit.
Beispielsweise erweitert sich `16777217.0 as Float32` zurück zu `16777216.0`.
`Float32.to_bits()` gibt ein `UInt32` zurück. Die Kodierung von `1.0_f32` ist
`0x3f800000`, und `1e-40` ist in binary32 subnormal.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 oder 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` implementiert `Display`, `Debug` und `ToString` (liefert `"true"` / `"false"`). Um einen Wahrheitswert aus Text zu parsen, rufen Sie `text.parse_bool()` (in `core.text`) auf.

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Weitere Unicode-Klassifizierung (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, ASCII-Helfer und `CharPattern`) befindet sich in [`core.text`](/de/docs/stdlib/text#char).

### `Byte` (Alias für `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Da `Byte` ein Typalias für `UInt8` ist, stehen ebenfalls alle `UInt8`-Konstanten (`MIN = 0`, `MAX = 255`, `BITS = 8`) und numerischen bzw. bitweisen Methoden (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix` usw.) zur Verfügung. Konvertieren Sie aus `Int` über einen expliziten Cast (`n as Byte`) oder ein geprüftes `TryFrom`.

---

## Versionierung, Musterabgleich und String-Distanz {#ids-and-versioning}

:::info{title="Eindeutige Bezeichner befinden sich in core.id"}
UUID- (RFC 9562 v4/v7), ULID-, NanoID- und Snowflake-ID-Generatoren gehören zu Ring 2 [`core.id`](/de/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` stellt öffentliche Felder (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) zusammen mit den Zugriffsmethoden
`major()`, `minor()`, `patch()` (geben `UInt64` zurück) und `prerelease_identifiers()`
(gibt `&List<Text>` zurück, leer bei einem Release) bereit. `SemVer.parse` liest eine
vollständige Versionszeichenkette. `SemVer` implementiert `Display` (einschließlich
Build-Metadaten), `Debug` (`SemVer(...)`), `Eq`, `Ord`, `Clone` und `Hash`.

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

`cmp` vergleicht nacheinander Major-, Minor- und Patchnummer. Bei gleichen Nummern
kommt die Vorabversion vor dem Release. Die Bezeichner der Vorabversion werden der
Reihe nach verglichen, numerische Bezeichner stehen vor alphanumerischen. Bei
gleichem Präfix steht die kürzere Liste zuerst. Build-Metadaten beeinflussen die
Rangfolge nicht.

`compare_prerelease` vergleicht nur den Vorabversionsteil mit einer bereits
eingelesenen Liste `&List<Text>` und liefert `Ordering`, ohne die Bezeichner zu
validieren. Numerische Bezeichner von Vorabversionen können den Wertebereich von
`UInt64` überschreiten.

### Versionsanforderungen {#version-requirements}

Für
[veröffentlichte Abhängigkeiten](/de/docs/reference/verum-toml#version-requirements)
verwenden Sie `core.base.semver_constraint.parse_cargo`. `parse_extended` und sein
Alias `parse` unterstützen auch Alternativen mit `||` und Vergleiche mit Leerzeichen
oder Tabulatoren als Trennzeichen. Jede Alternative erlaubt bis zu 32 Vergleiche.
Bereiche mit Bindestrich und Klammern werden nicht unterstützt.

Beide Parser liefern `Result<SemVerConstraint, SemVerConstraintError>`. Numerische
Versionsbestandteile müssen in `UInt64` passen. Bei ihnen und bei numerischen
Bezeichnern von Vorabversionen sind führende Nullen unzulässig. Suffixe für
Vorabversionen und Builds erfordern die vollständige Version `major.minor.patch`.

`matches_default` akzeptiert eine Vorabversion nur, wenn eine erfüllte Alternative
ausdrücklich eine Vorabversion mit denselben Major-, Minor- und Patchnummern nennt.
`matches_allow_prerelease` hebt diese Bedingung auf und prüft weiterhin die
Vergleiche. Build-Metadaten haben keinen Einfluss auf das Ergebnis.

### `glob` — Musterabgleich im Shell-Stil {#glob-shell-style-pattern-matching}

Ring 2 (`data`). Einbinden über `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * überschreitet / nicht

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Funktion / Typ | Signatur / Varianten |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (groß-/kleinschreibungsabhängig) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (Einmal-Kompilierung + Abgleich; gibt bei ungültigem Muster `false` zurück) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Form | Passt auf |
| ---- | ------- |
| `*` | Folge von Nicht-Trennzeichen |
| `**` | beliebige Anzahl von Pfadsegmenten |
| `?` | einzelnes Nicht-Trennzeichen |
| `[abc]` / `[a-z]` / `[!abc]` | Klasse / Bereich / negiert (`^` wird ebenfalls akzeptiert) |
| `\c` | literales `c` |

`**` folgt `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — der üblichen `.gitignore`- /
Workspace-Manifest-Konvention. Der Abgleich läuft iterativ über eine einzelne
boolesche Zeile mit Worst-Case-Zeit `O(|pattern| * |path|)` und ohne rekursives Backtracking.

### `string_distance` — Levenshtein & Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Ring 2 (`data`). Byte-basierte Editierdistanz und Ähnlichkeitshelfer für Tippfehlervorschläge, unscharfe Suche und Record-Verknüpfung. Einbinden über `mount core.base.string_distance;`.

| Funktion | Signatur | Hinweise |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Exakte Editierdistanz (Einfügen/Löschen/Ersetzen); `O(m * n)` Zeit, `O(min(m, n))` Platz über rollende Zeile. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Bricht frühzeitig mit `Maybe.None` ab, sobald jede Zelle einer Zeile `max` überschreitet. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro-Ähnlichkeit in `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro mit Präfix-Boost bis 4 Bytes (`0.1 * prefix * (1 - jaro)`), wenn Basisähnlichkeit mindestens `0.7` beträgt. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Liefert `(best_index, distance)` innerhalb von `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Komfort-Wrapper über `levenshtein` für `Text`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Komfort-Wrapper über `jaro` für `Text`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Komfort-Wrapper über `jaro_winkler` für `Text`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Liefert einen Klon des nächstgelegenen Kandidaten innerhalb von `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Die besten `n` Paare `(candidate, distance)`, aufsteigend nach Distanz sortiert (Gleichstand nach Eingabereihenfolge). |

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

## Wurzel-Result-Aliase und Versionskonstanten {#root-result-aliases-and-version-constants}

`core.base` exportiert außerdem die Komfort-Result-Aliase `TextResult<T>`
(`Result<T, Text>`) und `StdResult<T>` (`Result<T, Error>`) sowie die
Standardbibliotheks-Versionskonstanten `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` und `VERSION_PATCH` /
`PATCH_VERSION`.

---

## Siehe auch {#see-also}

- **[collections](/de/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/de/docs/stdlib/text)** — `Text` (UTF-8-String), `Char`, Formatierer, Regex, getaggte Literale.
- **[mem](/de/docs/stdlib/mem)** — CBGR-Allokator und die Implementierung unter `Heap` / `Shared`.
- **[sync](/de/docs/stdlib/sync)** — threadsichere Entsprechungen zu `Cell`, Atomics, `Mutex`, `RwLock`.
- **[Sprache → Muster](/de/docs/language/patterns)** — Mustersyntax für die Verwendung mit `Maybe` / `Result`.
- **[Sprache → Fehlerbehandlung](/de/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.

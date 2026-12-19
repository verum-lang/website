---
sidebar_position: 1
title: base
description: Das Verum-Präludium — Maybe, Result, Iterator, Operatorprotokolle, panic, env, Zellen.
status: partial
locale: "de"
canonicalId: "stdlib/base"
canonicalSha256: "c6bdfcb18e1bb275"
slug: "/de/docs/stdlib/base"
---

# `core.base` — Fundamentale Typen und Protokolle {#core-base-foundational-types-and-protocols}

Alles in `core.base` wird über das Präludium geladen — Sie müssen es nicht
explizit mit `mount` einbinden. Es enthält die Typen und Protokolle, die jedes
andere Modul voraussetzt.

Diese Seite listet **jedes** öffentliche Element auf.

| Datei | Inhalt |
|---|---|
| `maybe.vr` | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe` |
| `result.vr` | `Result<T,E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | `Ordering` |
| `ops.vr` | `ControlFlow<B,C>`, `Try`, `FromResidual`, `Never`, `Drop` |
| `protocols.vr` | die Operator- und Fähigkeitsprotokolle (Eq, Ord, Hash, Clone, Copy, Default, Debug, Display, Send, Sync, Add..Shr, From/Into, Deref/AsRef, Numeric, …) |
| `iterator.vr` | `Iterator`-Protokoll + über 30 Adapter |
| `cell.vr` | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut` |
| `memory.vr` | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<P>`, `ManuallyDrop<T>`, `MaybeUninit<T>` |
| `panic.vr` | `panic`, `assert`, `unreachable`, `todo`, `catch_unwind`, `PanicInfo` |
| *(uuid, ulid, nanoid, snowflake)* | **verschoben** | ID-Generatoren befinden sich nun in [`core.id`](/de/docs/stdlib/id). Da sie die Systemuhr auslesen und Entropie beziehen, sind sie keine Sprachprimitive — `core.base.snowflake` hatte zuvor beansprucht, dass eine Snowflake-ID neben `Maybe` und `Result` gehört. |
| `env.vr`             | **partial** | Prozessargumente, Umgebungsvariablen, Exit-Status und Standardorte. [Konformitätstests für die Umgebung](https://github.com/verum-lang/verum/tree/main/core-tests/base/env). |
| `data.vr` | `Data` (dynamischer JSON-ähnlicher Wert), `parse_json` |
| `serde.vr` | `Serialize`, `Deserialize`, `Serializer`, `Deserializer` |
| `error.vr` | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain` |
| `log.vr` | `LogLevel`, `Logger`, `LogRecord`, `trace`/`debug`/`info`/`warn`/`error` |
| `coinductive.vr` | korekursive Analyse (`CorecursiveCall`, `check_productivity`, `bisimilar_up_to`) |
| `primitives.vr` | inhärente Methoden auf `Int`, `Float`, `Bool`, `Char`, `Byte` |

## Modulstatus {#module-status}

Jedes `core.base.*`-Modul trägt einen expliziten Konformitätsstatus, damit Sie
wissen, worauf Sie sich heute verlassen können und was noch in Arbeit ist. Der
Status ist die Wahrheitstabelle über die öffentliche API-Oberfläche des Moduls,
wie sie durch `core-tests/base/<module>/` sowohl unter `verum test --interp`
(Stufe-0-VBC-Interpreter) als auch `verum test --aot` (Stufe-2-LLVM-AOT)
ausgeführt wird. Dieselbe Quelldatei MUSS beide bestehen — eine Abweichung
zwischen Interpreter und AOT ist selbst ein Testfehler (siehe [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
für den Erkennungsvertrag).

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, plus die Abdeckungsschwelle, die das Konformitätsinventar für die Bestnote festlegt: algebraische Gesetze durch Property-Tests abgesichert, modulübergreifende Standardbibliotheks-Integration verifiziert und alle Audit-Befunde behoben oder weitergeleitet. Ein **stable**-Modul steigt zu **complete** auf, wenn diese Punkte erfüllt sind — beide Begriffe sind keine Synonyme. |
| **stable** | Jede öffentliche Methode ist unter `--interp` und `--aot` konformitätsgetestet. Algebraische Gesetze sind durch erschöpfende oder großskalige Property-Tests abgesichert. Modulübergreifende Standardbibliotheks-Integration ist verifiziert. Sicher für den Produktiveinsatz. |
| **partial** | Eine Teilmenge der öffentlichen API ist konformitätsgetestet und stabil. Der Rest wird in `regression_test.vr` über `@ignore`-markierte Tests abgedeckt, welche die spezifischen Defekte festhalten, die eine vollständige Abdeckung blockieren. Die nicht-ignorierte API-Oberfläche ist sicher; alles Weitere ist pro Modul unter „Offene Defekte“ dokumentiert. |
| **regression-only** | Das Modul wird durch vorgelagerte Defekte in der Standardbibliothek oder auf Sprachebene blockiert (Neuzuordnung von Funktions-IDs, archivgesteuerter Dispatch von Standardmethoden, CBGR-Generationsverfolgung bei zurückgegebenem `&Text`, …). Tests der öffentlichen API bestehen noch nicht — es existieren lediglich `@ignore`-markierte Regressionstests, um die Fehlerformen festzuhalten. Bis zur Hochstufung im Produktiveinsatz vermeiden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, aber das Modul wurde noch nicht durch die `core-tests/`-Konformitätssuite geleitet. Die aktuelle Seite ist eine bestmögliche Momentaufnahme des Quellcodes; sie kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul noch nicht ausgeführt, daher ist kein Eintrag in dieser Zeile eine Messung. Unterschied zu **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit Einführung der Liveness-Prüfung, die ein Ergebnis verlangt, wurde keines aufgezeichnet. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — Unit-, Property- und Integrationssuiten sind unter dem Interpreter alle grün. `Maybe<T>` implementiert `Deref`, und ein alleinstehendes `None` wird anhand des erwarteten Typs aufgelöst, statt anhand des zuerst registrierten Elterntyps. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — Unit-, Property-, Integrations-, Try-Block- und Try-Protokollsuiten sind unter dem Interpreter alle grün. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — der Dispatcher bettet `Int.cmp`, `Float.cmp` (NaN wird als `Equal` verglichen), `Bool.cmp` (false &lt; true) und `Text.cmp` inline ein. Vergleiche über eine Referenz — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — nehmen denselben Pfad wie Vergleiche auf Werten. `f"{x}"` wird über ein benutzerdefiniertes `implement Display for T` geleitet, sofern eines existiert. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — Unit-, Property-, Integrations- und Regressionssuiten sind unter dem Interpreter grün und decken die gesamte Oberfläche von `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` ab. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — Unit-, Property-, Integrations- und protokollagnostische Suiten sind unter dem Interpreter grün und decken die Operator- und Fähigkeitsprotokolle ab: `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` und `Add` bis `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — die Basis-, Property-, Integrations-, protokollagnostischen und Regressionssuiten sind unter dem Interpreter grün; die Unit-Suite hat einen dokumentierten Rest zurückgestellter Fälle. **Transducer funktionieren Ende-zu-Ende.** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` und `.compose2` laufen alle korrekt über `.transduce(…)`, und `.take`, `.drop`, `.drop_while` sowie `.dedupe` über `.transduce_stateful(…)` — über `[1, 2, 3, 4]` liefert `compose2(map(x*2), filter(>4))` das Ergebnis `6 8`. `Range.reduce_with` liefert das erwartete Ergebnis. **Zurückgestellt:** `reduce_with` wird bei einem Iterator abgewiesen, dessen `Iterator`-Implementierung in einem anderen Modul liegt als dem, das das Protokoll deklariert — `xs.iter()`, `xs.into_iter()`, `Deque.iter()` und `"ab".chars()` melden eine Typabweichung beim Rückgabewert des Reducers, während `(1..4)` und jeder Adapter (`.map`, `.take`, `.rev`, `.filter`) funktionieren. Das Zwischenschalten eines beliebigen Adapters vor einem abgewiesenen Empfänger umgeht dies. |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — die `Cell`-Familie ist stabil, und das Dereferenzieren eines `RefCell`-Guards liefert den Wert: `*rc.borrow()` auf einem `RefCell<Int>` mit dem Wert 42 ergibt 42. Was NOCH NICHT funktioniert, ist das Erreichen einer Methode DURCH den Guard hindurch, ohne `*` zu schreiben: ein Aufruf wie `guard.some_method()` wird gegen den Guard-Typ statt gegen den Werttyp aufgelöst, schreiben Sie die Dereferenzierung also explizit, bis dies behoben ist. `LazyCell` dereferenziert nun ebenfalls — `*cell` berechnet den Wert beim ersten Lesen und gibt danach den zwischengespeicherten zurück, wobei der Initialisierer genau einmal aufgerufen wird — sodass `force()`, das per Wert zurückgibt und daher `T: Clone` erfordert, nicht mehr der einzige Zugang ist. |
| `memory.vr`          | **partial** | Der Interpreter und das native Backend prüfen die Konstruktion von `Heap<T>`, Payload-Ausleihen und -Mutation, rohe Besitzübertragungen und die Zerstörung. [Heap-Lebenszyklus-Tests](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Memory-Konformitätssuite](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — die Konformitätssuite ist unter dem Interpreter grün. 95 Unit- + 28 Property- + 11 Integrations- + 9 Regressionspins (4 mit `@ignore`). Vollständige Oberfläche von panic / abort / exit / unreachable / todo + assert-Familie (`assert`, `assert_eq`, `assert_ne`, `assert_some`, `assert_none`, `assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, `assert_panics`) + 3-Feld-Record `Location` + 2-Feld-Record `PanicInfo` + `catch_unwind` / `CatchResult` / `PanicHook` abgedeckt. Vier `@ignore`-Pins für den **Nachsichtiger-Stub-Defekt in `Formatter.write_int`**: der Pfad Integer→Bytes verweist auf `Text.from_utf8_unchecked`, das an text.vr:455 privat war; die Korrektur liegt bereits vor (`unsafe fn` → `public unsafe fn`) und wird bei der nächsten Aktualisierung der vorkompilierten Standardbibliothek aktiv. Jeder Aufruf von `loc.fmt_debug(&mut formatter)` / `Display.fmt` trifft letztlich auf `write_int` und gerät bis dahin in eine Panic. |
| `env.vr`             | **partial** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — die Konformitätssuite ist unter dem Interpreter grün. 31 Unit- + Property- + Integrations- + 8 Regressionspins (3 mit `@ignore`). Vollständige Oberfläche für Prozessargumente + Umgebungsvariablen + Exit-Code + Standardhilfen (`args` / `arg` / `args_count` / `args_os` / `var` / `var_opt` / `set_var` / `remove_var` / `VarError` mit 2 Varianten / `exit` / `exit_success` / `exit_failure` / `home_dir` / `user` / `path` / `temp_dir` / `shell` / `locale`). Drei `@ignore`-Pins für **Inkonsistenz in der `argv`-Weiterleitung**: `args_count()` gibt > 0 zurück, aber `arg(0)` liefert `None` — `init_process_args` wird nicht aufgerufen oder `args_count`/`arg(i)` lesen aus unterschiedlichen Quellen. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — die Konformitätssuite ist unter dem Interpreter grün. Über 60 Unit- + Property- + Integrations- + 10 Regressionspins (2 mit `@ignore`). Vollständiger 7-Varianten-ADT `Data` (Null/Bool/Int/Float/Text/Array/Object) + `DataBuilder` (new / set / push / build) + `parse_json` + `to_json` + Pfaddurchlauf abgedeckt. Zwei `@ignore`-Pins: Defekt beim Rückgabewert verketteter `DataBuilder`-Aufrufe — `.new().set(...).set(...).build()` gefolgt von `.len()` wird fehlgeleitet (dieselbe Ursachengruppe wie base/log §A und base/mod §A — Typverfolgung verketteter Builder über die Rückgabe von `.build()`). |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — die Konformitätssuite ist unter dem Interpreter grün. 5 Unit- + 6 Property- + 7 Integrations- + 9 Regressionspins. Vollständige Factory-Oberfläche von `SerdeError` abgedeckt (new / unexpected_type / missing_field / unknown_field) + Alias `SerdeResult<T>` + Protokollform (`Serialize` / `Deserialize` / `Serializer` / `Deserializer`). Backend-Roundtrip-Tests in `core-tests/encoding/<backend>/` (cbor / hex / base64 / base32 / json_pointer / varint). |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — 54/89. `StackFrame.new` / Eq / format stabil; verbleibende Fehlschläge umfassen Varianten-Payload-Drift + Display/Debug-Formatter-Dispatch über `f"{...}"`. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — die Konformitätssuite ist unter dem Interpreter grün. 4 Unit- + 10 Property- + 8 Integrations- + 9 Regressionspins (1 mit `@ignore` für §A). Vollständiger `LogLevel`-ADT (Trace/Debug/Info/Warn/Error mit Schweregrad 0..=4, kanonischen GROSSBUCHSTABEN-Namen, Totalordnung, Default = Info), freie Konstruktorfunktionen `level_*()`, `LogRecord`-Builder (.new / .simple / .with_*), fließende Kette von `LogRecordBuilder`, No-Op-Backend `NullLogger`. Ein `@ignore`-Pin für **Feldzugriffsdefekt am Rückgabewert verketteter Builder**: `let rec = LogRecordBuilder.new().level(L).message(M).field(...).build(); rec.level.name()` löst den Offset von `.level` falsch auf (dieselbe Feldindex-Ursache wie bei den untenstehenden Subscript-Fällen, erreicht über den Rückgabewert eines verketteten Builders). Workaround in `integration_test`: reine Längen-Zusicherungen; Muster mit typisierter lokaler Variable dokumentiert. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — die Konformitätssuite ist unter dem Interpreter grün. `core/base/coinductive.vr` um idiomatische Konstruktoren und Zugriffsfunktionen in Methodenform erweitert (`CorecursiveCall.is_guarded()` / `.new`, `ProductivityResult.is_productive()` / `.is_non_productive()` / `.unguarded_names()`, `Observation.new(label, payload)`, `ObservationTrace.new` / `.from_list` / `.len` / `.is_empty` / `.get(i)` / `.prefix(n)`) — allesamt additiv. `integration_test.vr` Ende-zu-Ende gegen die tatsächliche API neu geschrieben (16 Tests); `regression_test.vr` NEU mit 6 Pins. Ein `@ignore`-Pin (`§E`) für den Feldzugriffsdefekt bei `t.steps[i].payload` (der Feldindex-Resolver verliert den Typ `Observation` über den Subscript `List<Observation>[i]`; zunächst an eine typisierte lokale Variable binden). Methodenform-Oberfläche wartet auf die nächste Aktualisierung der vorkompilierten Standardbibliothek. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, die `wrapping_*`- und `saturating_*`-Familien sind stabil, ebenso die Konstanten — `Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`. Eine Methode, die auf einem gecasteten Empfänger aufgerufen wird, `(n as Byte).count_ones()`, behält die Semantik des Cast-Typs statt auf `Int` zurückzufallen. **Einschränkungen:** Unterstützte Endian-Prüfungen im Interpreter belegen keine vollständige AOT-Konvertierungsunterstützung; siehe [Einschränkungen bei der Byte-Konvertierung](/de/docs/stdlib/intrinsics#byte-conversion-limitations). Breitenpropagierung durch `saturating_add` auf einem Integer fester Breite und Folding eines `let`-gebundenen Casts sind ebenfalls unvollständig. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — die Konformitätssuite ist unter dem Interpreter grün. 13 Unit- + 5 Property- + 11 Integrations- + 8 Regressionspins (0 mit `@ignore`). Vor der Korrektur nutzte `integration_test` eine halluzinierte API `GlobOptions.new().case_insensitive(true)` und rief `.matches` auf einem `Result<GlobPattern, _>` auf; Ende-zu-Ende mit `compile_with(pattern, case_sensitive: Bool)` und `compile(...).unwrap().matches_path(...)` neu geschrieben. Vollständige POSIX-Glob-Oberfläche abgedeckt: `*` (innerhalb eines Segments) / `**` (segmentübergreifend) / `?` (einzelnes Zeichen) / `[abc]` / `[a-z]` / `[!abc]` / `\*` `\?` (Maskierung) + Groß-/Kleinschreibung unterscheidend vs. ignorierend beim Kompilieren. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — 1/2. Marker-Protokolle `IntCoercible` / `Indexable` / `RangeLike` / `TensorLike` / `BytewiseFfi` aus `.vr` geladen; `numeric_field_coercion` durch Feldindex-Drift blockiert. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — die Konformitätssuite ist unter dem Interpreter grün. 16 Unit- + 9 Property- + 13 Integrations- + 9 Präludium- + 14 Regressionspins (2 mit `@ignore`). Re-Exporte des Präludiums (Maybe / Result / Ordering / List / Map / Set / Heap), Typaliase (Byte / Bytes / TextResult), Konstanten VERSION / VERSION_MAJOR / _MINOR / _PATCH sowie Zugänglichkeit der Protokolle Eq / Ord / Clone allesamt grün. Zwei `@ignore`-Pins: (a) `(1..=10).sum()` gibt 45 statt 55 zurück — der inklusive Bereich `..=` lässt die Obergrenze fallen (Defekt entweder in der Entzuckerung oder im Standardmethodenkörper von `Range.sum()`). (b) `take(&mut x)` gibt den Wert korrekt zurück, setzt `x` aber nicht auf `T.default()` zurück. Beides mehrtägige Korrekturen in Standardbibliothek + VBC-Codegen. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — die Konformitätssuite ist unter dem Interpreter grün. 27 Unit- + 9 Property- + 11 Integrations- + 7 Regressionspins. Levenshtein vollständig + begrenzt (Wagner-Fischer, Rolling-Window), Jaro- und Jaro-Winkler-Ähnlichkeit, Autokorrektur-API `closest_text` / `closest_n` („Meinten Sie …“). Alle nicht mit `@ignore` markierten Tests bestehen. Vor der Korrektur nutzte jede Testdatei eine halluzinierte API (`&str.chars()`, `StringDistanceOptions`, `"x".bytes()` → `Bytes`, `[].to_bytes()`, 2-arg `closest_text`); Ende-zu-Ende mit `Text.as_bytes()` und explizitem `max_distance` neu geschrieben. Ein `@ignore`-Pin (`§G`), weil Tupelfeld-Zugriff über `List<(Text, Int)>[i].0` / `.1`-Subscript den Elementtyp verliert (dieselbe Feldindex-Ursache; klonen und über eine typisierte lokale Variable destrukturieren). |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — Unit-, Property-, Integrations- und Regressionssuiten sind unter dem Interpreter grün; die Datenoberfläche — der fünffeldrige Record `SemVer`, die Ordnung gemäß den Präzedenzregeln der Spezifikation und der viervariantige `SemVerError` — ist vollständig abgedeckt. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — Unit-, Property-, Integrations- und Regressionssuiten sind unter dem Interpreter grün. Die gesamte Constraint-Algebra ist abgedeckt: der neunvariantige `SemVerConstraint` (`Any`, `Empty`, `Eq`, `Gt`, `Gte`, `Lt`, `Lte`, `And`, `Or`), die Komfortkonstruktoren (`exact`, `caret`, `tilde`, `tilde_major`, `tilde_minor`, `x_range_major`, `x_range_minor`), Flatten-and-Absorb-Komposition über `and` / `or` sowie `MatchOptions` im strikten Modus und im Vorabversions-Modus. |
| `retry.vr`           | **partial** | [Retry-Konformitätstests](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Die Retry-Hilfsfunktionen geben den ersten Erfolg oder den Fehler des Versuchs zurück, der die Operation beendet hat. Fehlertypen können ohne eine `Clone`-Implementierung verwendet werden. |

Die Statustabelle ist die Laufzeitwahrheit, nicht die `lifecycle`-Annotation der Datei — `lifecycle: Lifecycle.Theorem("v0.1")` ist der *Spezifikations*-Lebenszyklus (was der Vertrag verspricht), während die obige Tabelle der *Implementierungs*-Lebenszyklus ist (was die Laufzeit aktuell liefert). Wenn beide auseinanderweichen, ist die Tabelle für Aufrufer maßgeblich.

## Retry-Verhalten {#retry-behavior}

Das Argument `max_attempts` schließt den ersten Aufruf ein und muss mindestens eins
betragen. `retry_with_strategy` ruft das Prädikat mit einer Referenz auf den aktuellen
Fehler auf, wenn ein weiterer Versuch verfügbar ist. Ein falsches Ergebnis gibt diesen
Fehler sofort zurück. Ein wahres Ergebnis wendet die konfigurierte Verzögerung an und
ruft die Operation erneut auf. Die erste Verzögerung verwendet den Versuchsindex null.
Beim letzten fehlgeschlagenen Versuch gibt die Hilfsfunktion den Fehler dieses Versuchs
direkt zurück.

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
| **Eingebaute TypeId → kanonischer-Name-Fallback** | Wenn der Empfänger eine hartcodierte eingebaute `TypeId` trägt (`Range`/`List`/`Map`/`Set`/`Maybe`/`Result`/...), aber kein `TypeDescriptor` in `self.types` existiert, bildet der Dispatcher die `TypeId` auf den kanonischen Namen ab (`Range` für `TypeId(517)` usw.) und wiederholt die Suche. | `range.collect()`, wobei `range` `TypeId::RANGE` hat |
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

let parsed = "42".parse_int();  // gibt Maybe<Int> zurück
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
Ihre Lebensdauer stammt vom gespeicherten Wert. Die Fehlermeldung kann ein lokaler
`Text` sein, der den Gültigkeitsbereich verlässt, bevor der Aufrufer die Referenz nutzt.

### Transformation {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` |  |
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
r.is_ok() -> Bool
r.is_err() -> Bool
r.is_ok_and(|v| *v > 0)
r.is_err_and(|e| matches(e, Error.Timeout))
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
| `r.expect("must succeed")` |  |
| `r.expect_err("must fail")` |  |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformation {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // Flatmap auf Ok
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

Implementiert `Debug + Display + Describable + Eq + Clone`. Nützlich, wenn
Sie noch keine typisierte Fehlerhierarchie haben. Ersetzen Sie ihn durch einen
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
| `Clone` | `.clone()` | `clone(&self) -> Self` |
| `Copy` | implizite Kopie | erweitert `Clone`; nur Marker |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> FmtResult` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> FmtResult` |
| `Drop` | Verlassen des Gültigkeitsbereichs | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | Arithmetik | analog |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bitweise | analog |
| `AddAssign`..`ShrAssign` | `a += b` usw. | In-Place-Verbundoperatoren |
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

Eine Zuweisung wie `target = source.clone()` prüft, ob der vorherige Wert verworfen werden darf. Um den Besitz dieses Werts zu behalten, rufen Sie `core.base.memory.replace(&mut target, replacement)` auf und verwenden Sie das Ergebnis. Bei einem vorhandenen `Text`-Puffer verwendet `target.clone_from(&source)` dessen Allokation wieder, wenn die Kapazität ausreicht.

Das Klonen einer `TypeId` bewahrt den vollständigen 64-Bit-Bezeichner.
Es erfüllt außerdem den `Clone`-Bound für Elemente von `List<TypeId>`.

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
type FromStr  is protocol { fn from_str(s: &Text) -> Result<Self, ParseError>; }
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

Ein Mapper kann eine bereits im Element gespeicherte Referenz weiterleiten, wenn ihr Referent das Ergebnis überlebt. Eine Referenz auf ein eigenes Feld eines temporären Elements kann dem Aufruf nicht entkommen. Ein benutzerdefinierter Akkumulator-Record, der eine geteilte Referenz trägt, kann im Interpreter während `sum_by` noch einen typisierten Destruktionsfehler auslösen.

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

Das Konstruieren eines Zyklus ruft `clone()` des Cursors auf und speichert den ursprünglichen Cursor zusammen mit der Kopie. Ein Cursor kann eine Referenz auf externe Daten kopieren. Wenn sein `clone` die Adresse eines Inline-Feldes des ursprünglichen Cursors nimmt, weist der Compiler die Konstruktion zurück. Der generische Neustartschritt schlägt derzeit bei der strikten Typprüfung fehl, wenn er den aktiven Cursor ersetzt.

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
let p = (1001..).find(|n| is_prime(n));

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

### Fallstrick — Wiederverwendung eines verbrauchten Iterators {#pitfall-re-using-a-consumed-iterator}

Iteratoren sind nur einmal verwendbar, sofern sie nicht `Clone` implementieren. Verwenden Sie `.by_ref()`,
wenn Sie nur einen Teil eines Iterators konsumieren und später weiteriterieren möchten.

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
ändert und die Map-Invariante bricht. Dieselbe Regel wie bei Rusts
`Cell<T>: !Hash` / `RefCell<T>: !Hash`. `OnceCell<T>` ist einmalig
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

Für threadsichere Entsprechungen siehe [`sync`](/de/docs/stdlib/sync) (`AtomicCell`,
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
h.header_size()        -> Int        // CBGR-Header-Bytegröße — aktuell 32
```

`generation()` und `epoch()` lesen die am Besitzer gespeicherten Werte.
`header_generation()` und `current_epoch()` lesen die entsprechenden Werte
mit Acquire-Ordnung aus dem Allokations-Header.

**Protokollimplementierungen**

| Protokoll | Bound | Verhalten |
|---|---|---|
| `Deref` / `DerefMut` | immer | `*h` ruft `as_ref` / `as_mut` auf (CBGR-geprüft) |
| `Drop` | immer | Zerstört die besessene Payload und gibt dann ihre Allokation frei. |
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

`pin.set(value)` erfordert `T: Unpin`. Es speichert den Ersatz und gibt den vorherigen Wert zurück. Der Aufrufer übernimmt den Besitz dieses Werts und muss ihn konsumieren, wenn `T` linear ist. Der Aufruf von `pin.into_inner()` überträgt den Ersatz an den Aufrufer.

Die Payload liegt inline im Wrapper. Das Verschieben des Wrappers kann die Adresse der Payload ändern.

### Hilfsfunktionen für Rohzeiger {#raw-pointer-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsicher (unsafe)
drop_in_place(p)   forget(value)               // erzeugt Speicherlecks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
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

Diese Aufteilung spiegelt Rusts Konvention `Display for Box<T>` / `Debug for Box<T>`
wider und stimmt mit dem breiteren
[Vertrag des Tripels Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
oben überein — jeder öffentliche Zeigertyp der Standardbibliothek bietet nun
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
unimplemented("phase 2") -> !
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
`args_os()` iteriert über dieselben Einträge als Text. An der Betriebssystemgrenze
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
Formatsteuerung einem externen Cog (z. B. `toml`, `serde_json`-Äquivalent).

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
liefert dieselben Beschreibungen der Reihe nach. Jeder Aufruf von `next()` rückt zur
nächsten Ursache vor. Sobald der Iterator `Maybe.None` zurückgibt, geben weitere
Aufrufe `Maybe.None` zurück.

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
    .module_path("daemon::disk".to_text())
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

## Primitive Methoden (`primitives.vr`) {#primitive-methods-primitives-vr}

Inhärente Methoden auf den eingebauten numerischen Typen und Zeichentypen. Ausgewählte
Schwerpunkte — die vollständige Liste finden Sie im Quellcode.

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

```
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two
arithmetic:   abs, signum, pow(n), min, max, clamp
checked:      checked_add, checked_sub, checked_mul, checked_div, ...
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, ...
saturating:   saturating_add, saturating_sub, saturating_mul
overflowing:  overflowing_add (-> (T, Bool)), ...
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes
conversion:   to_float, to_binary, to_hex, to_octal, to_text, parse_int
euclidean:    div_euclid, rem_euclid
range:        in_range, ilog2, ilog10, abs_diff
```

Verwenden Sie `n.unsigned_abs()`, wenn der Betrag für jedes `Int` passen muss.
Das `UInt64`-Ergebnis stellt den Betrag von `Int.MIN` exakt als
`9223372036854775808_u64` dar.

### `Float` (64-Bit) {#float-64-bit}

```
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.NAN
              Float.INFINITY  Float.NEG_INFINITY
classify:     is_nan, is_infinite, is_finite, is_normal,
              is_sign_positive, is_sign_negative
arithmetic:   abs, signum, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(n), exp, log, log10, log2
trig:         sin, cos, tan, asin, acos, atan, atan2
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, copysign, fma, hypot
conversion:   to_int, to_bits, from_bits, to_string, parse_float
```

`Float32` verwendet IEEE-754-binary32-Genauigkeit. Ein Cast von `Float`, ein `f32`-Literal
und ein einer `Float32`-Bindung zugewiesenes Literal runden alle auf diese Genauigkeit.
Beispielsweise erweitert sich `16777217.0 as Float32` zurück zu `16777216.0`.
`Float32.to_bits()` gibt ein `UInt32` zurück. Die Kodierung von `1.0f32` ist
`0x3f800000`, und `1e-40` ist in binary32 subnormal.

### `Bool` {#bool}

```
.count()                // Anzahl von `true` in einem Slice (Erweiterungsidiom)
.to_int()               // 0 oder 1
.to_text()              // "true" / "false"
parse_bool(text)
```

### `Char` {#char}

```
classify: is_alphabetic, is_numeric, is_whitespace, is_control,
          is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
encoding: encode_utf8, escape_debug
constants:Char.MIN  Char.MAX  Char.UNICODE_LIMIT
```

### `Byte` {#byte}

```
is_ascii, is_ascii_digit, is_ascii_alphabetic, is_ascii_whitespace
to_int, to_char, to_text
Byte.from_int(n)
```

---

## IDs und Versionierung {#ids-and-versioning}

### `uuid` — RFC 4122 / 9562 {#uuid-rfc-4122-9562}

```verum
let v4 = Uuid.new_v4();                // 122 Zufallsbits
let v7 = Uuid.new_v7();                // 48-Bit unix-ms + 74 Zufallsbits
let text: Text = v7.to_text();
let back = Uuid.parse(&text)?;
```

v7 ist zeitlich geordnet — lexikographische Sortierung entspricht chronologischer
Sortierung, ideal für DB-Primärschlüssel (keine B-Tree-Fragmentierung). Das
48-Bit-Zeitstempelpräfix stammt von
`core.time.system_time.SystemTime.now().timestamp_millis()`
(Wanduhrzeit, `clock_gettime(CLOCK_REALTIME)` unter Unix); die
verbleibenden 74 Zufallsbits stammen vom Plattform-CSPRNG über
`core.sys.common.random_bytes`.

### `snowflake` — 64-Bit-Twitter-IDs {#snowflake-twitter-64-bit-ids}

```verum
let mut gen = Snowflake.new(DEFAULT_EPOCH_MS, worker_id)?;
let id: UInt64 = gen.next_id()?;

// Zerlegen.
let parts = snowflake.parse(id, DEFAULT_EPOCH_MS);
// { timestamp_ms, worker_id, sequence }
```

Bit-Layout: `[ 0 | 41-Bit unix-ms | 10-Bit Worker | 12-Bit Seq ]`.
Innerhalb eines Workers monoton steigend; der Generator meldet zwei
unterschiedliche Uhr-Rücksprungfehler, damit nicht-monotone Wanduhrzeiten
niemals stillschweigend nicht-monotone IDs erzeugen:

- `ClockRegressed(delta_ms)` — die Wanduhr ist relativ zur zuletzt
  ausgegebenen ID dieses Generators rückwärts gelaufen.
- `ClockBeforeEpoch(delta_ms)` — die Wanduhr liegt **vor** der
  konfigurierten Epoche (z. B. eingebettete Systeme mit einer ungesetzten RTC,
  die 1970 gegenüber der Twitter-Epoche 2010 liest, oder Tests mit einer
  zukünftigen Epoche). Vor der Korrektur lief die zugrunde liegende Subtraktion
  bei `UInt64` stillschweigend unter und der resultierende bitverschobene Wert
  erzeugte korrupte, nicht sortierbare IDs ohne gemeldeten Fehler.

Die Quelle der Wanduhrzeit ist `core.time.system_time.SystemTime.now()
.timestamp_millis()` — `clock_gettime(CLOCK_REALTIME)` unter
Linux/macOS, `GetSystemTimePreciseAsFileTime` unter Windows.

Sättigt bei 4 Mio. IDs/s pro Worker (12-Bit-Sequenz läuft pro ms um).

Wählen Sie UUID v4/v7 für systemübergreifende Interoperabilität, Snowflake für kompakte
DB-Primärschlüssel mit explizitem Worker-Sharding.

### `nanoid` — URL-sichere kurze IDs {#nanoid-url-safe-short-ids}

```verum
let id = nanoid.generate();                                 // 21 Zeichen ≈ 126 Bit
let short = nanoid.generate_len(10);
let hex = nanoid.generate_with_alphabet(b"0123456789abcdef", 16);
```

Byte-genau kompatibel mit den `nanoid`-Bibliotheken für JS/Go/Rust/Python.
Rejection-Sampling über die kleinste Zweierpotenz-Maske, die das Alphabet
abdeckt, eliminiert Modulo-Bias. Geburtstagskollision ≈ 1 pro 2,4 × 10¹⁸ IDs
bei Standardlänge.

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

```verum
let v = semver.parse(&Text.from("1.0.0-beta.1+build.5"))?;
// v.major = 1, v.pre_release = ["beta", "1"], v.build_meta = ["build", "5"]

let a = semver.parse(&Text.from("1.0.0-alpha"))?;
let b = semver.parse(&Text.from("1.0.0"))?;
assert(semver.cmp(&a, &b) < 0);      // Release > Vorabversion (§11.3)
```

Strikter §9-Parser — führende Nullen in numerischen Bezeichnern werden
zurückgewiesen. Vollständige §11-Totalordnung: Major/Minor/Patch →
Vorabversion-vs-Release → numerisch < alphanumerisch → weniger Bezeichner
< mehr bei gleichem gemeinsamen Präfix. Build-Metadaten werden bei der
Präzedenz ignoriert (§10).

### `glob` — Musterabgleich im Shell-Stil {#glob-shell-style-pattern-matching}

```verum
glob.matches("src/**/*.rs", "src/foo/bar.rs")    // true
glob.matches("*.rs", "src/lib.rs")               // false — * überschreitet / nicht

let pat = glob.compile("target/**")?;
pat.matches_path("target/debug/verum")           // true
```

| Form | Passt auf |
| ---- | ------- |
| `*` | Folge von Nicht-Trennzeichen |
| `**` | beliebige Anzahl von Pfadsegmenten |
| `?` | einzelnes Nicht-Trennzeichen |
| `[abc]` / `[a-z]` / `[!abc]` | Klasse / Bereich / negiert |
| `\c` | literales `c` |

`**` folgt `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — der
Bazel- / Cargo- / Jest- / `.gitignore`-Konvention.

---

## Siehe auch {#see-also}

- **[collections](/de/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/de/docs/stdlib/text)** — `Text` (UTF-8-String), `Char`, Formatierer, Regex, getaggte Literale.
- **[mem](/de/docs/stdlib/mem)** — CBGR-Allokator und die Implementierung unter `Heap` / `Shared`.
- **[sync](/de/docs/stdlib/sync)** — threadsichere Entsprechungen zu `Cell`, Atomics, `Mutex`, `RwLock`.
- **[Sprache → Muster](/de/docs/language/patterns)** — Mustersyntax für die Verwendung mit `Maybe` / `Result`.
- **[Sprache → Fehlerbehandlung](/de/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
---
sidebar_position: 3
title: Bewährte Praktiken
description: Muster, auf die sich die Standardbibliothek und produktiver Verum-Code einpendeln.
locale: "de"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/de/docs/guides/best-practices"
---

# Bewährte Praktiken {#best-practices}

Idiome und Strukturierungsprinzipien, auf die sich erfahrene Anwender einpendeln.
Kurz, meinungsstark und mit Begründung.

## Schnellstart {#quick-start}

Modellieren Sie Grenzinvarianten mit einer kleinen Verfeinerung (`PositiveLimit`),
geben Sie einen typisierten Domänenfehler-Summentyp (`ParseFailure`) zurück und
behandeln Sie Fehler explizit, ohne zu paniken:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Vom Problem zum Verum-Idiom {#problem-to-idiom}

| Problem | Idiomatisches Verum-Konstrukt | Mehr erfahren |
|---|---|---|
| Domäneninvarianten an Grenzen durchsetzen | Verfeinerungstypen (`Int { self > 0 }`) + Newtypes | [Kochbuch → Verfeinerungen](/de/docs/cookbook/refinements) |
| Typisierte Fehler sauber propagieren | `Result<T, E>` + `?` + `throws(...)` | [Sprache → Fehlerbehandlung](/de/docs/language/error-handling) |
| Austauschbare DB / Logger / Clock injizieren | `context` + `using [...]` + `provide` | [Sprache → Kontextsystem](/de/docs/language/context-system) |
| Nebenläufige Tasks mit garantierter Bereinigung ausführen | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/de/docs/stdlib/async) |
| Gemeinsamen Zustand ohne Lifetimes sicher halten | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Kochbuch → Referenzen](/de/docs/cookbook/references) |
| Gesetze & Randfälle systematisch testen | `@test`, `@test_case`, `@property` unter `tests/` | [Tooling → Testen](/de/docs/tooling/testing) |
| Kritische Invarianten erschöpfend beweisen | `requires` / `ensures` / `invariant` + `verum verify` | [Verifikation → Verträge](/de/docs/verification/contracts) |

## Erst die Domäne modellieren, dann die Daten {#model-your-domain-then-your-data}

Verum bietet Verfeinerungstypen, Summentypen, Records und Newtypes.
Nutzen Sie sie in genau dieser Reihenfolge, wenn Sie eine neue Domäne gestalten.

1. **Verfeinerungstypen** erfassen Invarianten:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Summentypen** erfassen Alternativen, die erschöpfend behandelt werden müssen:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Records** bündeln benannte Felder:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Newtypes** unterscheiden strukturell identische Primitiven:
   `type UserId is (Int) { self > 0 };`.

Greifen Sie nicht zu einem schlichten `Int` / `Text`, wenn ein Newtype angebracht ist.

## Ungültige Zustände undarstellbar machen {#make-invalid-states-unrepresentable}

Der Compiler kann nur Fehler verhindern, die Sie im Typsystem ausgedrückt haben. Tauschen Sie
defensive Laufzeitprüfungen gegen eine Kodierung auf Typebene:

```verum
// Schwach — jeder Aufrufer muss daran denken zu prüfen
fn process(user: User, is_authenticated: Bool) { ... }

// Stark — der Typ sagt aus, dass die Prüfung stattgefunden hat
fn process(user: AuthenticatedUser) { ... }
```

## Verfeinerungen klein halten {#keep-refinements-small}

Ein kurzes, entscheidbares Prädikat kostet den SMT-Solver Millisekunden; ein
komplexes mit Quantoren, String-Manipulation und parameterübergreifenden
Referenzen kann Sekunden kosten. Wenn eine Verfeinerung wächst, extrahieren Sie ein benanntes
reines Hilfsprädikat — das ermöglicht die Wiederverwendung von Beweisfragmenten und beschleunigt den Solver.

## Mit `@verify(static)` starten und aufrüsten, wo es sich lohnt {#start-with-verify-static-upgrade-where-it-pays}

Die Profile `application` und `systems` verwenden standardmäßig `@verify(runtime)`
(und `[verify].default_strategy` ist beim Aufruf von `verum verify` standardmäßig
auf `"formal"` gesetzt), aktivieren Sie also `@verify(static)` dort, wo Sie schnelle
Datenfluss-/CBGR-Prüfungen zur Kompilierzeit ohne SMT wünschen. Greifen Sie zu
`@verify(formal)` bei Funktionen, deren Verträge tatsächlich über Werte
argumentieren, und nutzen Sie `@verify(thorough)` für sicherheitskritischen Code:
Kryptografie, Protokollinvarianten und Kernel.

## Strukturierte Nebenläufigkeit bevorzugen {#prefer-structured-concurrency}

Jedes `spawn`, das vor der Rückkehr des Aufrufers enden soll, gehört
in eine `nursery`. Fire-and-forget-Tasks (Metrik-Publisher,
langlebige Schleifen) gehören unter einen `Supervisor`. Ein nacktes `spawn` ist für
sehr kurzlebige „führ das jetzt aus, wir kümmern uns nicht weiter“-Aufgaben gedacht.

## Kontexte zum Teil der Typsignatur machen {#make-contexts-part-of-the-type-signature}

Wenn Ihre Funktion `Database` nutzt, sagen Sie es: `using [Database]`. Verstecken Sie es
nicht hinter einer „globalen Konfiguration“. Der Compiler propagiert die
Deklaration über `spawn` und `.await` hinweg; Tests können einen Mock über `provide`
bereitstellen, ganz ohne Mocking-Framework.

Gruppieren Sie häufige Mengen mit `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## `&T` gegenüber `&checked T` gegenüber `&unsafe T` bevorzugen {#prefer-t-to-checked-t-to-unsafe-t}

- **Standardmäßig `&T`.** Die Escape-Analyse stuft die meisten davon automatisch hoch.
- **Fordern Sie `&checked T` explizit an**, wenn selbst eine `< 15 ns`-CBGR-Prüfung ins Gewicht fällt und
  Sie vom Compiler den Beweis wollen, dass die Prüfung entfallen kann.
- **Greifen Sie nur zu `&unsafe T`**, wenn Sie FFI oder Primitiven benötigen; versehen
  Sie es mit einem `// SAFETY: ...`-Kommentar.

## `Result<T, E>` zurückgeben, mit `?` propagieren {#return-result-propagate-with}

Lösen Sie bei behebbaren Fehlern keine Panic aus. Eine Bibliothek, die bei ungültiger
Eingabe in eine Panic läuft, lässt sich schlechter komponieren als eine, die `Result` zurückgibt.

## Typisierte Fehler-Summentypen für Bibliotheksgrenzen verwenden {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Aufrufer können präzise mit `match` verzweigen; nachgelagerte Änderungen brechen
die Fehlerbehandlung an Aufrufstellen nicht.

## `Maybe` gegenüber Sentinel-Werten bevorzugen {#embrace-maybe-over-sentinel-values}

`Maybe.None` ist klarer als `-1`, `""` oder `List.new()` als
Platzhalterwerte. Der Compiler erzwingt die Behandlung; Sentinels veralten.

## Funktionen kurz halten; konsequent extrahieren {#keep-functions-short-extract-ruthlessly}

Verums ausführliche Typsignaturen machen lange Funktionen schmerzhaft. Das ist
ein Feature — es drängt Sie zu kleinen, komponierbaren Einheiten. Zielen Sie auf
Funktionen mit offensichtlichen Verträgen; lassen Sie das Typsystem sie dokumentieren.

## Iteratoren gegenüber indexbasierten Schleifen bevorzugen {#prefer-iterators-to-index-based-loops}

```verum
// Nicht so
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Besser so
for x in xs.iter() {
    process(x);
}
```

Iteratoren lassen sich komponieren, sind grenzwertgeprüft und ermöglichen parallele / verzögerte
Varianten ohne Refactoring.

## `@test`-Suiten unter `tests/` organisieren {#write-test-near-the-code-under-test}

`verum test` erkennt Top-Level-Funktionen mit `@test`, `@test_case` und
`@property` rekursiv in `.vr`-Dateien unter `tests/` (Inline-Module mit
`@cfg(test)` in `src/` werden von `verum test` nicht erkannt). Spiegeln Sie
Ihre `src/`-Modulstruktur innerhalb von `tests/` — zum Beispiel `src/date.vr`
gepaart mit `tests/date_test.vr` —, damit Unit-Tests leicht auffindbar bleiben,
ohne reine Test-Helfer mit Produktivquellen zu vermischen.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Property-Tests für alles Algebraische {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verums Test-Runner bringt ein integriertes Property-Based-Testing mit. Nutzen Sie es für
Datenstrukturinvarianten, Parser-Roundtrips und alles andere,
dessen Spezifikation eine mathematische Identität ist.

## Fokus bei `@bench`-Harnesses bewahren {#keep-bench-harnesses-focused}

`verum bench` erkennt nullstellige `@bench`-Funktionen unter `benches/`,
`tests/` und `src/` (die Ablage in `benches/` trennt das Benchmark-Setup vom
Bibliothekscode):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Führen Sie sie mit `verum bench` aus. Halten Sie Benchmarks aussagekräftig: Vergleichen Sie keinen
konstruktorlastigen Code, es sei denn, genau das wollen Sie messen.

## Dokumentation ist ein erstklassiges Lieferobjekt {#documentation-is-a-first-class-deliverable}

`///` an jedem `public`-Element. Fügen Sie ein kurzes Beispiel hinzu, wenn die Signatur
nicht selbsterklärend ist. Der Dokumentationsgenerator (`verum doc`) extrahiert diese in
eine navigierbare Website.

## Ein Cog organisieren {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # Öffentliche API-Reexporte
│   ├── types.vr           # Kerntypen
│   ├── parser.vr          # Ein Konzept pro Datei
│   ├── serde.vr
│   └── internal/          # Nicht-öffentliche Hilfsfunktionen
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Benennungsoberfläche — in Reihenfolge {#naming-surface-in-order}

1. **Substantive** — `User`, `Request`, `Connection`.
2. **Adjektive** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verben** — `process`, `validate`, `connect`.
4. **Adverbien** (selten) — `eagerly_collect`, `lazily_map`. Nur wenn
   es sowohl eine günstige als auch eine teure Variante gibt, die beide erhaltenswert sind.

## Nicht überparametrisieren {#don-t-over-parameterise}

Eine Funktion, die `Collection<Display + Hash + Ord>` entgegennimmt, tut wahrscheinlich
zu viel. Neigen Sie zu konkreten Typen, bis sich die Polymorphie
bezahlt macht. Fügen Sie Generics erst hinzu, wenn Sie zwei konkrete Aufrufer haben.

## Nach dem Profiling optimieren {#optimise-after-profiling}

`verum profile` und `verum bench` sind Ihre verlässlichen Quellen. Optimieren Sie
nicht von Hand vor dem Messen — die CBGR-Escape-Analyse ist überraschend
gut, und LLVM noch besser. Die Kombination schlägt oft handgeschriebenen
„schnellen“ Code.

## Siehe auch {#see-also}

- **[Styleguide](/de/docs/guides/style-guide)** — die Regeln auf niedrigerer
  Ebene.
- **[Verfeinerungsmuster](/de/docs/cookbook/refinements)**.
- **[Nursery](/de/docs/cookbook/nursery)**.

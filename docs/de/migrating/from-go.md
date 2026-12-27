---
sidebar_position: 3
title: Von Go
description: "Für Go-Entwickler — Übertragung von Idiomen nach Verum."
locale: "de"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/de/docs/migrating/from-go"
---

# Migration von Go {#migrating-from-go}

Go und Verum teilen die Vorliebe für einen schlanken Kern und explizite
Abhängigkeiten. Auf der Achse des Typsystems geht Verum jedoch weiter
(Generics sind erstklassig, Summentypen sind nativ unterstützt, Fehler
sind Werte – nur besser).

:::tip{title="Die ersten 5 Compilerfehler, auf die Go-Entwickler stoßen"}
1. **String-Literale vs. `&Text` (`E400`):** `"hello"` hat den Typ `Text`; übergeben Sie `&"hello"`, wenn eine Funktion `&Text` erwartet.
2. **Keine impliziten Nullwerte oder `nil`:** Initialisieren Sie jedes Record-Feld explizit, und modellieren Sie fehlende Werte mit `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Reservierte kurze Wörter (`E071`):** Namen wie `view`, `checked`, `is` und `match` können nicht als lokale Variablenbezeichner verwendet werden.
4. **Explizite Fehler- & Abhängigkeitssignaturen:** Propagieren Sie Fehler mit `?` auf `Result<T, E>` und deklarieren Sie Laufzeitabhängigkeiten über `using [Logger, Database]` statt versteckter Globals.
5. **Testen & Verifikation:** Legen Sie `@test`-Funktionen in `tests/*.vr` ab (`verum test`), und führen Sie `verum verify` aus, um Verfeinerungs- und Vertragsklauseln zu beweisen.
:::

## Schnellstart {#quick-start}

Führen Sie dieses Beispiel aus, um Verums Summentypen, `Result<T, E>` und erschöpfendes `match` mit Gos `(T, error)`-Rückgabewerten zu vergleichen:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Kurzreferenz {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (benannter Typ) | `type MyInt is (Int);` (Newtype) |
| `[]T`, Slice | `List<T>` — dynamisch; `&[T]` entliehener Slice |
| `[N]T`, Array | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (gepuffert) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (ungepuffert) | am nächsten kommt `bounded<T>(1)` — die Kapazität muss positiv sein |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (Schlüsselwort-Ausdruck) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | Task-Abbruch über `nursery` |
| `defer` | `defer` (identisch); + `errdefer` für Bereinigung nur im Fehlerfall |
| `panic` / `recover` | `panic` / `recover`-Block innerhalb von `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | `?`-Operator |
| `errors.Is` / `errors.As` | Pattern Matching auf Fehler-Summentypen |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | `f"..."`-Formatliteral |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | Modulpfad wird durch die Verzeichnisstruktur bestimmt |
| `unsafe.Pointer` | `&unsafe T` oder `*const Byte` |

---

## Structs & Interfaces {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**Explizites `implement`** — Verum erfüllt Interfaces nicht automatisch
anhand der Methodensignatur (Method-Set-Shape). Das fängt Tippfehler ab,
dokumentiert die Absicht und macht das Tooling drastisch schneller.

---

## Summentypen (was Go fehlt) {#sum-types-the-thing-go-lacks}

In Go werden Tagged Unions über Interfaces oder `interface{}`-Payloads
simuliert. In Verum sind sie erstklassig:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

Match ist **erschöpfend** — der Compiler weist nicht-erschöpfende
`match`-Ausdrücke zurück.

---

## Goroutines → Tasks {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` gibt ein `JoinHandle<T>` zurück (vergleichbar mit einem
gepufferten Go-Channel der Größe 1), auf das Sie mit `.await` warten
können — wobei sowohl der Rückgabewert als auch Panic-Informationen
erhalten bleiben.

### Strukturierte Nebenläufigkeit {#structured-concurrency}

Das ist das größte Upgrade. Gos `go f()` besitzt Fire-and-Forget-Semantik;
Verums `nursery` begrenzt Task-Lebensdauern:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garantiert: Jeder gestartete Task ist an dieser Stelle abgeschlossen.
}
```

Kein „Context-Plumbing“ — der Abbruch propagiert automatisch durch den
`nursery`-Gültigkeitsbereich.

---

## Channels {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

Anders als in Go sind die blockierende und die aussetzende Form
UNTERSCHIEDLICHE METHODEN — nichts ist implizit async. `send` / `recv`
blockieren den Thread so, wie eine Go-Channel-Operation eine Goroutine
blockiert; `send_async(v).await` und `recv_fut().await` sind stattdessen
die Formen, die an den Executor abgeben:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Die Konstruktoren:

- MPSC — `bounded<T>(N)` begrenzt, `channel<T>()` unbegrenzt. Beide
  liefern `(Sender<T>, Receiver<T>)` zurück; `bounded_channel` und
  `unbounded_channel` sind Aliase.
- Fan-out — `broadcast_channel<T>(N)` liefert
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` gibt
  weitere Empfänger heraus.
- Einmalig — `oneshot<T>()` liefert
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Fehler sind Werte {#errors-are-values}

Kein `err != nil`. Verwenden Sie `Result<T, E>`:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file wird am Ende des Gültigkeitsbereichs automatisch gedroppt (und damit geschlossen).
```

Das `?` übernimmt die Arbeit. Für Ressourcenbereinigung, die im
Fehlerfall nicht ausgelöst werden soll: `defer`. Bereinigung nur im
Fehlerfall: `errdefer`.

---

## Fehlertypen {#error-types}

```go
// Go: String-typisiert oder Type-Switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: Match auf dem Fehler-Summentyp
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Generics {#generics}

Go-Generics (ab 1.18) ähneln denen von Verum. Unterschiede:

- Bound-Syntax: `T Comparable` → `T: Eq + Ord`.
- Negative Bounds: `T: Send + !Sync` — kein Go-Äquivalent.
- Höherstufige Typen (Higher-kinded): `<F<_>: Functor>` — kein Go-Äquivalent.
- Assoziierte Typen: in Verum erstklassig.

---

## Pakete {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implizit — durch das Verzeichnis bestimmt |
| `import "foo/bar"` | `mount foo.bar` |
| `init()`-Funktionen | Explizite Init-Funktion aus `main()` aufrufen (oder verzögertes `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (akzeptiert auch `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / Lockfile-Auflösung bei `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Cogs (Verums Pakete) folgen der Orphan-Regel: Eine Implementierung
sollte in dem Cog liegen, das entweder das Protokoll oder den
implementierenden Typ definiert. Verwenden Sie Newtype-Wrapper für
Cog-übergreifenden Glue-Code. Überlappende Implementierungen ohne
`@specialize` werden im Standardmodus `strict` mit `error<E405>`
abgelehnt; nicht-überlappende Orphan-Implementierungen geben derzeit
eine `[coherence]`-Warnung aus.

---

## Kein `nil` {#no-nil}

`nil` existiert nicht. Verwenden Sie `Maybe<T>` für optionale Werte:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Konstruktionsbedingt keine `nil`-Pointer-Dereferenzierungen.

---

## Performance {#performance}

- **CBGR-Referenzen (Capability-basierte Generationenreferenzen; `< 15 ns`
  Design-Budget, typischerweise niedrige einstellige Nanosekunden pro Prüfung)**
  kosten etwa so viel wie ein Go-Bounds-Check — weitaus günstiger als ein
  Refcount-Bump. Die Escape-Analyse eliminiert die Prüfung vollständig
  für Referenzen, die zu `&checked T` hochgestuft werden können.
- **Native Binärdateien über LLVM** mit aggressiver Optimierung — zielt auf
  Parität zu nativem C.
- **Kein GC.** Speicherverwaltung über RAII + CBGR. Keine GC-Pausen.
- **`Mutex<T>` ist OS-basiert (Futex)**: `core.sync.mutex.Mutex<T>`
  blockiert den OS-Thread bei Konflikten (Contention), mit geringem
  Overhead ohne Konkurrenz und ohne Busy-Spinning. Halten Sie keinen
  `Mutex<T>`-Guard über `.await`-Punkte hinweg; nutzen Sie asynchrone
  Channels (`bounded<T>` / `channel<T>`) für nicht-blockierende
  Task-Koordination.

---

## Tooling {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Statische Data-Race-Prävention über CBGR, `&mut`-Exklusivität und `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (Linter-Suite) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (Compiler-Phasenzeitmessung und statisches CBGR-Kostenmodell) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (integriert) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instrumentiert Funktionszähler; Dateiexport noch nicht implementiert) |
| `delve` (Debugger) | `verum dap` (DAP-Server) |

---

## Tests {#testing}

Verums Testprimitive stecken in Attributen, nicht in Namenskonventionen:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Property-Tests sind erstklassig — kein `testing/quick`-Boilerplate,
kein `gopter`-Import:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Wichtige Unterschiede:

- **Kein `t *testing.T`-Parameter** — Assertions lösen ein Panic aus, der
  Runner fängt das Panic ab. Das Modell orientiert sich an libtest,
  nicht an `testing.T`.
- **`@test_case(args…)` statt tabellengetriebener Schleifen** — jede
  Zeile wird zu einem eigenen Testeintrag (`name[0]`, `name[1]`, …),
  sodass ein Fehlschlag direkt auf den genauen Fall zeigt.
- **Tests liegen unter `tests/`**, nicht neben dem Produktivcode mit
  dem Suffix `_test.go`.
- **CI-Ausgabe**: `verum test --format junit | tap | sarif | json`
  wird integriert ausgeliefert. Kein Adapter im Stil von `gotestsum`.

Die vollständige Referenz finden Sie unter **[Tooling → Tests](/de/docs/tooling/testing)**;
die Schritt-für-Schritt-Anleitung unter **[Tutorials → Test-Walkthrough](/de/docs/tutorials/testing-walkthrough)**
spiegelt den testgetriebenen Entwicklungszyklus wider, den ein
Go-Entwickler erwartet.

---

## Häufige erste Stolpersteine {#common-first-pain-points}

1. **„Warum Protokolle statt Duck-Typing?“** — explizite `implement`-Blöcke
   machen die Absicht klar und fangen Tippfehler ab.
2. **„Wo ist `context.Context`?“** — nutzen Sie Verums Kontextsystem:
   `using [Logger, Database, Clock]` in der Signatur, `provide` beim
   Aufrufer. Kein Plumbing.
3. **„Wo ist `error` als zweiter Rückgabewert?“** — `Result<T, E>`
   ist ein einzelner Rückgabewert; `?` übernimmt die Fehlerweiterleitung.
4. **„Warum ist `Sender<T>` klonbar?“** — Verum-Channels sind MPSC
   (Multi-Producer, Single-Consumer); klonen Sie den Sender und behalten
   Sie den Empfänger. Gos Channels sind standardmäßig MPMC (ein anderer
   Kompromiss).

---

## Siehe auch {#see-also}

- **[Sprach-Tour](/de/docs/getting-started/tour)**
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** — Typen, die
  Domänenmodellierung für Sie übernehmen.
- **[Strukturierte Nebenläufigkeit](/de/docs/language/async-concurrency#nursery-structured-concurrency)**
  — der Teil, den Go über experimentelle Vorschläge nachrüstet; Verum
  hat ihn bereits.

---
sidebar_position: 3
title: Da Go
description: Per sviluppatori Go — mappatura degli idiomi verso Verum.
locale: "it"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/it/docs/migrating/from-go"
---

# Migrare da Go {#migrating-from-go}

Go e Verum condividono il gusto per nuclei essenziali e dipendenze esplicite.
Verum si spinge oltre sull'asse del sistema di tipi (i generici sono di prima
classe, i tipi somma sono reali, gli errori sono valori ma migliori).

:::tip{title="I primi 5 errori del compilatore che incontrano gli sviluppatori Go"}
1. **Letterali stringa vs `&Text` (`E400`):** `"hello"` ha tipo `Text`; passa `&"hello"` quando una funzione si aspetta `&Text`.
2. **Nessun valore zero implicito né `nil`:** inizializza esplicitamente ogni campo del record e modella i valori assenti con `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Parole brevi riservate (`E071`):** nomi come `view`, `checked`, `is` e `match` non possono essere usati come identificatori di variabili locali.
4. **Firme esplicite per errori e dipendenze:** propaga gli errori con `?` su `Result<T, E>` e dichiara le dipendenze a runtime tramite `using [Logger, Database]` anziché usare variabili globali nascoste.
5. **Test e verifica:** inserisci le funzioni `@test` in `tests/*.vr` (`verum test`) ed esegui `verum verify` per dimostrare le clausole di raffinamento e i contratti.
:::

## Avvio rapido {#quick-start}

Esegui questo esempio per confrontare i tipi somma di Verum, `Result<T, E>` e il `match` esaustivo con i valori restituiti `(T, error)` di Go:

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

## Riferimento rapido {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (tipo nominale) | `type MyInt is (Int);` (newtype) |
| `[]T`, slice | `List<T>` — dinamica; `&[T]` slice in prestito |
| `[N]T`, array | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (con buffer) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (senza buffer) | il più vicino è `bounded<T>(1)` — la capacità deve essere positiva |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (espressione con parola chiave) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | cancellazione dei task tramite `nursery` |
| `defer` | `defer` (uguale); + `errdefer` per la pulizia solo in caso di errore |
| `panic` / `recover` | blocco `panic` / `recover` dentro `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | operatore `?` |
| `errors.Is` / `errors.As` | pattern matching sui tipi somma di errore |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | letterale di formato `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | percorso del modulo determinato dalla struttura delle directory |
| `unsafe.Pointer` | `&unsafe T` o `*const Byte` |

---

## Struct e interfacce {#structs-interfaces}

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

**`implement` esplicito** — Verum non soddisfa automaticamente le interfacce
in base alla forma dell'insieme dei metodi. Questo intercetta gli errori di
battitura, documenta l'intento e rende gli strumenti di analisi notevolmente
più veloci.

---

## Tipi somma (ciò che manca a Go) {#sum-types-the-thing-go-lacks}

In Go, le unioni con tag vengono simulate con interfacce o payload
`interface{}`. In Verum sono di prima classe:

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

Il `match` è **esaustivo** — il compilatore rifiuta un `match` non esaustivo.

---

## Goroutine → task {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` restituisce un `JoinHandle<T>` (simile a un canale Go con buffer di
1 valore) su cui è possibile chiamare `.await` — recuperando sia il valore
sia eventuali informazioni di panic.

### Concorrenza strutturata {#structured-concurrency}

Questo è il miglioramento più grande. `go f()` di Go ha una semantica
fire-and-forget; `nursery` di Verum delimita il ciclo di vita dei task:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garantito: ogni task avviato è terminato a questo punto.
}
```

Nessun passaggio manuale di `context` — la cancellazione si propaga
automaticamente attraverso l'ambito della `nursery`.

---

## Canali {#channels}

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

A differenza di Go, la forma bloccante e la forma sospensiva sono METODI
DIVERSI — nulla è implicitamente asincrono. `send` / `recv` bloccano il
thread esattamente come un'operazione su un canale Go blocca una goroutine;
`send_async(v).await` e `recv_fut().await` sono invece le forme che cedono
il controllo all'esecutore:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

I costruttori:

- MPSC — `bounded<T>(N)` limitato, `channel<T>()` illimitato. Entrambi
  restituiscono `(Sender<T>, Receiver<T>)`; `bounded_channel` e
  `unbounded_channel` sono alias.
- Fan-out — `broadcast_channel<T>(N)` fornisce
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` rilascia
  ulteriori ricevitori.
- Monouso — `oneshot<T>()` fornisce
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

## Gli errori sono valori {#errors-are-values}

Niente `err != nil`. Usa `Result<T, E>`:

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
// file viene rilasciato automaticamente (chiudendolo) alla fine dello scope.
```

L'operatore `?` fa tutto il lavoro. Per la pulizia di risorse che non deve
essere eseguita in caso di errore: `defer`. Per la pulizia solo in caso di
errore: `errdefer`.

---

## Tipi di errore {#error-types}

```go
// Go: basato su stringhe o type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: match sul tipo somma di errore
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Generici {#generics}

I generici di Go (1.18+) sono vicini a quelli di Verum. Differenze:

- Sintassi dei vincoli: `T Comparable` → `T: Eq + Ord`.
- Vincoli negativi: `T: Send + !Sync` — nessun equivalente in Go.
- Higher-kinded: `<F<_>: Functor>` — nessun equivalente in Go.
- Tipi associati: di prima classe in Verum.

---

## Pacchetti {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implicito — determinato dalla directory |
| `import "foo/bar"` | `mount foo.bar` |
| funzioni `init()` | Funzione init esplicita chiamata da `main()` (o `OnceLock<T>` lazy) |
| `go.mod` | `Verum.toml` (accetta anche `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / risoluzione del lockfile su `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

I cog (i pacchetti di Verum) seguono la regola degli orfani (orphan rule):
un'implementazione deve risiedere nel cog che definisce il protocollo oppure
il tipo che lo implementa. Usa wrapper newtype per il codice di raccordo tra
cog diversi. Le implementazioni sovrapposte prive di `@specialize` vengono
rifiutate con `error<E405>` sotto la coerenza `strict` predefinita; le
implementazioni orfane non sovrapposte emettono attualmente un avviso
`[coherence]`.

---

## Niente `nil` {#no-nil}

`nil` non esiste. Usa `Maybe<T>` per i valori opzionali:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Nessuna dereferenziazione di puntatori `nil` per costruzione.

---

## Prestazioni {#performance}

- **I riferimenti CBGR (budget di progetto < 15 ns, tipicamente pochi
  nanosecondi per controllo)** hanno all'incirca il costo di un controllo dei
  limiti in Go — molto più economici rispetto all'incremento di un contatore di
  riferimenti. L'analisi di escape elimina completamente il controllo per i
  riferimenti che possono essere promossi a `&checked T`.
- **Binari nativi tramite LLVM** con ottimizzazione aggressiva — con obiettivo
  di parità con C nativo.
- **Niente GC.** Gestione della memoria tramite RAII + CBGR. Nessuna pausa GC.
- **`Mutex<T>` si appoggia al sistema operativo (futex)**:
  `core.sync.mutex.Mutex<T>` blocca il thread del sistema operativo in caso di
  contesa, con overhead ridotto in assenza di contesa e senza busy-spinning.
  Evita di trattenere una guardia di `Mutex<T>` oltre i punti `.await`; usa
  i canali asincroni (`bounded<T>` / `channel<T>`) per il coordinamento non
  bloccante tra task.

---

## Strumenti {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Prevenzione statica delle data race tramite CBGR, esclusività `&mut` e `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (suite di linting) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (tempi delle fasi di compilazione e modello statico dei costi CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (integrato) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (strumenta i contatori delle funzioni; esportazione su file non ancora implementata) |
| `delve` (debugger) | `verum dap` (server DAP) |

---

## Testing {#testing}

Le primitive di test di Verum vivono negli attributi, non nelle convenzioni
sui nomi:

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

I test basati su proprietà sono di prima classe — niente boilerplate di
`testing/quick`, nessun import di `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Differenze notevoli:

- **Nessun parametro `t *testing.T`** — le asserzioni vanno in panic, il
  runner intercetta il panic. Il modello segue l'impostazione di libtest,
  non quella di `testing.T`.
- **`@test_case(args…)` invece di cicli guidati da tabelle** — ogni riga
  diventa una voce di test distinta (`name[0]`, `name[1]`, …) così un
  fallimento punta al caso esatto.
- **I test risiedono sotto `tests/`**, non accanto al codice di produzione
  con suffisso `_test.go`.
- **Output per la CI**: `verum test --format junit | tap | sarif | json`
  è già integrato. Nessun adattatore in stile `gotestsum`.

Il riferimento completo si trova in **[Strumenti → Testing](/it/docs/tooling/testing)**;
la guida passo-passo in **[Tutorial → Guida pratica al testing](/it/docs/tutorials/testing-walkthrough)**
rispecchia il ciclo guidato dai test che uno sviluppatore Go si aspetta.

---

## Primi punti critici comuni {#common-first-pain-points}

1. **"Perché i protocolli e non il duck typing?"** — blocchi `implement`
   espliciti chiariscono l'intento e intercettano gli errori di battitura.
2. **"Dov'è `context.Context`?"** — usa il sistema di contesti di Verum:
   `using [Logger, Database, Clock]` nella firma, `provide` lato chiamante.
   Nessun passaggio manuale.
3. **"Dov'è `error` come secondo valore di ritorno?"** — `Result<T, E>` è
   un singolo valore di ritorno; `?` gestisce la propagazione dell'errore.
4. **"Perché `Sender<T>` è clonabile?"** — i canali Verum sono MPSC
   (multi-producer, single-consumer); clona il mittente, mantieni il
   ricevitore. I canali di Go sono MPMC per impostazione predefinita (un
   compromesso diverso).

---

## Vedi anche {#see-also}

- **[Tour del linguaggio](/it/docs/getting-started/tour)**
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — tipi
  che modellano il dominio al posto tuo.
- **[Concorrenza strutturata](/it/docs/language/async-concurrency#nursery-structured-concurrency)**
  — ciò che Go sta aggiungendo tramite proposte sperimentali; Verum ce l'ha già.

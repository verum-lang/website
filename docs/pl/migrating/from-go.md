---
sidebar_position: 3
title: Z Go
description: "Dla programistów Go — mapowanie idiomów na Verum."
locale: "pl"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/pl/docs/migrating/from-go"
---

# Migracja z Go {#migrating-from-go}

Go i Verum łączą upodobanie do małego rdzenia języka oraz jawnych zależności.
Verum idzie dalej na osi systemu typów (typy generyczne są obywatelami pierwszej kategorii,
typy sumaryczne są prawdziwe, a błędy są wartościami — tylko lepiej).

:::tip{title="Pierwsze 5 błędów kompilatora, na które trafiają programiści Go"}
1. **Literały łańcuchowe a `&Text` (`E400`):** `"hello"` ma typ `Text`; przekaż `&"hello"`, gdy funkcja oczekuje `&Text`.
2. **Brak niejawnych wartości zerowych ani `nil`:** inicjalizuj jawnie każde pole rekordu, a brakujące wartości modeluj przez `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Zarezerwowane krótkie słowa (`E071`):** nazwy takie jak `view`, `checked`, `is` oraz `match` nie mogą być używane jako identyfikatory zmiennych lokalnych.
4. **Jawne sygnatury błędów i zależności:** propaguj błędy operatorem `?` na `Result<T, E>` i deklaruj zależności czasu wykonania przez `using [Logger, Database]` zamiast ukrytych zmiennych globalnych.
5. **Testowanie i weryfikacja:** umieszczaj funkcje `@test` w `tests/*.vr` (`verum test`) i uruchamiaj `verum verify`, aby dowodzić klauzul uściśleń i kontraktów.
:::

## Szybki start {#quick-start}

Uruchom ten przykład, aby porównać typy sumaryczne, `Result<T, E>` i wyczerpujące dopasowanie `match` w Verum z parami zwracanymi `(T, error)` w Go:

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

## Szybkie zestawienie {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (typ nazwany) | `type MyInt is (Int);` (nowy typ — newtype) |
| `[]T`, wycinek (slice) | `List<T>` — dynamiczna; `&[T]` pożyczony wycinek |
| `[N]T`, tablica | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (buforowany) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (niebuforowany) | najbliższy odpowiednik to `bounded<T>(1)` — pojemność musi być dodatnia |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (wyrażenie kluczowe) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | anulowanie zadań przez `nursery` |
| `defer` | `defer` (tak samo); + `errdefer` do sprzątania wyłącznie przy błędzie |
| `panic` / `recover` | `panic` / blok `recover` wewnątrz `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | operator `?` |
| `errors.Is` / `errors.As` | dopasowanie wzorca do typów sumarycznych błędów |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | literał formatujący `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | ścieżka modułu określona przez strukturę katalogów |
| `unsafe.Pointer` | `&unsafe T` lub `*const Byte` |

---

## Struktury i interfejsy {#structs-interfaces}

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

**Jawne `implement`** — Verum nie spełnia interfejsów automatycznie na podstawie
zestawu metod. Pozwala to wyłapać literówki, dokumentuje intencję i sprawia, że
narzędzia są dramatycznie szybsze.

---

## Typy sumaryczne (to, czego brakuje w Go) {#sum-types-the-thing-go-lacks}

W Go unie z etykietą symuluje się za pomocą interfejsów lub wartości `interface{}`.
W Verum są one obywatelami pierwszej kategorii:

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

Dopasowanie jest **wyczerpujące** — kompilator odrzuca niewyczerpujące `match`.

---

## Gorutyny → zadania {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` zwraca `JoinHandle<T>` (jak buforowany kanał Go o rozmiarze 1 wartości),
na którym możesz wywołać `.await` — odzyskując zarówno wartość, jak i informację o panice.

### Współbieżność strukturalna {#structured-concurrency}

To największe ulepszenie. `go f()` w Go ma semantykę „uruchom i zapomnij” (fire-and-forget);
`nursery` w Verum ogranicza czas życia zadań do zakresu:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ gwarancja: każde utworzone zadanie zakończyło się przed tym punktem.
}
```

Bez „przepychania kontekstu” — anulowanie propaguje się przez zakres `nursery`
automatycznie.

---

## Kanały {#channels}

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

W przeciwieństwie do Go forma blokująca i zawieszająca to RÓŻNE METODY —
nic nie jest niejawnie asynchroniczne. `send` / `recv` blokują wątek tak, jak
operacja na kanale Go blokuje gorutynę; `send_async(v).await` oraz
`recv_fut().await` to formy, które zamiast tego oddają sterowanie egzekutorowi:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Konstruktory:

- MPSC — `bounded<T>(N)` ograniczony, `channel<T>()` nieograniczony. Oba
  zwracają `(Sender<T>, Receiver<T>)`; `bounded_channel` i
  `unbounded_channel` to aliasy.
- Fan-out — `broadcast_channel<T>(N)` daje
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` udostępnia
  kolejnych odbiorców.
- Jednorazowy — `oneshot<T>()` daje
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

## Błędy są wartościami {#errors-are-values}

Żadnego `err != nil`. Używaj `Result<T, E>`:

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
// file zwalnia się automatycznie (co go zamyka) na końcu zakresu.
```

Operator `?` wykonuje całą pracę. Do sprzątania zasobów, które nie powinno
wykonać się w razie błędu: `defer`. Do sprzątania wyłącznie przy błędzie: `errdefer`.

---

## Typy błędów {#error-types}

```go
// Go: typowanie łańcuchami lub type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: dopasowanie do typu sumarycznego błędu
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Typy generyczne {#generics}

Typy generyczne w Go (1.18+) są bliskie tym w Verum. Różnice:

- Składnia ograniczeń: `T Comparable` → `T: Eq + Ord`.
- Ograniczenia negatywne: `T: Send + !Sync` — brak odpowiednika w Go.
- Wyższego rzędu (higher-kinded): `<F<_>: Functor>` — brak odpowiednika w Go.
- Typy stowarzyszone: w Verum są obywatelami pierwszej kategorii.

---

## Pakiety {#packages}

| Go | Verum |
|---|---|
| `package foo` | Niejawne — określane przez katalog |
| `import "foo/bar"` | `mount foo.bar` |
| funkcje `init()` | Jawna funkcja inicjalizująca wywoływana z `main()` (lub leniwy `OnceLock<T>`) |
| `go.mod` | `Verum.toml` (akceptuje także `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / rozwiązywanie pliku blokady przy `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Kogi (pakiety w Verum) podlegają zasadzie sierot (orphan rule): implementacja
powinna znajdować się w kogu definiującym albo protokół, albo
implementowany typ. Używaj opakowań newtype do łączenia różnych kogów. Nakładające się
implementacje bez `@specialize` są odrzucane błędem `error<E405>`
przy domyślnej ścisłej (`strict`) spójności; nienakładające się osierocone implementacje
obecnie emitują ostrzeżenie `[coherence]`.

---

## Brak `nil` {#no-nil}

`nil` nie istnieje. Dla wartości opcjonalnych używaj `Maybe<T>`:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Brak dereferencji wskaźnika `nil` już z samej konstrukcji języka.

---

## Wydajność {#performance}

- **Referencje CBGR (< 15 ns budżetu projektowego, zazwyczaj pojedyncze nanosekundy
  na sprawdzenie)** kosztują mniej więcej tyle, co sprawdzenie granic tablicy
  w Go — znacznie taniej niż podbicie licznika referencji. Analiza ucieczki
  (escape analysis) całkowicie eliminuje sprawdzenie dla referencji, które
  można awansować do `&checked T`.
- **Natywne binaria przez LLVM** z agresywną optymalizacją — celujące w parytet
  wydajnościowy z natywnym C.
- **Brak GC.** Zarządzanie pamięcią przez RAII + CBGR. Brak pauz GC.
- **`Mutex<T>` oparty na systemie operacyjnym (futex)**: `core.sync.mutex.Mutex<T>` blokuje
  wątek systemu operacyjnego przy rywalizacji, zapewniając niski narzut bez rywalizacji i brak
  aktywnego oczekiwania (busy-spinning). Unikaj trzymania strażnika `Mutex<T>` przez punkty
  `.await`; do nieblokującej koordynacji zadań używaj kanałów asynchronicznych (`bounded<T>` / `channel<T>`).

---

## Narzędzia {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Statyczne zapobieganie wyścigom danych dzięki CBGR, wyłączności `&mut` oraz `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (zestaw linterów) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (czasowanie faz kompilatora i statyczny model kosztów CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (wbudowane) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instrumentuje liczniki funkcji; eksport do pliku nie jest jeszcze zaimplementowany) |
| `delve` (debugger) | `verum dap` (serwer DAP) |

---

## Testowanie {#testing}

Prymitywy testujące w Verum żyją w atrybutach, a nie w konwencjach
nazewnictwa:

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

Testy oparte na własnościach (property tests) są obywatelami pierwszej kategorii — bez szablonowego kodu `testing/quick`,
bez importowania `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Istotne różnice:

- **Brak parametru `t *testing.T`** — asercje wywołują panikę, a środowisko uruchomieniowe
  przechwytuje panikę. Model jest wzorowany na libtest, a nie na `testing.T`.
- **`@test_case(args…)` zamiast pętli sterowanych tabelą** — każdy wiersz
  staje się własnym wpisem testowym (`name[0]`, `name[1]`, …), dzięki czemu porażka
  wskazuje dokładny przypadek.
- **Testy znajdują się w katalogu `tests/`**, a nie obok kodu produkcyjnego z
  przyrostkiem `_test.go`.
- **Wyjście dla CI**: `verum test --format junit | tap | sarif | json`
  jest wbudowane. Nie potrzeba adapterów w stylu `gotestsum`.

Pełna dokumentacja znajduje się w **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**;
przewodnik krok po kroku w **[Samouczki → Przewodnik po testowaniu](/pl/docs/tutorials/testing-walkthrough)**
odzwierciedla pętlę test-driven, jakiej oczekiwałby programista Go.

---

## Najczęstsze początkowe trudności {#common-first-pain-points}

1. **„Dlaczego protokoły zamiast duck typingu?”** — jawne bloki `implement`
   jasno wyrażają intencję i wyłapują literówki.
2. **„Gdzie jest `context.Context`?”** — użyj systemu kontekstów w Verum:
   `using [Logger, Database, Clock]` w sygnaturze, `provide` po stronie
   wywołującego. Żadnego ręcznego przekazywania.
3. **„Gdzie jest `error` jako druga zwracana wartość?”** — `Result<T, E>`
   jest pojedynczą zwracaną wartością; `?` obsługuje propagację błędów.
4. **„Dlaczego `Sender<T>` można klonować?”** — kanały w Verum są typu MPSC
   (wielu producentów, jeden konsument); klonujesz nadawcę, zachowujesz
   odbiorcę. Kanały Go są domyślnie MPMC (inny kompromis projektowy).

---

## Zobacz także {#see-also}

- **[Przegląd języka](/pl/docs/getting-started/tour)**
- **[Typy uściślające](/pl/docs/language/refinement-types)** — typy, które
  wykonują modelowanie dziedziny za Ciebie.
- **[Współbieżność strukturalna](/pl/docs/language/async-concurrency#nursery-structured-concurrency)**
  — element, który Go dodaje poprzez eksperymentalne propozycje; Verum ma go już teraz.

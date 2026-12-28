---
sidebar_position: 8
title: Funkcje wbudowane
description: "Autorytatywny rejestr dostarczanych przez kompilator funkcji wbudowanych, typów prymitywnych i konstrukcji językowych bez makr w języku Verum."
locale: "pl"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/pl/docs/reference/builtins"
---

# Funkcje wbudowane {#built-in-functions}

Verum nie ma **żadnych makr z przyrostkiem `!`**. Codzienne operacje, takie jak
`print`, `assert`, `panic` czy `join`, są wywoływane zwykłą składnią wywołania
funkcji, interpolacja ciągów znaków używa literałów `f"..."`, testy wzorców
używają operatora `is`, a metaprogramowanie czasu kompilacji używa prefiksu `@`
(`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Odniesienie do gramatyki (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## Wejście/wyjście {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Formatuje `value` i zapisuje je na standardowe wyjście, dodając znak nowej
linii. Użyj literału formatującego `f"..."`, gdy drukujesz wiele wartości lub
sformatowane pola:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` jest wbudowaną funkcją kompilatora posiadającą **własność obliczeniową**
`IO` czasu kompilacji (więc wywołanie jej wewnątrz `pure fn` jest odrzucane
w czasie kompilacji). **Nie** wymaga ona klauzuli kontekstowej czasu wykonania
`using [...]` — zadeklarowane przez użytkownika konteksty czasu wykonania
(`Logger`, `Database`, `Clock`, …) pozostają jawne poprzez `using [...]`
i `provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Zapisuje `value` na standardowe wyjście błędów. Podobnie jak `print`, posiada
własność obliczeniową `IO` i nie wymaga klauzuli kontekstowej `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Aby uzyskać uchwyty strumieni niższego poziomu (`stdout()`, `stderr()`,
`stdin()`, `read_line()`), zamontuj `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formatuje `value` przy użyciu jego implementacji `Debug`, zapisuje je na
standardowe wyjście błędów wraz ze znakiem nowej linii i zwraca `value`
bez zmian, dzięki czemu można je wstawić bezpośrednio w wyrażenie.
Eksportowane z `core.base.panic` i zawarte w `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Asercje {#assertions}

Asercje sprawdzają niezmienniki w czasie wykonania i w przypadku niepowodzenia
wywołują `panic`. W trybach `@verify(static)` lub `@verify(formal)` weryfikator
sprawdza je również statycznie, dzięki czemu możliwy do udowodnienia kontrprzykład
zostaje wykryty już w czasie kompilacji.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Wywołuje panikę, jeśli `condition` nie ma wartości `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Obie asercje obliczają `left`, a następnie `right`, po jednym razie każdą,
stosując to samo porównanie równości co `left == right`. `assert_eq` wywołuje
panikę, gdy wartości się różnią; `assert_ne` wywołuje panikę, gdy są równe.
Przekaż trzeci argument typu `Text`, aby nadpisać domyślny komunikat błędu.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identyczna z `assert` w kompilacjach debugowych i **całkowicie pomijana w
kompilacjach produkcyjnych (release)** (`verum build --release`) — sam warunek
nie jest obliczany, gdy asercje debugowe są wyłączone. Stosuj do kosztownego
sprawdzania niezmienników na gorących ścieżkach.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Moduł `core.base.panic` (reeksportowany w `core.prelude`) udostępnia także
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` oraz `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Oblicza `condition` w czasie kompilacji (zwijając literały, arytmetykę,
porównania, `offset_of(T, field)` oraz własności typów, takie jak `T.size`,
`T.alignment` i `T.stride`). W przypadku sukcesu nie emituje żadnego kodu
czasu wykonania, a w razie wartości `false` lub niemożności obliczenia w czasie
kompilacji przerywa kompilację błędem.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Przepływ sterowania {#control-flow}

Wbudowane funkcje przepływu sterowania zwracają **typ pusty / never** (`!`)
i posiadają własność obliczeniową `Divergent`. Kompilator traktuje wszelki kod
następujący po ich wywołaniu jako nieosiągalny.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Kończy bieżące zadanie lub proces z komunikatem błędu (formatowanym w razie
potrzeby przez `f"..."`). W hostowanym środowisku uruchomieniowym z włączonym
odwijaniem stosu (unwinding) paniki propagują się do otaczającego bloku `nursery`
lub granicy `catch_unwind`; w konfiguracjach bare-metal
(`@cfg(runtime = "embedded")` lub `@cfg(runtime = "no_runtime")`) `panic`
wywołuje wbudowaną procedurę obsługi paniki lub przerywa działanie.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Oznacza gałąź, dla której niezmienniki programu gwarantują, że nie może zostać
wykonana; w razie osiągnięcia w czasie wykonania wywołuje panikę.

```verum
match tag {
    Kind.Read  => handle_read(),
    Kind.Write => handle_write(),
    _ => unreachable(),
}
```

### `unimplemented` {#unimplemented}

```verum
fn unimplemented(msg: Text = "not implemented") -> !;
```

Wywołuje panikę z komunikatem `"not implemented"` (lub dostarczonym komunikatem).
Stosuj do zaślepek protokołów lub interfejsów celowo pozostawionych bez
implementacji.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Wywołuje panikę z domyślnym komunikatem `"not yet implemented"` (lub
dostarczonym komunikatem). Stosuj jako znacznik niedokończonej gałęzi podczas
prac programistycznych; `verum lint` flaguje pozostałe wywołania `todo()`.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Prymitywy asynchroniczne {#async-primitives}

Kombinatory asynchroniczne wymagają asynchronicznego kontekstu wykonania; zob.
[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency).
Gramatyka definiuje sześć wbudowanych nazw asynchronicznych (`join`, `try_join`,
`join_all`, `select_any`, `ready`, `pin`), wspieranych przez kompilator oraz
moduły `core.async` / `core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Wbudowana funkcja kompilatora obsługuje 2+ future; core.async eksportuje też join3, join4, join_all (join5 znajduje się w core.async.select).
```

`join(...)` jest obsługiwana przez kompilator jako **wariadyczna** funkcja
wbudowana: przyjmuje dwa lub więcej future, odpytuje je współbieżnie i zwraca
krotkę ich wyników o pasującej arności po zakończeniu każdego z nich (w
odróżnieniu od funkcji pomocniczych `join3` i `join4` o stałej arności
reeksportowanych przez `core.async` oraz `join5` w `core.async.select`).

```verum
async fn load_page() -> Page using [Http, Database] {
    let (hdr, body, footer) = join(
        fetch_header(),
        fetch_body(),
        fetch_footer(),
    ).await;
    Page { header: hdr, body, footer }
}
```

### `try_join` {#tryjoin}

```verum
async fn try_join<A, B, E,
    FA: Future<Output = Result<A, E>>,
    FB: Future<Output = Result<B, E>>>(
    fut_a: FA,
    fut_b: FB,
) -> Result<(A, B), E>;
```

Podobnie jak `join`, ale przerywa natychmiast przy pierwszym `Result.Err`.
Moduł `core.async.select` dostarcza także `try_join3` oraz `try_join_all`.

```verum
type QueryHandle is protocol {
    async fn rows(&self) -> Result<Int, Text>;
    async fn meta(&self) -> Result<Text, Text>;
};

async fn load_summary(db: &QueryHandle) -> Result<(Int, Text), Text> {
    let (rows, meta) = try_join(db.rows(), db.meta()).await?;
    Result.Ok((rows, meta))
}
```

### `join_all` {#joinall}

```verum
async fn join_all<T, F: Future<Output = T>>(futures: List<F>) -> List<T>;
```

Uruchamia dynamiczną listę jednorodnych future współbieżnie i zwraca ich wyniki
w kolejności wejściowej jako `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

W gramatyce `select_any` rezerwuje nazwę wywołania dla dynamicznego wyścigu; w
`core.async` dynamiczny wyścig na liście future zapewnia `select_all` (obok
`select_either` i `race` dla dwóch future oraz wbudowanego wyrażenia
`select { ... }` dla niejednorodnych gałęzi):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` zwraca `{ value, index, remaining }`, gdzie `remaining`
przechowuje nieukończone future. Pusta lista zwraca
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Opakowuje synchroniczną wartość w `Future<Output = T>`, która rozwiązuje się
natychmiast przy pierwszym odpytaniu (eksportowane z `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Typ preludium w core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Przypina wartość pod stabilnym adresem, aby samoreferencyjne future oraz
generatory mogły być bezpiecznie odpytywane. `Pin<T>` znajduje się w
`core.base.memory` (dołączonym do `core.prelude`); przypiętą wartość tworzy
się za pomocą `Pin.new(value)`.

---

## Typy prymitywne i preludium {#primitive-types-and-prelude}

### Typy prymitywne gramatyki {#grammar-primitive-types}

Gramatyka (`grammar/verum.ebnf`) oraz parser definiują bezpośrednio następujące
typy wbudowane:

| Typ | Znaczenie |
|---|---|
| `Int` | Domyślna 64-bitowa liczba całkowita ze znakiem (`Int64`). |
| `Float` | Domyślna 64-bitowa liczba zmiennoprzecinkowa IEEE 754 (`Float64`). |
| `Bool` | Wartość logiczna (`true` / `false`). |
| `Char` | Skalarna wartość Unicode (`'a'`, `'λ'`). |
| `Text` | Własnościowy semantyczny typ tekstowy UTF-8. |
| `()` | Typ jednostkowy (pojedyncza wartość `()`). |
| `!` | Typ pusty / dolny (wyrażenia rozbieżne; podtyp wszystkich typów). |
| `unknown` | Typ górny (nadtyp wszystkich typów; wymaga zawężenia przez `is` lub `match`). |
| `Interval` | Kubiczny typ przedziałowy z punktami końcowymi `i0` i `i1`. |
| `Prop` | Uniwersum zdań niezależnych od dowodu (`Prop : Type(1)`). |

### Liczbowe typy o stałej szerokości (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Oprócz `Int` i `Float`, moduł `core.base.primitives` (dołączony do
`core.prelude`) dostarcza typy całkowite i zmiennoprzecinkowe o jawnej
szerokości:

- **Liczby całkowite ze znakiem**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Liczby całkowite bez znaku**: `UInt8` (z aliasem `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Liczby zmiennoprzecinkowe IEEE 754**: `Float32`, `Float64`

### Wyselekcjonowane preludium (`core.prelude` w `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Każdy moduł Verum automatycznie montuje `core.prelude`, które zawiera wyłącznie
nazwy, na których polega sam język:

- **Podstawowe nośniki**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`, `Err`),
  `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Kolekcje semantyczne i tekst**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Pamięć i komórki**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Podstawowe protokoły i iteracja**: `Eq`, `PartialEq`, `Ord`, `PartialOrd`,
  `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`, `Sync`,
  `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`, `range`,
  `range_inclusive`
- **Pomocniki paniki i asercji**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Wszystko inne — wejście/wyjście systemu plików, prymitywy synchronizacji,
matematyka, sieć, czas i standardowe konteksty — montuje się jawnie za pomocą
`mount`.

---

## Funkcje wewnętrzne czasu i systemu {#time-system-intrinsics}

Zadeklarowane w `core.intrinsics.runtime.time` (i reeksportowane przez
`core.intrinsics`). Montuj je jawnie tam, gdzie są potrzebne:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Obniżają się one bezpośrednio do prymitywów zegarowych systemu operacyjnego
bez zależności od libc na Linuksie (VDSO `clock_gettime`), macOS (`libSystem`
`mach_absolute_time` / `gettimeofday`) oraz Windows (`kernel32`
`QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanosekundy z nieprzezroczystego, monotonicznie rosnącego zegara. Stosuj
wyłącznie do różnic upływającego czasu — odporne na korekty czasu zegarowego
(skoki NTP, zmianę czasu DST):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanosekundy od epoki Unix (`1970-01-01T00:00:00Z` UTC). Stosuj do znaczników
czasu i dzienników; nie używaj do mierzenia przedziałów czasowych, ponieważ
zegar ścienny może cofać się wstecz.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Pełne sekundy od epoki Unix. Te same zastrzeżenia co dla `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Liczba logicznych CPU zgłaszana przez system operacyjny. Przydatna podczas
dobierania rozmiaru pul wątków roboczych.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Blokuje bieżący wątek systemu operacyjnego na co najmniej żądany czas trwania.
Wewnątrz funkcji `async` preferuj anulowalne timery z `core.async.timer`
(`sleep_ms(...).await` / `sleep(...).await`), aby nie blokować wątku
egzekutora.

---

## Łańcuchy formatujące (`f"..."`) {#format-strings-f}

Verum udostępnia pierwszoklasowe literały formatujące `f"..."` (oraz surowe
wielowierszowe `f"""..."""`), których interpolacje `{expr}` są parsowane i
sprawdzane pod kątem typów bezpośrednio. Pełną składnię literałów opisuje
sekcja [Literały znakowane](/pl/docs/language/tagged-literals).

Specyfikacje formatowania następują po dwukropku wewnątrz `{...}`:

```verum
f"{value:04}"                 // dopełnienie zerami do szerokości 4
f"{price:.2}"                 // 2 miejsca po przecinku
f"{p:>10}"                    // wyrównanie do prawej, szerokość 10
f"{msg:^.20}"                 // wyśrodkowanie, obcięcie do 20
f"{bytes:#x}"                 // szesnastkowo z prefiksem 0x
f"{value:?}"                  // postać debugowa
```

Minijęzyk specyfikacji formatowania:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Konstrukcje językowe bez makr {#macro-less-language-constructs}

Wiele konstrukcji, które w innych językach są makrami, w Verum stanowi natywne
formy gramatyki lub funkcje czasu kompilacji z prefiksem `@`:

| Potrzeba | Składnia Verum | Rodzaj |
|---|---|---|
| Sformatowany ciąg znaków | `f"x = {x}, y = {y}"` | Literał ciągu formatującego |
| Predykat wzorca | `value is Some(x)` | Wyrażenie porównania `is` |
| Multipleksowanie asynchroniczne | `select { a = f1.await => ..., b = f2.await => ... }` | Wyrażenie `select` |
| Współbieżność strukturalna | `nursery { spawn task_a(); spawn task_b(); }` | Wyrażenie `nursery` |
| Literały tablic / kolekcji | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Literały i konstruktory |
| Metafunkcje czasu kompilacji | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Metafunkcje z prefiksem `@` (`verum_ast::meta_fn::REGISTRY`) |
| Własności układu i tożsamości czasu kompilacji | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Własności typu |

Wywołania `@name(...)` w pozycji wyrażenia są walidowane względem
`verum_ast::meta_fn::REGISTRY` (oraz otwartej przestrzeni nazw `@builtin_*`).
Zarezerwowane nazwy refleksji o statusie `Status::Unimplemented` (takie jak
`@type_name`, `@type_fields`, `@type_of` i `@size_of`) są odrzucane z kodem
`E0442`, zamiast cicho zwracać `nil`; używaj zamiast nich własności typów
(`T.name`, `T.size`, `T.alignment`, `T.id`).

---

## Zobacz też {#see-also}

- **[Metafunkcje](/pl/docs/reference/meta-functions)** — odpowiedniki czasu
  kompilacji z prefiksem `@` (`@const`, `@cfg`, `@stringify`, `@concat`,
  `@file`, `@line`) oraz pełna tabela statusów `meta_fn::REGISTRY`.
- **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** —
  `select`, `nursery`, `spawn` i `core.async`.
- **[Literały znakowane](/pl/docs/language/tagged-literals)** — `f"..."` oraz
  literały znakowane (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Gramatyka (EBNF)](/pl/docs/reference/grammar-ebnf)** — pełna specyfikacja składni.

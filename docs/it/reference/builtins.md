---
sidebar_position: 8
title: Funzioni built-in
description: "Registro autorevole delle funzioni built-in fornite dal compilatore Verum, dei tipi primitivi e dei costrutti linguistici privi di macro."
locale: "it"
canonicalId: "reference/builtins"
canonicalSha256: "93fdbcac0826f541"
slug: "/it/docs/reference/builtins"
---

# Funzioni built-in {#built-in-functions}

Verum **non ha macro con suffisso `!`**. Operazioni quotidiane come `print`,
`assert`, `panic` e `join` vengono invocate con la normale sintassi di chiamata
a funzione, l'interpolazione di stringhe usa i letterali `f"..."`, i test di
pattern usano l'operatore `is` e la metaprogrammazione a tempo di compilazione
usa il prefisso `@` (`@cfg`, `@const`, `@derive`, `@stringify`, `@concat`).

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}");
    assert(version > 0, "version must be positive");
    assert_eq(version + 1, 2);
}
```

Riferimento alla grammatica (`grammar/verum.ebnf`, §2.20):

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;

builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

---

## I/O {#i-o}

### `print` {#print}

```verum
fn print<T: Display>(value: T);
```

Formatta `value` e lo scrive sullo standard output seguito da un carattere di
fine riga. Usa un letterale di formato `f"..."` quando stampi più valori o
campi formattati:

```verum
print("hello");                     // hello
print(42);                          // 42
print(f"x = {x}, y = {y}");         // x = 3, y = 4
```

`print` è un built-in del compilatore dotato della **proprietà computazionale**
`IO` a tempo di compilazione (pertanto chiamarlo all'interno di una `pure fn`
viene rifiutato a tempo di compilazione). **Non** richiede una clausola di
contesto runtime `using [...]` — i contesti runtime dichiarati dall'utente
(`Logger`, `Database`, `Clock`, …) restano espliciti tramite `using [...]` e
`provide`.

### `eprint` {#eprint}

```verum
fn eprint<T: Display>(value: T);
```

Scrive `value` sullo standard error. Come `print`, possiede la proprietà
computazionale `IO` e non richiede alcuna clausola di contesto `using [...]`.

```verum
eprint(f"Error: could not open {path}");
```

Per handle di flusso a livello più basso (`stdout()`, `stderr()`, `stdin()`,
`read_line()`), monta `core.io.stdio`.

### `dbg` {#dbg}

```verum
public fn dbg<T: Debug>(value: T) -> T;
```

Formatta `value` usando la sua implementazione di `Debug`, lo scrive sullo
standard error seguito da un carattere di fine riga e restituisce `value`
invariato così da poterlo inserire direttamente in un'espressione. Esportata
da `core.base.panic` e inclusa in `core.prelude`.

```verum
let total = dbg(a + b) * 2;
```

---

## Asserzioni {#assertions}

Le asserzioni verificano gli invarianti a runtime e chiamano `panic` in caso di
fallimento. Sotto `@verify(static)` o `@verify(formal)`, il verificatore le
controlla anche staticamente, così un controesempio dimostrabile viene
intercettato a tempo di compilazione.

### `assert` {#assert}

```verum
fn assert(condition: Bool);
fn assert(condition: Bool, msg: Text = "assertion failed");
```

Genera un panic a meno che `condition` non sia `true`.

```verum
assert(x > 0);
assert(items.len() > 0, "items must be non-empty");
```

### `assert_eq` / `assert_ne` {#asserteq-assertne}

```verum
fn assert_eq<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left != right");
fn assert_ne<T: Eq + Debug>(left: T, right: T, msg: Text = "assertion failed: left == right");
```

Entrambe le asserzioni valutano `left` e poi `right`, una sola volta ciascuno,
usando lo stesso confronto di uguaglianza di `left == right`. `assert_eq`
genera un panic quando differiscono; `assert_ne` genera un panic quando
risultano uguali. Passa un terzo argomento `Text` per sovrascrivere il
messaggio di fallimento predefinito.

```verum
assert_eq(total, expected);
assert_ne(connection_id, 0, "connection ID must be non-zero");
```

### `debug_assert` {#debugassert}

```verum
fn debug_assert(condition: Bool);
fn debug_assert(condition: Bool, msg: Text = "debug assertion failed");
```

Identica ad `assert` nelle build di debug e **completamente elisa nelle build
release** (`verum build --release`) — la condizione stessa non viene valutata
quando le asserzioni di debug sono disabilitate. Usala per controlli
costosi degli invarianti nei percorsi critici.

```verum
debug_assert(balance >= 0, "invariant broken after ledger update");
```

Il modulo `core.base.panic` (riesportato in `core.prelude`) fornisce inoltre
`debug_assert_eq`, `debug_assert_ne`, `assert_some`, `assert_none`,
`assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`,
`assert_is_sorted`, `assert_contains`, `assert_panics`, `catch_unwind`,
`catch_unwind_async`, `resume_unwind` e `unsafe fn unreachable_unchecked`.

### `static_assert` {#staticassert}

```verum
fn static_assert(condition: Bool);
fn static_assert(condition: Bool, msg: Text);
```

Valuta `condition` a tempo di compilazione (eseguendo il folding di letterali,
operazioni aritmetiche, confronti, `offset_of(T, field)` e proprietà dei tipi
quali `T.size`, `T.alignment` e `T.stride`). Non emette codice a runtime in caso
di successo e fa fallire la compilazione se la condizione è `false` o non può
essere valutata a tempo di compilazione.

```verum
static_assert(Int.size == 8, "Int must be 64-bit");
```

---

## Flusso di controllo {#control-flow}

I built-in per il flusso di controllo restituiscono il **tipo never** (`!`) e
possiedono la proprietà computazionale `Divergent`. Il compilatore considera
irraggiungibile qualsiasi codice successivo a una chiamata.

### `panic` {#panic}

```verum
fn panic(msg: Text) -> !;
```

Termina il task o il processo corrente con un messaggio di errore (formattato
tramite `f"..."` quando necessario). In un runtime ospitato con unwinding
abilitato, i panic si propagano fino al confine della nursery o del
`catch_unwind` che li racchiude; in configurazioni bare-metal
(`@cfg(runtime = "embedded")` o `@cfg(runtime = "no_runtime")`), `panic` invoca
il gestore di panic embedded o interrompe l'esecuzione.

```verum
panic(f"unexpected state: {state}");
panic("invariant violated");
```

### `unreachable` {#unreachable}

```verum
fn unreachable(msg: Text = "entered unreachable code") -> !;
```

Contrassegna un ramo che gli invarianti del programma garantiscono non possa
essere eseguito, generando un panic qualora venga raggiunto a runtime.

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

Genera un panic con `"not implemented"` (o con il messaggio fornito). Usalo per
stub di protocolli o interfacce lasciati intenzionalmente non implementati.

### `todo` {#todo}

```verum
fn todo(msg: Text = "not yet implemented") -> !;
```

Genera un panic con il messaggio predefinito `"not yet implemented"` (o con il
messaggio fornito). Usalo come segnaposto per rami incompleti durante lo
sviluppo; `verum lint` segnala le chiamate a `todo()` residue.

```verum
fn render(shape: Shape) -> Pixels {
    match shape {
        Shape.Rect(r) => rect_pixels(r),
        Shape.Ellipse(_) => todo("ellipse rendering"),
    }
}
```

---

## Primitive asincrone {#async-primitives}

I combinatori asincroni richiedono un contesto di esecuzione asincrono; vedi
[Async e concorrenza](/it/docs/language/async-concurrency). La grammatica
definisce sei nomi asincroni built-in (`join`, `try_join`, `join_all`,
`select_any`, `ready`, `pin`), supportati dal compilatore e da `core.async` /
`core.base.memory`.

### `join` {#join}

```verum
async fn join<A, B, FA: Future<Output = A>, FB: Future<Output = B>>(
    fut_a: FA,
    fut_b: FB,
) -> (A, B);
// Compiler built-in supports 2+ futures; core.async also exports join3, join4, join_all (join5 lives in core.async.select).
```

`join(...)` è un built-in **variadico** gestito dal compilatore: accetta due o
più future, ne esegue il polling in concorrenza e si risolve in una tupla dei
loro risultati con arità corrispondente una volta che ogni future è completato
(distinto dagli helper ad arità fissa `join3` e `join4` riesportati da
`core.async`, e `join5` in `core.async.select`).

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

Come `join`, ma cortocircuita al primo `Result.Err`. `core.async.select`
fornisce anche `try_join3` e `try_join_all`.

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

Esegue una lista dinamica di future omogenei in concorrenza e restituisce i
loro risultati nell'ordine di input come `List<T>`.

### `select_any` / `select_all` {#selectany-selectall}

Nella grammatica, `select_any` riserva il nome della chiamata di gara dinamica;
in `core.async`, la gara dinamica su una lista di future è fornita da
`select_all` (accanto a `select_either` e `race` per due future, e
all'espressione built-in `select { ... }` per rami eterogenei):

```verum
mount core.async.select.{select_all, SelectAllResult, SelectError};

async fn first_response<T, F: Future<Output = T>>(
    futures: List<F>,
) -> Result<SelectAllResult<T, F>, SelectError> {
    select_all(futures).await
}
```

`SelectAllResult<T, F>` restituisce `{ value, index, remaining }`, dove
`remaining` contiene i future non completati. Una lista vuota produce
`Result.Err(SelectError.EmptyInput)`.

### `ready` {#ready}

```verum
fn ready<T>(value: T) -> ReadyFuture<T>;
```

Avvolge un valore sincrono in un `Future<Output = T>` che si risolve
immediatamente al primo poll (esportato da `core.async`).

```verum
mount core.async.ready;

let x = ready(42).await;      // 42
```

### `pin` / `Pin<T>` {#pin-pin}

```verum
// Prelude type in core.base.memory:
public type affine Pin<T> is { storage: Heap<T> };
// Pin.new(value: T) -> Pin<T>
```

Fissa un valore a un indirizzo stabile in modo che future e generatori
autoreferenziali possano essere sottoposti a polling in sicurezza. `Pin<T>`
risiede in `core.base.memory` (incluso in `core.prelude`); costruisci un valore
fissato con `Pin.new(value)`.

---


## Tipi primitivi e preludio {#primitive-types-and-prelude}

### Tipi primitivi della grammatica {#grammar-primitive-types}

La grammatica (`grammar/verum.ebnf`) e il parser definiscono direttamente i
seguenti tipi built-in:

| Tipo | Significato |
|---|---|
| `Int` | Intero con segno a 64 bit predefinito (`Int64`). |
| `Float` | Numero in virgola mobile IEEE 754 a 64 bit predefinito (`Float64`). |
| `Bool` | Booleano (`true` / `false`). |
| `Char` | Valore scalare Unicode (`'a'`, `'λ'`). |
| `Text` | Tipo testo semantico UTF-8 posseduto. |
| `()` | Tipo unità (singolo valore `()`). |
| `!` | Tipo never / bottom (espressioni divergenti; sottotipo di tutti i tipi). |
| `unknown` | Tipo top (supertipo di tutti i tipi; richiede restringimento tramite `is` o `match`). |
| `Interval` | Tipo intervallo cubico con estremi `i0` e `i1`. |
| `Prop` | Universo delle proposizioni proof-irrelevant (`Prop : Type(1)`). |

### Tipi numerici a larghezza fissa (`core.base.primitives`) {#fixed-width-numeric-types-core-base-primitives}

Oltre a `Int` e `Float`, `core.base.primitives` (incluso in `core.prelude`)
fornisce tipi interi e in virgola mobile a larghezza esplicita:

- **Interi con segno**: `Int8`, `Int16`, `Int32`, `Int64`, `Int128`, `ISize`
- **Interi senza segno**: `UInt8` (con alias `Byte`), `UInt16`, `UInt32`,
  `UInt64`, `UInt128`, `USize`
- **Float IEEE 754**: `Float32`, `Float64`

### Preludio curato (`core.prelude` in `core/mod.vr`) {#curated-prelude-core-prelude-in-core-mod-vr}

Ogni modulo Verum monta automaticamente `core.prelude`, che contiene solo i
nomi su cui il linguaggio stesso fa affidamento:

- **Carrier fondamentali**: `Maybe<T>` (`Some`, `None`), `Result<T, E>` (`Ok`,
  `Err`), `Ordering` (`Less`, `Equal`, `Greater`), `Error`
- **Collezioni semantiche e testo**: `Text`, `List<T>`, `Map<K, V>`, `Set<T>`
- **Memoria e celle**: `Heap<T>`, `Shared<T>`, `Pin<T>`, `Cell<T>`, `RefCell<T>`,
  `drop`
- **Protocolli fondamentali e iterazione**: `Eq`, `PartialEq`, `Ord`,
  `PartialOrd`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Hash`, `Send`,
  `Sync`, `Unpin`, `Iterator`, `IntoIterator`, `Range`, `RangeInclusive`,
  `range`, `range_inclusive`
- **Helper di panic e asserzione**: `panic`, `abort`, `exit`, `assert`,
  `assert_eq`, `assert_ne`, `debug_assert`, `debug_assert_eq`,
  `debug_assert_ne`, `unreachable`, `unimplemented`, `todo`, `dbg`

Tutto il resto — I/O su filesystem, primitive di sincronizzazione, matematica,
rete, tempo e contesti standard — va montato esplicitamente tramite `mount`.

---

## Intrinseci di tempo e sistema {#time-system-intrinsics}

Dichiarati in `core.intrinsics.runtime.time` (e riesportati da
`core.intrinsics`). Montali esplicitamente dove necessario:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos, realtime_nanos, realtime_secs,
    num_cpus, sleep_ms, sleep_ns,
};
```

Questi si abbassano direttamente a primitive di clock del sistema operativo
senza dipendenze da libc su Linux (VDSO `clock_gettime`), macOS (`libSystem`
`mach_absolute_time` / `gettimeofday`) e Windows (`kernel32`
`QueryPerformanceCounter` / `GetSystemTimeAsFileTime`).

### `monotonic_nanos` {#monotonicnanos}

```verum
public fn monotonic_nanos() -> UInt64;
```

Nanosecondi da un clock opaco strettamente crescente in modo monotono. Usalo
solo per differenze di tempo trascorso — immune alle regolazioni dell'orologio di
sistema (salti NTP, ora legale):

```verum
let t0 = monotonic_nanos();
do_work();
let elapsed_ns = monotonic_nanos() - t0;
```

### `realtime_nanos` {#realtimenanos}

```verum
public fn realtime_nanos() -> UInt64;
```

Nanosecondi dall'epoca Unix (`1970-01-01T00:00:00Z` UTC). Usalo per timestamp e
log; non usarlo per misurare intervalli perché l'orologio di sistema può
saltare all'indietro.

### `realtime_secs` {#realtimesecs}

```verum
public fn realtime_secs() -> Int64;
```

Secondi interi dall'epoca Unix. Stesse avvertenze di `realtime_nanos`.

### `num_cpus` {#numcpus}

```verum
public fn num_cpus() -> Int;
```

Numero di CPU logiche segnalate dal sistema operativo. Utile per dimensionare i
pool di worker.

### `sleep_ms` / `sleep_ns` {#sleepms-sleepns}

```verum
public fn sleep_ms(ms: UInt64);
public fn sleep_ns(ns: UInt64);
```

Blocca il thread del sistema operativo corrente per almeno la durata richiesta.
All'interno delle funzioni `async`, preferisci i timer cancellabili di
`core.async.timer` (`sleep_ms(...).await` / `sleep(...).await`) in modo da non
bloccare il thread dell'executor.

---

## Stringhe di formato (`f"..."`) {#format-strings-f}

Verum fornisce letterali di formato di prima classe `f"..."` (e multiriga raw
`f"""..."""`) le cui interpolazioni `{expr}` vengono analizzate e verificate per
tipo direttamente. Vedi
[Letterali etichettati](/it/docs/language/tagged-literals) per la sintassi
completa dei letterali.

Le specifiche di formato seguono i due punti all'interno di `{...}`:

```verum
f"{value:04}"                 // pad with zeros to width 4
f"{price:.2}"                 // 2 decimal places
f"{p:>10}"                    // right-align, width 10
f"{msg:^.20}"                 // center, truncate to 20
f"{bytes:#x}"                 // hex with 0x prefix
f"{value:?}"                  // debug form
```

Mini-linguaggio delle specifiche di formato:

```
[fill][align][sign][#][0][width][.precision][type]
align = < | > | ^
sign  = + | -
type  = x | X | o | b | e | E | f | F | ?
```

---

## Costrutti linguistici privi di macro {#macro-less-language-constructs}

Diversi costrutti che in altri linguaggi sono macro, in Verum sono forme
grammaticali native o funzioni a tempo di compilazione con prefisso `@`:

| Esigenza | Sintassi Verum | Tipo |
|---|---|---|
| Stringa formattata | `f"x = {x}, y = {y}"` | Letterale di stringa di formato |
| Predicato su pattern | `value is Some(x)` | Espressione di confronto `is` |
| Multiplexing asincrono | `select { a = f1.await => ..., b = f2.await => ... }` | Espressione `select` |
| Concorrenza strutturata | `nursery { spawn task_a(); spawn task_b(); }` | Espressione `nursery` |
| Letterali di array / collezioni | `[1, 2, 3]`, `[0; 100]`, `{k: v}`, `Set.from(...)`, `Map.from(...)` | Letterali e costruttori |
| Funzioni meta a tempo di compilazione | `@const(...)`, `@cfg(...)`, `@stringify(...)`, `@concat(...)`, `@file`, `@line` | Funzioni meta con prefisso `@` (`verum_ast::meta_fn::REGISTRY`) |
| Proprietà di layout e identità a tempo di compilazione | `T.size`, `T.alignment`, `T.stride`, `T.bits`, `T.id`, `T.name`, `T.min`, `T.max` | Proprietà dei tipi |

Le chiamate `@name(...)` in posizione di espressione vengono validate rispetto a
`verum_ast::meta_fn::REGISTRY` (oltre al namespace aperto `@builtin_*`). I nomi
di riflessione riservati con `Status::Unimplemented` (come `@type_name`,
`@type_fields`, `@type_of` e `@size_of`) vengono rifiutati con `E0442` anziché
restituire silenziosamente `nil`; usa invece le proprietà dei tipi (`T.name`,
`T.size`, `T.alignment`, `T.id`).

---

## Vedi anche {#see-also}

- **[Funzioni meta](/it/docs/reference/meta-functions)** — le controparti a
  tempo di compilazione con prefisso `@` (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@file`, `@line`) e la tabella completa di stato di
  `meta_fn::REGISTRY`.
- **[Async e concorrenza](/it/docs/language/async-concurrency)** — `select`,
  `nursery`, `spawn` e `core.async`.
- **[Letterali etichettati](/it/docs/language/tagged-literals)** — `f"..."` e
  letterali etichettati (`json#"..."`, `sql#"..."`, `rx#"..."`).
- **[Grammatica (EBNF)](/it/docs/reference/grammar-ebnf)** — specifica completa della sintassi.

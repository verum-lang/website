---
sidebar_position: 1
title: Da Rust
description: Mappatura concetto per concetto per sviluppatori Rust che passano a Verum.
locale: "it"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/it/docs/migrating/from-rust"
---

# Migrare da Rust {#migrating-from-rust}

Verum risulterà familiare agli sviluppatori Rust. La mappatura generale qui
sotto permette di iniziare a scrivere codice rapidamente; le sottigliezze
sono segnalate come **Differenze**.

:::tip{title="I primi 5 errori del compilatore che incontrano gli sviluppatori Rust"}
1. **Letterale stringa verso `&Text` (`E400`):** `"hello"` ha tipo posseduto `Text`; passa `&"hello"` dove una funzione si aspetta `&Text`.
2. **Macro Rust con `!`:** non esiste la sintassi delle macro con `!` — scrivi `print(...)`, `assert(...)`, `assert_eq(a, b)`, `panic(...)`, `f"x={x}"` e `@derive(...)`.
3. **Parole brevi riservate/non associabili (`E071`):** `view`, `checked`, `match`, `is`, `ref`, `move` non possono essere usati come nomi di variabili.
4. **I percorsi usano `.` anziché `::`:** scrivi `Maybe.Some(x)`, `Result.Ok(v)`, `mount core.base.env;` (mai `::` nel codice sorgente Verum).
5. **Contratti che non falliscono con `verum check`:** `verum check` esegue solo il type-checking; lancia `verum verify` per invocare il risolutore SMT su `requires`/`ensures`/raffinamenti.
:::

## Avvio rapido {#quick-start}

Esegui questo esempio compatto per vedere in pratica gli equivalenti diretti di Verum per `struct`, `impl`, `Vec`, `String` e `Option` di Rust:

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## Riferimento rapido {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>` (uguale) |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>` (conteggio dei riferimenti atomico; nessun `Rc` non atomico separato) |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — funzione + letterale di formato |
| `format!("x = {}", x)` | `f"x = {x}"` — letterale, nessuna macro |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — operatore, nessuna macro |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;` (uguale) |
| operatore `?` | operatore `?` (uguale) |
| `async fn f() -> T` | `async fn f() -> T` (uguale) |
| `.await` | `.await` (uguale) |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;` (sottomodulo; la forma puntata `module a.b;` dichiara il percorso del modulo del file corrente) |
| `pub`, `pub(crate)`, `pub(super)` | `public` (`pub` è un sinonimo accettato), `public(cog)`, `public(super)` |
| (nessun equivalente) | `public(in path)` — limita a un sottoalbero con nome |
| (nessun equivalente) | `protected` — limitato al modulo di definizione dal controllo degli accessi |
| `unsafe { ... }` | `unsafe { ... }` (uguale) |
| `&T` | `&T` (ma verificato tramite CBGR) |
| `&'a T` | `&T` — CBGR verifica la dereferenziazione; `'a` viene analizzato ma scartato |
| (nessun equivalente) | `&checked T` — riferimento a costo zero dimostrato sicuro |
| (nessun equivalente) | `&unsafe T` — riferimento a costo zero non verificato |
| `*const T`, `*mut T` | `*const T`, `*mut T` (uguale) |

Le forme sintattiche di visibilità non implicano regole di accesso identiche
a quelle di Rust. `public(super)` (`pub(super)`) concede l'accesso solo al
modulo genitore immediato. `internal` è distinto da `public(cog)` e resta
limitato al modulo di definizione; `protected` non concede accesso ai tipi
che implementano né ai sottomoduli attraverso il controllo degli accessi.
Anche i percorsi di importazione dei sorgenti e di caricamento del progetto
differiscono nel modo in cui preservano le dichiarazioni ristrette. Consulta
[Moduli → visibilità](/it/docs/language/modules#visibility) prima di fare
affidamento su questi modificatori come confine di importazione.

---

## Ownership e borrowing {#ownership-borrowing}

Stesso modello di base. Differenze:

**Nessuna annotazione di lifetime nelle firme.** Il controllo delle
generazioni a runtime di CBGR assorbe ciò che l'analisi dei lifetime di
Rust tracciava staticamente. La sintassi è comunque accettata — `fn f<'a>(x: &'a T)`
viene analizzata — ma un'annotazione di lifetime viene scartata e non
vincola nulla, quindi non è una scappatoia per un caso che CBGR non può
esprimere. Usa `&checked T` quando vuoi che il compilatore rifiuti codice
che richiederebbe un controllo a runtime.

**Tre livelli di riferimento.** `&T` è verificato tramite CBGR (budget di
progettazione < 15 ns, tipicamente pochi nanosecondi per dereferenziazione — un
singolo confronto locale alla cacheline tra generazione ed epoca). L'analisi di
escape promuove la maggior parte dei `&T` a `&checked T` (costo zero) a
tempo di compilazione. Usa `&checked T` **esplicitamente** quando vuoi che
il compilatore rifiuti codice che altrimenti imporrebbe un controllo a
runtime. `&unsafe T` è destinato a FFI e primitive.

**Niente "lotta contro il borrow checker".** Gran parte di ciò che uno
sviluppatore Rust doveva ristrutturare per i lifetime, Verum lo accetta
direttamente — a un piccolo costo a runtime che l'analisi di escape spesso
elimina.

---

## Enum → tipi somma {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

La costruzione è `Shape.Circle { radius: 1.0 }` (con il punto) — i
costruttori delle varianti hanno il namespace sotto il tipo.

---

## Trait → protocolli {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`. I tipi associati sono `type Item;`
(uguale). I metodi predefiniti vengono forniti nel corpo del protocollo.

**Estensione di protocolli**:

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**Coerenza**: stessa "regola degli orfani" (orphan rule) di Rust — almeno
uno tra il protocollo o il tipo deve appartenere al cog che fornisce
l'implementazione. Le implementazioni sovrapposte prive di `@specialize` sono
errori bloccanti (`error<E405>`) sotto la coerenza `strict` predefinita,
mentre le implementazioni orfane non sovrapposte emettono attualmente un avviso
`[coherence]` anziché far fallire la compilazione. Tratta quell'avviso come un
errore da risolvere (usa un wrapper newtype quando metti in ponte tipi e
protocolli esterni).

---

## Gestione degli errori {#error-handling}

- `Result<T, E>` — API identica (`map`, `map_err`, `and_then`, `or_else`,
  `unwrap`, `unwrap_or_else`, `?`).
- `Option<T>` → `Maybe<T>` — API identica.
- Tipi somma di errore in stile `thiserror`: implementa `Display` (e `Debug`)
  esplicitamente sul tuo tipo somma (nel percorso di compilazione ordinario,
  i derive integrati espandono `Clone`, `Hash`, `PartialEq`, `Eq`, oltre a
  `Ord`/`Default` sui record; `@derive(Debug, Display, Error)` emette
  attualmente `W0507`).
- `anyhow::Error`: usa `core.base.result.Error` (esportato anche come
  `core.base.Error` — un tipo generico leggero che trasporta `message: Text`)
  oltre ai tuoi errori tipizzati dove conta.

**`throws(E)`**: per funzioni che possono lanciare un tipo di errore
specifico — come in Swift 6. `throw E` all'interno, `?` per propagare.

**`try { } recover { } finally { }`**: gestione strutturata degli errori.
Come un blocco `match` ma a livello di istruzione, con pulizia garantita.

---

## Iteratori {#iterators}

Stesso modello mentale. Ogni collezione dispone di `.iter()`, `.iter_mut()`,
`.into_iter()`. Tutti i combinatori (`map`, `filter`, `fold`, ecc.) sono
presenti. Vedi [stdlib → base → Iterator](/it/docs/stdlib/base#iterator-and-adapters).

---

## Macro {#macros}

Niente `!`. Tutto usa `@`:

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // chiamata di funzione + letterale di formato
let s = f"hi {x}";             // Text tramite letterale di formato
let xs = [1, 2, 3];            // letterale di lista, nessuna macro
@derive(Clone)
type Foo is { ... };            // attributo
```

**Scrivere la propria macro procedurale**: `meta fn` + `quote { ... }`.
Vedi [metaprogrammazione](/it/docs/language/meta/overview).

---

## Async {#async}

- `async fn`, `.await`, `Future<Output = T>` — uguale.
- `tokio::spawn` → `spawn`.
- `tokio::task::JoinHandle` → `JoinHandle<T>`.
- `futures::select!` → `select { ... }` — nessuna macro, espressione con parola chiave.
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)` (oppure `channel<T>()` per illimitato).
- `tokio::time::sleep` → `sleep(duration).await`.
- `async_scoped` / `tokio_scoped` → `nursery { ... }` integrato — concorrenza
  pienamente strutturata.
- Nessun boxing `Pin<Box<Future>>` per async-trait — i protocolli supportano
  nativamente i metodi asincroni.

---

## No-std / embedded {#no-std-embedded}

`Verum.toml` (accetta anche `verum.toml`):

```toml
[language]
profile = "systems"          # consente unsafe + puntatori grezzi

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # oppure usa @cfg(runtime = "embedded") nel codice
```

Invece di `#![no_std]`, dichiara il profilo `systems` e condiziona il
codice che richiede un allocatore con `@cfg(runtime = "embedded")`. La
libreria standard di Verum è unificata sotto `core`; quando la configurazione
di runtime embedded è attiva, gli strati di runtime dipendenti dal sistema
operativo vengono omessi e il codice embedded si appoggia allo stack o a
un allocatore personalizzato.

---

## Unsafe {#unsafe}

Blocchi `unsafe { ... }`, `unsafe fn`, blocchi `extern "C"` — stessa forma.
In aggiunta: `&unsafe T` come livello di riferimento esplicito (non serve
racchiuderlo in un blocco `unsafe` per detenerne uno; serve `unsafe` per
dereferenziare).

---

## Verifica — la parte nuova {#verification-the-new-part}

Questa è la ragion d'essere di Verum. Non esiste un equivalente in Rust.

**Tipi di raffinamento**:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Il sistema di tipi rifiuta i chiamanti che non possono dimostrare `b != 0`.
Il motore di verifica formale lo dimostra dove possibile; l'analisi di flusso
restringe i tipi lungo il flusso di controllo; ovunque il compilatore non
riesca a dimostrarlo, ricevi una diagnostica dettagliata con un controesempio.

**Contratti**:

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // verificato staticamente
{ ... }
```

Scala per gradi:
1. Inizia con `@verify(runtime)` — raffinamenti come asserzioni.
2. Aggiungi tipi di raffinamento dove l'invariante conta.
3. Passa a `@verify(formal)` — il motore di verifica formale dimostra gli obblighi.
4. Sali a `@verify(thorough)` per controlli obbligatori su invarianti/frame/terminazione, `@verify(reliable)` per la validazione incrociata indipendente a doppio motore, oppure `@verify(certified)` per certificati di prova esportabili e verificati dal kernel.

Vedi [verifica graduale](/it/docs/verification/gradual-verification).

---

## Strumenti {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test` (set di flag compatibile con libtest; vedi sotto) |
| `cargo bench` | `verum bench` (campionamento a budget temporale, baseline) |
| macro `proptest!` | attributo `@property fn(args)` — integrato, nessun crate |
| `cargo-llvm-cov` | `verum test --coverage` (strumenta i contatori di funzione; l'esportazione su disco/`llvm-cov` non è ancora implementata) |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml` (accetta anche `verum.toml`) |
| `Cargo.lock` | `Verum.lock` (accetta anche `verum.lock`) |
| `rustup` | non necessario — `verum` è un singolo binario autonomo |

---

## Testing {#testing}

La superficie di test di Verum è integrata nel binario `verum` — nessun
crate separato come `proptest`, `criterion` o `insta` da installare
(`verum test --coverage` aggiunge anche la strumentazione di base dei contatori
di funzione, sebbene l'esportazione su disco/`llvm-cov` non sia ancora
implementata). La mappa mentale è grosso modo in stile libtest, con il
property testing nativo:

```rust
// Rust — crate separati
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — integrato
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

Differenze notevoli:

- **Niente `#[cfg(test)]`** — i test risiedono sotto `tests/`, mai inline.
  La struttura per file sostituisce il boilerplate di `mod tests`.
- **Nessun blocco `proptest!`** — `@property` è un normale attributo su una
  normale `fn`. I tipi di raffinamento alimentano il generatore, eliminando
  gran parte del boilerplate di `Strategy`.
- **Database delle regressioni integrato** — i seed che falliscono vengono
  salvati in `target/test/pbt-regressions.json` e rieseguiti per primi;
  eseguine il commit per una copertura CI permanente. Nessun file separato
  come `proptest-regressions/`.
- **Baseline integrate** — `verum bench --save-baseline main`,
  `--baseline main`, `--noise-threshold 5.0` sono inclusi nel binario. I
  formati di output coprono `table`, `json`, `csv` e `markdown`.
- **Formati di output**: `--format pretty | terse | json | junit | tap | sarif`.
  Nessun bisogno di adattatori come `cargo2junit` o `tap-junit`.

Il riferimento completo si trova in **[Strumenti → Testing](/it/docs/tooling/testing)**;
la guida passo-passo in **[Tutorial → Guida pratica al testing](/it/docs/tutorials/testing-walkthrough)**
rispecchia il ciclo di sviluppo guidato dai test che uno sviluppatore Rust
si aspetta.

---

## Primi punti critici comuni {#common-first-pain-points}

1. **"Perché niente lifetime?"** — CBGR gestisce la maggior parte dei casi
   a runtime. Usa `&checked T` quando vuoi che il compilatore garantisca
   overhead zero.
2. **"Perché il costruttore usa un punto?"** — Varianti e funzioni associate
   hanno il namespace sotto il tipo (`Shape.Circle { ... }`, `List.new()`).
   Coerente tra record, tipi somma e protocolli.
3. **"Dov'è `cargo add`?"** — `verum deps add <dep>`. I verbi delle
   dipendenze stanno sotto `deps` (`add` / `remove` / `update` / `list`)
   e quelli del registro sotto `package` (`publish` / `search` / `install`).
4. **"Come faccio `Box<dyn Trait>`?"** — `Heap<dyn Protocol>`.
5. **"Dove sono `mem::replace` / `mem::take`?"** — `core.base.memory.replace`
   (anche `core.intrinsics.memory.replace`) sostituisce un valore sul posto
   e restituisce il precedente; `core.base.memory.take` sostituisce un valore
   `Default` con `T.default()` e restituisce il precedente. Anche `Maybe<T>`
   fornisce `take(&mut self) -> Maybe<T>`. (Nota che `List.take(n)` non è
   correlato — restituisce i primi `n` elementi.)
6. **"Perché `f"{x}"` e non `format!("{x}")`?"** — le stringhe di formato
   sono letterali, non macro. Il compilatore le valida direttamente.

---

## Vedi anche {#see-also}

- **[Tour del linguaggio](/it/docs/getting-started/tour)** — corso intensivo di 10 minuti.
- **[Principi di ingegneria](/it/docs/foundations/principles)** — perché Verum ha fatto
  scelte di progettazione diverse.
- **[Spettro della verifica](/it/docs/verification/gradual-verification)**
  — la funzionalità che Rust non possiede.

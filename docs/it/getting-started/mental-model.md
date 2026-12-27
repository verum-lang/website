---
sidebar_position: 3
title: Modello mentale e Stele di Rosetta
description: "Se provieni da Rust, TypeScript, Go o C++: mappa sintattica affiancata e i cinque principali cambi di paradigma in Verum."
locale: "it"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/it/docs/getting-started/mental-model"
---

# Modello mentale e Stele di Rosetta {#mental-model-rosetta-stone}

Se scrivi già codice in Rust, TypeScript, Go o C++, conosci già quasi
tutto il flusso di controllo e la modellazione dei dati di Verum. Il modo
più rapido per diventare produttivo è mappare una volta per tutte la sintassi
superficiale e comprendere cinque punti in cui Verum adotta deliberatamente
un diverso compromesso progettuale.

## Avvio rapido {#quick-start}

Osserva la sintassi unificata `type ... is` di Verum (newtype, record, tipo
somma), le collezioni semantiche (`List`, `Text`), il test di pattern `is` e
l'interpolazione `f"..."` in un unico programma eseguibile:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Stele di Rosetta della sintassi affiancata {#side-by-side-syntax-rosetta-stone}

Verum usa **un'unica forma unificata `type ... is`** per tipi record, tipi
somma, newtype, raffinamenti e protocolli, **nomi semantici** per le
collezioni principali (`List`, `Map`, `Text`), **nessuna macro con suffisso `!`**
e **costrutti a tempo di compilazione con prefisso `@`**.

| Concetto | Rust | TypeScript | Go | Verum |
|---------|------|------------|----|-------|
| Record / struct | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Tipo somma / tagged union | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | struct / interface con tag | `type Opt<T> is None \| Some(T);` |
| Protocollo / trait / interface | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Blocco di implementazione | `impl Show for Point { ... }` | `class Point implements Show { ... }` | ricevitore implicito `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Generics e vincoli | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Liste, mappe e testo | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Allocazione su heap | `Box::new(x)` | GC automatico | GC automatico / `&T{}` | `Heap.new(x)` |
| Interpolazione di stringhe | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Valori opzionali e fallibili | `Option<T>`, `Result<T, E>` | `T \| null`, eccezioni | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Import e radice del pacchetto | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Visibilità | `pub fn`, `pub(crate)` | `export function` | `Exported` maiuscolo | `public fn`, `public(cog)` |
| Attributi a tempo di compilazione | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | decoratori / plugin di build | tag su struct / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Stampa e asserzioni | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Se provieni da C++"}
Mappa `struct` e `std::variant` su `type ... is`, `std::vector` / `std::unordered_map` / `std::string` su `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` su `Heap<T>` e i `concept` di C++20 su `protocol`. La pulizia all'uscita dallo scope usa le istruzioni esplicite `defer` ed `errdefer`; i riferimenti sicuri usano per impostazione predefinita `&T` con controllo generazionale, mentre i puntatori grezzi (`*const T`, `*mut T`) restano disponibili dentro i blocchi `unsafe` sotto il profilo `systems`.
:::

## I cinque cambi di paradigma {#the-five-paradigm-shifts}

### 1. Copia per impostazione predefinita, `affine` e `linear` opt-in {#1-copy-by-default-opt-in-affine-and-linear}

I valori ordinari in Verum sono **senza restrizioni** (*unrestricted*):
passare un record o un numero non scatena battaglie con il borrow checker
fin dal primo giorno. Quando un tipo modella una vera risorsa monouso come un
descrittore di file, una guardia di lock, un socket o una transazione su
database, attiva le regole sottostrutturali direttamente sulla dichiarazione
`type`:

```verum
type Point is { x: Float, y: Float };          // senza restrizioni: copia/usa liberamente
type affine FileHandle is { fd: Int };         // al più una volta: solo move, può essere rilasciato
type linear Transaction is { tx_id: Int };     // esattamente una volta: deve essere consumato
```

- **`affine`** impedisce la duplicazione accidentale (come i tipi solo-move
  di Rust), pur consentendo che un valore venga scartato (*drop*).
- **`linear`** fa un passo ulteriore: il compilatore rifiuta qualsiasi
  percorso di controllo che lasci cadere il valore senza passarlo a una
  funzione consumatrice come `commit(tx)` o `rollback(tx)`.
- La linearità si propaga automaticamente attraverso i record e i tipi somma
  contenitori, e il prestito (`&handle`) non consuma mai il proprietario.

Consulta [Tipi lineari e affini](/it/docs/language/linearity) e
[Modello di memoria](/it/docs/language/memory-model).

### 2. Riferimenti a tre livelli (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

La sicurezza della memoria in Verum si basa su **CBGR (riferimenti
generazionali basati su capability)** anziché su annotazioni obbligatorie di
lifetime su ogni firma. Scegli tu quanto controllo debba portare ogni
riferimento:

| Livello | Sintassi | Overhead obiettivo | Come viene stabilita la sicurezza |
|---------|----------|--------------------|-----------------------------------|
| Livello 0 (predefinito) | `&T`, `&mut T` | `< 15 ns` | Controllo generazionale al dereferenziamento; nessuna annotazione di lifetime richiesta. |
| Livello 1 | `&checked T` | `0 ns` | L'analisi di escape dimostra staticamente che il referente sopravvive al riferimento. |
| Livello 2 | `&unsafe T` | `0 ns` | Prova manuale di sicurezza richiesta dentro codice `unsafe` (profilo `systems`). |

Scrivi prima i normali `&T`. Quando il profiling individua un ciclo interno
critico, promuovi i riferimenti dimostrati a `&checked T` senza riscrivere le
tue strutture dati attorno a parametri di lifetime, e riserva `&unsafe T` ai
confini FFI o agli allocatori a basso livello.

Consulta [Riferimenti e CBGR](/it/docs/language/references) e
[Funzionamento interno di CBGR](/it/docs/architecture/cbgr-internals).

### 3. Contesti (`using [...]`) vs proprietà computazionali {#3-contexts-using-vs-computational-properties}

Verum separa la **dependency injection a runtime** dal **tracciamento degli
effetti collaterali a tempo di compilazione** in due meccanismi distinti:

| Meccanismo | Sintassi | Cosa traccia | Fase |
|------------|----------|--------------|------|
| **Sistema di contesti** | `context`, `provide`, `using [...]` | Dipendenze a runtime sostituibili (`Database`, `Logger`, `Clock`, `FileSystem`, servizi personalizzati) | Runtime (DI esplicita) |
| **Proprietà computazionali** | Inferite automaticamente (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Effetti collaterali osservati nel corpo di una funzione e nelle funzioni chiamate | Tempo di compilazione (costo a runtime `0 ns`) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Un chiamante fornisce l'implementazione concreta tramite `provide` (per
esempio, un vero logger strutturato in produzione o uno spy in memoria in uno
unit test). Le funzioni integrate del compilatore come `print`, `assert` e
`panic` non richiedono una clausola `using [...]`.

:::info{title="Perché Verum non ha effetti algebrici"}
Verum intenzionalmente **non** dispone di effetti algebrici né di
continuazioni delimitate riprendibili, e non si riferisce mai alle proprietà
computazionali come a "effetti". Separare la DI esplicita a runtime
(`using [...]`) dalle proprietà computazionali inferite mantiene prevedibili
gli stack di chiamata per la generazione di codice nativo AOT, elimina
trasferimenti di controllo non locali nascosti e offre ai team un modello
mentale diretto: `using [...]` elenca *quali servizi devono essere forniti*,
mentre le proprietà computazionali descrivono *ciò che la funzione fa*.
:::

Consulta [Sistema di contesti](/it/docs/language/context-system).

### 4. Verifica graduale (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

La verifica in Verum è opt-in per singolo tipo e per singola funzione. Non
servono prove formali per iniziare a rilasciare codice:

1. **Type-checking rapido (`verum check`)** — itera con record ordinari,
   tipi somma e protocolli.
2. **Aggiungi raffinamenti e contratti (`verum verify`)** — vincola gli
   invarianti di dominio con raffinamenti `{ self > 0 }` o clausole
   `requires` / `ensures` e risolvili tramite la pipeline SMT di Verum dove
   la correttezza conta.
3. **Scegli il tuo livello di esecuzione (`verum run --tier`)** — esegui
   immediatamente sull'interprete di VBC (bytecode Verum) (Livello 0) o
   compila in codice macchina nativo tramite LLVM AOT (Livello 1):

```bash
verum check app.vr                     # type-checking rapido
verum verify app.vr                    # risolvi raffinamenti e contratti via SMT
verum run --tier interpret app.vr      # Livello 0: interprete VBC (abbreviazione: --interp)
verum run --tier aot app.vr            # Livello 1: binario nativo LLVM (abbreviazione: --aot)
```

Inizia con i controlli a runtime nel profilo `application`, promuovi i moduli
critici a `@verify(static)` o `@verify(formal)` ed eleva a `@verify(certified)`
solo per i confini che giustificano certificati di prova.

Consulta [Verifica graduale](/it/docs/verification/gradual-verification) e
[Livelli di esecuzione](/it/docs/architecture/runtime-tiers).

### 5. L'insidia delle 54 parole chiave non associabili {#5-the-54-unbindable-keywords-gotcha}

La specifica del linguaggio Verum riserva solo **3 parole chiave principali**
(`let`, `fn`, `is`), mantenendo contestuale gran parte del vocabolario
grammaticale. In pratica, tuttavia, il parser attualmente rifiuta **54** token
di parole chiave nelle posizioni di binding delle variabili.

Usare parole inglesi comuni come `view`, `checked`, `match`, `in`, `as`,
`async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, oppure parole del flusso di
controllo (`if`, `else`, `for`, `while`, `loop`, `break`, `continue`,
`return`) produce `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Inoltre, `mut`, `ref`, `self`, `Self`, `true` e `false` non possono essere
usati come nomi di variabile. Ogni volta che incontri `E071`, rinomina il
binding con un sostantivo più specifico o aggiungi un underscore finale
(`view_`).

Consulta il [Riferimento alle parole chiave](/it/docs/reference/keywords) per la
classificazione grammaticale completa e [Diagnostica](/it/docs/reference/diagnostics)
per la spiegazione degli errori.

## Dove andare adesso {#where-to-go-next}

- **[La tua prima ora](/it/docs/getting-started/first-hour)** — apri Studio,
  esegui un programma e uno script e verifica un contratto limitato end-to-end.
- **[Hello, World](/it/docs/getting-started/hello-world)** — crea uno scaffold
  di progetto con `verum new`, dimostra un tipo di raffinamento ed esegui i test.
- **[Tour del linguaggio](/it/docs/getting-started/tour)** — esplora tipi,
  protocolli, contesti, concorrenza, verifica e metaprogrammazione.
- **Guide alla migrazione da altri linguaggi:**
  - [Migrare da Rust](/it/docs/migrating/from-rust)
  - [Migrare da TypeScript](/it/docs/migrating/from-typescript)
  - [Migrare da Go](/it/docs/migrating/from-go)
- **[Panoramica della libreria standard](/it/docs/stdlib/overview)** — esplora
  collezioni, I/O, rete, concorrenza e moduli di verifica.

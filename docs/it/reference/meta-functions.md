---
sidebar_position: 9
title: Metafunzioni
description: "Il registro completo delle funzioni a tempo di compilazione con prefisso @ e delle primitive del compilatore in posizione di espressione."
locale: "it"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/it/docs/reference/meta-functions"
---

# Metafunzioni {#meta-functions}

Verum usa il prefisso `@` in modo coerente per i costrutti a tempo di compilazione e
intrinseci del compilatore: attributi di dichiarazione (`@derive(Clone)`), macro
definite dall'utente (`@sql_query("...")`) e le **metafunzioni** in posizione di
espressione documentate qui. In nessun punto del linguaggio esiste il suffisso `!`
in stile Rust.

Il compilatore convalida ogni chiamata `@name(...)` in posizione di espressione rispetto a un
unico registro autorevole (`crates/verum_ast/src/meta_fn.rs::REGISTRY`),
condiviso dal parser (`verum_fast_parser`), dal type checker (`verum_types`) e
dal generatore di codice VBC (`verum_vbc`).

## Modello mentale e grammatica {#mental-model-and-grammar}

La grammatica enumera direttamente ventuno nomi principali di metafunzioni sotto
`meta_function_name`; le restanti forme registrate in posizione di espressione raggiungono
la posizione di espressione tramite `meta_call`:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Un esempio minimale che combina configurazione a tempo di compilazione, conversione in stringa dei token
e operazioni numeriche polimorfiche:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### Applicazione del registro e diagnostica {#registry-enforcement-and-diagnostics}

Ogni `@name(...)` in posizione di espressione viene verificato rispetto a
`verum_ast::meta_fn::REGISTRY` (oltre al namespace aperto `@builtin_*`) prima che
l'inferenza di tipo assegni un tipo di risultato. Nulla ricade silenziosamente su `Unit`
o `nil`.

| Codice | Condizione | Esempio |
|--------|------------|---------|
| `E0410` | Metafunzione sconosciuta (errore di compilazione irreversibile): `@name` non è né in `verum_ast::meta_fn::REGISTRY`, né in `@builtin_*`, né una dichiarazione `meta` nell'ambito corrente. Include un suggerimento "did you mean" entro distanza di edit 3. | `@zzznotathing(1)` |
| `E0441` | `@name` corrisponde a una macro `meta` dichiarata nel modulo, ma l'espansione delle macro a livello di espressione non è ancora abbassata. | `@my_macro(1)` |
| `E0442` | `@name` è registrato con `Status::Unimplemented` (riservato dal linguaggio, non esiste alcun abbassamento). Rifiutato per nome anziché restituire `nil`. | `@type_name(Int)` |
| `E0443` | Il numero di argomenti viola il contratto `Arity` registrato (`Exact`, `Range` o `AtLeast`). | `@abs(1, 2, 3)` oppure `@abs()` |
| `E0444` | Il tipo di argomento viola il contratto `ArgKind` registrato (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), oppure un marcatore di tipo cubico è usato in posizione di valore. | `@sqrt("text")` oppure `@intrinsic(foo)` |
| `E0445` | Diagnostica a tempo di compilazione sollevata dalla chiamata `@error("...")` del programma stesso. | `@error("unsupported target")` |
| `E0446` | Metafunzione con arità diversa da zero nominata senza parentesi (non può essere passata come valore di prima classe; avvolgerla in una lambda). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="Forma base @name vs @name()"}

Le metafunzioni ad arità zero (`@file`, `@line`, `@column`, `@module`, `@function`,
`@builtin_i0`, `@builtin_i1`) possono essere scritte con o senza parentesi:
`@file` e `@file()` sono identici.

Le metafunzioni con arità esatta diversa da zero non possono essere passate nude come valori
funzione. Avvolgerle in una lambda:

```verum
// Rifiutato con E0446:
// integrate(@sin, 0.0, 3.14159265, 100000)

// Valido:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## Valutazione a tempo di compilazione e intervalli cubici {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **Arità:** `AtLeast(1)` (`[Any]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Forza la valutazione a tempo di compilazione di un'espressione nei contesti in cui è richiesta
una valutazione costante (ad esempio dimensioni di array o dichiarazioni di costanti).
`@const` richiede l'abbassamento del valore a tempo di compilazione; un'espressione che non può essere
materializzata prima della generazione di codice VBC viene rifiutata.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### Primitive per intervalli cubici {#cubical-interval-primitives}

Sei operazioni su intervalli registrate vengono eseguite nel kernel dei tipi cubici con
operandi `Interval` verificati:

| Funzione | Arità | Argomenti | Restituisce | Stato |
|----------|-------|-----------|-------------|-------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | Implementato |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | Implementato |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | Implementato |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementato |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | Implementato |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | Implementato |

- `@builtin_i0` e `@builtin_i1` producono gli estremi dell'intervallo `0` e `1`.
- `@builtin_interval_rev(i)` calcola l'inversione dell'estremo (`1 - i`).
- `@builtin_interval_meet(i, j)` e `@builtin_interval_join(i, j)` calcolano il
  meet (`i ∧ j`) e il join (`i ∨ j`) del reticolo di De Morgan.
- `@builtin_interval_eq(i, j)` confronta due termini intervallo per verificarne l'uguaglianza.

### `Glue` sulla faccia vuota {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)` costruisce un valore di `Glue<A>(@builtin_i0, family, evidence)`. Passare direttamente l'estremo primitivo. Una variabile chiamata `i0` non può stabilire che la faccia sia vuota. Il compilatore verifica `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>` (dove `core.math.hott.I` è l'alias della libreria standard per `Interval`), e `base: A`. Non ci sono pareti su questa faccia, quindi non viene eseguita alcuna mappa di equivalenza.

Proiezioni ripetute possono restituire la stessa base. Per preservare la proprietà, `@builtin_glue_empty` rifiuta una base affine o un prestito esclusivo con `E405`.

`@builtin_unglue(g)` restituisce la base globale di tipo `A` memorizzata nel valore verificato `g`. Passare un valore al di fuori di `Glue` solleva `E0444`. Questa regola a runtime non costruisce grafi su facce non vuote né ammette termini `Glue` non verificati nel kernel.

### Il namespace aperto `@builtin_*` {#the-open-builtin-namespace}

Il namespace `@builtin_*` include le operazioni su intervalli e `Glue` registrate sopra. Per i nomi privi di una voce in `REGISTRY`, il compilatore utilizza la dichiarazione della libreria standard e qualsiasi regola di tipizzazione dedicata. Le seguenti operazioni cubiche hanno le proprie regole.

- `@builtin_hcomp(phi, walls, base)` — composizione omogenea su un'estensione
  d'intervallo `phi: Interval`, una famiglia di pareti `Interval -> A` e un testimone di base `base: A`
  (3 argomenti).
- `@builtin_path_app(p, i)` — applica un `Path` cubico `p` a `i: Interval`
  (2 argomenti).
- `@builtin_transport(p, x)` — trasporta `x` lungo un cammino di tipi `p`
  (2 argomenti).

L'uso di un marcatore di **tipo** cubico (come un alias `@builtin_*` a livello di tipo)
in posizione di valore viene rifiutato con `E0444`.

## Diagnostica a tempo di compilazione {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **Arità:** `Exact(1)` (`[TextLiteral]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Emette un errore a tempo di compilazione (`E0445`) con il messaggio letterale e interrompe
la compilazione. L'argomento deve essere un letterale testo (`E0444` altrimenti).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **Arità:** `Exact(1)` (`[TextLiteral]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Emette un avviso a tempo di compilazione con il messaggio letterale e prosegue
la compilazione, valutando a `()`. L'argomento deve essere un letterale testo.

```verum
@warning("deprecated configuration flag enabled");
```

## Manipolazione dei token {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **Arità:** `Exact(1)` (`[Any]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Restituisce il testo sorgente formattato di `expr` come costante `Text` a tempo di compilazione
senza valutare `expr`.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **Arità:** `AtLeast(0)` (`[Any]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Compatta zero o più argomenti letterali in un'unica costante `Text` a tempo di compilazione.
`@concat()` con zero argomenti è valido e valuta alla stringa vuota `""`.
Gli argomenti non letterali vengono rifiutati al momento dell'abbassamento.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## Configurazione di compilazione {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **Arità:** `Exact(1)` (`[CfgPredicate]`) · **Lista grammaticale:** sì · **Stato:** Implementato

Valuta un predicato di configurazione a tempo di compilazione tramite `CfgEvaluator` e
produce una costante `Bool`. Forme di predicato supportate:

- Flag di funzionalità: `@cfg(feature = "async")`
- SO target / arch / ampiezza puntatore / endianness: `@cfg(target_os = "linux")`,
  `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- Famiglia di piattaforma / modalità: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`,
  `@cfg(test)`
- Combinatori: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`,
  `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Come attributo di dichiarazione o di blocco, `@cfg` esclude elementi inattivi, metodi,
casi di varianti, campi di payload e blocchi di istruzioni prima del type checking. Vedere
[Attributi](/it/docs/language/attributes#conditional-compilation-cfg) e
[Registro degli attributi](/it/docs/reference/attribute-registry#conditional-compilation).

## Posizione nel sorgente {#source-location}

Tutte e cinque le metafunzioni di posizione nel sorgente accettano zero argomenti (`Exact(0)`), sono
elencate in `meta_function_name` e possono essere scritte senza parentesi (`@file`) o chiamate
(`@file()`).

:::caution{title="Output attuale della generazione di codice per @file, @line e @column"}

`@module()` e `@function()` producono il percorso del modulo contenitore e il nome della
funzione. `@line()` e `@column()` attualmente valutano a `0`, e `@file()`
restituisce il prefisso del modulo contenitore mentre le posizioni sorgente per singola chiamata non sono
ancora propagate nella generazione di codice VBC.

:::

### `@file()` {#file}

Restituisce l'identificatore del file della posizione sorgente corrente come `Text`.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

Restituisce il numero di riga del sorgente come `Int`.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

Restituisce il numero di colonna del sorgente in base 1 come `Int`.

### `@module()` {#module}

Restituisce il percorso puntato del modulo corrente come `Text` (ad esempio
`"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

Restituisce il nome semplice della funzione contenitrice come `Text`.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## Numeriche {#numeric}

Quattordici metafunzioni numeriche vengono abbassate direttamente in singole istruzioni VBC. Entrano
in posizione di espressione tramite `meta_call`, e ciascuna è implementata
con arità fissa e controlli sugli argomenti numerici.

Cinque sono **polimorfiche su `Numeric`** (`Int` o `Float`): se tutti gli argomenti
sono `Int`, il risultato è `Int`; se un qualsiasi argomento è `Float`, il risultato si amplia
a `Float`:

| Funzione | Arità | Argomenti | Restituisce | Stato |
|----------|-------|-----------|-------------|-------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` o `Float` | Implementato |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementato |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementato |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` o `Float` | Implementato |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` o `Float` | Implementato |

Nove accettano **in ingresso float e restituiscono `Float`** (gli argomenti interi vengono convertiti per coercizione):

| Funzione | Arità | Argomenti | Restituisce | Stato |
|----------|-------|-----------|-------------|-------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | Implementato |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// Ricorrenza polimorfica su Int:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## Vie d'uscita verso il backend {#backend-escape-hatches}

Queste forme a basso livello si rivolgono direttamente a VBC, assembly inline, LLVM o MLIR.
Il codice applicativo dovrebbe preferire le normali funzioni della libreria standard; questi nomi
esistono principalmente per `core/` e per il codice di sistema a basso livello.

| Funzione | Arità | Argomenti | Restituisce | Stato | Note |
|----------|-------|-----------|-------------|-------|------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferito dall'intrinseco | Implementato | Smista un intrinseco VBC denominato. Il primo argomento deve essere un letterale testo (`E0444` su identificatori nudi). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | inferito dal contesto | Implementato | Emette un intrinseco VBC tramite identificatore opcode nudo (usato in `core/math/`). Il primo argomento deve essere un identificatore. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | Implementato | Istruzione di assembly inline / barriera (es. `@asm("lfence")`). Valuta a `()` come no-op nell'interprete sequenziale di Livello 0; l'emissione nativa ha come target il Livello 1. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferito dal contesto / `()` | Implementato | Via d'uscita verso il backend LLVM in posizione di espressione; valuta a `()` nel Livello 0. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | inferito dal contesto / `()` | Implementato | Di solito scritto come attributo di dichiarazione (`@llvm_only(reason = "...")`); accettato anche in posizione di espressione con lo stesso abbassamento di `@llvm`. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **Non implementato** (`E0442`) | Riservato; rifiutato al momento della chiamata. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Non implementato** (`E0442`) | Riservato; rifiutato al momento della chiamata. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **Non implementato** (`E0442`) | Riservato; rifiutato al momento della chiamata. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **Non implementato** (`E0442`) | Riservato; rifiutato al momento della chiamata. |

## Introspezione a runtime {#runtime-introspection}

| Funzione | Arità | Argomenti | Restituisce | Stato | Note |
|----------|-------|-----------|-------------|-------|------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | Implementato | Estrae l'indice del tag discriminante di un valore di tipo somma tramite VBC `GetTag`. |
| `@has_gpu()` | `Exact(0)` | — | — | **Non implementato** (`E0442`) | Riservato; rifiutato al momento della chiamata. |

## Gestione degli errori e asincronia {#error-handling-and-async}

| Funzione | Arità | Argomenti | Restituisce | Stato | Note |
|----------|-------|-----------|-------------|-------|------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementato | Valuta `expr` (invocando una closure a zero argomenti se fornita) all'interno di un confine VBC `TryBegin`/`TryEnd`, restituendo `Result.Ok(v)` o `Result.Err(exc)`. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | Implementato | Cattura le violazioni della sicurezza di memoria CBGR da `expr` o da una closure a zero argomenti come `Result.Err(...)`. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | Implementato | Esegue un'espressione asincrona in modo sincrono nel Livello 0 e ne produce il risultato. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | Implementato | Accetta 1 o 2 argomenti (usato sia come modificatore di nursery a 1 argomento come `nursery @timeout(100.ms) { ... }` sia in forma di chiamata a 2 argomenti); restituisce il primo argomento valutato. |

## Memoria e CBGR {#memory-and-cbgr}

| Funzione | Arità | Argomenti | Restituisce | Stato | Note |
|----------|-------|-----------|-------------|-------|------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | Implementato | Trasferisce la proprietà di `val` e ne sopprime il distruttore. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | Implementato | Verifica l'identità di riferimento/puntatore (`CmpI::Eq`). |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementato | Legge la generazione CBGR portata da un riferimento. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | Implementato | Legge la generazione CBGR memorizzata nell'intestazione di allocazione. |

## Collezioni e unwrapping {#collections-and-unwrapping}

| Funzione | Arità | Argomenti | Restituisce | Stato | Note |
|----------|-------|-----------|-------------|-------|------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | Implementato | Estrae il campo di payload 0 di un `Maybe<T>` o di una variante portatrice di dati; va in panic se assente. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | Implementato | Alloca una `List<T>` vuota con un suggerimento opzionale di capacità. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | Implementato | Alloca una `List<Byte>` vuota di byte impaccati (1 byte per elemento; capacità predefinita 16 se omessa). |


## Introspezione dei tipi {#type-introspection}

:::caution{title="Riservate e rifiutate (E0442)"}

Tutte e tredici le metafunzioni di introspezione dei tipi in posizione di espressione qui sotto sono
registrate in `verum_ast::meta_fn::REGISTRY` con `Status::Unimplemented`.
La chiamata di una qualsiasi di esse in posizione di espressione viene rifiutata con `E0442` indicando il nome della
metafunzione anziché restituire `nil`:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Per dimensione, allineamento, stride, nome del tipo e ID del tipo, usare le
[Proprietà dei tipi](/it/docs/language/type-properties) (`T.size`, `T.alignment`,
`T.stride`, `T.name`, `T.id`). All'interno delle dichiarazioni `meta fn`, usare il
meta-contesto `TypeInfo` (`core.meta.contexts.TypeInfo`).

:::

Tutte le forme che accettano un tipo passano il tipo come **argomento posizionale** tra
parentesi (`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`), non come
argomento di tipo generico.

| Funzione | Arità | Argomenti | Lista grammaticale | Ritorno previsto | Stato |
|----------|-------|-----------|--------------------|------------------|-------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | sì | `Text` (preferire `T.name`) | **Non implementato** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | sì | `List<(Text, Type)>` | **Non implementato** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | sì | `Type` | **Non implementato** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | sì | `List<(Text, Type)>` | **Non implementato** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | sì | `List<(Text, Type)>` | **Non implementato** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | sì | espressione di campo | **Non implementato** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | sì | `Bool` | **Non implementato** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | sì | `Bool` | **Non implementato** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | sì | `Bool` | **Non implementato** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | sì | `Bool` | **Non implementato** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usare `T.size`) | **Non implementato** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usare `T.alignment`) | **Non implementato** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | no | `Int` (usare `T.id`) | **Non implementato** (`E0442`) |

### Firme di superficie previste {#intended-surface-signatures}

- **`@type_name(T)`** — nome canonico di `T` come `Text` (ad esempio
  `"cog.models.User"`). Equivalente a `T.name`.
- **`@type_of(expr)`** — valore di tipo a tempo di compilazione di `expr`.
- **`@type_fields(T)` / `@fields_of(T)`** — descrittori dei campi di un tipo record
  nell'ordine di dichiarazione.
- **`@variants_of(T)`** — descrittori delle varianti di un tipo somma.
- **`@field_access(instance, "field")`** — accesso a un campo a tempo di compilazione tramite nome
  letterale del campo.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — predicati `Bool` di
  classificazione.
- **`@implements(T, P)`** — test `Bool` di conformità a un protocollo.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — sostituiti dalle proprietà
  dei tipi `T.size`, `T.alignment` e `T.id`.

```verum
// Forma di riflessione prevista dentro una meta fn (usando i metodi di TypeInfo):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## Meta-builtin per asset di compilazione e informazioni sul progetto {#build-asset-and-project-info-meta-builtins}

:::caution{title="Non nel registro delle espressioni @ (E0410 se chiamate con @)"}

Gli helper per il caricamento degli asset e la marcatura di versione qui sotto sono registrati come
builtin del meta-interprete sotto `BuildAssets` e `ProjectInfo`
(`crates/verum_compiler/src/meta/builtins/build_assets.rs` e
`project_info.rs`), **non** in `verum_ast::meta_fn::REGISTRY`. Scrivere
`@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`,
`@project_git_revision()` o `@project_build_time_ms()` in una normale
posizione di espressione fallisce con l'errore di compilazione irreversibile `E0410`.

All'interno di una `meta fn`, accedere agli asset di compilazione e ai metadati del progetto tramite i
contesti `BuildAssets` e `ProjectInfo` (`core.meta.contexts`).

:::

### Builtin sandbox per asset di compilazione (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

Tutti i percorsi sono risolti rispetto alla radice del progetto e alle directory
degli asset configurate:

- I percorsi assoluti (come `/etc/passwd`) vengono rifiutati prima di qualsiasi chiamata al
  filesystem.
- L'attraversamento dei percorsi (`..`) fallisce con un errore di sandbox.
- I collegamenti simbolici che escono dalla radice del progetto falliscono il controllo di risoluzione del percorso.
- I percorsi sono percorsi letterali relativi al progetto senza espansione di variabili
  d'ambiente.

| Builtin | Firma | Descrizione | Stato `@`-expr |
|---------|-------|-------------|----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | Carica i byte del file relativo alla radice del progetto | `E0410` come `@embed` (solo meta builtin) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | Corrispondenza ricorsiva dei file di progetto in ordine lessicografico (profondità massima 64; supporta `*`, `?` e `**` isolato) | `E0410` come `@embed_glob` (solo meta builtin) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | Legge testo UTF-8 relativo alla radice del progetto | solo meta builtin |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | Analizza un file TOML dalla tabella radice in una `Map` a tempo di compilazione | solo meta builtin |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | Analizza un file TOML (`1` argomento restituisce `Map<Text, Any>`); con `fn_name` (`2` argomenti), invoca la `meta fn` utente `fn_name` su quella mappa e restituisce `Any` (tipicamente `List<Item>`) | `E0410` come `@codegen` (solo meta builtin) |
| `asset_exists(path)` | `(Text) -> Bool` | Verifica se esiste un percorso di asset | solo meta builtin |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | Elenca le voci di directory sotto la radice del progetto | solo meta builtin |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | Restituisce `(size, mtime_ns, is_dir, is_file, is_symlink)` | solo meta builtin |

### Builtin per la marcatura di versione (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

La pipeline popola i metadati del progetto (versione da `Verum.toml`, revisione git
e timestamp di compilazione) nel meta-contesto. Quando la revisione git o
l'acquisizione dell'orologio di sistema non sono disponibili (oppure non vengono
popolate nel meta-contesto), `project_git_revision()` ripiega su `""` e
`project_build_time_ms()` ripiega su `0`:

| Builtin | Firma | Fallback | Stato `@`-expr |
|---------|-------|----------|----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `E0410` come `@version_stamp` (solo meta builtin) |
| `project_git_revision()` | `() -> Text` | `""` | `E0410` come `@project_git_revision` (solo meta builtin) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `E0410` come `@project_build_time_ms` (solo meta builtin) |

## Riepilogo completo del registro {#complete-registry-summary-all-66-rows-builtin}

Tutte le 68 voci registrate qui sotto corrispondono testualmente a
`crates/verum_ast/src/meta_fn.rs::REGISTRY` (oltre al namespace aperto
`@builtin_*`). Le righe contrassegnate come **Non implementato** vengono
rifiutate con `E0442` al momento della chiamata.

| Metafunzione | Arità | Tipi di argomento | Lista grammaticale | Restituisce | Stato |
|--------------|-------|-------------------|--------------------|-------------|-------|
| `@const` | `AtLeast(1)` | `[Any]` | sì | valore dell'expr | Implementato |
| `@builtin_i0` | `Exact(0)` | `[]` | no | `Interval` | Implementato |
| `@builtin_i1` | `Exact(0)` | `[]` | no | `Interval` | Implementato |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | no | `Interval` | Implementato |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implementato |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | no | `Interval` | Implementato |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | no | `Bool` | Implementato |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | no | `Glue<A>(@builtin_i0, family, evidence)` | Implementato |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | no | `A` | Implementato |
| `@builtin_*` (namespace aperto) | definito dalla dichiarazione | definito dalla dichiarazione | no | definito dalla dichiarazione | definito dalla dichiarazione |
| `@error` | `Exact(1)` | `[TextLiteral]` | sì | `!` (`E0445`) | Implementato |
| `@warning` | `Exact(1)` | `[TextLiteral]` | sì | `()` | Implementato |
| `@stringify` | `Exact(1)` | `[Any]` | sì | `Text` | Implementato |
| `@concat` | `AtLeast(0)` | `[Any]` | sì | `Text` | Implementato |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | sì | `Bool` | Implementato |
| `@file` | `Exact(0)` | `[]` | sì | `Text` | Implementato (prefisso del modulo) |
| `@line` | `Exact(0)` | `[]` | sì | `Int` | Implementato (restituisce `0`) |
| `@column` | `Exact(0)` | `[]` | sì | `Int` | Implementato (restituisce `0`) |
| `@module` | `Exact(0)` | `[]` | sì | `Text` | Implementato |
| `@function` | `Exact(0)` | `[]` | sì | `Text` | Implementato |
| `@type_name` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | sì | — | Non implementato (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | sì | — | Non implementato (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | sì | — | Non implementato (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | sì | — | Non implementato (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | no | — (usare `T.size`) | Non implementato (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | no | — (usare `T.alignment`) | Non implementato (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | no | — (usare `T.id`) | Non implementato (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | no | definito dall'intrinseco | Implementato |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | no | inferito dal contesto | Implementato |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | no | — | Non implementato (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | Non implementato (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | no | — | Non implementato (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | `()` | Implementato |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | no | inferito dal contesto | Implementato |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | no | inferito dal contesto | Implementato |
| `@with_params` | `AtLeast(1)` | `[Any]` | no | — | Non implementato (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | no | `Int` | Implementato |
| `@has_gpu` | `Exact(0)` | `[]` | no | — | Non implementato (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | no | `Int` o `Float` | Implementato |
| `@sqrt` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@sin` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@cos` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@tan` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@log` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@exp` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@floor` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@ceil` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@round` | `Exact(1)` | `[Float]` | no | `Float` | Implementato |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementato |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementato |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | no | `Int` o `Float` | Implementato |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | no | `Int` o `Float` | Implementato |
| `@catch` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implementato |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | no | `Result<T, E>` | Implementato |
| `@block_on` | `Exact(1)` | `[Any]` | no | `T` | Implementato |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | no | `T` | Implementato |
| `@forget` | `Exact(1)` | `[Any]` | no | `()` | Implementato |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | no | `Bool` | Implementato |
| `@get_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implementato |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | no | `Int` | Implementato |
| `@unwrap` | `Exact(1)` | `[Any]` | no | `T` | Implementato |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<T>` | Implementato |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | no | `List<Byte>` | Implementato |

## Vedi anche {#see-also}

- **[Attributi](/it/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg` e regole per gli attributi di dichiarazione.
- **[Registro degli attributi](/it/docs/reference/attribute-registry)** — ogni
  attributo di dichiarazione registrato con target e semantica.
- **[Metaprogrammazione](/it/docs/language/meta/overview)** — `meta fn`,
  `quote` e macro a stadi.
- **[Funzioni integrate](/it/docs/reference/builtins)** — controparti a
  runtime (`print`, `assert`, `panic`).
- **[Proprietà dei tipi](/it/docs/language/type-properties)** — `T.name`,
  `T.size`, `T.alignment`, `T.stride` e `T.id`.

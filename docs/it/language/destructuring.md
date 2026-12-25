---
sidebar_position: 31
title: Destrutturazione
description: "Destrutturazione di tuple, array, record e pattern annidati in `let`, assegnamento e parametri."
locale: "it"
canonicalId: "language/destructuring"
canonicalSha256: "1d92d4f71d4b32d5"
slug: "/it/docs/language/destructuring"
---

# Destrutturazione {#destructuring}

Verum consente i pattern sul lato sinistro dei binding `let`, degli
assegnamenti, degli assegnamenti composti e dei parametri di funzione. Questa pagina
costituisce il riferimento completo della grammatica e della semantica; per le forme dei pattern
stessi, vedi [Pattern](/it/docs/language/patterns).

La proprietà condivisa è la seguente: ovunque sia valido un nome di binding, è valido
un pattern strutturale.

## Destrutturazione in `let` {#destructuring-let}

### Tuple {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignora componenti:
let (first, _, _, fourth) = four_tuple();

// Una tupla a singolo elemento richiede una virgola finale:
let (a,) = (5,);
```

La destrutturazione di una tupla affine o lineare con nome e proprietà esclusiva (inclusi
i parametri di funzione, i pattern parziali come `let (key, _) = entry;` e gli alias di tipo
trasparenti) trasferisce direttamente la proprietà di ciascun componente associato senza
clonare, ritirando i componenti saltati all'uscita dallo scope sia al Livello 0
sia al Livello 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // sposta `first`; ritira il secondo elemento saltato
    first
}
```

Le tuple senza restrizioni continuano a essere copiate normalmente; tentare di spostare un elemento affine o
lineare attraverso un prestito dereferenziato viene rifiutato.

### Array e slice {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // scarta il resto
let [.., last] = list;                      // prende solo l'ultimo
let [a, b, .., y, z] = list;                // prefisso e suffisso

// Dimensione esatta — l'annotazione dichiara la lunghezza:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Controllo della lunghezza e inizializzazione"}
**La lunghezza viene controllata.** Un pattern la cui lunghezza non concorda con
`[T; N]` produce `error<E400>: this pattern binds 2 element(s), but the
type is [_; 3]`.

Un'annotazione di array a dimensione fissa preserva l'inizializzatore, inclusi i valori
restituiti da chiamate di funzione.

Un pattern slice è un limite **inferiore**, quindi solo un eccesso di lunghezza costituisce un errore:
`[first, ..]`, `[.., last]` e `[a, .., z]` rispetto a `[Int; 3]` vanno tutti
bene, mentre `[a, b, c, d, ..]` produce `error<E400>: this pattern binds at
least 4 element(s), but the type is [_; 3]`.
:::

`..` può comparire **una sola volta** per pattern. `..tail` associa lo slice
rimanente; un `..` semplice lo scarta.

### Record {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // associa campi con lo stesso nome
let Point { x, y, .. } = origin();           // estrae due campi, scarta z
let Point { x: px, y: py, .. } = origin();   // rinomina durante il binding
```

La destrutturazione di record richiede il percorso al tipo:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Varianti {#variants}

La destrutturazione di varianti combina le forme a record e a tupla:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev;                   // variante a tupla
let Event.Keypress { code, modifiers } = ev; // variante a record
let Event.Tick = ev;                         // variante unitaria
```

## Assegnamento con destrutturazione {#destructuring-assignment}

I binding esistenti a sinistra possono essere **riassegnati** con gli stessi
pattern:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // scambio parallelo

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // assegnamento per posizione nell'array
```

Assegnamento con destrutturazione di record:

```verum
let mut cfg = Config.default();
Config { timeout, .. } = load_override();    // aggiorna il campo timeout
```

### Assegnamento composto con destrutturazione {#compound-assignment-with-destructuring}

Gli operatori composti si applicano componente per componente:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Quando una destrutturazione può fallire — un pattern refutabile — usa `let else`
per imporre un ramo alternativo divergente:

```verum
let Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Il blocco `else` deve divergere (return, continue, break, panic, ecc.)
```

Dopo `let else`, il binding è nello scope e ha il tipo **ristretto**:
`user: User` (non `Maybe<User>`).

Gli scrutinee temporanei in `let ... else` restano posseduti per tutta la durata del match e vengono
rilasciati in modo pulito se l'esecuzione entra nel blocco divergente `else`
(anche durante l'unwind). Quando un pattern `let ... else` estrae campi annidati
posseduti, affini, con `Drop` o generici da un temporaneo in uscita o da uno
scrutinee affine/lineare (come un payload di variante memorizzato all'interno di un
record affine), la proprietà viene trasferita una sola volta alle variabili locali associate
senza doppio rilascio dei campi estratti e senza innescare una clonazione illegale,
mentre eventuali campi fratelli non corrispondenti o saltati vengono rilasciati una volta
all'uscita dallo scope sia al Livello 0 sia al Livello 1 AOT.

## Catene `if let` {#if-let-chains}

Più pattern refutabili possono concatenarsi con `&&` in `if`/`while`:

```verum
if let Some(a) = ra
   && let Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

I binding si accumulano: `a` è nello scope quando si valuta il pattern di
`b`, ed entrambi sono nello scope nel corpo. Un ramo `else` non ne vede
**nessuno**.

`while let` funziona allo stesso modo:

```verum
while let Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Destrutturazione in `for` {#destructuring-in-for}

Le variabili del ciclo usano l'intera grammatica dei pattern:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Destrutturazione nei parametri di funzione {#destructuring-in-function-parameters}

Il pattern di un parametro può essere qualsiasi pattern:

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn handle(Event.Keypress { code, .. }: &Event) {
    if code == 27 { exit_app(); }
}
```

I pattern sui parametri devono essere **irrefutabili** — devono sempre
corrispondere. Un pattern refutabile (ad esempio una variante) in posizione di parametro
è un errore di compilazione. Usa `match` all'interno del corpo quando ti
serve una forma refutabile.

## Resto e valori ignorati {#rest-and-ignore}

| Costrutto  | In tuple/array            | Nei record             |
|------------|---------------------------|------------------------|
| `_`        | ignora una posizione      | ignora un campo        |
| `..`       | ignora la parte centrale  | ignora i campi restanti|
| `..name`   | associa il resto come slice | — (non valido nei record) |

```verum
let [_, _, x, ..] = items;             // ignora i primi due, associa il terzo
let [a, _, b, _, c] = five_slot();     // salta le posizioni pari
let Point { x, .. } = pt;              // i record usano .. per saltare
```

## Pattern annidati {#nested-patterns}

I pattern si annidano a profondità arbitraria:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Destrutturazione, assegnamento e `let else` supportano tutti le forme annidate.

## Attributi sui pattern {#attributes-on-patterns}

I singoli binding di un pattern possono portare attributi, per suggerimenti
di ottimizzazione o documentazione:

```verum
fn process(@unused x: Int, @must_use result: &mut Out) { ... }

let @cold (fallback, recovery) = disaster_path();
```

## Grammatica {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Vedi anche {#see-also}

- **[Pattern](/it/docs/language/patterns)** — grammatica dei pattern e rami di `match`.
- **[Pattern attivi](/it/docs/language/active-patterns)** — matcher di pattern
  definiti dall'utente.
- **[Sintassi](/it/docs/language/syntax)** — espressioni e istruzioni.

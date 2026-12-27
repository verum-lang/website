---
sidebar_position: 26
title: Comprensioni
description: "Comprensioni per liste, stream, mappe, insiemi e generatori con sintassi unificata delle clausole."
locale: "it"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/it/docs/language/comprehensions"
---

# Comprensioni {#comprehensions}

Verum dispone di cinque forme di comprensione, tutte basate sulla stessa
grammatica delle clausole. L'unica differenza è il **contenitore**, ovvero ciò che
l'espressione produce.

| Forma                             | Sintassi                               | Tipo risultato      |
|-----------------------------------|----------------------------------------|---------------------|
| Comprensione di lista             | `[expr for p in iter …]`               | `List<T>`           |
| Comprensione di stream            | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Comprensione di mappa             | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Comprensione di insieme           | `set{expr for p in iter …}`            | `Set<T>`            |
| Espressione generatore            | `gen{expr for p in iter …}`            | `Iterator<T>` esistenziale (`some I: Iterator<Item = T>`) |

La grammatica delle clausole è condivisa:

```text
for pattern in iterable         // estrae gli elementi
let pattern [: Type] = expr     // associa un valore intermedio
if condition                    // filtra
```

Dopo il primo `for`, è possibile concatenare qualsiasi numero di clausole, in qualsiasi ordine.

Una lista eager, un array fisso, una mappa o un insieme possono memorizzare riferimenti. Ciascun riferimento conserva il tempo di vita dello spazio di memoria a cui punta, anche quando una clausola `let` gli assegna un nuovo nome. Una funzione può restituire riferimenti a uno slice di input finché il chiamante mantiene in vita tale slice. Un riferimento a una variabile locale o a un valore per-iterazione scade quando il suo proprietario esce dallo scope.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Liste — `[expr for ... ]` {#lists-expr-for}

Una comprensione di lista viene valutata in modo eager. Il risultato predefinito è `List<T>`. Quando il tipo atteso è un array fisso, un singolo intervallo semiaperto non filtrato può stabilirne la lunghezza esatta. Ad esempio, `let sequence: [Int; 3] = [i for i in 1..4];` memorizza 1, 2 e 3. Un intervallo `0..N` corrisponde anche a `[T; N]` quando `N` è lo stesso parametro costante. Un limite a tempo di esecuzione o un filtro non possono stabilire la lunghezza dell'array.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Il compilatore unifica il tipo dell'espressione per determinare il tipo degli elementi;
annota il binding di destinazione per disambiguare se l'inferenza non riesce.

## Stream — `stream[expr for ...]` {#streams-stream-expr-for}

Sintassi di comprensione lazy basata su pull (che accetta anche un `yield` esplicito, come in `stream[yield n for n in source]`). L'espressione ha tipo `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Limiti attuali delle comprensioni stream[...]"}
Nell'attuale type checker, una comprensione `stream[...]` produce il tipo generico `Stream<T>`, che non espone ancora direttamente i combinatori `StreamExt` (`take`, `collect`, `next`, …) né un'implementazione di `Iterator`:

- Chiamare `.collect()`, `.take()` o `.next()` su un valore `stream[...]` viene rifiutato con `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Iterare su un valore `stream[...]` con `for` viene rifiutato con `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Per ottenere stream asincroni funzionanti con i combinatori (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), costruisci uno stream concreto usando i costruttori di `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) e i protocolli `Stream` / `StreamExt`.
:::

Le comprensioni di stream accettano qualsiasi sorgente iterabile o `Stream<T>`, come le righe di un testo:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Vedi [`stdlib/async`](/it/docs/stdlib/async) per i combinatori di `Stream` e `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Mappe — `{key: val for ... }` {#maps-key-val-for}

Produce una `Map<K, V>`. Si distingue da un letterale mappa grazie alla parola chiave `for`
dopo l'espressione del valore.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Scambia chiavi e valori:
let inverse = {v: k for (k, v) in original};
```

L'espressione della chiave viene valutata per prima, poi il valore; le chiavi duplicate
seguono il comportamento documentato della mappa (vedi [`stdlib/collections`](/it/docs/stdlib/collections)).

## Insiemi — `set{expr for ... }` {#sets-set-expr-for}

Il prefisso `set` disambigua da un blocco e da un letterale mappa. Produce un
`Set<T>`.

```verum
// `split_once` restituisce `Maybe<(Text, Text)>` — le due metà ai lati del
// separatore. Non esiste `Text.after_at`.
//
// Una clausola è `if <expression>`, `let <pattern> = <expression>`, oppure un altro
// `for` (grammatica: `comprehension_clause`). Non esiste `if let`: la guardia
// e il binding sono due clausole, in quest'ordine.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Una clausola let deve essere irrefutabile — non filtra"}

La clausola `let` di una comprensione associa una volta per riga e deve sempre avere successo.
Scrivere un pattern variante qualificato refutabile come
`let Maybe.Some((_, domain)) = email.split_once(&"@")` viene rifiutato a
tempo di compilazione con `error<E429>: a qualified variant pattern cannot bind
in a comprehension's 'let' clause — the clause binds once per row and
must always match`.

Filtra prima con una clausola `if`, poi associa con `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` filtra prima, poi `let` associa il valore trovato.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Generatori — `gen{expr for ... }` {#generators-gen-expr-for}

La più lazy tra le forme di contenitore: nessuna materializzazione, nessuna infrastruttura
di stream, solo il protocollo iteratore. Un'espressione `gen{…}` viene valutata
a un `Generator<T>`; una funzione può restituirla con quel nome concreto
oppure nasconderla dietro la sintassi canonica per i tipi di ritorno
esistenziali `some I: Iterator<Item = T>` (la grammatica accetta anche
`implement Protocol` e `impl Protocol` per tipi di protocollo statici,
mentre `some` è la forma esistenziale idiomatica; vedi
[Generici → Tipi esistenziali](/it/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Consuma un generatore tramite il protocollo iteratore (oppure nascondilo dietro
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Limite attuale delle espressioni gen{...}"}
Sebbene `core.async.generator.Generator<T>` implementi `Iterator`, il
tipo generico `Generator<T>` inferito per un'espressione `gen{...}` non
collega ancora il dispatch dei metodi di `Iterator` nel type checker: chiamare
`.collect()` o `.next()` produce `error<E400>` e iterarlo con
`for` produce `error<E405>`. Per ottenere iteratori lazy eseguibili, usa i
costruttori in `core.async.generator` (`Generator.from_fn`,
`generator_from_fn`, `generator_unfold`, `generator_range`,
`generator_repeat`, `generator_successors`) oppure definisci una funzione generatore
(`fn*`).
:::

Una nota sul parser: direttamente in posizione iterabile (`for v in gen{…}`)
la `{` viene interpretata come il corpo del ciclo — associa prima il generatore a un `let`,
oppure racchiudilo tra parentesi `(gen{…})`. È la stessa regola di disambiguazione dei
letterali record nelle condizioni `if`.

Un'espressione generatore è il modo più semplice per restituire un iteratore
senza definire un tipo iteratore con nome. Per iteratori con stato — quelli
con punti di `yield` — definisci invece una funzione generatore (`fn*`). Vedi
**[Generatori nelle funzioni](/it/docs/language/functions#generator-functions)**.

## Le clausole nel dettaglio {#clauses-in-detail}

### Clausola `for` {#for-clause}

Una comprensione di lista usa lo stesso iteratore e lo stesso tipo di elemento di un ciclo `for`. Iterare su una lista presa in prestito presta ciascun elemento, così un'espressione può ispezionarne i campi mentre il chiamante mantiene la lista.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Più clausole `for` si annidano (la più a sinistra è la più esterna):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Prodotto cartesiano di xs × ys
```

### Clausola `let` {#let-clause}

Associa un valore intermedio — evita di ricalcolare un valore nel corpo e
nelle clausole successive:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Clausola `if` {#if-clause}

Filtra. Viene eseguita dopo che tutte le clausole `for`/`let` precedenti sono nello scope:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // disco di raggio r
```

## Letterali stream {#stream-literals}

Oltre alle comprensioni, gli stream dispongono di una sintassi **letterale** per le forme
comuni:

```verum
let fives  = stream[5, 5, 5, ...];       // ciclo infinito di 5
let nats   = stream[0, 1, 2, ...];       // pattern rilevato: 0, 1, 2, 3, ...
let counts = stream[0..];                // intervallo infinito crescente
let lazy_r = stream[0..100];             // [0, 100) lazy
let inc    = stream[0..=100];            // [0, 100] lazy
```

I letterali stream sono accettati dal parser (`stream_literal_expr`) e
dispongono di lowering VBC, sebbene l'inferenza di tipo autonoma per i letterali stream
richieda attualmente ulteriore contesto di tipo. Per ottenere stream eseguibili,
usa i costruttori in `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; vedi [`stdlib/async`](/it/docs/stdlib/async)).

## Pattern su stream {#stream-patterns}

Il complemento dei letterali e delle comprensioni stream è il **pattern
matching** sui prefissi di stream:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` è un identificatore che cattura il resto dello stream (ancora
lazy). `stream[...all]` associa l'intero stream senza consumarlo.

I pattern su stream consumano gli elementi **in modo lazy**: `stream[a, b, ...rest]`
estrae esattamente due valori e lascia `rest` disponibile per ulteriori
iterazioni.

## Desugaring (per i più curiosi) {#desugaring-for-the-curious}

Una comprensione è equivalente a chiamate annidate sul protocollo
iteratore sottostante. Ad esempio:

```verum
[f(x) for x in xs if p(x)]
```

si traduce (desugaring) in:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Il compilatore emette la forma annidata direttamente per i contenitori
non-lista: `Stream`, `Map`, `Set` e il tipo esistenziale
`some I: Iterator`. Non viene allocata alcuna `List` intermedia.

## Quando scegliere quale forma {#when-to-choose-which}

| Se ti serve                                              | Usa                        |
|----------------------------------------------------------|----------------------------|
| Una collezione in memoria subito                         | **comprensione di lista**  |
| Input infiniti o costosi                                 | **comprensione di stream** |
| Una struttura di lookup indicizzata da chiavi calcolate  | **comprensione di mappa**  |
| Deduplicazione                                           | **comprensione di insieme**|
| Un iteratore da passare a un altro combinatore           | **espressione generatore** |

## Grammatica {#grammar}

Dal [riferimento della grammatica](/it/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Vedi anche {#see-also}

- **[Pattern](/it/docs/language/patterns)** — destrutturazione nelle clausole `for`/`let`.
- **[Funzioni → generatori](/it/docs/language/functions#generator-functions)** — la forma `fn*`.
- **[`stdlib/async`](/it/docs/stdlib/async)** — API di `Stream`.
- **[`stdlib/collections`](/it/docs/stdlib/collections)** — `List`, `Map`, `Set`.

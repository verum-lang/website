---
sidebar_position: 24
title: Iteratori
description: "Il protocollo Iterator, gli adattatori lazy, i terminatori e le regole sui riferimenti che determinano quanti asterischi richiede un parametro di closure."
locale: "it"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/it/docs/language/iterators"
---

# Iteratori {#iterators}

Un iteratore è qualsiasi tipo che risponde a `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Tutto il resto di questa pagina — adattatori, terminatori, cicli `for`, comprehension — si basa su quell'unico metodo. Un tipo che lo implementa ottiene gratuitamente l'intera superficie tramite i metodi predefiniti del protocollo.

## Avvio rapido {#quick-start}

Guida un contatore con stato che produce `Maybe` usando `while let` insieme a
un ciclo `for` in prestito su `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Ottenerne uno {#getting-one}

`iter()` su una collezione produce un iteratore che **prende in prestito**:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // produce &Int — xs rimane intatto
```

Questo conta più di quanto sembri a prima vista, e la sezione sui [riferimenti](#references-and-how-many-stars) qui sotto è quella da leggere se una closure dovesse mai rifiutare il type-checking.

## Adattatori lazy vs metodi eager {#lazy-adapters-vs-eager-methods}

Verum ti offre entrambe le forme, e la differenza è visibile nel tipo:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nulla è ancora calcolato
let b = xs.map(|x| x + 1);          // List<Int>   — calcolato, allocato
```

`xs.iter().map(f)` costruisce un piccolo record che contiene l'iteratore sorgente e la closure. Nessun elemento è stato toccato. `xs.map(f)` scorre subito la lista e ne restituisce una nuova.

Scegli la forma lazy quando intendi concatenare più operazioni — fonde l'intera catena in un unico passaggio e non alloca nulla nel mezzo:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // un solo passaggio, nessuna List intermedia
```

Scegli la forma eager quando vuoi direttamente il contenitore e non c'è alcuna catena da fondere. `xs.map(f)` esprime questo intento in modo diretto ed evita l'adattatore.

Una catena non fa nulla finché un **terminatore** non richiede un valore. `count`, `sum`, `fold`, `collect`, `any`, `for` — sono questi a guidarla. Senza uno di essi, la catena è solo un valore fermo in una variabile.

## Riferimenti e quanti asterischi servono {#references-and-how-many-stars}

`iter()` produce `&T`, quindi `Self.Item` è `&Int` per una `List<Int>`. Ne seguono due regole, che insieme spiegano ogni `*` che dovrai scrivere:

**L'aritmetica vede attraverso un riferimento.** Una closure che riceve `Self.Item` ottiene `&Int`, e l'aritmetica legge il valore:

```verum
xs.iter().map(|x| x + 1)      // x è &Int; x + 1 vale 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**I predicati ricevono un riferimento all'elemento**, un livello più in profondità. `filter`, `any`, `all`, `find` e `position` sono dichiarati come `fn(&Self.Item) -> Bool`. Quando vengono chiamati direttamente su `xs.iter()`, `Self.Item` è `&Int`, perciò il loro parametro è `&&Int` e un confronto richiede entrambi gli asterischi (mentre dopo `.map(|x| x + 1)`, `Self.Item` è un `Int` posseduto, quindi `.filter(|x| *x > 12)` richiede un solo asterisco):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | non `*n`, non `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

La regola da ricordare: **le closure di trasformazione prendono l'elemento, le closure predicato prendono un riferimento all'elemento.** Se un confronto protesta, aggiungi un asterisco; se protesta ancora, sei sul lato della trasformazione e devi toglierne uno.

Un `*` esplicito è sempre consentito dove si desidera il valore, e vale la pena scriverlo quando l'espressione è densa:

```verum
xs.iter().map(|x| *x * *x)    // uguale a |x| x * x, più facile da leggere
```

**Anche la stampa vede attraverso un riferimento.** Estrarre l'elemento da un `match` fa il binding di un `&Int`, e sia la f-string sia un `*` esplicito leggono il valore anziché l'indirizzo sottostante:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Lo stesso vale per un elemento di tipo record: `p.x` su un `&Point` legato in una variabile legge il campo, senza bisogno di alcun asterisco.

## Adattatori {#adapters}

Ciascuno restituisce un nuovo iteratore lazy. Tutti questi si compongono tra loro e con qualsiasi terminatore.

| Adattatore | Produce |
|---|---|
| `map(f)` | `f` applicata a ogni elemento |
| `filter(p)` | gli elementi per cui `p` vale — `p` riceve `&Item` |
| `filter_map(f)` | gli elementi per cui `f` ha restituito `Maybe.Some` |
| `flat_map(f)` / `flatten()` | ogni elemento mappato a un iteratore e appiattito |
| `take(n)` | i primi `n` |
| `skip(n)` | tutto ciò che segue i primi `n` |
| `take_while(p)` | gli elementi finché `p` non fallisce per la prima volta |
| `skip_while(p)` | gli elementi a partire dal primo fallimento di `p` |
| `step_by(n)` | un elemento ogni `n` |
| `enumerate()` | coppie `(index, item)` |
| `zip(other)` | coppie, fermandosi al lato più corto |
| `chain(other)` | questo iteratore, poi l'altro |
| `rev()` | dalla fine all'inizio — richiede `DoubleEndedIterator` |
| `peekable()` | aggiunge `peek()` / `peek_mut()`, per osservare senza consumare |
| `inspect(f)` | gli elementi invariati, chiamando `f` su ciascuno |
| `dedup()` | gli elementi con i duplicati consecutivi collassati |
| `copied()` / `cloned()` | valori posseduti a partire da un iteratore di `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // minimo tra le due lunghezze
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminatori {#terminators}

Ciascuno consuma l'iteratore e produce un valore.

| Terminatore | Restituisce |
|---|---|
| `count()` | quanti elementi (`Int`) |
| `sum()` / `product()` | il totale (`Self.Item`, senza argomento di tipo; anche `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` ripiegata a sinistra sugli elementi |
| `reduce(f)` | come `fold`, inizializzata con il primo elemento — `Maybe<Self.Item>` |
| `collect()` | un contenitore che implementa `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, con cortocircuito |
| `find(p)` / `position(p)` | la prima corrispondenza / il suo indice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | due contenitori — gli elementi per cui `p` vale, poi il resto |
| `for_each(f)` | nulla; chiama `f` su ogni elemento |

`collect` deve sapere che cosa costruire. Annota il binding (`let doubled: List<Int> = ...collect();`) oppure specifica il tipo di contenitore alla chiamata in un contesto di espressione come `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` segue la stessa regola — i suoi due contenitori risultato sono nominati dall'annotazione del binding:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Cicli for {#for-loops}

Un ciclo `for` lega ciascun elemento con il suo tipo `Item` dichiarato. Per una collezione, `IntoIterator.IntoIter` nomina l'iteratore che produce tali elementi. Nel codice generico il chiamante deve stabilire i vincoli sull'implementazione selezionata. Ad esempio, iterare su un `BTreeMapIter<K, V>` richiede `K: Ord` e produce `(&K, &V)`.

Un ciclo su una slice condivisa `&[T]` produce `&T` che punta allo spazio di archiviazione originale. Un ciclo su `&mut [T]` fornisce accesso in scrittura a ciascuno slot tramite `&mut T`. Uscire anticipatamente dal ciclo preserva ogni elemento nel suo proprietario. Se uno slot contiene a sua volta un riferimento, un ciclo condiviso prende in prestito quello slot come `&&T`.

Per una lista di interi, l'iteratore supporta l'aritmetica sugli elementi.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Scriverne uno proprio {#writing-your-own}

Implementa `next` e il resto della superficie segue automaticamente:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Un tipo che può essere percorso anche dalla fine implementa `DoubleEndedIterator`, che `extends Iterator` e aggiunge `next_back`. È ciò che richiede `rev()`.

## Limitazione attuale {#current-limitation}

`rev()` applicato **dopo** un adattatore non trasporta attualmente la trasformazione dell'adattatore:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map viene perso
```

`rev()` su un iteratore non adattato (o applicato **prima** di `map`) funziona come previsto:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

La stessa forma riguarda qualsiasi `DoubleEndedIterator` scritto dall'utente il cui `next_back` concatena un metodo al `next_back()` dell'iteratore interno. Legare il risultato intermedio a una variabile locale annotata è un espediente affidabile:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Vedi anche {#see-also}

- **[Comprensioni](/it/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` e `gen{...}`.
- **[Funzioni generatrici](/it/docs/language/functions#generator-functions)** — `fn*` e `async fn*` con `yield`.
- **[`core.collections`](/it/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` e metodi iteratore delle collezioni.

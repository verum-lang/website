---
sidebar_position: 29
title: Copattern e coinduzione
description: "Strutture dati infinite tramite osservazioni — `cofix`, corpi copattern e produttività."
locale: "it"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/it/docs/language/copatterns"
---

# Copattern e coinduzione {#copatterns-coinduction}

La maggior parte dei dati in Verum è **induttiva**: costruita tramite costruttori, consumata tramite
pattern matching. Le liste sono `Nil | Cons(head, tail)`; le si costruisce
dal basso verso l'alto (bottom-up), le si destruttura dall'alto verso il basso (top-down).

I dati coinduttivi sono l'opposto: **costruiti tramite osservazioni, consumati
un passo alla volta, potenzialmente infiniti**. Uno `Stream<Int>` non è una
lista finita di interi — è la promessa di rispondere, per ogni numero naturale
*n*, alla domanda «qual è l'n-esimo elemento?».

La sintassi di Verum per questo è il modificatore di funzione `cofix` con un
**corpo copattern**.

## La forma di base {#the-basic-shape}

Definizione induttiva, per contrasto:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Coinduttiva — uno `Stream<T>` definito dalle sue osservazioni `.head` e
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Ciascun ramo risponde a una singola osservazione. L'intero valore è la *funzione
di osservazione*: chiedi `.head`, ottieni `n`; chiedi `.tail`, ottieni la continuazione.

Lo stream risultante è lazy — nessun lavoro viene eseguito finché non viene attivata
un'osservazione. `nats_from(0).tail().tail().head()` valuta a `2` senza
costruire una lista infinita.

## Grammatica {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Il corpo è valido *solo* sulle funzioni contrassegnate con `cofix`. Ogni ramo associa
un'**osservazione** — un `.name` che si riferisce a un metodo del protocollo — con
l'espressione da restituire quando quell'osservazione viene invocata.

## Produttività {#productivity}

Affinché una `cofix fn` sia ben definita, ogni osservazione deve **fare
progresso** — deve produrre *qualcosa* prima di ricorrere. Il
controllo di produttività è strutturale:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // progresso: restituisce 1
    .tail => ones(),            // chiamata in coda su sé stessa, ma .head è già servito
}
```

Una definizione che ricorre in `.head` senza un costruttore di guardia
è destinata a essere rifiutata:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // nessun progresso
    .tail => bad(),
}
```

Questo è il duale del controllo di terminazione dell'induzione: l'induzione richiede che
l'input si riduca; la coinduzione richiede che l'output cresca.

:::warning{title="Limitazione nell'inferenza dei tipi per i copattern"}
Il parser accetta le funzioni `cofix` con corpi copattern e il compilatore
collega il controllo strutturale di produttività (`check_cofix_productivity`), ma l'inferenza
dei tipi per le espressioni `copattern body` è incompleta e segnala
`Type inference for expression kind 'copattern body' requires additional context`
sia per le definizioni produttive che per quelle non produttive prima che il controllo di produttività
venga eseguito.
:::

## Protocolli e tipi coinduttivi {#coinductive-protocols}

Il protocollo a cui risponde una funzione `cofix` può essere dichiarato come un
protocollo ordinario:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

La grammatica fornisce inoltre definizioni dedicate per tipi `coinductive` e
`codata` (`coinductive_def`) per dichiarare tipi direttamente mediante le loro
osservazioni (come distruttori di metodo oppure come campi di record):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Grafia in forma di record (`codata` è un identificatore contestuale):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Qualsiasi protocollo o tipo coinduttivo le cui osservazioni restituiscano lo
stesso tipo (o un altro tipo coinduttivo) è ammissibile come destinazione di
`cofix`.

## Esempio svolto: i numeri di Hamming {#worked-example-hamming-numbers}

La sequenza di Hamming (numeri della forma 2^i · 3^j · 5^k) è una
definizione coinduttiva classica.

:::caution{title="Definizione coinduttiva illustrativa"}
`merge3` e `map_stream` sono combinatori di stream definiti dall'utente anziché
esportazioni di `core/` (`map_stream` e `take` sono mostrati nella sezione successiva;
`core.async.stream` fornisce uno `Stream` asincrono non correlato). I corpi copattern
sono inoltre soggetti alla limitazione di inferenza dei tipi indicata sopra, quindi considera
questa definizione come un'illustrazione della forma a copattern piuttosto che come un frammento
eseguibile.
:::

```verum
// Forma copattern illustrativa (dipende dai combinatori definiti dall'utente `merge3` e
// `map_stream`, ed è soggetta alla limitazione di inferenza dei copattern sopra indicata).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Combinatori: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Una libreria coinduttiva ha un aspetto familiare:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` è ordinaria (induttiva): estrae un prefisso finito dallo
stream. Si consuma un valore coinduttivo con la ricorsione induttiva e
lo si produce con la ricorsione coinduttiva — le due non si mescolano mai sullo stesso
lato della definizione.

## Dimostrazioni per bisimulazione {#bisimulation-proofs}

Dimostrare l'uguaglianza di due stream richiede la bisimulazione: accordo su `.head` e una
relazione di bisimulazione sulle due osservazioni `.tail`. Sebbene il sottosistema
di verifica includa internamente il controllo di bisimulazione coinduttiva
(`CoinductiveChecker`), `bisimulation` non è una tattica di superficie in
`grammar/verum.ebnf` — scrivere `proof by bisimulation` nel sorgente Verum viene
rifiutato dal parser dei passi di prova.

Vedi [verification/cubical-hott](/it/docs/verification/cubical-hott) per le
uguaglianze di cammino e la tattica `cubical`.

## `cofix` e `async` {#cofix-and-async}

`cofix` si compone con `async`. Una funzione async-coinduttiva produce
uno `Stream` le cui osservazioni eseguono I/O:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Ciascuna osservazione esegue una lettura dal bus; lo stream è infinito finché
il bus sottostante non fallisce.

## Relazione con i generatori (`fn*`) {#relationship-with-generators-fn}

I generatori (`fn*`) sono la controparte imperativa. Un generatore usa
`yield` per produrre valori passo dopo passo, ma la sua forma è una
**funzione** il cui controllo torna al chiamante a ogni punto di yield.
Una definizione `cofix` è **dati**: un oggetto che risponde alle osservazioni su
richiesta.

| Caratteristica                    | Generatore `fn*`       | Stream `cofix`        |
|-----------------------------------|------------------------|-----------------------|
| Forma                             | imperativa con `yield` | osservazionale        |
| Protocollo richiesto              | `Iterator`             | definito dall'utente  |
| Risultato naturale                | `Iterator<T>`          | tipo coinduttivo      |
| Dimostrazioni per bisimulazione   | indirette              | dirette tramite `cofix` |
| Si compone con `async`            | sì                     | sì                    |

Usa i generatori per produttori con flusso di controllo complesso; usa `cofix` per
valori infiniti incentrati sul flusso di dati.

## Vedi anche {#see-also}

- **[Pattern](/it/docs/language/patterns)** — per la destrutturazione **induttiva**.
- **[Funzioni → generatori](/it/docs/language/functions#generator-functions)**.
- **[DSL per le dimostrazioni](/it/docs/language/proof-dsl)** — dimostrazioni strutturate e tattiche di superficie.
- **[verification/cubical-hott](/it/docs/verification/cubical-hott)**.

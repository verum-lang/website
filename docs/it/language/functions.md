---
sidebar_position: 8
title: Funzioni
description: "Documentazione di Verum: Funzioni."
locale: "it"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/it/docs/language/functions"
---

# Funzioni {#functions}

## Avvio rapido {#quick-start}

Combina una `pure fn`, un parametro di funzione di ordine superiore
(`fn(Int) -> Int`) e l'aggiornamento di un parametro `&mut` in un unico esempio
eseguibile:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomia {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Dall'esterno verso l'interno:

- `public` — visibilità; è accettato anche `pub`.
- `async` — consente operazioni asincrone; la chiamata viene eseguita subito in modo eager e restituisce il risultato dichiarato.
- `fn` — dichiarazione di funzione.
- `callback: async fn(&mut Int) -> Int` — un parametro callable con un contratto asincrono esplicito.
- `counter: &mut Int` — un parametro di riferimento mutabile.
- `-> Int` — il tipo del risultato, senza alcun wrapper future implicito.
- `{ ... }` — il corpo; la sua espressione finale fornisce il risultato.

I parametri generici, i requisiti di contesto `using [...]`, i confini di errore
tipizzati e le precondizioni o postcondizioni sono componenti distinti della
firma. I contesti forniscono dipendenze a runtime; le proprietà computazionali
descrivono operazioni inferite dal corpo. Un'annotazione su un callable non
stabilisce la purezza.
Consulta [iniezione di contesti](./context-system.md),
[gestione degli errori](./error-handling.md) e
[asincronia e concorrenza](./async-concurrency.md).

## Modificatori di funzione {#function-modifiers}

La visibilità precede i modificatori di funzione (`visibility` e
`function_modifiers` sono produzioni separate in `verum.ebnf`). Le forme di
visibilità sono `public` (o l'abbreviazione `pub`), `public(cog)`,
`public(super)`, `public(in path)`, `internal` (attualmente limitata al modulo
di definizione), `protected` e `private` (predefinita quando omessa).

L'ordine è significativo per `function_modifiers`:

| Modificatore | Significato | Implica |
|--------------|-------------|---------|
| `pure` | richiede un controllo delle proprietà computazionali inferite | nessuna espansione della clausola di contesto; vedi le limitazioni sotto |
| `meta` / `meta(N)` | eseguibile a tempo di compilazione allo stadio N | `pure`; può usare `using` solo per meta-contesti |
| `async` | esegue in modo eager e restituisce il risultato dichiarato | usa `spawn` per un task separato; i future espliciti hanno un proprio contratto di polling |
| `cofix` | punto fisso coinduttivo (coricorsivo) | deve soddisfare un controllo di produttività |
| `unsafe` | può eseguire operazioni non controllate | i chiamanti richiedono un blocco `unsafe { ... }` |

I modificatori e i requisiti di contesto esprimono contratti diversi. In
particolare, `async` non richiede la purezza e `using [...]` dichiara
dipendenze a runtime piuttosto che un insieme di proprietà computazionali.

### Modello d'ordine della firma {#signature-order-template}

Ogni firma di funzione in Verum segue un unico ordine canonico delle clausole (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. attributi
public                                          // 2. visibilità (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modificatori (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. contesti DI a runtime
    where T: Display                            // 6. vincoli generici
    requires items.len() > 0                    // 7. precondizioni
    ensures result >= 0                         // 8. postcondizioni
{
    items.len()
}
```

### Purezza e proprietà computazionali {#purity-and-computational-properties}

`pure fn` verifica i requisiti computazionali del proprio corpo e dei callable
che invoca. La sua regola sulle proprietà esclude `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` e `Spawns`. Consente invece
`Fallible`, `Divergent` e `Allocates`: la purezza non garantisce la
terminazione né l'assenza di fallimenti. Le varianti di proprietà specifiche
per risorse non sono tutte coperte da questa regola di esclusione; consulta
l'[implementazione dei requisiti sulle proprietà](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Una funzione pura può aggiornare un campo di un record che possiede.
L'assegnamento allo stesso campo tramite un riferimento mutabile modifica il
record del chiamante e contribuisce con `Mutates`. L'accesso implicito ai campi
tramite `DerefMut` segue la stessa regola. La lettura del campo preserva il
vincolo puro.

Anche le espressioni dei valori predefiniti degli argomenti e le clausole
`requires`/`ensures` contribuiscono al vincolo verificato della funzione. Le
operazioni sconosciute in queste espressioni restano sconosciute attraverso i
wrapper di inoltro.

Una funzione ricorsiva può soddisfare un requisito di callback sincrona
quando il compilatore riesce a seguire ogni chiamata raggiungibile e a escludere
la sospensione. Ciò vale anche per funzioni mutuamente ricorsive in moduli
diversi. Una chiamata asincrona o non risolta raggiungibile lascia il vincolo
aperto. Una funzione ricorsiva sincrona può comunque eseguire indefinitamente.

I requisiti di chiamata provengono dal tipo del callable selezionato. Un'impronta
nota del corpo o una restrizione dichiarata può stabilire la proprietà richiesta;
informazioni mancanti non possono stabilire la purezza. In particolare, né
`fn(A) -> B` né `async fn(A) -> B` da soli promettono una callback pura.

Un parametro di tipo `pure fn(A) -> B` richiede una callback sincrona le cui
operazioni soddisfino il vincolo puro. Lo stesso vincolo si applica a una
callback quantificata localmente come `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Chiamare una funzione pura presa in prestito ne verifica l'invocazione.
Prenderne la proprietà richiede anche di rendere conto della pulizia delle sue
catture. In un indice di tipo, una callback pura priva di contesti applicata a
input stabili conserva l'identità della callback e l'ordine dei suoi
argomenti. Ad esempio, dato `p: C.at(f(x))`, restituire `p` come `C.at(g(x))`
richiede evidenza che i valori dell'indice concordino.

Una chiusura o una funzione con nome può soddisfare un parametro di callback
sincrona quando i suoi metodi sorgente concreti chiamano altre operazioni
sincrone. Quando il corpo itera su un valore posseduto, il verificatore segue
i metodi `into_iter` e `next` selezionati e controlla la pulizia del cursore e
dei suoi elementi. Una funzione o chiusura rilascia i parametri passati per
valore che possiede ancora al momento del ritorno. Restituire un intero
parametro trasferisce la proprietà al chiamante. Una callback può passare gli
unici campi di due record affini a una funzione sincrona. Ad esempio, in
`sink(left.take(), right.take())`, ogni `take` consuma il proprio record e ne
restituisce il campo. Se un record ha il proprio distruttore o un ritorno
anticipato lo lascia non consumato, la sua pulizia conta comunque ai fini del
vincolo della callback.
Un costruttore di record che memorizza una copia di una callback mantiene vive
le sue catture nel record restituito. Un record in ingresso con un proprio `Drop`
può comunque eseguire quel distruttore quando la copia originale esce
dall'ambito. Un'operazione sconosciuta in uno qualsiasi di questi percorsi lascia
aperto il vincolo della callback.
Ad esempio, una callback può analizzare un `Text` con `parse_int()`,
trasformare il valore di successo con `Result.map` e trasformare l'errore con
`Result.map_err`. Entrambe le trasformazioni devono soddisfare i rispettivi tipi
dichiarati di callback sincrona. Passare una trasformazione asincrona fallisce
nel punto di chiamata che la richiede.

La stessa regola si applica a `@intrinsic(...)`: verificare i suoi operandi non
stabilisce le proprietà computazionali dell'operazione. Senza un contratto di
operazione noto, il verificatore conserva un'impronta senza restrizioni e
rifiuta di usarla come prova di purezza. Le operazioni abbassate a costanti
ottengono il loro contratto puro dal registro canonico del VBC (bytecode Verum);
ciò non conferisce purezza alle operazioni a runtime né ai loro argomenti.
Addizione, sottrazione, moltiplicazione e divisione con segno scalari
controllate hanno un vincolo di costruzione di valore: possono allocare il loro
risultato `Maybe` e fallire nell'allocazione, ma non chiamano codice utente né
accedono a stato esterno. L'overflow aritmetico è rappresentato da `Maybe.None`.
Questo vincolo si applica anche a costruttori di dati selezionati,
indipendentemente dai requisiti dei loro argomenti. Le istruzioni escluse dai
predicati `@cfg` del target di compilazione non contribuiscono alcuna proprietà.

Una dichiarazione intrinseca priva di corpo eredita soltanto il vincolo stabilito
dal suo lowering VBC selezionato, anche attraverso alias importati.
Un'annotazione intrinseca su un corpo sorgente non sostituisce il controllo di
quel corpo. Un vincolo sincrono esclude la sospensione; non stabilisce la
purezza né rimuove i requisiti delle espressioni argomento. Le operazioni non
classificate restano prive di restrizioni.

La lunghezza in byte e le viste in byte di `Text`, la lunghezza delle slice e le
viste puntatore predefinite per slice e array hanno un vincolo di costruzione di
valore. Leggono l'input fornito e possono allocare o fallire; i calcoli dei
loro operandi mantengono i propri requisiti.

Un wrapper solo-riferimento può preservare il vincolo di un'intrinseca prima
che il suo intero corpo venga verificato quando inoltra direttamente i parametri
dichiarati a quell'operazione selezionata. I parametri generici devono
appartenere alla dichiarazione, i tipi degli argomenti devono concordare
esattamente e qualsiasi conversione scalare deve superare il normale controllo di
cast. Lavoro eseguibile aggiuntivo, input nascosti o una conversione non
dimostrata non ereditano questa evidenza.

Dopo la verifica del corpo di un metodo, il vincolo inferito rimane associato a
quel metodo per le chiamate dirette e per l'uso come valore di funzione. Un
altro metodo con lo stesso nome non può fornire quella prova.

Quando un campo di un record e un metodo di istanza hanno lo stesso nome,
un'espressione membro legge il campo. Altrimenti, un metodo selezionato come
`counter.read` mantiene il tipo concreto del ricevitore quando diventa un
callable. Continuano ad applicarsi i suoi parametri ordinari, il risultato e il
vincolo asincrono. Ad esempio, un metodo `async fn read(&self, n: Int) -> Int`
può essere memorizzato come `async fn(Int) -> Int`. Un consumatore che richiede
`fn(Int) -> Int` lo rifiuta. Una firma `pure fn` importata fornisce un vincolo
sincrono anche quando il corpo di implementazione non è disponibile.

Le informazioni inferite sulle proprietà possono non essere disponibili per
chiamate in avanti e dichiarazioni importate. Una chiamata priva di evidenza
sufficiente può quindi essere rifiutata all'interno di una funzione pura anche
quando la sua implementazione è pura. Non esiste alcuna garanzia generale di
inferenza delle proprietà indipendente dall'ordine di dichiarazione o di
trasporto completo delle proprietà attraverso librerie compilate.

I requisiti di contesto sono separati. `using [C]` dichiara una dipendenza a
runtime e non è consentito in una funzione pura. `using [!C]` non è
un'annotazione di purezza e l'esclusione dell'uso del contesto dal corpo non è
completamente imposta. Le proprietà computazionali come IO non sono
dichiarazioni di contesto implicitamente disponibili. Consulta
[iniezione di contesti](./context-system.md) per i controlli sui contesti
supportati.

## Parametri {#parameters}

Pattern nei parametri, non solo nomi:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Il parametro ricevitore utilizza le forme dedicate:

```verum
fn method(&self) { ... }               // prestito immutabile
fn mutate(&mut self) { ... }           // prestito mutabile
fn consume(self) { ... }               // per valore
fn read_checked(&checked self) { ... } // prestito dimostrato sicuro
```


In una funzione sincrona sicura, `@noescape` su un parametro con nome `&T` o
`&mut T` limita il prestito alla chiamata. L'implementazione può leggere il
referente e può modificarlo tramite un riferimento mutabile. Restituire il
prestito, memorizzarlo in un oggetto sopravvissuto o catturarlo in una chiusura
restituita costituisce un errore di tempo di vita. Un riferimento già
memorizzato all'interno del referente conserva il proprio tempo di vita quando
viene copiato.

Una chiusura `move` può possedere un record e passarlo a una funzione con ambito
limitato a ogni chiamata. Se quella funzione copia un riferimento condiviso dal
record nel proprio risultato, il risultato prende in prestito il referente
originale. Un riferimento al campo stesso della cattura rimane all'interno della
chiamata.

Lo stesso attributo su `&self` o `&mut self` limita l'ambito del prestito del
ricevitore alla chiamata. Un metodo può restituire un riferimento
precedentemente memorizzato nel ricevitore quando il suo referente vive
abbastanza a lungo. Prendere in prestito la memoria stessa del ricevitore e
restituire quel prestito è un errore di tempo di vita.
Un metodo come `pair.exchange(first, last)` può restituire entrambi i valori
precedenti e memorizzare due nuovi riferimenti. Ciascun nuovo referente deve
restare vivo finché il chiamante utilizza il corrispondente riferimento
memorizzato.

Un'implementazione di protocollo eredita questo requisito nella posizione del
ricevitore o dell'argomento, anche quando l'implementazione usa un nome di
parametro diverso. I chiamanti possono passare un buffer locale tramite un
vincolo generico di protocollo oppure tramite un ricevitore dinamico di
protocollo.

### Valori predefiniti dei parametri {#default-parameter-values}

I parametri finali possono dichiarare espressioni per valori predefiniti valutate
ogni volta che una chiamata omette tali argomenti:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // valuta a 42 usando il seed del modulo dichiarante
}
```

La valutazione degli argomenti predefiniti impone quattro contratti a tempo di
compilazione:

- **Isolamento dell'ambito lessicale.** Un'espressione predefinita omessa viene
  valutata nell'ambito lessicale del proprio modulo dichiarante (risolvendo le
  costanti, gli helper, i tipi e l'ambito del ricevitore del modulo dichiarante).
  Non cattura mai variabili locali del chiamante, binding del modulo del
  chiamante, suggerimenti sul tipo di ritorno del chiamante o binding generici
  del chiamante.
- **Rifiuto di cicli e profondità eccessiva.** Catene di argomenti predefiniti
  cicliche dirette e mutue vengono rifiutate a tempo di compilazione, e
  l'elaborazione di argomenti predefiniti annidati è limitata a una profondità
  massima di annidamento pari a 8.
- **Portatori scalari dichiarati.** I valori predefiniti letterali serializzati
  sono validati rispetto al portatore scalare semantico dichiarato del parametro,
  anziché rispetto a uno slot ABI puntatore cancellato o a un suggerimento
  testuale di tipo. Gli alias interi della larghezza del puntatore (`USize`,
  `UIntSize`, `usize`, `ISize`, `IntSize`, `isize` e i relativi alias di tipo
  trasparenti) mantengono il proprio segno e l'intero dominio a 64 bit
  (`0..=18446744073709551615` per `USize`;
  `-9223372036854775808..=9223372036854775807` per `ISize`). I suffissi dei
  letterali interi devono corrispondere al portatore dichiarato; letterali fuori
  intervallo, suffissi non corrispondenti e valori predefiniti letterali scalari
  su puntatori grezzi o riferimenti non sicuri (`*const T`, `*mut T`,
  `&unsafe T`) vengono rifiutati.
- **Valori predefiniti importati da archivi.** I valori predefiniti letterali
  scalari vengono serializzati nei metadati del modulo e riprodotti oltre i
  confini degli archivi compilati con controllo completo del portatore. Le
  espressioni predefinite non letterali dipendono dal proprio ambito lessicale
  di definizione e vengono rifiutate con una diagnostica esplicita quando vengono
  omesse in una chiamata a una funzione importata da un archivio, anziché
  fallire silenziosamente o segnalare un errore di arietà errata.

### Nomi nei tipi funzione {#names-in-function-types}

Un input con nome in un tipo funzione può apparire nei tipi di input successivi
e nel risultato. Ogni chiamata sostituisce i propri argomenti nell'ordine in
cui sono stati passati. Qui il risultato è indicizzato dai due valori forniti a
`op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Una dichiarazione `pure fn` priva di contesti può fornire un indice. Ad
esempio, `difference(left, right)` e `difference(right, left)` selezionano
indici distinti. Un alias di importazione preserva l'identità della funzione
originale.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Un tipo funzione annidato può utilizzare un input esterno. Un input interno con
lo stesso nome lo oscura. Un nome introdotto all'interno di un raffinamento
come `Int where |x| true` è locale al relativo predicato.

## Ritorno {#return}

L'ultima espressione nel corpo è il valore di ritorno. `return expr;`
è un operatore di flusso di controllo per il ritorno anticipato.

Un'annotazione di ritorno omessa può essere inferita dal corpo della funzione.
Usa un tipo di ritorno esplicito a un confine pubblico; una funzione che non
restituisce alcun valore ha tipo `()`.

Una funzione generica può restituire il risultato di un metodo preso in prestito
su un parametro che possiede. In questo esempio il cursore viene consumato quando
`take_first` ritorna. L'implementazione selezionata di `next` determina se il
suo elemento possa sopravvivere al cursore.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Un cursore che produce un intero può restituirlo per valore. Un cursore che
copia un riferimento condiviso da un campo può restituire quel riferimento per
tutto il tempo in cui vive il suo bersaglio originale. Restituire un riferimento
a un intero memorizzato all'interno del cursore produce `E312` perché la memoria
del cursore termina al ritorno. Lo stesso controllo si applica attraverso una
funzione di inoltro e attraverso una dichiarazione importata.

Un worker può mantenere un riferimento a dati posseduti dal chiamante attraverso
un poll in sospeso. Ad esempio, un wrapper può chiamare
`self.work.read(&mut self.clock)` e restituire il worker al chiamante. Se la
`read` selezionata memorizza un riferimento all'orologio del wrapper nel worker
restituito, la chiamata produce `E312` perché l'orologio viene distrutto insieme
al wrapper. Lo stesso controllo si applica quando il chiamante importa
l'implementazione da un archivio.

La stessa regola si applica quando una funzione estrae un worker da uno slot
mutabile `Maybe<F>`. Può rimettere il worker su `Pending` e leggere un risultato
dai dati posseduti dal chiamante al poll successivo. Memorizzare un riferimento
al contesto temporaneo del poll nel worker produce `E312` anche quando la
funzione restituisce soltanto un booleano.

Un metodo statico può restituire lo stesso tipo di risultato. Ad esempio,
un'implementazione di `Source<T>` può dichiarare
`origin<I: Feed<Item = T>>(input: I) -> T`. Se il metodo `read` selezionato
copia un riferimento esistente da `input`, `Source<&Int>.origin(input)`
restituisce un riferimento all'intero originale. Tale intero deve sopravvivere al
risultato. Lo stesso requisito si applica quando `origin` inoltra `input` a un
helper generico che chiama `read`.

Una tupla può trasportare il risultato del metodo insieme al relativo input
originale. Qui `pair(73)` restituisce `(73, 73)`. Per un record con un campo di
tipo riferimento condiviso, la `clone` selezionata può copiare il riferimento
esistente del campo quando il suo bersaglio sopravvive alla coppia restituita.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Un risultato dichiarato `List<T>` supporta la copia di array numerici impaccati
prodotti direttamente in una nuova lista estensibile, nel rispetto delle
[limitazioni sul ritorno di array come lista](./types.md#returning-an-array-as-a-list).
Ciò si applica al confine di ritorno proprio della funzione o chiusura.

La propagazione degli errori con `?` usa il confine di ritorno della funzione o
chiusura più vicina, a meno che un `try` nello stesso callable non gestisca il
fallimento. I tipi attesi per campi di record, argomenti e variabili locali
annotate non sostituiscono il tipo di ritorno del callable. Consulta
[gestione degli errori](/it/docs/language/error-handling).

## Funzioni generatrici {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Un generatore dichiara il tipo che PRODUCE con `yield`, non il tipo che restituisce.**
`fn* fibonacci() -> Int` è una funzione i cui chiamanti ricevono un
`Iterator<Item = Int>`; il `-> Int` descrive un singolo `yield`. Scrivere
`-> Iterator<Int>` significa che il generatore produce interi iteratori.

- `fn*` — generatore sincrono; dichiara `-> T`, i chiamanti ottengono `Iterator<Item = T>`.
- `async fn*` — generatore asincrono; dichiara `-> T`, i chiamanti ottengono
  `AsyncIterator<Item = T>`, che è uno `Stream<T>`.

`grammar/verum.ebnf` enuncia la regola alla produzione `yield`
(`fn* range(n: Int) -> Int`), e la libreria standard la scrive allo stesso
modo: `core/shell/command.vr` dichiara
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, producendo un
risultato alla volta.

## Invarianti di ciclo e clausole decreases {#loop-invariants-and-decreases}

I cicli all'interno di funzioni verificate accettano due clausole:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — deve valere all'ingresso e dopo ogni iterazione.
- `decreases` — una misura ben fondata che decresce strettamente a ogni
  iterazione. Dimostra la terminazione.

## Contratti {#contracts}

### `requires` — precondizioni {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Più precondizioni possono essere separate da virgola in una singola clausola
`requires` oppure poste in congiunzione ripetendo la parola chiave `requires`
su righe separate.

### `ensures` — postcondizioni {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Più postcondizioni possono essere scritte sia separate da virgola in una singola
clausola `ensures` sia ripetendo la parola chiave `ensures`; è accettato anche
`where ensures <expr>` per le postcondizioni (`where requires` non viene
analizzato sintatticamente). `result` si riferisce al valore di ritorno.
Consulta **[verifica → contratti](/it/docs/verification/contracts)** per la
grammatica completa delle clausole.

### `old(expr)` nelle postcondizioni {#old-expr-in-postconditions}

`old(expr)` cattura il valore di `expr` all'ingresso della funzione — utile per
contratti «delta»:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — contratti di ciclo {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // vero a ogni iterazione
        decreases hi - lo                             // strettamente decrescente → terminazione
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

L'`invariant` deve implicare la postcondizione quando messo in congiunzione con
la negazione della condizione del ciclo. L'espressione `decreases` deve essere
un valore non negativo, ben fondato, che decresce strettamente a ogni iterazione
— dimostra che il ciclo termina.

### Come vengono assolti i contratti {#how-contracts-are-discharged}

1. Le clausole `requires` / `ensures` generano obblighi SMT nella
   **Fase 3a** (contratti) e nella **Fase 4** (analisi semantica).
2. `invariant + decreases` generano obblighi locali al ciclo nella Fase 4.
3. Ogni obbligo viene inviato a un singolo adattatore di solver oppure al
   portfolio in base alla strategia `@verify(...)` della funzione.
4. I risultati vengono memorizzati in cache con chiave basata sull'impronta
   SMT-LIB e riutilizzati tra build incrementali.

Consulta **[verifica → contratti](/it/docs/verification/contracts)** per la
semantica completa e **[ricettario → aggiungere la verifica](/it/docs/cookbook/adding-verification)**
per una guida passo passo.

## Gestione degli errori {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propaga un `Result.Err` o `Maybe.None` attraverso la conversione di
  ritorno del callable o il suo gestore locale `try`.
- `throw E` costruisce e propaga un errore. Al di fuori di un blocco
  `try ... recover`, l'uso di `throw` in una funzione priva di una clausola
  `throws(...)` corrispondente emette un avviso del compilatore (dichiara
  `throws(...)` nella firma oppure gestisci l'errore in `try ... recover`).

## Chiusure {#closures}

Un normale valore `fn(T) -> U` può rappresentare una funzione con nome o una
chiusura con un ambiente condiviso. Una chiusura usa `|parameters| expression`;
scrivi `|| expression` quando non ci sono parametri.

Un contratto callable fornisce i tipi dei parametri di chiusura omessi. Quando
annota un parametro, deve accettare ogni input che il chiamante può passare. Ad
esempio, una chiusura che accetta `Bool` non può soddisfare un parametro
`fn(Int) -> Int`. La stessa regola si applica a `fn<A>(A) -> A` per ogni scelta
di `A`.

Un cast verso un tipo funzione richiede un callable con una firma compatibile.
Un intero o un puntatore grezzo non può fornire una callback, neppure dentro
`unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Questa funzione restituisce `7`. La creazione della chiusura verifica il tipo di
dichiarazione originale di ogni valore catturato. Le catture possedute devono
avere utilizzo senza restrizioni: una risorsa affine o lineare non può entrare in
un normale callable condiviso. La mancanza di evidenza di tipo è un rifiuto, non
un permesso a copiare. I tipi dei parametri e del risultato di una funzione non
descrivono la proprietà del suo ambiente.

Nell'interprete, una cattura immutabile possiede una copia effettuata usando le
normali regole di copia per valore del tipo catturato. La copia del callable
risultante mantiene quel medesimo ambiente. I suoi valori catturati vengono
distrutti quando l'ultimo proprietario del callable viene rilasciato. Anche
legare un callable letto da un campo di record ne trattiene un proprietario;
terminare quel binding non invalida il callable del record.

Una funzione generica può restituire una chiusura che chiama una funzione
fornita. Quando tale funzione restituisce una copia di un riferimento condiviso
catturato, il riferimento restituito punta ancora al valore originale. In
questo esempio `later(4)` restituisce un riferimento a `value`, e
`probe_reference()` legge `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Il valore originale deve vivere fino all'ultimo utilizzo del riferimento. Se la
funzione fornita prende in prestito un campo del proprio ricevitore catturato,
anche quel ricevitore deve rimanere vivo mentre il risultato è in uso.

Le callback pure comportano gli stessi requisiti di memorizzazione quando una
chiusura restituita le invoca. Il vincolo di input `A: Copy` permette a ciascuna
invocazione di passare il proprio argomento alla prima callback e rilasciare
l'argomento originale in modo sincrono.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Con il raddoppio seguito dall'aggiunta di tre, la composizione mappa 20 in 43.
Invertendo le callback mappa 20 in 46 e 11 in 28. Se una callback generica può
restituire un riferimento nella propria memoria catturata, il chiamante deve
stabilire che il riferimento rimanga valido. Importare la composizione da un
modulo compilato preserva questo controllo.

Anche un metodo di istanza può essere salvato come callable. Valutare
`let read = make_counter().read` valuta `make_counter()` una volta e mantiene
il ricevitore risultante disponibile per ogni chiamata. Il valore temporaneo
originale e la copia del callable seguono ciascuno le normali regole di
distruzione. Per salvare un metodo che accetta `&mut self` su un record, legalo
tramite un riferimento mutabile attivo, come
`let loan = &mut counter; let update = loan.update;`. Le chiamate attraverso
`update` modificano quindi `counter`. Un record mutabile che richiederebbe una
cella di cattura possedente riceve una diagnostica quando quella cella non ha un
ciclo di vita tipizzato.

Le catture mutabili usano celle condivise. Il controllo si applica al contenuto
della cella, quindi racchiudere una risorsa in un box non aggira la relativa
restrizione di proprietà:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Questa funzione restituisce `9`: entrambe le chiamate accedono alla stessa
cella. Condividere un callable non promette stato indipendente né sicurezza tra
thread. I riferimenti espliciti mantengono il proprio tipo di riferimento e
restano soggetti alle regole di prestito e tempo di vita; questo controllo di
proprietà non dimostra tali regole da solo. Le celle di cattura mutabili non
portano con sé il ciclo di vita tipizzato necessario per argomenti callable
posseduti o proprietari di callable catturati. Quei confini rifiutano il
portatore non supportato; l'invocazione locale basata su celle resta disponibile
nell'interprete.

Le chiusure generiche mantengono gli argomenti di tipo esatti del proprio
creatore, indipendentemente dai valori catturati. Tali argomenti restano
disponibili dopo che il creatore è ritornato, incluso quando la chiusura crea
un'altra chiusura:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Questa funzione restituisce `7`. Istanziazioni diverse mantengono argomenti di
tipo separati. L'invocazione, le callback sincrone e il recupero dal panic usano
l'evidenza propria della chiusura. La specializzazione nativa segue la creazione
della chiusura e specializza i corpi annidati, rimuovendo gli argomenti di tipo
dinamici. L'esecuzione nativa richiede che il produttore esatto del callable
rimanga disponibile al lowerer. Gli ambienti immutabili formati e copiati
localmente hanno cicli di vita tipizzati; i valori callable che attraversano
parametri, valori di ritorno, memoria di aggregati o punti di giunzione del
flusso di controllo vengono rifiutati quando il loro contratto di produttore non
può essere stabilito. Né una firma corrispondente né un puntatore con la forma
attesa conferiscono tale autorità mancante. Il recupero completo di tutti i
valori di funzione con nome e degli ambienti mutabili esula dal contratto di
lowering nativo.

Argomenti mancanti, tipi associati non risolti e slot generici legacy ambigui
vengono rifiutati. Un valore di funzione generica con nome necessita di una firma
callable attesa completa per determinare i propri argomenti di tipo. Il bytecode
legacy con valori catturati ma senza tipi di cattura dichiarati deve essere
ricompilato.

Una chiusura ha il proprio confine di ritorno e di recupero. Il suo `?` usa il
proprio tipo di ritorno, sia scritto esplicitamente sia inferito dalla propria
firma callable. Un `try` esterno che circonda l'espressione della chiusura non
diventa il gestore della chiusura. Consulta
[callable annidati e recupero](/it/docs/language/error-handling#nested-callables-and-recovery).

## Dichiarazioni anticipate {#forward-declarations}

Nei blocchi `extern` e nei corpi di protocollo, `fn` termina con `;` anziché
con un corpo:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```

---
sidebar_position: 3
title: Tipi
description: "Il sistema dei tipi unificato di Verum: tipi primitivi, record, tipi somma, tuple, array, slice, funzioni, generici, tipi di raffinamento, tipi dipendenti e tipi con capability."
locale: "it"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/it/docs/language/types"
---

# Tipi {#types}

Verum adotta un'unica forma di definizione dei tipi: `type Name is ...;`. Ciò che
segue `is` determina quale tipo viene definito: un record, un tipo somma, un
newtype, un alias di tipo, un tipo di raffinamento, una coppia dipendente o un
protocollo:

```verum
type Point is { x: Float, y: Float };                     // record
type Shape is Circle { radius: Float } | Point;           // tipo somma
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // tipo di raffinamento
type Show is protocol { fn show(&self) -> Text; };        // protocollo
```

Tutti i tipi semantici per collezioni e stringhe usano nomi che esprimono
l'intento — `List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`,
`Result<T, E>` e `Heap<T>` — anziché nomi legati a una specifica
implementazione.

## Tipi primitivi {#primitives}

| Tipo | Descrizione |
|------|-------------|
| `Bool` | `true` o `false` (1 byte) |
| `Int` | intero canonico con segno a 64 bit |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | interi con segno di dimensione esplicita |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | interi senza segno di dimensione esplicita |
| `ISize`, `USize` | interi di dimensione pari al puntatore della piattaforma |
| `Float` / `Float64` | virgola mobile canonico IEEE 754 a 64 bit |
| `Float32` | virgola mobile IEEE 754 a 32 bit (vedi la nota su Livello 0 qui sotto) |
| `Char` | valore scalare Unicode (4 byte, U+0000..U+10FFFF) |
| `Text` | stringa UTF-8 (in `core.text`) |
| `Byte` | alias di `UInt8` |
| `()` | unit (0 byte) |
| `!` / `Never` | never (tipo bottom disabitato) |
| `unknown` | tipo top (deve essere ristretto prima dell'uso) |

:::warning{title="`Float32` non si restringe a Livello 0"}
Nell'interprete VBC di Livello 0, un valore `Float32` trasporta una
configurazione di bit `f64` e viene instradato verso i metodi di `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (codifica f64; f32 è 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, non rappresentabile in f32
print(f"{y}");                  // 16777217 (un vero f32 arrotonda a 16777216)

let small: Float32 = 1e-40;     // subnormale come f32
print(f"{small.is_normal()}");  // true (valutato nell'intervallo f64)
```

L'annotazione `Float32` è verificata dal sistema dei tipi, ma il Livello 0
mantiene un'archiviazione a runtime a 64 bit. Ogni metodo di `Float32` la cui
risposta dipende dall'ampiezza in bit (`to_bits`, `from_bits`, `is_normal`,
`is_subnormal` e i limiti di arrotondamento) viene valutato a precisione
a 64 bit nell'interprete, mentre i controlli indipendenti dall'ampiezza
(`is_finite`, `is_nan`) concordano in entrambe le ampiezze.
:::

## Tipo vuoto {#empty-type}

Il tipo `!` non ha valori. Un'espressione divergente può essere usata ovunque
sia atteso un qualsiasi tipo di risultato; ciò non rende `!` uguale a quel tipo.
Né `()`, né un valore `unknown`, né un letterale record possono costruirlo.
Gli alias preservano questa regola, mentre la grafia di un tipo nominale non
correlato non conferisce alcun comportamento speciale.

`core.math.logic.Void` è un alias di `!`. Il suo record `Proof<P>` conserva un
valore effettivo di `P` come proprio testimone; un intero arbitrario non dimostra
una proposizione arbitraria.

## Record (tipi prodotto) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Letterali record:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Un letterale record deve nominare **ogni** campo dichiarato dal tipo:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Questa regola vale ovunque compaia un letterale record e indipendentemente da
come ne sia scritta la testa — `Point { … }`, `Self { … }` all'interno di un
blocco `implement`, un legame `let` annotato o l'espressione di ritorno di una
funzione.

L'aggiornamento di un record riempie i campi rimanenti a partire da un valore di
base ed è l'unica forma che può nominare un sottoinsieme dei campi:

```verum
let p2 = Point { x: 3.0, ..p };    // copia y da p
```

### Visibilità dei campi {#field-visibility}

Esportare un record lascia i campi non contrassegnati privati rispetto al loro
modulo dichiarante. Rendi un campo `public` per consentire l'accesso diretto da
altri moduli. In alternativa, una factory pubblica e degli accessor possono
fornire un accesso controllato. Gli esempi sopra utilizzano i campi nel loro
modulo dichiarante.

Leggere, scrivere o nominare un campo in un pattern richiede l'accesso a quel
campo. La costruzione richiede l'accesso a ogni campo, inclusi quelli forniti
da `..base` o da un valore predefinito. È possibile passare o prendere in
prestito un valore del suo tipo nominale senza accedere ai suoi campi privati.

La conversione verso un record strutturale chiuso non può esporre campi privati.
La conversione inversa verso un tipo nominale richiede il permesso di costruirlo,
anche se i campi hanno nomi e tipi identici.

### Polimorfismo di riga {#row-polymorphism}

I tipi record possono essere *estensibili*: specificano i campi noti e lasciano
il resto aperto tramite una variabile di riga finale. Le funzioni polimorfe per
riga lavorano con qualsiasi record che possieda almeno i campi elencati:

```verum
// Accetta qualsiasi record con un campo `x: Int`, indipendentemente da cos'altro
// contiene. La variabile di riga `r` cattura i campi rimanenti.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifica con { y: Int }
get_x(p3d);  // OK — r unifica con { y: Int, z: Int }
```

Più campi noti con una variabile di riga:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Polimorfismo di riga annidato — ciascun record interno può portare la propria
variabile di riga:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Un record chiuso — privo di variabile di riga — richiede una corrispondenza
esatta sull'insieme dei campi; il codice polimorfo per riga è progettato per
essere strettamente più permissivo. Si noti che la forma aperta attualmente
*viene analizzata sintatticamente* senza imporre il vincolo di presenza dei
campi: un record privo dei campi nominati non viene ancora rifiutato. Vedi
**[Polimorfismo di riga](/it/docs/language/row-polymorphism)** per lo stato
attuale.

## Tipi somma (varianti) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Varianti senza payload, con campi nominati o con payload a tupla sono tutte
supportate nella stessa dichiarazione.

I campi nominati delle varianti hanno la propria visibilità. Esportare un tipo
somma non ne esporta i campi privati. Al di fuori del modulo dichiarante, la
costruzione richiede l'accesso a ogni campo nel payload selezionato. I pattern
possono associare i campi visibili e omettere il resto con `..`; nominare
esplicitamente un campo privato viene rifiutato persino con `_`. Gli import
rinominati e gli alias di tipo preservano la visibilità dei campi della
dichiarazione originale.

Un costruttore con payload a tupla copia un valore senza restrizioni letto da
una sede nominata o da una dereferenziazione esplicita. Una variabile locale
affine o lineare trasferisce la propria proprietà nel payload. Un payload di
tipo riferimento conserva il proprio tipo di riferimento e punta al valore
originale. Un valore appena calcolato diventa direttamente il payload.

L'output nativo presenta ancora una limitazione per i payload record costruiti
da una dereferenziazione esplicita: con `Choice.Value(*borrowed)`, una successiva
mutazione del record originale può modificare il payload.

I costruttori sono racchiusi nello spazio dei nomi del tipo:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Un costruttore conserva il proprio tipo somma dichiarante e gli argomenti di
tipo. Per esempio, `Color.Red` ha tipo `Color`; i vincoli di protocollo sono
verificati rispetto a quel tipo dichiarato. Costruire un caso dichiarato o un
record a tupla può allocare memoria e fallire, ma non invoca una callback
dell'utente né accede a stato esterno, quindi è consentito in una `pure fn`.
Le chiamate che calcolano il payload conservano le proprie proprietà
computazionali; racchiudere una chiamata asincrona o impura in un costruttore
non rende pura tale chiamata. Una funzione che oscura il nome di un costruttore
mantiene il proprio contratto di funzione.

Dichiarazioni somma distinte restano tipi diversi anche quando i loro casi e
payload coincidono, oppure quando una dichiarazione contiene tutti i casi di
un'altra. Converti tra di esse costruendo esplicitamente i casi di
destinazione. Un [alias](#type-aliases) trasparente conserva la dichiarazione
originale; ispezionarne i casi tramite pattern matching non modifica tale
identità.

## Tuple {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

La virgola finale costruisce una tupla a un elemento sia nel valore `(42,)`
sia nel tipo `(Int,)`. Le sole parentesi raggruppano l'espressione o il tipo
racchiuso.

Un componente di una tupla può nominare il valore usato per tipizzare un
componente successivo. In `(key: Int, C.at(key))`, il metodo puro `C.at`
seleziona il tipo del secondo componente. Una coppia `p` ha `p.1: C.at(p.0)`.
Destrutturare entrambi i componenti insieme preserva questa relazione.
Mescolare il primo componente di una coppia con il secondo componente di
un'altra richiede una prova che i loro indici coincidano.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Una scrittura su `p.0` o un prestito mutabile di esso invaliderebbe `p.1`.
Sostituisci l'intera coppia quando il vecchio payload può essere scartato.
Un raffinamento grezzo come `(key: Int, Int where |value| value == key)`
riceve una diagnostica; usa una famiglia di tipi verificata per una dipendenza
da un valore precedente.

Selezionare un campo affine da una tupla appena restituita trasferisce quel
campo e rilascia i suoi fratelli. Per esempio,
`let sender = oneshot<Int>().0;` mantiene il mittente; il ricevente scartato
chiude il canale prima dell'istruzione successiva e chiamare `sender.send(73)`
restituisce poi `Result.Err(73)`.

Una dichiarazione come `type Position is (Int, Int);` introduce un record a
tupla nominale. Costruiscilo con `Position(12, 5)`. L'espressione `(12, 5)` ha
il tipo anonimo `(Int, Int)`. Entrambe le forme supportano i pattern
posizionali. In un pattern come `(first, .., last)`, l'ultimo legame seleziona
l'ultimo campo dichiarato, anche quando il prodotto è annidato dentro un caso di
tipo somma.

## Array e slice {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // array a dimensione fissa
let zeros: [Int; 10] = [0; 10];                // elemento ripetuto
let ys: &[Int]       = &xs[..];                // slice (riferimento con lunghezza)
```

`[T; N]` è un tipo **a dimensione fissa**: `N` fa parte del tipo, quindi
`xs.len()` è una costante a tempo di compilazione e non può cambiare sotto lo
stesso legame.

Un array fisso può chiamare i metodi dichiarati sulle slice. Per esempio,
`mac.finalize().to_list()` valuta una sola volta un digest in array fisso e ne
copia i byte nella lista. Un ricevitore condiviso può leggere l'array originale;
un metodo mutabile su slice richiede un array scrivibile o un valore array
nuovo.

Un parametro di tipo `[T; _]` lascia non specificata la lunghezza mantenendo
il tipo degli elementi `T`. Con `pairs: &[(Int, Bool); _]`, un ciclo
`for pair in pairs` legge un `Int` da `pair.0` e un `Bool` da `pair.1`.

Un riferimento a un array **si converte per unsizing in una slice**. Tutte e tre
le forme seguenti producono un riferimento a slice provvisto di lunghezza, quindi
una funzione che accetta `&[T]` accetta direttamente un array:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // riferimento nudo — convertito alla lunghezza 5
total(&xs[..]);     // sotto-slice esplicita sull'intero intervallo — lunghezza 5
total(&xs[1..3]);   // finestra più stretta — lunghezza 2
```

Un intervallo su un array, una slice o una `List<T>` prende in prestito i suoi
elementi. Sia `xs[1..3]` sia `&xs[1..3]` producono una `&[T]` condivisa sugli
stessi due elementi. Quando `xs` è scrivibile, `&mut xs[1..3]` consente di
aggiornare tali elementi. La vista prende in prestito la propria memoria di
supporto per la sua durata.

Scrivere attraverso una slice mutabile aggiorna l'array del chiamante:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys è ora [0, 10, 20, 30]
```

### Restituzione di un array come lista {#returning-an-array-as-a-list}

Per una funzione o una closure con risultato dichiarato `List<T>`, un array
numerico compatto restituito direttamente può essere copiato in una nuova lista.
La restituzione alloca lo spazio della lista e copia ciascun elemento, così il
chiamante può espandere il risultato con `push`. Un array vuoto produce una
lista vuota che può comunque crescere. La copia richiede un tempo
proporzionale al numero di elementi.

Questa conversione usa la dichiarazione canonica `List` e la sua operazione di
costruzione supportata. Un tipo utente omonimo, argomenti generici corrispondenti
o un solo marcatore `ArrayCoercible` non la autorizzano.

Questo supporto copre i `return` espliciti e le espressioni finali per array di
byte, interi e numeri in virgola mobile costruiti localmente. Il compilatore
deve poter seguire la costruzione dell'array e i trasferimenti diretti di
valore fino alla restituzione, anche attraverso semplici blocchi annidati. Una
closure usa il proprio tipo di risultato dichiarato.

La conversione automatica non è stabilita per parametri array arbitrari,
risultati provenienti da chiamate ad altre funzioni o valori selezionati
attraverso rami e cicli. Un'annotazione di tipo array da sola non stabilisce
questa conversione. Restituire una lista esistente ne preserva la memoria;
dichiarare un tipo lista su un argomento, un campo di record o una variabile
locale non abilita la stessa conversione di ritorno in quell'altra posizione.

### Buffer di byte e FFI {#byte-buffers-and-ffi}

Un letterale array di byte esplicitamente tipizzato crea un buffer compatto
contenente `N` byte contigui. Un `[0; N]` privo di annotazione usa
l'archiviazione generale delle liste. Annotare un valore restituito da una
chiamata come `[Byte; N]` non copia di per sé quel valore in un buffer di byte
contiguo. L'accesso ai byte grezzi deve seguire il
**[contratto dei buffer di byte FFI](/it/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
per la costruzione effettiva del buffer e il backend di destinazione.

```verum
let mut buf: [Byte; 128] = [0; 128];   // compatto, contiguo secondo l'ABI
let ptr = buf.as_ptr();                 // indirizza buf[0], non un'intestazione
```

Per il buffer compatto sopra, `.as_ptr()` e `.as_mut_ptr()` restituiscono
l'indirizzo del primo elemento, sia che vengano chiamati sul buffer sia su una
sotto-slice. L'aritmetica dell'indicizzazione vale: il puntatore di `&buf[1..]`
si trova esattamente un byte oltre il puntatore di `&buf[..]`.

## Tipi funzione {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

I **tipi** funzione includono:

- un marcatore opzionale `async` o `pure`,
- i tipi dei parametri (opzionalmente nominati per firme dipendenti),
- il tipo di ritorno,
- una clausola di contesto opzionale `using [...]`,
- la quantificazione universale di rango 2 per i tipi di rango superiore:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (il chiamante _non_
  sceglie `R` — la funzione deve funzionare per ogni `R`).

Il risultato di `async fn(A) -> B` è `B`: chiamarla non costruisce un future
implicito. Un chiamabile sincrono può soddisfare un parametro chiamabile
asincrono; il viceversa richiede che il contratto sincrono sia stabilito.
Nessuna delle due annotazioni promette purezza. `using [...]` descrive le
dipendenze di contesto a runtime, separatamente dalle proprietà computazionali
inferite. I confini tipizzati degli errori appartengono alle dichiarazioni di
funzione; `throws(E)` non fa parte della sintassi dei tipi chiamabili.

## Alias di tipo {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Gli alias sono trasparenti: il compilatore tratta `UserId` e il tipo `Int`
raffinato sottostante come lo stesso tipo ai fini dell'unificazione.

Una chiamata statica attraverso un alias di tipo conserva i tipi dei parametri
e le proprietà computazionali del metodo selezionato. Una callback sincrona può
chiamare lo stesso metodo sincrono tramite entrambe le grafie. Un costruttore
con payload raggiunto attraverso un alias verifica inoltre le computazioni nei
propri argomenti.

Una factory generica può restituire un record che detiene una callback. Per
esempio, `Rule<Int>.new(even)` può memorizzare la funzione nominata `even` in un
`Rule<Int>`. Una factory che memorizza un argomento preso in prestito ne
trasporta anche il tempo di vita nel record restituito.

L'ambito del linguaggio include gli alias di basso livello `Epoch` (`Int`),
`u32` (`UInt32`) e `RawPtr` (`*mut Int`). I parametri di tipo dichiarati, le
dichiarazioni di tipo locali e i tipi importati esplicitamente possono oscurare
questi nomi. Le dichiarazioni qualificate d'archivio conservano il loro
proprietario invece di sostituire un alias del linguaggio tramite un nome breve
corrispondente.

La rappresentazione ABI VBC di un puntatore grezzo è opaca. Il suo solo layout
non stabilisce la proprietà né un testimone tipizzato di copia o distruzione. I
metadati dei campi sorgente conservano un tipo semantico solo quando ogni
componente possiede una rappresentazione dichiarata; vedi
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="`is` di livello superiore rispetto a `=` dei tipi associati"}
Le definizioni di tipo di livello superiore usano sempre `is`, mai `=`. La
forma `=` è riservata ai **legami di tipi associati all'interno dei blocchi
`implement` e `protocol`** (per esempio, `type Item = WatchEvent<T>;` dentro
`implement Iterator for Watch { … }`). Vedi il
[Riferimento alla grammatica — Definizioni di tipo](/it/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)
per le regole complete.
:::

## Newtype {#newtypes}

Un newtype è un tipo nominale distinto su un singolo payload:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` NON è assegnabile a `Fahrenheit` senza una conversione.
```

I newtype usano la rappresentazione a runtime del loro payload. Le copie per
valore e la pulizia strutturale seguono le regole di proprietà dichiarate del
payload; un payload affine o lineare non diventa copiabile. Vedi
**[copia dei valori di proprietà](/it/docs/language/references#copying-owned-values)**.

La distruzione tipizzata attualmente rifiuta un'implementazione esplicita di
`Drop` su un newtype trasparente anziché aggirare il distruttore dichiarato
rilasciando silenziosamente soltanto il payload.

## Tipo unit {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Un normale tipo unit nominato ha dimensione e stride pari a zero e un
allineamento di un byte. Un tipo unit generico ha lo stesso layout per ogni
argomento di tipo.

## Tipi esistenziali (opachi) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Il chiamante vede _un qualche_ tipo che implementa `Iterator<Item = Int>` senza
che il tipo concreto trapeli nella firma.

## Oggetti dinamici (di protocollo) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` è un oggetto di protocollo polimorfo a runtime privo di dimensione
fissa (`unsized`), pertanto le collezioni eterogenee memorizzano handle
proprietari allocati su heap (`Heap<dyn P>`) o riferimenti presi in prestito
(`&dyn P`) anziché valori non incapsulati. `List<T>` viene
costruita direttamente da un letterale array `[a, b, c]` — non occorre alcuna
macro per le collezioni. Vedi **[Protocolli](/it/docs/language/protocols)** per
sapere quando preferire un vincolo generico statico rispetto a `dyn`.

## Tipi generici {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

I vincoli si scrivono con `:` e si combinano con `+`. I vincoli negativi
usano `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Vedi **[Tipi generici](/it/docs/language/generics)** per la sintassi completa
dei parametri di tipo.

## Tipi di raffinamento (anteprima) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Trattati in **[Tipi di raffinamento](/it/docs/language/refinement-types)**.

## Tipi dipendenti (anteprima) {#dependent-types-preview}

```verum
// Tipo Sigma — vettore indicizzato dalla lunghezza
type SizedVec is n: Int, data: [Int; n];

// Costruttore del tipo cammino (cubical HoTT): cammini da `a` a `b` in `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Trattati in **[Tipi dipendenti](/it/docs/language/dependent-types)**.

## Clausole where {#where-clauses}

I raffinamenti sui valori possono anche essere scritti dopo una clausola
`where` quando risulta più naturale alla lettura:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Tipi affini {#affine-types}

I comuni tipi di Verum sono privi di restrizioni (copia per valore). Premetti
alla definizione del tipo la parola chiave `affine` (al più una volta: solo
spostamento, può essere rilasciato) oppure `linear` (esattamente una volta: deve
essere consumato esplicitamente) quando modelli una risorsa esclusiva:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Vedi **[Linearità](/it/docs/language/linearity)** e
**[Modello di memoria](/it/docs/language/memory-model)**.

## Tipi limitati da capability {#capability-restricted-types}

Un tipo limitato da capability (`T with [...]`) restringe quali metodi possono
essere chiamati su un valore a tempo di compilazione:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Il vocabolario predefinito delle capability copre `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` e `Auth`, e qualsiasi identificatore
può definire una capability personalizzata.

L'attenuazione delle capability è **monotonicamente restrittiva**:
`Database with [Read, Write]` è un sottotipo di `Database with [Read]`, quindi
passare un handle più ricco dove è atteso un insieme più ristretto riesce
automaticamente, mentre espandere le capability viene rifiutato a tempo di
compilazione. I tipi limitati da capability si compongono anche direttamente con
le clausole `using [...]` (per esempio, `using [Database with [Read], Logger]`).

Vedi **[Tipi con capability](/it/docs/language/capability-types)** per le regole
complete a livello dei tipi, e
**[Architettura interna di CBGR → Bit di capability](/it/docs/architecture/cbgr-internals#capability-bits)**
per la maschera di capability a 8 bit trasportata a runtime sui riferimenti CBGR.

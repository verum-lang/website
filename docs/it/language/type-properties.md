---
sidebar_position: 30
title: "Proprietà dei tipi"
description: "Metadati dei tipi a tempo di compilazione tramite T.size, T.alignment, T.name e proprietà affini."
locale: "it"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/it/docs/language/type-properties"
---

# Proprietà dei tipi {#type-properties}

Verum tratta i tipi come valori di prima classe a tempo di compilazione. Qualsiasi
espressione di tipo possiede un insieme di **proprietà** — costanti che descrivono
la sua forma, la sua identità e i suoi limiti — accessibili con l'ordinaria notazione
a punto:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Nessuna parentesi. Nessuna funzione intrinseca. Le proprietà sono valori collegati
al tipo stesso; il compilatore le risolve a partire dalla dichiarazione e
dai relativi argomenti di tipo. Le chiamate generiche interpretate conservano tali argomenti come testimoni.

Il layout e l'identità utilizzano direttamente queste proprietà; non esistono funzioni
parallele nella libreria standard come `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`,
`type_id<T>()` o `type_name<T>()`.
Questi nomi non sono builtin impliciti del compilatore. Un progetto può dichiarare proprie
funzioni con questi nomi; si applicano gli ordinari controlli su firma e argomenti.
Le forme `@size_of(T)` e `@align_of(T)` vengono rifiutate: usa `T.size` e
`T.alignment`, oppure `T.stride` per la spaziatura degli elementi in un array.

## L'insieme completo delle proprietà {#the-full-property-set}

Dalla grammatica:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Proprietà    | Tipo     | Significato                                                 |
|--------------|----------|-------------------------------------------------------------|
| `T.size`     | `Int`    | Dimensione in byte di un valore di tipo `T`.                |
| `T.alignment`| `Int`    | Allineamento richiesto in byte.                             |
| `T.stride`   | `Int`    | Dimensione arrotondata all'allineamento — lo stride in un array. |
| `T.min`      | `T`      | Minimo valore finito di un tipo scalare numerico.           |
| `T.max`      | `T`      | Massimo valore finito di un tipo scalare numerico.          |
| `T.bits`     | `Int`    | Ampiezza di memorizzazione di un tipo numerico, `Bool` o `Char`. |
| `T.name`     | `Text`   | Nome canonico del tipo come stringa a tempo di compilazione. |
| `T.id`       | `UInt64` | Identità verificata del tipo completo all'interno di un singolo programma collegato. |

Il compilatore risolve le proprietà dai metadati della dichiarazione. Le interrogazioni generiche
conservano i propri testimoni di tipo fino alla specializzazione o all'esecuzione interpretata.
Metadati mancanti producono un errore; una proprietà non garantisce che una riflessione arbitraria
possa essere eseguita in un contesto di espressione costante.

## Funziona su qualsiasi espressione di tipo {#works-on-any-type-expression}

Le proprietà applicabili dipendono dal tipo risolto. Le proprietà di layout
funzionano sia sui tipi definiti dall'utente sia sui tipi primitivi.

```verum
// Primitivi
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (valore scalare Unicode)

// Tipi definiti dall'utente
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Array e slice
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Riferimenti — costanti a tempo di compilazione per ciascun livello
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (Livello 1: puntatore grezzo)
&unsafe Int.size               // 8   (Livello 2: puntatore grezzo)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Tipi generici in una funzione polimorfa
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Un tipo somma ordinario riserva otto byte per il tag della variante e il conteggio dei campi.
Ogni campo della variante più grande aggiunge uno slot di valore da otto byte. Un tipo somma con
sole varianti unitarie ha dimensione otto. Un tipo somma la cui variante più grande trasporta tre
campi ha dimensione e stride pari a 32 e allineamento otto. I payload generici occupano
gli stessi slot. Queste proprietà escludono l'header di allocazione.

Un tipo somma con un discriminante esplicito senza segno può utilizzare questo layout quando
ogni variante trasporta dati. Il compilatore verifica che ogni tag rientri nella
ampiezza specificata. Ad esempio, `@repr(UInt8)` ammette ordinali da 0 a
255. Il payload inizia comunque allo slot successivo da otto byte. Una variante a due campi
richiede quindi comunque 24 byte.

L'interrogazione del layout supporta una singola direttiva `@repr(UInt8)`, `@repr(UInt16)` o
`@repr(UInt32)` su un tale tipo somma. Con una variante unitaria, un'ulteriore
direttiva di layout o una rappresentazione non supportata, un'ampiezza esplicita del tag
da sola non può stabilire la dimensione e l'allineamento.

All'interno di `describe<T>`, ogni monomorfizzazione sostituisce il tipo concreto
`T` — esiste una versione per ciascun `T` fornito dal chiamante, ciascuna con
`T.size` ripiegato sulla propria costante.

## Proprietà numeriche {#numeric-properties}

`T.min` e `T.max` forniscono i valori finiti minimo e massimo di un
tipo scalare intero o in virgola mobile registrato. La dichiarazione risolta
fornisce la rappresentazione, l'ampiezza e il segno. Gli alias trasparenti
preservano tali limiti, inclusi tutti i 128 bit di `Int128` e `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Qui `probe` restituisce `2^128 - 1`. Un tipo denominato come un tipo numerico non
acquisisce automaticamente la sua rappresentazione. Neppure implementare `Numeric` da solo fornisce
limiti scalari: i record, `Bool` e `Char` non possono usare `min` o `max`.
Un'interrogazione concreta non supportata è un errore di compilazione.

Per i tipi in virgola mobile, `min` è il valore finito più negativo e `max`
è il valore finito più positivo. Nessuna delle due proprietà restituisce infinito;
`min` non indica il più piccolo valore positivo.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Questo restituisce il limite inferiore finito di `Float32`, approssimativamente `-3.4028235e38`.
I corrispondenti limiti di `Float64` sono approssimativamente `-1.7976931348623157e308`
e `1.7976931348623157e308`.

Un'interrogazione generica rimane differita finché la specializzazione o l'esecuzione
interpretata non fornisce il testimone di tipo completo:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

La funzione specializzata `probe` restituisce `-2^127`. Una chiamata interpretata fallisce se il suo
testimone è mancante o si risolve in un tipo privo di limiti scalari.

`T.bits` descrive l'ampiezza di memorizzazione ed è disponibile anche per `Bool` e `Char`;
tale disponibilità non conferisce a nessuno dei due tipi estremi numerici.

## Nomi e identificatori {#names-and-identifiers}

`T.name` è testo diagnostico derivato dalla dichiarazione risolta. I tipi nominali
includono il proprio modulo; gli alias usano il nome di destinazione e gli argomenti generici
restano visibili. Un nome diagnostico non autorizza un cast né stabilisce un'identità.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<Word>>());
}
```

`T.id` identifica un tipo completo risolto **all'interno di un singolo programma collegato**.
Su un valore record, `entry.id` legge il campo dichiarato con il proprio tipo.
La ricerca di campi tramite un proprietario dereferenziante segue la stessa regola.
Gli alias si normalizzano ai rispettivi target. Dichiarazioni nominali distinte, argomenti
generici, lunghezze di array e livelli di mutabilità o sicurezza dei riferimenti restano
distinti. I nomi di visualizzazione non stabiliscono l'identità.
Il tipo unitario può essere usato come argomento generico in un'interrogazione di identità.
Le interrogazioni di identità richiedono le dichiarazioni del programma collegato; un valutatore meta
autonomo non può materializzare un'identità dalla grafia del sorgente.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Ogni identificatore compatto viene verificato rispetto alla propria chiave canonica completa. Una
collisione fallisce anziché equiparare due tipi. Anche testimoni non risolti, dichiarazioni
mancanti, alias ciclici e annidamento eccessivo falliscono. I tipi chiamabili
i cui metadati omettono il contratto computazionale completo non possono essere identificati.

Usa le identità per confrontare i tipi risolti all'interno del programma. Non sono
stabili tra compilazioni, programmi collegati separatamente o versioni del compilatore; non
memorizzarle come identificatori di schema di database o tag di protocolli di rete. L'uguaglianza
di due numeri da sola non autorizza un cast né sostituisce un testimone di tipo verificato.

## Riferimenti, slice e tuple {#references-slices-and-tuples}

I tipi riferimento hanno dimensioni ben definite per ciascun livello:

| Forma di riferimento     | Dimensione | Note                                                      |
|--------------------------|------------|-----------------------------------------------------------|
| `&T` (livello 0, sized)  | 16 byte    | ThinRef — puntatore + generazione + capability            |
| `&T` (livello 0, unsized)| 32 byte    | FatRef — ThinRef + metadati + offset + riservato          |
| `&checked T` (livello 1) | 8 byte     | puntatore nudo                                            |
| `&unsafe T` (livello 2)  | 8 byte     | puntatore nudo                                            |

Una slice `&[T]` assume sempre la forma FatRef (32 byte).

Le tuple sono disposte in memoria come record anonimi:

```verum
(Int, Bool).size               // 16 — 8 per Int + 1 per Bool + 7 di padding
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Uso nei raffinamenti e nei tipi {#use-in-refinements-and-types}

Le proprietà dei tipi partecipano ai predicati di raffinamento e ai limiti
degli array:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Poiché le proprietà sono costanti, il risolutore SMT le tratta come
letterali numerici concreti durante la verifica.

## Esempi {#examples}

### Dimensionamento di un'arena {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Debug riflessivo {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Asserzione a tempo di compilazione {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Vedi anche {#see-also}

- **[Tipi](/it/docs/language/types)** — la grammatica dei tipi.
- **[Tipi di raffinamento](/it/docs/language/refinement-types)** — uso di `T.size` nei predicati.
- **[`stdlib/mem`](/it/docs/stdlib/mem)** — operazioni sulla memoria.
- **[Metaprogrammazione](/it/docs/language/meta/overview)** — programmazione a tempo di compilazione.

---
sidebar_position: 2
title: Onestà semantica
description: "I tipi nominano ciò che i valori significano, non come sono memorizzati."
locale: "it"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/it/docs/foundations/semantic-honesty"
---

# Onestà semantica {#semantic-honesty}

> Il nome di un tipo è una promessa su **ciò che un valore significa**, non su
> **come è memorizzato**.

Questa singola regola, applicata con coerenza, è il motivo per cui Verum si
legge nel modo in cui si legge — ed è il secondo dei
[principi di ingegneria](/it/docs/foundations/principles) del linguaggio. Questa
pagina spiega cosa significa, cosa comporta e cosa vieta.

## Avvio rapido {#quick-start}

Sperimenta direttamente il vocabolario semantico di Verum (`Text`, `List`, `Map`, `Maybe`) in un frammento eseguibile:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Il problema dei nomi operazionali {#the-problem-with-operational-names}

Nella maggior parte dei linguaggi di sistema, la collezione predefinita si
chiama `Vec<T>` (Rust), `vector<T>` (C++) o `ArrayList<T>` (Java). Il nome
descrive il layout: un array estensibile con memorizzazione contigua.

Tuttavia chi utilizza l'API raramente si interessa al layout. Si interessa al
fatto che:

- è ordinata;
- può aggiungere in coda in tempo ammortizzato O(1);
- può indicizzare in O(1).

Non gli importa se la memorizzazione sia contigua, se usi una crescita
geometrica o se allochi sullo heap. Queste sono scelte implementative.

Quando il nome *è* l'implementazione, si accumulano tre costi:

1. **Rinomina come refactoring.** Cambiare `Vec` in `VecDeque` perché ora
   aggiungi elementi anche in testa significa modificare ogni sito di chiamata —
   perfino quelli cui interessa soltanto che il tipo sia ordinato.
2. **API pubbliche che espongono dettagli interni.** Una firma di funzione
   `fn process(xs: &Vec<Int>)` impedisce ai chiamanti di passare una struttura
   sottostante alternativa anche quando il corpo non dipende mai dalla geometria
   o dalla capacità del buffer.
3. **Deriva della documentazione.** I nomi dei tipi diventano suggerimenti di
   micro-ottimizzazione, non garanzie comportamentali. Chi legge non riesce più
   a capire se `HashMap` sia stato scelto per il suo O(1) medio oppure perché
   chi programmava conosceva un solo tipo di mappa.

Quando il nome *è* il significato, l'implementazione può evolvere — e lo fa.

## Come Verum dà i nomi alle cose {#how-verum-names-things}

| Concetto                                | Tipo              | Nome operazionale evitato |
|-----------------------------------------|-------------------|---------------------------|
| Collezione ordinata                     | `List<T>`         | `Vec`, `ArrayList` |
| Associazione chiave-valore              | `Map<K, V>`       | `HashMap`, `Dict` |
| Collezione non ordinata                 | `Set<T>`          | `HashSet`         |
| Associazione ordinata                   | `BTreeMap<K, V>`  | `TreeMap`         |
| Coda a doppia estremità                 | `Deque<T>`        | `VecDeque`        |
| Coda con priorità                       | `BinaryHeap<T>`   | `PriorityQueue`   |
| Testo UTF-8                             | `Text`            | `String`, `str`   |
| Allocazione posseduta                   | `Heap<T>`         | `Box`             |
| Allocazione con conteggio atomico dei riferimenti | `Shared<T>` | `Arc`, `Rc`, `shared_ptr` |
| Valore opzionale                        | `Maybe<T>`        | `Option`, `Optional` |
| Risultato fallibile                     | `Result<T, E>`    | —                 |
| Celle con mutabilità interna            | `Cell<T>`, `RefCell<T>` | —           |
| Riferimento gestito con scope           | `&T`              | `*const T`, `*mut T` |
| Elemento di buffer di byte grezzi       | `Byte`, `Bytes`   | `u8`, `Vec<u8>`   |

### I casi difficili {#the-tough-cases}

Alcuni nomi nella tabella qui sopra hanno *ancora* un sapore implementativo:

- `BTreeMap<K, V>` — il «B-tree» è una struttura dati concreta.
- `BinaryHeap<T>` — lo «heap binario» è una struttura dati concreta.
- `Shared<T>` — un unico handle con conteggio atomico dei riferimenti
  (`core.base.memory`); la parola «Shared» nomina la proprietà condivisa tra
  thread senza esporre la separazione lessicale `Arc` / `Rc`, mentre `Weak<T>`
  nomina l'handle non proprietario.
- `Cell<T>` e `RefCell<T>` — `core.base.cell` mantiene la distinzione familiare
  tra mutabilità interna per sostituzione di valore (`Cell<T>`) e mutabilità
  interna con controllo dinamico dei prestiti (`RefCell<T>`), insieme a
  `OnceCell<T>` e `LazyCell<T>`.

La regola è più morbida di «non menzionare mai una struttura dati». È piuttosto:
*non lasciare mai che il nome si impegni su un dettaglio implementativo che
potrebbe ragionevolmente cambiare.* Per `Map<K, V>`, la strategia interna della
tabella hash può evolvere senza rinominare ogni firma pubblica; il nome resta.
Per `BTreeMap<K, V>`, il «B-tree» è portante: l'utente ha scelto un B-tree per
il suo attraversamento ordinato, le query su intervalli in tempo logaritmico e
il comportamento rispetto alla cache. Chiamarlo semplicemente `OrderedMap`
nasconderebbe il contratto algoritmico che ha motivato la scelta.

### `Heap` rispetto a `Box` {#heap-vs-box}

`Heap<T>` è un'allocazione posseduta sullo heap. Il nome è onesto: *il valore
vive sullo heap*. Non pretende di essere uno smart pointer. Non pretende di
partecipare al borrow checker in qualche modo magico. È ciò che mantiene in vita
un valore sullo heap.

`Box<T>` ha la stessa semantica, ma il nome — nei linguaggi che lo usano —
pubblicizza la memorizzazione (una *scatola*), non la collocazione. Verum
preferisce `Heap<T>` perché il resto del linguaggio parla di tempi di vita —
*dove* vive un valore — mentre `Box` parla di layout.

## Conseguenze percepibili ogni giorno {#consequences-you-feel-every-day}

### I test sono più chiari {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

non dice nulla su come disponi la memoria sottostante. Mock, generatori di
proprietà e fixture di test si compongono liberamente attorno al contratto
semantico anziché a un allocatore o a una strategia di buffer.

### La documentazione è più breve {#documentation-is-shorter}

La documentazione delle API si legge come prosa. «Restituisce una lista di
utenti» è al tempo stesso accurato e preciso. La documentazione di `List<T>` non
ha bisogno di iniziare con «un buffer posseduto, estensibile, contiguo, allocato
sullo heap di elementi `T`» — perché il `List<T>` di Verum *è* una lista di `T`,
e basta.

### Il refactoring è locale {#refactoring-is-local}

Cambiare un `List` interno in un `Deque` perché ora serve l'inserimento in testa
in O(1) tocca soltanto la definizione e il codice che fa affidamento sulla
semantica di coda. Il codice che si limita a iterare non cambia.

### La verifica è più semplice {#verification-is-easier}

I predicati di raffinamento parlano di proprietà logiche — `self.is_sorted()`,
`self.len() > 0` — non della geometria del buffer. Il motore di verifica ha
vita molto più facile a ragionare su `List<T>` che su `Vec<T, A: Allocator>`.
Il parametro `Allocator` non trasporta alcuna informazione logica; esiste solo
perché il linguaggio ha scelto di esporlo in ogni firma di collezione.

### Libertà di rappresentazione tra target {#representation-freedom-across-targets}

Poiché il codice utente nomina `List<T>` e `Map<K, V>` in base al loro contratto
semantico anziché a un meccanismo di memorizzazione fisso, le implementazioni
della libreria standard e i profili target possono ottimizzare le
rappresentazioni interne e i relativi allocatori senza rompere le firme dei
chiamanti. Questa libertà esiste solo *perché l'utente non ha scritto un vincolo
di layout non necessario*.

## Le vie di fuga {#the-escape-hatches}

Quando il layout ti interessa davvero — confini FFI, micro-ottimizzazione per la
località della cache, allineamento specifico — Verum fornisce vie d'uscita
esplicite.

### Richiedere un contratto di capability più ristretto {#request-a-narrower-capability-contract}

```verum
// Attenua una risorsa o un tipo di contesto alle esatte capability richieste:
type ReadOnlyDb is Database with [Read];
```

L'attenuazione delle capability restringe ciò che un'API è autorizzata a fare
preservando al contempo la sottotipizzazione per capability: i chiamanti in
possesso di un insieme di capability più ampio (come `Database with [Read, Write]`)
possono passarlo dove è atteso `Database with [Read]`.

### Scendere ad array fissi o layout `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Quando ti serve un layout contiguo fisso e impaccato oppure devi attraversare un
confine ABI C, rendi esplicita la decisione di layout:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

L'attributo `@repr(C)` e il puntatore grezzo `*mut Byte` rendono esplicito il
vincolo di layout; il tipo non finge di essere un `List<Byte>` semantico. Anche
gli array sullo stack a dimensione fissa (`[T; N]`) e le slice (`&[T]`)
esprimono direttamente la memoria contigua quando il layout stesso fa parte del
contratto.

### Usare un riferimento a livelli per le prestazioni {#use-a-tiered-reference-for-performance}

Il [sistema di riferimenti a tre livelli](/it/docs/language/references) è la via
di fuga più comune dai controlli sui riferimenti a runtime: promuovi un
`&List<T>` a `&checked List<T>` quando l'analisi di escape può dimostrare che il
controllo CBGR non è necessario, oppure a `&unsafe List<T>` quando assumi tu la
responsabilità della prova di sicurezza.

## Cosa *non* è l'onestà semantica {#what-semantic-honesty-is-not}

- Non significa «non menzionare mai le implementazioni da nessuna parte».
  Menzioniamo i B-tree quando il B-tree è il punto centrale.
- Non significa «usa protocolli astratti ovunque». I protocolli sono una via
  d'uscita più debole: una funzione che è generica *solo* su un protocollo di
  collezione astratto paga spesso sia in tempo di compilazione sia in
  leggibilità. I tipi concreti semanticamente onesti sono l'impostazione
  predefinita; i protocolli generici sono la generalizzazione.
- Non significa «vieta i nomi operazionali nel codice utente». Se il tuo
  programma ha legittimamente bisogno di una SwissTable, chiamala `SwissTable`.
  La regola si applica alla *superficie pubblica della libreria standard*.

## Cosa paghiamo {#what-we-pay-for}

L'onestà semantica non è gratuita. In particolare:

- **Cablaggio esplicito dei protocolli nella libreria standard.** `List<T>`
  implementa `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` ed `Extend<T>` affinché le funzioni generiche possano
  dipendere dalle esatte proprietà comportamentali di cui hanno bisogno senza
  accoppiarsi a una strategia di memorizzazione concreta.
- **Separazione netta tra tipi semantici e tipi di layout FFI.** Attraversare un
  confine ABI C richiede record espliciti `@repr(C)`, array impaccati `[Byte; N]`
  o puntatori grezzi anziché assumere che ogni collezione standard abbia un
  layout compatibile con C.
- **Costo didattico.** Chi proviene da `Vec` / `HashMap` / `Option` impiega
  uno o due minuti per associare i nomi. Dopodiché legge i programmi Verum più
  velocemente di quanto leggesse il proprio linguaggio di origine.

Il compromesso è deliberato: un piccolo aumento di disciplina nella libreria
standard acquista una grande riduzione del logoramento del codice utente lungo
l'intero ciclo di vita del linguaggio.

## Dove compare la regola {#where-the-rule-shows-up}

- **Collezioni** — [`stdlib/collections`](/it/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Memoria** — [`stdlib/mem`](/it/docs/stdlib/mem) (riferimenti CBGR e allocatori) e [`stdlib/base`](/it/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Testo** — [`stdlib/text`](/it/docs/stdlib/text) (`Text`, non `String`).
- **Errori e opzionalità** — [`stdlib/base`](/it/docs/stdlib/base) (`Maybe`, `Result`, nessun `Option`).
- **Allocazione** — [`cookbook/arenas`](/it/docs/cookbook/arenas).

## Vedi anche {#see-also}

- **[Principi di ingegneria](/it/docs/foundations/principles)** — principio 2.
- **[Confronti](/it/docs/foundations/comparisons)** — come appare tutto ciò
  accanto a Rust, Swift, Haskell.
- **[Panoramica del linguaggio](/it/docs/language/overview)** — dove si colloca
  l'onestà semantica nello stack dei tipi.
- **[`stdlib/collections`](/it/docs/stdlib/collections)** — il catalogo delle
  collezioni.

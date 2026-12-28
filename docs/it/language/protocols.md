---
sidebar_position: 6
title: Protocolli
description: "Documentazione di Verum: Protocolli."
locale: "it"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/it/docs/language/protocols"
---

# Protocolli {#protocols}

Un **protocollo** è il meccanismo di interfaccia di Verum — un insieme di
firme di metodi e tipi associati che un tipo può implementare. I protocolli
costituiscono il ponte tra il polimorfismo statico che richiedi e il dispatch
che il compilatore predispone.

## Forme di dispatch in sintesi {#dispatch-forms-at-a-glance}

| Forma | Sintassi | Dispatch | Ideale per |
|---|---|---|---|
| **Vincolo generico statico** | `fn f<T: Display>(x: &T)` | Monomorfizzato (0 ns) | Percorsi critici, collezioni, astrazioni a costo zero |
| **Ritorno esistenziale** | `fn items() -> some I: Iterator<Item = Int>` | Tipo concreto statico nascosto dietro il protocollo | Restituire in modo pulito adattatori complessi di iteratori/future |
| **Oggetto protocollo dinamico** | `&dyn Widget`, `Heap<dyn Shape>` | Indirezione tramite vtable | Collezioni eterogenee, plugin, estensibilità a runtime |
| **Protocollo di contesto** | `context type Logger is protocol { ... }` | DI task-local (`using [Logger]` / `provide`) | Servizi sostituibili (DB, Clock, Logger, HTTP) lungo gli alberi di chiamata |

## Definizione di un protocollo {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` dichiara il protocollo.
- Le firme dei metodi usano `fn name(...) -> ReturnType` senza corpo.
- I **tipi associati** (`type Item;`) consentono alle implementazioni di
  fornire parametri a livello di tipo.
- `Self` si riferisce al tipo che implementa il protocollo; `Self.Item` al suo
  tipo associato.

:::warning{title="protocol P { ... } da solo non appartiene alla grammatica"}

La grammatica raggiunge `protocol` soltanto attraverso una definizione di tipo,
quindi `type P is protocol { ... };` è la superficie canonica. Scrivere

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

è ancora accettato dal parser e può superare il controllo dei tipi all'interno
del proprio file, ma le dichiarazioni `protocol` nude non vengono esportate in
modo affidabile attraverso le importazioni tra moduli.

Usa sempre la forma `type P is protocol { ... };`.

:::

## Implementazione {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Quando un ricevitore concreto dispone di un metodo intrinseco applicabile, una
chiamata come `g.reading()` seleziona quel metodo anche se un protocollo
definisce un membro con lo stesso nome. L'ordine delle due implementazioni non
influisce sulla selezione. In una funzione generica con `T: Sample`, il
verificatore utilizza la firma dichiarata da `Sample` per controllare le
chiamate su `T`.

Un'implementazione concreta preserva i tipi somma dichiarati dei propri
parametri e risultati. I suoi metodi di istanza e associati possono scambiare
valori dello stesso tipo somma. Due dichiarazioni separate restano distinte
anche quando elencano le stesse varianti con gli stessi tipi di payload.

Più protocolli possono ereditare lo stesso metodo per un ricevitore concreto.
Quando fanno riferimento a un'unica dichiarazione e il ricevitore possiede
un'unica implementazione, tale implementazione determina dove punta un
riferimento restituito. Ad esempio, `ListIter<Int>.next()` può restituire un
riferimento nella lista originale. La lista deve rimanere viva mentre il suo
elemento viene utilizzato.

La pulizia automatica utilizza un'implementazione della dichiarazione canonica
`core.base.protocols.Drop`; i mount qualificati e rinominati preservano tale
identità. Un protocollo non correlato chiamato `Drop` o un metodo intrinseco
chiamato `drop` non registra la pulizia automatica.

## Ereditarietà dei protocolli {#protocol-inheritance}

I protocolli possono estenderne altri:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## Metodi predefiniti {#default-methods}

`PartialEq` dichiara i metodi di confronto. `Eq` aggiunge il contratto di
riflessività.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Un metodo con un corpo fornisce un'implementazione predefinita che le
implementazioni possono sovrascrivere. Un metodo senza corpo è obbligatorio.
Implementa `eq` in `PartialEq` e `cmp` in `Ord`. Un'implementazione di `Eq`
deve soddisfare anche `PartialEq` e un'implementazione di `Ord` deve soddisfare
`Eq`. Ogni obbligo genitore viene verificato con gli argomenti di tipo
dichiarati e i binding associati.

All'interno di un metodo predefinito, `Self.number()` chiama il metodo privo di
ricevitore `number` fornito dal tipo implementante. Il protocollo può
dichiarare quel metodo direttamente oppure ereditarlo da un genitore. La
chiamata controlla gli argomenti di tipo applicati dal genitore e gli eventuali
contesti `using` richiesti. Se due genitori dichiarano metodi indipendenti con
lo stesso nome, la chiamata è ambigua.

Ad esempio, una chiave intera può fornire il proprio confronto e poi dichiarare
l'uguaglianza riflessiva.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` usa il corpo di confronto predefinito. Inserire `eq` all'interno
dell'implementazione marcatore produce una diagnostica di implementazione
`PartialEq` mancante.

## Specializzazione {#specialisation}

Un'implementazione generica può avere una sovrascrittura più specifica:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

Il compilatore esegue una fase di coerenza a ogni compilazione, regolata da
`[protocols].coherence` in `Verum.toml` (`strict` per impostazione predefinita,
con `lenient` e `unchecked` disponibili). Controlla tre regole:

- **Sovrapposizione** — due implementazioni non possono applicarsi alla stessa
  coppia `(protocol, type)` senza `@specialize`. Nella modalità predefinita
  `strict`, le implementazioni sovrapposte vengono rifiutate con `error<E405>`
  (e declassate ad avvisi in `lenient`).
- **Opt-in** — una specializzazione sovrapposta deve recare `@specialize`.
- **Regola dell'orfano** — un'implementazione deve risiedere dove è definito il
  protocollo oppure dove è definito il tipo (attualmente segnalata come avviso
  `[coherence]`; vedi [Coerenza (regola dell'orfano)](#coherence-orphan-rule)).

Ciò che **non** controlla è l'equivalenza dei contratti. Nulla verifica che
il corpo specializzato soddisfi gli stessi contratti di quello generico: una
sovrascrittura `@specialize` che si comporta in modo diverso
dall'implementazione generica viene accettata — garantire che le due siano
intercambiabili spetta a te.

## Proiezioni di tipi associati — `Self.Item` {#associated-type-projections-self-item}

Un tipo associato appartiene al protocollo che lo dichiara. In questo esempio,
`Samples` dichiara `Item`. Il suo figlio `Readable` usa quello stesso tipo come
risultato di `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

La clausola `where` di un metodo usa il tipo associato proveniente dal
protocollo che lo dichiara. Se sia `Supplier` sia `Sibling` definiscono `Item`
per un unico tipo concreto, un metodo di `Supplier` con `where Self.Item: Enabled`
verifica il tipo selezionato da `Supplier`. La stessa regola si applica quando
il protocollo proviene da un modulo importato.

Quando un'implementazione dichiara `S: Source` e `P: fn(&S.Item) -> Bool`, il
vincolo `Source` determina l'argomento di `P`. Per un tipo con `Source.Item = Int`
e `Alternate.Item = Bool`, il predicato riceve `&Int`. Un'uguaglianza tra tipi
associati può fornire il tipo concreto di `S` prima che il compilatore
verifichi il predicato.

Un metodo può destrutturare un elemento la cui forma è fissata da un'uguaglianza
di tipi associati. Con `where Self.Piece = (Int, Int)`, un metodo che legge un
`Self.Piece` può spacchettarlo con `let (left, right) = self.read();`. Con
`where Self.Piece = Choice<Int>`, può eseguire il match su `Choice.Value(value)`
e `Choice.Empty`. La visibilità dei campi segue il tipo somma dichiarato.

Un metodo predefinito può passare il proprio elemento a una funzione generica
vincolata. Per una funzione dichiarata come `fn identity<T: Mark>(value: T) -> T`,
sia `identity(value)` sia `identity<Self.Item>(value)` utilizzano il vincolo
`Self.Item: Mark` del metodo.

Un metodo di protocollo può usare un tipo associato come argomento di un record
vincolato. Ad esempio, il `Pool` del database dichiara `type Conn: Connection`.
Tale vincolo consente al suo metodo `acquire` di restituire
`PoolHandle<Self.Conn>` all'interno di un `Result`, poiché `PoolHandle<C>`
richiede `C: Connection`.
[Protocollo pool di database](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Per `Sample<T>`, l'implementazione di `Samples` imposta `Item = T` ogniqualvolta
`T: Sensor`. Lo stesso vincolo sull'implementazione di `Readable` stabilisce che
il suo metodo `read` restituisce il tipo richiesto. Rimuovere quel vincolo
lascia non dimostrata l'implementazione del genitore.

Un'implementazione deve preservare ogni firma di metodo applicabile, incluse
le firme ereditate, dopo la sostituzione degli argomenti di protocollo e dei
tipi associati. Scegliere `Item = Bool` non può soddisfare un metodo che
restituisce `Self.Item` con un metodo che restituisce `Int`. Anche la proprietà
del ricevitore e la modalità async devono concordare. I nomi generici locali al
metodo possono differire, ma un'implementazione non può richiedere vincoli più
forti di quelli che i chiamanti del protocollo devono fornire. Questo verifica
la conformità dei tipi; le leggi comportamentali richiedono comunque le proprie
prove.

Per i raffinamenti sugli interi, la conformità dei metodi richiede lo stesso
tipo base e un'implicazione verificata in entrambe le direzioni. Ripetere
`Int{>=0}` in dichiarazioni separate preserva il dominio; sostituirlo con
`Int{>0}` non lo fa. I predicati al di fuori del frammento di prova supportato
necessitano di un'identità comune stabilita, come lo stesso alias dichiarato;
il solo testo coincidente non è sufficiente. Consulta
[verifiche automatiche di implicazione](/it/docs/language/refinement-types#automatic-implication-checks)
per i predicati supportati e i casi di rifiuto.

Un vincolo su un tipo associato fornisce i suoi metodi ai chiamanti generici. Se
`Source` dichiara `type Failure: Render;` e `issue(&self) -> Self.Failure`, un
chiamante vincolato da `S: Source` può chiamare `sample.issue().status()` quando
`Render` dichiara `status`. L'implementazione selezionata appartiene
all'effettivo tipo di errore. Un vincolo ereditato `Source<Int>` preserva inoltre
l'argomento `Int` di `Render<Int>`. Se due vincoli dichiarano lo stesso metodo,
la chiamata non qualificata è ambigua.

### Generici locali al metodo sotto proiezione {#method-local-generics-under-projection}

Un metodo di protocollo può introdurre i propri generici, che si compongono con
i tipi associati del protocollo nella stessa firma:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` proviene dall'implementazione dell'iteratore. Ogni chiamata sceglie
`U`. Il controllo della firma preserva entrambi gli scope. L'abbassamento a VBC
rifiuta ancora una chiamata come `self.iter.rfold(init, f)` in `Rev.fold` della
libreria standard, dove il ricevitore è noto tramite un vincolo di protocollo e
il metodo selezionato possiede propri parametri di tipo.

### Corpi dei metodi predefiniti {#default-method-bodies}

I corpi dei metodi predefiniti vengono verificati rispetto alla superficie di
proiezione che dichiarano, non rispetto al successivo raffinamento di chi li
implementa. Un corpo predefinito che restituisce `Maybe<Self.Item>` viene
controllato quanto ai tipi una sola volta al momento della dichiarazione del
protocollo e re-istanziato per ogni implementazione; il corpo non può dipendere
dalla scelta specifica di `Item` da parte di un implementatore.

## Tipi associati generici (GAT) {#generic-associated-types-gats}

Un tipo associato può accettare parametri di tipo o di valore. I GAT sono
abilitati per impostazione predefinita
(`[protocols].generic_associated_types = true` in `Verum.toml`, che richiede
`associated_types = true`); i progetti che disabilitano il flag rifiutano le
dichiarazioni di tipi associati generici. Il seguente protocollo mappa ciascun
tipo di ingresso a un tipo di uscita.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

L'implementazione deve associare il tipo associato con lo **stesso numero** di
parametri dichiarato dal protocollo. Associare `type Out = Int` a fronte di un
`type Out<T>` dichiarato è un errore di conformità (`E405`), segnalato in
corrispondenza del binding.

I valori predefiniti dei tipi associati possono includere raffinamenti:
`type Size = Int{it > 0};` pone il predicato sul tipo predefinito. I vincoli che
seguono `:` nominano protocolli; un raffinamento scalare non è un vincolo di
protocollo. Una dichiarazione associata può collocare la propria clausola
`where` prima o dopo il valore predefinito, ma non in entrambe le posizioni.

### Vincoli sulle famiglie associate {#bounds-on-associated-families}

Per le famiglie parametrizzate da tipi ordinari, il verificatore su sorgente
controlla i vincoli di protocollo e le uguaglianze tra tipi associati per ogni
argomento ammesso. Una dichiarazione come `type Rows<R>: Stream<Item = R>;`
promette che la famiglia selezionata implementa `Stream` e che il suo `Item` è
esattamente `R`. Un'implementazione non può soddisfare questa promessa con uno
stream di `Text` per un `R` arbitrario, né con un'implementazione condizionata
che necessita di un'assunzione `R: Row` non dichiarata. Dichiara quel requisito
sulla famiglia del protocollo quando fa parte dell'API. Un'implementazione non
può rafforzare quel requisito nemmeno quando la famiglia non ha vincoli sul
risultato.

I parametri del proprietario, i parametri della famiglia e i parametri del
metodo hanno scope distinti. I vincoli ereditati e i valori predefiniti dei
tipi associati vengono controllati usando i rispettivi scope dichiaranti.
Un'eventuale implementazione specializzata deve preservare le uguaglianze tra
tipi associati promesse dalla famiglia. Evidenze mancanti, in conflitto o non
supportate producono una diagnostica di conformità.

**Confine dell'implementazione:** Le famiglie con parametri di tipo ordinari
mantengono scope separati per ricevitore e parametri locali attraverso il
controllo su sorgente e gli archivi VBC. L'applicazione sostituisce i parametri
locali propri dell'implementazione, inclusi i parametri rinominati o oscurati,
senza sostituire i tipi fissi nel risultato. I parametri del ricevitore
riordinati mantengono la propria identità. Ogni applicazione verifica il numero
di argomenti e il dominio dichiarato; devono valere anche le condizioni
dell'implementazione, inclusi i contratti dei chiamabili. Le famiglie ereditate
mantengono gli argomenti effettivi del rispettivo protocollo dichiarante.

I metadati dell'archivio conservano l'intestazione dell'implementazione nonché i
parametri locali della famiglia e l'espressione risultato. La pubblicazione e
l'importazione elaborano questa firma nel relativo modulo dichiarante e
verificano la proprietà di protocollo e ricevitore, il dominio dichiarato e i
vincoli sul risultato. Evidenze di dichiarazione mancanti o incoerenti vengono
rifiutate. Questi controlli convalidano firme e applicazioni di tipo; la
corrispondenza dell'implementazione a runtime richiede una verifica separata.

Un parametro di valore come `type Cell<N: meta Int{>= 0}>;` indicizza il
risultato tramite uno specifico intero non negativo. Se un'implementazione
definisce `Cell<M>` come `Indexed<M>`, allora `Owner.Cell<3>` ha tipo
`Indexed<3>`. Un chiamante che richiede `Indexed<4>` riceve una mancata
corrispondenza di tipo. La stessa regola si applica agli indici simbolici e ai
parametri booleani dichiarati con `meta Bool`. Un'implementazione deve accettare
ogni valore nel dominio dichiarato del protocollo. Il compilatore verifica
queste regole quando pubblica una libreria e quando risolve un'applicazione dal
relativo archivio.

I parametri di famiglia di ordine superiore e di lifetime restano non
supportati. Le applicazioni di famiglia qualificate esplicitamente dal protocollo
e i raffinamenti del risultato associato privi di prova verificata vengono
rifiutati. I riferimenti a famiglie ereditate tramite `Self` all'interno della
dichiarazione stessa di un protocollo non sono pienamente supportati.

### I lifetime non parametrizzano un GAT {#lifetimes-do-not-parameterise-a-gat}

Il parser accetta `type Item<'a>`, ma il controllo su sorgente rifiuta quel
parametro di famiglia associata con `E405`. Non è un elenco di parametri vuoto e
non fornisce la quantificazione dei lifetime in stile Rust. Usa un parametro di
tipo per una famiglia il cui risultato varia al variare di un tipo.

## Dispatch statico e dispatch dinamico {#static-vs-dynamic-dispatch}

Con un ricevitore concreto, una chiamata generica preserva il tipo di quel
ricevitore. Un oggetto `dyn` consente ai chiamanti di scegliere tra diversi tipi
di ricevitore a runtime. Le uguaglianze tra tipi associati mantengono visibile
la firma del metodo oltre quel confine.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` verifica la chiamata usando il vincolo su `R`. In `read_dynamic`,
il chiamante sa che `read()` restituisce un `Int` e l'oggetto seleziona il
metodo che implementa il protocollo. Un'implementazione con `Item = Bool` non
può essere passata a nessuna delle due funzioni.

Quando un metodo restituisce `Self.Item`, associa esplicitamente `Item`
sull'oggetto. Ciò vale anche quando il risultato contiene la proiezione
all'interno di una tupla o di un altro tipo. Un valore predefinito di tipo
associato fornisce una scelta agli implementatori, che possono sovrascriverla.
Un metodo che restituisce il tipo ricevitore `Self` stesso richiede un
ricevitore concreto.

Un riferimento a oggetto conserva la propria evidenza di protocollo dichiarata
alle chiamate generiche. Un ricevitore di tipo `&dyn Reading<Item = Int>` può
essere passato anche a `read_static`. L'evidenza include il protocollo
definente, le sue uguaglianze associate esatte e i vincoli ereditati con i
rispettivi argomenti dichiarati. Il compilatore preserva questi requisiti quando
carica una libreria compilata.

Gli argomenti posizionali di protocollo in un'annotazione di oggetto, come
`dyn Policy<Int>`, producono attualmente `E405`. Le uguaglianze nominali di tipi
associati, come `dyn Reading<Item = Int>`, descrivono il contratto supportato
per i tipi associati.

L'abbassamento a VBC preserva l'applicazione completa del protocollo quando
risolve un ricevitore tramite un'implementazione dichiarata di `Deref` o un
alias. Il `Self` nascosto dell'oggetto rimane confinato allo scope di
quell'oggetto; non può diventare un parametro generico del chiamante. Resta
valida la limitazione del frontend descritta sopra. L'apertura esistenziale
generale e i risultati arbitrari di tipi associati richiedono propri testimoni
di dichiarazione supportati.

I payload dinamici con proprietà richiedono un descrittore di risorse a runtime
concreto. L'interprete rifiuta un testimone di dichiarazione mancante o non
risolto con `generic ownership requires a resolved declaration witness`. I
vincoli di protocollo descrivono le operazioni disponibili; non stabiliscono un
layout di allocazione né un piano di distruzione. Un contenitore che racchiude
il valore deve mantenere il proprio contratto di risorse dichiarato. Le chiamate
a metodi su oggetti presi in prestito, inclusi i metodi che restituiscono un
tipo associato vincolato, vengono eseguite tramite VBC e conservano il proprio
contratto dopo la serializzazione.

Un `Heap<dyn P>` proprietario conserva il tipo concreto usato da `Heap.new`.
Quando il proprietario esce dallo scope, l'interprete e il codice nativo
eseguono il distruttore per quel valore concreto, inclusi i campi di sua
proprietà. Passare lo heap a un'altra funzione trasferisce lo stesso proprietario.

### Riferimenti dinamici mutabili {#mutable-dynamic-references}

Un riferimento dinamico mutabile diretto supporta i metodi dichiarati con
`&mut self`. L'implementazione selezionata opera sullo spazio di memorizzazione
del ricevitore concreto. Un metodo come
`fn measure(&mut self, q: &Quota) -> Int64` può aggiornare il ricevitore e
leggere `q.amount` dal record fornito da ciascuna chiamata. Un riferimento
mutabile a oggetto può inoltre essere inoltrato a un parametro generico `&mut T`
il cui vincolo dichiari i metodi invocati.

I riferimenti mutabili a contenitori nominali mantengono i propri argomenti di
tipo esatti. Per un record `type Carrier<T> is { value: T };`, un
`&mut Carrier<Counter>` non può diventare un
`&mut Carrier<dyn Reading<Item = Int>>`. Un tale riferimento consentirebbe di
sostituire il `Counter` memorizzato con un'implementazione diversa. Gli alias,
i cast espliciti e le conversioni di valori funzione preservano questa regola.
Essa si applica ai livelli di riferimento gestito, verificato e unsafe.

La copia di valori interi attraverso un riferimento cancellato presenta ancora
una limitazione irrisolta nel controllo della memoria. Una funzione generica che
assegna `*destination = *source` può accettare ricevitori cancellati in modo
indipendente i cui tipi concreti differiscono. I controlli di dispatch dei metodi
e l'invarianza dei contenitori non stabiliscono la correttezza di tale
operazione. Mantieni il tipo concreto del puntato quando copi o sostituisci un
intero valore attraverso un riferimento.

## Vincoli negativi {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Si legge «`T` deve implementare `Send` ma _non_ deve implementare `Sync`». Utile
per API a proprietario singolo per thread.

## Protocolli di contesto {#context-protocols}

Un protocollo può essere dichiarato come contesto:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

I protocolli di contesto possono essere sia **richiesti** dalle funzioni (`using
[Logger]`) sia **implementati** da tipi che fungono da backend di logging.
Consulta **[Sistema di contesti](/it/docs/language/context-system)**.

## Coerenza (regola dell'orfano) {#coherence-orphan-rule}

Un'implementazione `implement P for T` è coerente solo se:
- Il cog che fornisce l'implementazione definisce il protocollo `P`, oppure
- Il cog che fornisce l'implementazione definisce il tipo `T`.

Due cog che forniscono entrambi un'implementazione `implement P for T` rendono
ambigue le chiamate a valle, ed è esattamente ciò che la regola serve a prevenire.

Le implementazioni sovrapposte dello stesso protocollo per lo stesso tipo
concreto prive di `@specialize` vengono rifiutate con `error<E405>` nella
modalità predefinita `strict`. Un'implementazione orfana non sovrapposta emette
attualmente un avviso `[coherence]` che nomina i cog coinvolti e suggerisce un
wrapper newtype:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Scrivi codice come se la regola dell'orfano fosse applicata in modo rigoroso:
il wrapper newtype è la forma portabile.

## Protocolli marcatore {#marker-protocols}

Protocolli privi di metodi che comunicano un fatto al verificatore dei tipi. Da
`core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

Il compilatore li deriva automaticamente dove riesce a dimostrarli; puoi
escluderli esplicitamente con `!Send`, `!Sync` e così via.

---
sidebar_position: 11
title: Riferimenti
description: "Documentazione di Verum: Riferimenti."
locale: "it"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/it/docs/language/references"
---

# Riferimenti {#references}

Verum dispone di tre livelli di riferimento più i puntatori grezzi. La
sintassi del riferimento seleziona un obbligo di sicurezza; non seleziona
il backend di esecuzione né trasferisce l'ownership del valore riferito.

| Forma | Chi stabilisce la validità? |
|---|---|
| `&T` / `&mut T` | I riferimenti gestiti usano la convalida CBGR a runtime dove necessario. |
| `&checked T` / `&checked mut T` | Il compilatore deve stabilire la prova richiesta. |
| `&unsafe T` / `&unsafe mut T` | Il programmatore è responsabile della validità. |

Questi sono indipendenti dalle [modalità di esecuzione](/it/docs/architecture/runtime-tiers)
interprete/nativo. I layout seguenti descrivono le strutture runtime CBGR, non
un'ABI FFI stabile per ogni riferimento abbassato.

## Ownership e prestito in sintesi {#ownership-and-borrowing-at-a-glance}

| Forma | Ownership | Controllo di sicurezza | Uso tipico |
|---|---|---|---|
| `T` | Valore posseduto (copia per valore / move per `affine`) | Tempo di compilazione | Passaggio dati predefinito e valori locali |
| `&T` / `&mut T` | Riferimento gestito in prestito | Controllo intestazione CBGR (~1.2–1.7 ns; budget `< 15 ns`) | Prestito predefinito ovunque |
| `&checked T` / `&checked mut T` | Riferimento statico in prestito | Prova di escape del compilatore (0 ns) | Cicli caldi dimostrabilmente locali |
| `&unsafe T` / `&unsafe mut T` | Riferimento non controllato in prestito | Prova di sicurezza del programmatore (0 ns) | Parti interne `unsafe` verificate e kernel |
| `Heap<T>` | Allocazione heap univoca | Intestazione CBGR + drop deterministico | Tipi ricorsivi, indirizzi fissi stabili |
| `Shared<T>` | Proprietario heap con conteggio atomico dei riferimenti | Refcount atomico + CBGR | Stato condiviso immutabile / con mutabilità interna tra task |
| `*const T` / `*mut T` | Puntatore grezzo ABI C | `unsafe` richiesto per la dereferenziazione | Confini FFI (`extern "C"`) e MMIO |

## Livello 0 — `&T` (gestito) {#tier-0-t-managed}

Il livello predefinito. Un riferimento da 16 byte (`ThinRef<T>`) composto da:

- un puntatore da 8 byte all'oggetto;
- un tag di generazione da 4 byte;
- 4 byte di metadati di epoca/capability.

Per i tipi unsized (slice, `dyn Protocol`), il riferimento è un `FatRef<T>`
da 32 byte che trasporta una lunghezza aggiuntiva o un puntatore alla vtable.

**Ogni dereferenziazione** esegue un controllo CBGR rispetto all'intestazione
dell'oggetto, con un budget obiettivo di progetto `< 15 ns` (eliso a `0 ns`
quando l'analisi di escape promuove il riferimento a `&checked T`). Se la
generazione è avanzata, il controllo interrompe l'esecuzione con un
`UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Quando il compilatore riesce a dimostrare che il riferimento non può diventare pendente**,
l'analisi di escape può selezionare il livello checked per i suoi usi ed
eliminare la convalida a runtime. La promozione è una decisione a tempo di
compilazione basata sul flusso effettivo del riferimento; un breve esempio
da solo non costituisce prova di promozione.

Un record passato per valore può contenere un riferimento mutabile. Per
esempio, se il campo del record `entry.current` ha tipo `&mut Cell`, un
metodo che accetta `self` può assegnare a `self.current.value`. Sostituire
il riferimento in `self.current` richiede accesso mutabile al record.
Prendere in prestito il record tramite `&Entry` concede accesso in lettura
lungo tale percorso.

## Livello 1 — `&checked T` (costo zero) {#tier-1-checked-t-zero-cost}

Un puntatore grezzo da 8 byte con una **prova a tempo di compilazione** che
il puntatore è vivo per tutta la durata in cui viene usato.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` esprime il requisito di un riferimento dimostrato dal
compilatore. È utile ai confini in cui i fatti relativi a tempo di vita e
aliasing sono disponibili per l'analisi. Non è un cast che rende sicura
memoria arbitraria e non rimuove gli obblighi del chiamante quando il
puntatore ha avuto origine in codice unsafe.

`&checked T` è tipicamente usato:
- nei percorsi critici dove anche un controllo CBGR per dereferenziazione si
  somma in un overhead misurabile (miliardi di iterazioni per frame);
- ai confini di funzione dove il chiamante fornisce naturalmente un riferimento a breve durata;
- nel codice generico numerico / su iteratori dove l'analisi di escape del
  compilatore è robusta.

## Livello 2 — `&unsafe T` (lo dimostri tu) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` ha lo stesso layout da 8 byte di `&checked T`, ma non richiede
alcuna prova del compilatore. Crearlo, passarlo e memorizzarlo è sicuro;
**dereferenziarlo** richiede un blocco `unsafe { ... }`.

Si usa `&unsafe T` quando:
- ci si interfaccia con codice C;
- il compilatore non può effettivamente verificare una proprietà che sai
  essere valida (ad es. un puntatore proveniente da una regione mappata in memoria);
- si scrivono primitive all'interno di `core.mem`.

Nel codice applicativo, `&unsafe T` dovrebbe essere raro — tipicamente
confinato a una singola funzione con un commento che spiega l'obbligo.

## Livelli come ricevitori di metodo {#tiers-as-method-receivers}

Il ricevitore di un metodo accetta un livello allo stesso modo di qualsiasi
altro riferimento:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Livello 0
    fn read_fast(&checked self) -> Int { self.value } // Livello 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Livello 2
}
```

Tutti e tre sono metodi, chiamati nello stesso modo — `c.read_fast()`. Il
livello cambia l'obbligo di sicurezza del riferimento. La ricerca del metodo
usa comunque il tipo dichiarato del ricevitore.
Anche un ricevitore proprietario (`%self`) e un ricevitore per valore (`self`)
sono metodi; solo una funzione priva del tutto di ricevitore è una funzione
associata, chiamata come `Counter.new()`.

## Regole di coercizione {#coercion-rules}

```
&checked T   ≤   &T             (ampliamento automatico)
&unsafe T    ≤   &checked T     (richiede `unsafe`)
&T           ↛   &checked T     (richiede una prova)
&T           ↛   &unsafe T      (richiede `unsafe`)
```

## Attraversare un wrapper — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` associa un wrapper a un `Target` e fornisce un riferimento a tale
target. Accesso ai campi, indicizzazione e ricerca dei metodi possono seguire
questa relazione. La forma esplicita `(*wrapper).method()` rende visibile
nel sorgente la dereferenziazione intermedia.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

In questa dichiarazione, `Boxy<Item>` ha `Target = Item`. Non diventa
`Item`: il wrapper conserva il proprio tipo e tutti i metodi dichiarati su
di esso. I metodi posseduti dal ricevitore hanno la precedenza rispetto
all'attraversamento di una catena `Deref`. Un'operazione mutabile necessita
anche dell'appropriato riferimento mutabile e del contratto `DerefMut`;
`Deref` da solo non concede la mutazione.

Usa `&*guard` per prendere in prestito il target di un'implementazione di
`Deref`. Se il binding è mutabile e il suo tipo implementa `DerefMut`,
`&mut *guard` prende in prestito lo stesso target in modo esclusivo. Le
scritture tramite quel riferimento rimangono visibili attraverso la guardia
dopo la fine del prestito.

I vincoli generici del chiamante determinano se un'implementazione
condizionale è disponibile sul wrapper. Per `value: &Maybe<T>` in una
funzione con `T: Clone`, `value.clone()` restituisce `Maybe<T>`. Un valore
presente clona il proprio payload una volta. Un valore vuoto restituisce `None`.

Un target `Deref` viene preso in prestito anche quando il wrapper stesso è
posseduto. Chiamare un metodo che accetta un target affine o lineare per
valore richiede quindi un'ownership che `Deref` non fornisce. I metodi che
accettano `&self` possono ispezionare il target ripetutamente. Questa
distinzione si applica anche attraverso alias di riferimento e
dereferenziazioni annidate.

`Heap<T>` e `Shared<T>` dichiarano questa relazione nella libreria standard.
Quando una guardia affine implementa `Drop`, un riferimento ottenuto tramite
la sua implementazione `Deref` o `DerefMut` può essere usato solo mentre la
guardia è viva. Questo vale anche quando la guardia memorizza un riferimento
a dati che le sopravvivono. Leggi o aggiorna il valore protetto prima che
la guardia esca dallo scope.

**Limitazione nota:** i ricevitori wrapper qualificati, i risultati di
metodi concatenati e i campi annidati tramite `Deref` presentano ancora
lacune del compilatore in alcune build. In particolare, un accesso diretto
che funziona nell'interprete non dimostra che una catena generica importata
conservi il proprio tipo attraverso la compilazione nativa. Le correzioni in
corso di convalida non costituiscono una garanzia generale di compatibilità.

## Identità di tipo qualificata {#qualified-type-identity}

Un nome qualificato identifica sia il modulo dichiarante sia il tipo.
L'importazione del tipo introduce una grafia locale per tale identità:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Qui `Shared<AtomicBool>` si riferisce allo stesso argomento di tipo della
grafia qualificata, perché il `mount` esplicito risolve `AtomicBool` in
quella dichiarazione. `Shared<Int>` è un'istanziazione diversa. Due moduli
non correlati che dichiarano un tipo con lo stesso nome breve non rendono
tali tipi intercambiabili.

La stessa regola di identità si applica all'interno di riferimenti e
argomenti generici annidati. Usa `mount` espliciti o nomi qualificati ai
confini dei moduli per rendere chiara la dichiarazione intesa; la
qualificazione non esegue una conversione. Vedi [moduli](/it/docs/language/modules).

**Limitazione nota:** le firme importate e i parametri di riferimento
qualificati nel sorgente presentano ancora una propagazione incompleta
dell'identità di tipo in alcuni percorsi del compilatore. Non accorciare il
nome di un tipo per rendere accettabile un tipo non correlato e non
trattare una diagnostica basata su tentativi sui campi come prova che il
compilatore abbia selezionato il layout di record corretto.

## Tempo di vita delle risorse {#resource-lifetime}

Quando un parametro o un risultato di funzione richiede un `Int`, può
ricevere un intero preso in prestito. Per esempio, una funzione dichiarata
`fn slot(n: &Int) -> Int` può restituire `n` e il chiamante può usarne il
risultato come indice di array. Un record senza restrizioni passato in questo
modo fornisce una copia indipendente. Un parametro il cui tipo selezionato
è `&T` mantiene il riferimento e i suoi permessi di accesso.

Un record può contenere una slice in uno spazio di memorizzazione posseduto
dal chiamante. Per un campo `data: &[Int]`, `&cursor.data[i]` prende in
prestito un elemento di quello spazio. `&cursor.data[start..end]` prende in
prestito un intervallo con lo stesso vincolo di tempo di vita. Un cursore
locale può restituire entrambi i valori finché la memoria sottostante rimane
viva. Prendere `&cursor.data` prende in prestito il campo descrittore nel
cursore stesso. Un metodo con più istruzioni di ritorno deve soddisfare il
vincolo di tempo di vita su ogni ramo di ritorno.

Un metodo può prendere in prestito un campo di un elemento memorizzato in
una lista. Per esempio, quando `row = &rows[i]`, il metodo `clone` su
`row.0` può restituire un valore che mantiene un riferimento al proprio
campo. La lista sorgente deve rimanere viva finché la copia detiene tale
riferimento.

Un metodo che accetta `@noescape &mut self` e `@noescape other: &Holder<T>`
può restituire un riferimento già memorizzato in uno dei due contenitori.
Entrambi i prestiti terminano quando la chiamata ritorna. Il chiamante può
prendere nuovamente in prestito il ricevitore mentre usa il risultato,
purché il valore riferito rimanga vivo.

Un frame di polling può detenere un worker tramite riferimento esclusivo e
passare un campo scratch separato al metodo del worker. Se il worker
restituisce un `&Int` che già detiene, il chiamante può conservare tale
riferimento dopo che il frame è stato consumato. L'intero originale deve
rimanere vivo. Un worker che memorizzasse un riferimento a scratch nel
proprio stato sopravvivrebbe al frame che possiede scratch. Il compilatore
rifiuta tale chiamata anche quando il metodo restituisce un intero posseduto.
Un chiamante generico verifica l'implementazione del worker selezionata,
anche quando importa il protocollo e il frame da un archivio compilato.

Una closure restituita all'interno di una variante conserva ogni valore
catturato. Un metodo di protocollo concreto dichiarato come
`fn command(&self) -> Job` può copiare un campo `Int` con `let n = self.n`
e restituire `Job.Run(move || n)`. Il comando può essere eseguito dopo che
il modello esce dallo scope. Se `n` è un campo di tipo `&Int`, copiare il
campo conserva il riferimento originale. Il suo referente deve rimanere vivo
fino all'ultimo utilizzo del comando. Prendere `&self.n` per un campo `Int`
prende in prestito il modello stesso e impedisce la mutazione di quel campo
finché il comando detiene il prestito. Questi controlli sul tempo di vita
si applicano anche quando il chiamante importa l'implementazione da un
archivio compilato.

Un riferimento prende in prestito l'accesso a un valore; il proprietario
della risorsa decide come quel valore viene distrutto. Passare `&T`,
dereferenziare un wrapper o eseguire il cast di un indirizzo non stabilisce
un nuovo proprietario. I controlli di validità dei riferimenti non possono
quindi sostituire un comportamento `Drop` corretto.

La disciplina delle risorse appartiene al valore, non a un riferimento che
punta ad esso. Eseguire un match o un nuovo prestito di un riferimento a un
valore affine o lineare non consuma il proprietario. Leggere una risorsa per
valore da una memoria presa in prestito viene rifiutato, incluso attraverso
campi, elementi di tupla, indicizzazione e conversione implicita di argomenti.
I livelli di riferimento non rimuovono questo requisito di ownership.

**Limitazione nota:** la distruzione generale nativa degli oggetti
posseduti e il rilascio delle guardie di lock sono incompleti. I controlli
sui mutex dell'interprete possono anche segnalare un lock rilasciato mentre
la sua guardia è ancora nello scope. L'accesso preso in prestito può
funzionare mentre il tempo di vita del proprietario non è corretto; verifica
l'ownership lungo tutto l'uso e la pulizia della guardia in ciascun backend.

Anche l'uso di un risultato nativo preso in prestito tramite accessorie di
inizializzazione pigra può fallire dopo un'inizializzazione riuscita. La
catena di accessorie `root_supervisor()` è un caso interessato. Controllare
da solo il valore memorizzato non convalida un riferimento restituito
attraverso l'intera catena di chiamate. Vedi
[copertura runtime](/it/docs/stdlib/runtime#submodule-status-overview).

## Copia di valori posseduti {#copying-owned-values}

Un `.clone()` esplicito usa il metodo selezionato e il suo contratto
dichiarato. Una coppia `(A, B)` implementa il protocollo `Clone` quando
entrambi i componenti lo implementano. Clonare una coppia chiama
l'implementazione di ciascun componente e ne preserva la posizione. Il
codice generico che richiede `T: Clone` verifica entrambi i testimoni.

Un array fisso `[T; N]` implementa `Clone` quando `T` lo implementa. Clonare
l'array chiama il metodo dell'elemento una volta per indice in ordine
crescente e inserisce ciascun risultato in un nuovo array della stessa
lunghezza. Un array vuoto non chiama alcun metodo dell'elemento e richiede
comunque `T: Clone`.

Quando non si applica alcun metodo dichiarato, il compilatore può ammettere
una copia strutturale di un valore senza restrizioni il cui layout completo
è noto. Record annidati, tuple, payload di tipi somma e array fissi copiano
i propri componenti posseduti in modo indipendente:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Il risultato è `73`: modificare `copied.item` lascia invariato `original.item`.
Un campo riferimento conserva il proprio riferimento e tempo di vita; copiare
il record circostante non copia il referente né consente a un prestito
locale di sfuggire.

Un getter può restituire un record contenente una copia trattenuta di un
handle condiviso. Per esempio, consumare il token restituito da
`CancellationTokenSource.token()` lascia la sorgente disponibile per
`cancel()`. I riferimenti memorizzati nell'handle mantengono i loro tempi di
vita originali. Un handle che trasporta un riferimento a un valore locale
deve rimanere entro il tempo di vita di quel valore.

La copia strutturale richiede il permesso per ogni componente posseduto.
Risorse affini e lineari, riferimenti mutabili, catture di chiamabili
sconosciuti e memoria opaca vengono rifiutati. Una funzione generica non
può quindi assumere che ogni possibile `T` supporti questa operazione. I
metodi di collezioni e handle condivisi conservano i propri contratti di
ownership dichiarati; la regola strutturale non è uno snapshot universale di
un grafo di oggetti arbitrario.

Un controllo di ownership fallito identifica le prove necessarie per copiare
un valore o condividere la cattura di una closure. Una dichiarazione VBC
mancante nomina il tipo di cui il bytecode necessita il descrittore. Un tipo
di campo mancante indica il record dichiarante e il campo, anche quando il
valore esterno contiene più record. Una diagnostica di ownership affine o
lineare nomina il componente che impone quel vincolo. Prendi in prestito
quel componente o trasferisci il suo proprietario quando la duplicazione
violerebbe il vincolo.


## Riferimenti mutabili {#mutable-references}

Ogni livello dispone di una variante mutabile.

```verum
&mut T            // esclusivo, controllato da CBGR
&checked mut T    // esclusivo, costo zero
&unsafe mut T     // esclusivo, lo dimostri tu
```

A ciascun livello si applicano le regole standard di aliasing: finché
esiste un riferimento mutabile, nessun altro riferimento allo stesso valore
(di alcun livello) può coesistere.

Un riferimento esclusivo può viaggiare all'interno di un risultato. Il
riferimento estratto mantiene preso in prestito il proprio proprietario
originale. Qui il blocco interno rilascia il primo prestito prima che il
codice prenda nuovamente in prestito la stessa allocazione su heap.
Mantenere vivi entrambi i riferimenti provoca un errore di prestito alla
seconda chiamata.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Un record può possedere una lista di allocazioni su heap. Se il suo campo
è `children: List<Heap<Node<T>>>`, una chiamata a `bucket.children[0].as_mut()`
prende in prestito il nodo memorizzato. Il figlio selezionato rimane preso
in prestito finché l'handle è vivo. Dopo che l'handle esce dallo scope, il
chiamante può aggiornare un campo fratello come `bucket.keys`. Un
riferimento accodato al nodo tramite l'handle deve vivere abbastanza a lungo
affinché il nodo possa conservarlo.

L'esecuzione nativa AOT di Livello 1 preserva lo storage degli elementi di
tupla presi in prestito attraverso chiamate a metodi e funzioni sia mutabili
sia condivise. Prendere in prestito un elemento di una tupla memorizzata in
una lista (`&mut rows[i].1` o `&rows[i].1`), prendere in prestito una tupla
direttamente sullo stack, restituire un riferimento mutabile a un elemento
all'interno di una variante come `Maybe<&mut T>` e passare un prestito
mutabile attraverso un metodo di sola lettura `&self` conservano tutti
l'identità dello slot per aggiornamenti di campo, sostituzione dell'intero
valore e letture condivise attenuate.

## Mutabilità interna {#interior-mutability}

A volte è necessaria la mutazione attraverso un riferimento immutabile
(caching, inizializzazione pigra). La libreria standard la espone tramite:

- `Cell<T>` — mutabilità interna basata su copia, `!Sync`.
- `RefCell<T>` — controllo dei prestiti a runtime, `!Sync`.
- `OnceCell<T>` — scrittura singola, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — atomici lock-free (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — con lock, `Sync`.

Questi tipi trasportano l'API di mutazione; il loro riferimento rimane `&T`
all'esterno.

## Riferimenti nelle strutture dati {#references-in-data-structures}

Memorizzare un riferimento in un record non estende il tempo di vita del
referente. Il compilatore rifiuta le fughe note di memoria locale, inclusi i
riferimenti selezionati da `match` e i riferimenti trasportati nei dati
restituiti. I riferimenti gestiti ricevono inoltre controlli CBGR quando
vengono dereferenziati. Usa un campo proprietario quando la struttura dati
deve mantenere vivi i propri contenuti:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Un record può prendere in prestito un altro record che già contiene un
riferimento condiviso. Per esempio, se `handle.cell` punta a un record locale
e `cell.loan` detiene un riferimento fornito dal chiamante, leggere
`handle.cell.loan` copia tale riferimento. Esso può sopravvivere a entrambi
i record. Se il campo selezionato detiene un riferimento a un intero locale,
il compilatore rifiuta di restituirlo.

Un campo di un tipo somma può contenere un riferimento condiviso fornito
dal chiamante. Per `type Slot is Missing | Held(&Int);`, un setter può
assegnare `self.slot = Slot.Held(input);`. Il chiamante può restituire il
record finché il referente originale è vivo. Restituirlo con un riferimento
a una variabile locale che esce dallo scope è un errore di tempo di vita.

Usa un tipo proprietario come `Shared<T>` quando il record deve mantenere
vivo un valore oltre lo scope che lo ha creato. Un riferimento preso in
prestito, anche con un parametro esplicito di tempo di vita, non trasferisce
l'ownership né estende il tempo di vita del referente. La limitazione sopra
riportata sulla pulizia delle risorse continua ad applicarsi all'esecuzione
nativa.

## Prestito durante l'iterazione {#borrowing-during-iteration}

Un prestito gestito creato per l'iterando di un `for` termina con il ciclo
quando nessun riferimento sfugge. La collezione può quindi essere modificata:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Salvare un riferimento a un elemento in una variabile esterna o in una
struttura dati mantiene la sorgente presa in prestito dopo il ciclo. Passare
il riferimento attraverso una funzione non rimuove tale obbligo. Un
riferimento verso uno spazio di iterazione temporaneo non può essere salvato
in un luogo che sopravviva a quello spazio.

### Prestiti temporanei e tempo di vita dell'istruzione {#temporary-borrows-and-statement-lifetime}

Un prestito di un valore temporaneo è valido quando viene consumato
all'interno della stessa istruzione (per esempio, passando direttamente in
una chiamata `Text.from("hello").as_bytes()` oppure `&['a', 'e', 'i']`).
Mantenere vivo un prestito oltre l'istruzione che ha creato il suo
proprietario temporaneo viene rifiutato con `E312`; associa prima il
proprietario a una variabile con nome quando il prestito deve estendersi
alle istruzioni successive:

```verum
// Valido: il prestito temporaneo è consumato nella stessa istruzione.
let len = Text.from("hello").as_bytes().len();

// Valido: il proprietario con nome sopravvive alla slice presa in prestito.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Acquisizione degli indirizzi {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // richiede una prova
let u: &unsafe Int  = &unsafe x;    // esplicito
```

Gli operatori di indirizzo seguono il livello dello spazio di
memorizzazione. `&x` di una variabile locale viene sempre acquisito come
`&T`; il compilatore può promuoverlo a `&checked T` se l'analisi ha successo.

## Puntatori grezzi {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

I puntatori grezzi possono attraversare i confini FFI ed essere formati
tramite cast espliciti di puntatore. Non possiedono un tempo di vita
gestito; dereferenziarli è `unsafe`. Un cast non mantiene viva l'allocazione
sorgente.

Usa i puntatori grezzi per:
- FFI con API C che accettano `void*` / `T*`;
- I/O mappato in memoria (la variante `*volatile` vieta i riordinamenti del compilatore);
- l'implementazione del sottosistema di memoria stesso.

## Bit di capability sui riferimenti {#capability-bits-on-references}

La parola `epoch_caps` di ogni `ThinRef` / `FatRef` trasporta 8 bit di
capability tratti dall'insieme delle capability CBGR:

| Bit | Nome | Significato |
|-----|------|-------------|
| 0 | `READ` | letture consentite |
| 1 | `WRITE` | scritture consentite |
| 2 | `EXECUTE` | il target è chiamabile |
| 3 | `DELEGATE` | può essere passato a un altro contesto |
| 4 | `REVOKE` | il detentore può revocare le copie |
| 5 | `BORROWED` | questo è un prestito, non un proprietario |
| 6 | `MUTABLE` | semantica `&mut` |
| 7 | `NO_ESCAPE` | suggerimento di ottimizzazione — il riferimento non può sfuggire |

Le capability si attenuano **monotonicamente**: un riferimento
`Database with [READ]` ha `WRITE` azzerato e non può mai più riacquistarlo.
L'attenuazione esplicita dei riferimenti a runtime
(`r.attenuate(Capability.ReadOnly)` e `r.attenuate(Capability.ReadWrite)`)
codifica una maschera di capability autorevole (`READ` o `READ | WRITE`)
sia nel Livello 0 (interprete VBC) sia nel Livello 1 (nativo AOT).
Attenuare un riferimento mutabile a `Capability.ReadOnly` rimuove il
permesso di scrittura su `ThinRef`, `FatRef`, slot proiettati e prestiti di
campo esposti, mentre attenuare un riferimento di sola lettura o già
attenuato con `Capability.ReadWrite` non lo riallarga mai a scrivibile. Le
capability non supportate (come `WriteOnly` nudo o capability di dominio
personalizzate) e le maschere di capability contraffatte o sconosciute sul
filo vengono rifiutate esplicitamente in fase di codegen, decodifica del
bytecode, dispatch di Livello 0 e abbassamento di Livello 1. I controlli
delle capability a runtime costano una AND + un salto (~1 ns).

## Protocollo degli hazard pointer {#hazard-pointer-protocol}

Tra il momento in cui un lettore carica la generazione da un `ThinRef` e
il momento in cui dereferenzia il puntatore, l'allocatore potrebbe liberare
il target e incrementare la generazione. CBGR previene questa race condition
tramite gli **hazard pointer** (`core/mem/hazard.vr`) e i valori
`ThinRefGuard<T>` `affine` con scope restituiti da `ThinRef<T>.try_deref`
e `deref_thin`:

1. Dopo aver rifiutato puntatori nulli e capability di lettura mancanti, il
   lettore pubblica l'indirizzo target in uno slot hazard per-thread con
   ordinamento `SeqCst` prima di leggere i metadati di allocazione.
2. La convalida completa di generazione ed epoca CBGR viene eseguita su
   ogni livello di esecuzione, incluso AOT (senza bypass solo-null).
3. In caso di successo, `try_deref` / `deref_thin` restituisce un
   `ThinRefGuard<T>` `affine` con scope (che implementa `Deref<Target = T>`,
   `as_ref`, `as_ptr`, `release` e `Drop`) che trattiene lo slot hazard
   pubblicato durante tutte le letture fino al drop, legando staticamente i
   prestiti derivati allo scope della guardia.
4. `Heap<T>.drop` e `cbgr_dealloc` coordinano il ritiro attraverso
   `core/mem/hazard.vr`: la generazione viene revocata immediatamente mentre
   la distruzione del payload e la deallocazione fisica vengono rinviate se
   uno qualsiasi slot hazard protegge il target, recuperando la memoria in
   modo deterministico quando l'ultima guardia protettiva viene rilasciata.

## Opcode VBC per livello {#vbc-opcodes-per-tier}

Ciascun livello si abbassa in una distinta istruzione VBC in modo che la
decisione sul livello sopravviva fino all'esecutore:

| Opcode | Hex | Livello | Comportamento a runtime |
|--------|-----|---------|-------------------------|
| `Ref` | 0x70 | 0 | crea un riferimento gestito di Livello 0 (`&src`) |
| `RefMut` | 0x71 | 0 | crea un riferimento gestito mutabile di Livello 0 (`&mut src`) |
| `Deref` | 0x72 | — | dereferenziazione con convalida CBGR (obiettivo `< 15 ns`) |
| `DerefMut` | 0x73 | — | dereferenziazione mutabile con convalida CBGR |
| `ChkRef` | 0x74 | — | guardia di convalida esplicita |
| `RefChecked` | 0x75 | 1 | 0 ns — dimostrato sicuro dal compilatore |
| `RefUnsafe` | 0x76 | 2 | 0 ns — unsafe, attestato dall'utente |
| `DropRef` | 0x77 | — | rilascia un riferimento (contabilità) |

Il backend deve preservare il livello e l'indirizzo del valore riferito
quando abbassa queste istruzioni. Un riferimento a un campo deve continuare
a indirizzare quel campo quando viene passato a un'altra funzione; il suo
contenuto non è un sostituto del suo indirizzo. Vedi
**[Interni CBGR → opcode di livello VBC](/it/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Modello di promozione dell'analisi di escape {#escape-analysis-promotion-model}

La suite di analisi di escape del compilatore (`verum_cbgr`) classifica
ogni riferimento in uno tra quattro stati di escape:

| Stato | Significato | Decisione di livello |
|-------|-------------|----------------------|
| `NoEscape` | il riferimento rimane dimostrabilmente locale | → Livello 1 (`RefChecked`) |
| `MayEscape` | non conclusivo | → Livello 0 (`Ref`) |
| `Escapes` | memorizzato su heap, restituito, ecc. | → Livello 0 (`Ref`) |
| `Unknown` | analisi fallita | → Livello 0 (`Ref`, conservativo) |

Solo `NoEscape` si qualifica per la promozione. L'analisi SMT-alias
(`smt_alias_verification.rs`) viene invocata quando le analisi più semplici
non sono conclusive. Tasso di promozione tipico sul codice idiomatico:
60–95 %.

## Esempio svolto — tutti e tre i livelli {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Livello 0 (&T): il riferimento `data` può sfuggire dentro Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Livello 1 (&checked): il compilatore dimostra che `record` non può
        // sfuggire dal corpo del ciclo. Nessun overhead CBGR qui.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Livello 2 (&unsafe): puntatore grezzo in un buffer mappato in memoria.
    // Sappiamo che il buffer sopravvive a questa chiamata perché il chiamante
    // detiene la guardia mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Vedi anche {#see-also}

- **[Modello di memoria](/it/docs/language/memory-model)** — ownership,
  mutabilità, drop, interni dell'allocatore.
- **[CBGR](/it/docs/language/cbgr)** — come funziona il controllo generazionale.
- **[Interni CBGR](/it/docs/architecture/cbgr-internals)** — layout
  dell'intestazione, sistema a 8 bit di capability, suite di analisi a tempo
  di compilazione.
- **[Cookbook → riferimenti](/it/docs/cookbook/references)** — quando usare
  ciascun livello nella pratica.

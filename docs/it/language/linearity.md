---
sidebar_position: 8
title: Tipi lineari e affini
description: "Risorse esattamente-una-volta e al-massimo-una-volta a livello di tipo, fatte rispettare a tempo di compilazione con costo nullo a runtime."
locale: "it"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/it/docs/language/linearity"
---

# Linearità — tipi lineari e affini {#linearity-linear-and-affine-types}

> **TL;DR.** Un valore *lineare* deve essere consumato **esattamente una volta**. Un valore *affine* può essere consumato **al massimo una volta**. Un valore ordinario è **non vincolato** (usato zero o più volte). La linearità è una proprietà a tempo di compilazione — scompare a runtime.

```verum
type affine FileHandle is { fd: Int };   // può essere scartato, non può essere duplicato
type linear Promise<T> is { pending: Shared<Cell<T>> }; // deve essere risolto
type Point is { x: Int, y: Int };        // ordinario — duplicabile e scartabile liberamente
```

:::caution{title="Pulizia delle risorse"}
I modificatori di risorsa vincolano il modo in cui un valore può essere usato; non stabiliscono, da soli, che il suo distruttore venga eseguito correttamente su ogni percorso di esecuzione. Sia l'interprete sia il backend AOT nativo supportano la destrutturazione di tuple affini e lineari possedute (`let (key, value) = entry;`, inclusa quella parziale `(key, _)`), e l'interprete supporta i trasferimenti da variabili locali affini risolte dentro record e varianti. Chiamate generiche, proprietà di pool e distruzione automatica generale nei programmi nativi restano incomplete. Verifica il contratto di pulizia dell'API interessata prima di affidarti all'uscita dall'ambito per chiudere un handle o rilasciare un lock. Vedi [stato di implementazione](#implementation-status).
:::

## Avvio rapido {#quick-start}

Dichiara una risorsa `affine` (rilasciata in sicurezza all'uscita dallo scope)
accanto a una risorsa `linear` (`OneTimeTicket`) che deve essere consumata
esattamente una volta da `redeem`:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Perché la linearità? {#why-linearity}

La maggior parte dei sistemi di tipi traccia **che cosa** è un valore. La linearità aggiunge una domanda ortogonale: **quante volte** puoi usarlo. È esattamente la domanda che ti poni quando un valore rappresenta una *risorsa*:

| Risorsa | Problema senza linearità | Contratto di risorsa inteso |
|---|---|---|
| Handle di file | Doppia chiusura / leak | La chiusura avviene **esattamente** (lineare) o **al massimo** (affine) una volta |
| Lock guard | Sblocco doppio / mai eseguito | `MutexGuard` non può sfuggire alla regione che ha acquisito il lock |
| Connessione di rete | Socket abbandonati | Ogni `Connection` termina in `.close()` — staticamente |
| Transazione di database | Doppio commit accidentale | `Tx` consumata da `commit()` o `rollback()`, mai da entrambe |
| Nonce crittografico | Riutilizzo del nonce | `Nonce` è lineare — il riutilizzo è un errore di tipo |
| Capability fisica | Duplicazione accidentale | `AdminToken` usato una volta per operazione |
| Buffer GPU | Free-after-unmap | La mappatura consuma il buffer, la rimozione della mappatura lo ripristina |
| Mittente one-shot | Invio doppio | `oneshot.Sender<T>` si sposta in `.send(v)` e scompare |

La risposta di Verum — ispirata alla **teoria dei tipi substrutturali** (Girard, Wadler) e a **Linear Haskell** — è un attributo di prima classe sulla definizione del tipo. Il compilatore rifiuta quindi di lasciarti duplicare o scartare valori che non vanno duplicati o scartati.

### Confronto con le alternative {#compared-with-alternatives}

| Approccio | Limiti | Verum |
|---|---|---|
| Move/borrow di Rust | La linearità è implicita — ogni tipo non-`Copy` è affine, nessun modo per vietare lo scarto. Il trait `Drop` viene eseguito all'uscita dall'ambito. | `linear` esplicito forza il consumo; `affine` corrisponde al comportamento predefinito di Rust. |
| `unique_ptr` di C++ | Nessuna duplicazione, ma i distruttori inseriti dal compilatore implicano che si scarta **sempre** — nessun controllo "deve essere consumato". | `linear` dimostra staticamente il consumo. |
| `LinearTypes` di Haskell | La linearità è sulla freccia (`a %1 -> b`), non sul tipo. Verbosa da propagare. | La linearità sul **tipo** si propaga automaticamente attraverso record/varianti. |
| Tipi di sessione (es. `session-haskell`) | DSL separato, difficile da mescolare con codice normale. | I tipi di sessione diventano ordinari valori lineari — un solo modello. |
| Gestori di risorse a runtime | La doppia chiusura viene intercettata a runtime, se mai lo è. | Intercettata dal type checker prima dell'esecuzione del programma. |

## I tre kind di risorsa {#the-three-resource-kinds}

Ogni tipo in Verum ha un **kind di risorsa** — una classificazione che il compilatore deriva dalla definizione del tipo.

```
ResourceKind = Copy      // uso senza restrizioni
             | Affine    // al massimo una volta
             | Linear    // esattamente una volta
```

Regole:

- Un valore ordinario ha uso **senza restrizioni**. Per un vincolo `T: Copy`, il checker verifica l'implementazione canonica di `Copy` rispetto ai campi memorizzati e ai payload delle varianti. Un riferimento immutabile può essere duplicato. I riferimenti esclusivi e i payload affini o lineari vengono rifiutati. Un campo generico di tipo `T` richiede evidenza che `T: Copy`. Una specializzazione di `Drop` può coesistere quando i suoi argomenti di tipo escludono ogni caso coperto da `Copy`.
- Un tipo è **Affine** se è dichiarato `affine` **oppure** qualsiasi campo è Affine.
- Un tipo è **Lineare** se è dichiarato `linear` **oppure** qualsiasi campo è Lineare.

Questa è la *regola di contagio*: i contenitori strutturali **ereditano** la disciplina di risorsa più restrittiva di qualsiasi payload. È ciò che rende la linearità componibile senza annotazioni.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile è automaticamente Affine — il payload Some è Affine
```

## Sintassi {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Sebbene Verum designi soltanto `let`, `fn` e `is` come parole chiave del
proprio vocabolario di base, sia `linear` sia `affine` sono token riservati
nel lexer e vengono rifiutati in posizione di binding di variabile (`E071`).

### Sintassi illustrata {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// generico con contenuto consapevole della linearità
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> è automaticamente Linear per contagio.
```

## Un primo esempio — file impossibili da lasciare aperti {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f è stato spostato in questa chiamata; è consumato.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Usandolo:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // prestito, non consuma
    close(f);                    // consuma esattamente qui
    // close(f); // ERRORE: f è già stato consumato
}
```

Se dimentichi `close(f)`, `f` viene semplicemente *scartato* — cosa che `affine` consente. Se vuoi rendere la chiusura **obbligatoria**, dichiaralo lineare:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // ERRORE a fine ambito: f è un valore lineare e non è stato consumato
}
```

Lo stesso programma ora rifiuta di compilare finché non chiami `close(f)` su ogni percorso del flusso di controllo.

## Spostamento, prestito, consumo {#moving-borrowing-consuming}

Su qualsiasi valore esistono tre operazioni; la linearità cambia quali sono ammesse.

| Operazione | Copy | Affine | Linear |
|---|---|---|---|
| Copia implicita `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Spostamento `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Scarto (fine ambito, nessun consumatore) | ✓ | ✓ | ✗ |
| Prestito `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Pattern match senza binding | ✓ | ✓ | ✗ |

Il prestito è **sempre** consentito indipendentemente dalla linearità. Un riferimento non consuma mai il suo obiettivo:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` riceve un riferimento condiviso; il chiamante possiede ancora la connessione lineare dopo il ritorno della chiamata.

## Consumo tramite pattern matching {#consuming-by-pattern-matching}

Destrutturare un record lineare lo consuma e restituisce i campi singolarmente, ciascuno con il proprio kind di risorsa:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o viene consumato; slot è Linear
    slot.take().unwrap()         // slot viene consumato qui
}
```

Per un tipo *variante* lineare, ogni ramo del match deve consumare il payload:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // consuma sock
    Live(conn)      => conn.shutdown(),  // consuma conn
    Closed          => {},                // nulla da consumare
}
```

Il compilatore verifica che **ogni** ramo renda conto del payload. Proseguire senza consumare il payload è un errore di tipo (lineare) o un avviso (affine + `@must_use`).

## Divisione di un valore lineare {#splitting-a-linear-value}

A volte un valore lineare deve diventare due valori distinti, ad esempio la divisione di una connessione full-duplex in un lettore e uno scrittore:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Entrambe le metà restituite ereditano la linearità, quindi il chiamante deve comunque consumarle entrambe.

Destrutturare una tupla affine o lineare posseduta con nome (`let (key, value) = entry;`, inclusi pattern parziali come `let (key, _) = entry;` e alias di tipo trasparenti) trasferisce direttamente la proprietà di ciascun componente legato senza clonazione e ritira i componenti saltati all'uscita dall'ambito sia su Livello 0 sia su Livello 1 AOT. Spostare un componente affine o lineare fuori da un prestito dereferenziato o tramite uno spostamento di campo non autorizzato rimane rifiutato.

## Prestito di un valore lineare {#borrowing-a-linear-value}

La linearità **non** compromette i riferimenti. Un `&T` o `&mut T` verso un `T` lineare resta un prestito liberamente copiabile per tutta la sua durata:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db è ancora vivo e lineare; deve essere consumato sotto
    db.close();
}
```

Regola pratica: **la linearità governa la proprietà, i riferimenti governano il tempo di vita.** Si compongono in modo ortogonale, e CBGR (il sistema di riferimenti generazionali basati su capability) rende sicuro il lato del tempo di vita senza GC.

## Frecce di funzione lineari {#linear-function-arrows}

Verum usa la linearità a livello di tipo, non a livello di freccia. Ma esiste un caso in cui una freccia conta: i **consumatori di ordine superiore**. Una closure che consuma un argomento lineare non può a sua volta essere duplicata, altrimenti il suo unico argomento verrebbe consumato due volte. Il compilatore lo inferisce automaticamente:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// La closure passata viene trattata come linear-capturing se sposta
// un valore lineare nel proprio ambiente.
```

Raramente devi pensarci esplicitamente; le regole di cattura delle closure fanno sì che emerga automaticamente il kind giusto.

## Linearità e async {#linearity-and-async}

Una `async fn` che riceve un parametro lineare lo consuma una sola volta al
momento della chiamata. Avviare un task che cattura dati lineari produce un
handle di task che non può essere atteso con await né duplicato più di una
volta:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // ERRORE: task cattura dati lineari ed è già stato atteso con await
}
```

Un task o un `Future<T>` che cattura dati lineari eredita la linearità e deve
essere consumato una sola volta.

## Pattern: API lineari canoniche {#patterns-canonical-linear-apis}

### Typestate tramite parametri self lineari {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Ogni transizione **consuma** il vecchio stato e **produce** il nuovo. Il compilatore dimostra che non puoi mai inviare su una connessione chiusa o chiuderla due volte.

### Builder con completezza a tempo di compilazione {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` è chiamabile solo dopo `.host(..)` e `.auth(..)`. I builder intermedi sono lineari, quindi non puoi scartarli a metà percorso.

### Canali one-shot {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // consuma Sender, non può inviare due volte
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Token di capability {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n consumato; impossibile da riutilizzare
    ...
}
```

Il riutilizzo del nonce — il classico errore critico crittografico — diventa un *errore di tipo*. Nessun controllo a runtime, nessuna disciplina di code review.

## Interazione con altre funzionalità {#interaction-with-other-features}

### Con i tipi di raffinamento {#with-refinement-types}

Linearità e raffinamenti sono ortogonali. Puoi avere un tipo lineare raffinato:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Il raffinamento è verificato tramite SMT; la linearità è verificata dal tracciatore di risorse. Nessuno dei due sussume l'altro.

### Con il sistema di contesti {#with-context-system}

Un valore lineare che attraversa un confine di contesto resta lineare:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx consumato da action, oppure action restituisce errore
}
```

### Con CBGR (riferimenti a tre livelli) {#with-cbgr-three-tier-references}

I riferimenti non consumano, indipendentemente dal livello:

| Riferimento | Interazione con `T` lineare |
|---|---|
| `&T` | Prende in prestito un `T` lineare senza consumarlo. Tempo di vita gestito da CBGR. |
| `&mut T` | Prende in prestito in modo esclusivo; il chiamante riacquista la proprietà al termine del prestito. |
| `&checked T` | Stessa semantica; prova di tempo di vita a tempo di compilazione. |
| `&unsafe T` | Il chiamante deve documentare manualmente perché il prestito non viola la linearità. |

### Con i copattern {#with-copatterns}

Uno stream `cofix` può produrre valori lineari se il consumatore lo guida in modo lineare. È così che i generatori `async` preservano la semantica one-shot.

## Errori comuni {#common-pitfalls}

### "Non posso usare `match` perché ogni ramo sposta il valore" {#i-can-t-use-match-because-every-arm-moves-the-value}

È proprio questo il punto. Se ogni ramo sposta fuori il valore lineare, il compilatore è soddisfatto. Se qualche ramo non consuma, ottieni un errore — ed è un bug reale: un leak di risorse su quel percorso.

### "Devo condividere un valore lineare tra task" {#i-need-to-share-a-linear-value-between-tasks}

Non puoi — violerebbe il consumo singolo. Avvolgilo in `Shared<Cell<T>>` o passalo attraverso un canale al task consumatore. "Proprietà condivisa" e "linearità" sono contraddittorie; i valori lineari appartengono a esattamente un consumatore.

### "Voglio `linear`, ma il mio campo è `Int`, che è `Copy`" {#i-want-linear-but-my-field-is-int-which-is-copy}

La linearità si propaga **verso l'alto**, non **verso il basso**. Un record lineare può contenere campi `Copy`; leggere quei campi tramite pattern match consuma il record e rilascia le primitive. Le primitive sono poi liberamente utilizzabili.

### "In Rust `Drop` esegue i distruttori automaticamente, perché Verum è diverso?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Il qualificatore `linear` di Verum vieta specificamente questa comodità perché **gli scarti silenziosi nascondono bug**. Se vuoi la pulizia automatica all'uscita dall'ambito, usa `affine` insieme a un attributo `@must_use` — il compilatore ti avviserà ma non ti bloccherà.

### "Ho dimenticato di consumare in un ramo di un `if`" {#i-forgot-to-consume-in-one-branch-of-an-if}

Il checker delle risorse richiede che un valore lineare venga consumato lungo **ogni** percorso raggiungibile del flusso di controllo. Se un ramo consuma `tx` (ad esempio, `tx.commit()`) e un altro prosegue senza consumarlo, il compilatore rifiuta la funzione. Consuma `tx` in ogni ramo (`tx.commit()` o `tx.rollback()`), oppure sposta la chiamata che consuma dopo l'espressione `if`.

## Linearità e generici {#linearity-and-generics}

Un generico su `T: Any` è consentito indipendentemente dal kind di risorsa di `T`, ma il compilatore propaga i vincoli di kind:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Se chiamata con `T` lineare, l'argomento `v` deve confluire in esattamente un uso — in questo caso, dentro `Some(v)`, che è un unico uso. Il codice generico non se ne preoccupa; l'istanziazione sì.

Per richiedere esplicitamente un kind, usa un **vincolo di linearità**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// chiamabile solo quando T è Copy o Affine, mai Linear
```

Una funzione che necessita della duplicazione implicita di un parametro sconosciuto può richiedere `T: Copy`. Il chiamante deve fornire la dichiarazione corrispondente.

Le interfacce di dichiarazione compilate conservano i tipi di parametri e risultati sorgente separatamente dalle convenzioni di chiamata cancellate. I risultati dei costruttori e i vincoli chiamabili possono quindi fornire testimoni generici di proprietà dopo serializzazione, linking e specializzazione. Un'evidenza di dichiarazione mancante resta sconosciuta; un tipo di ritorno cancellato o un suggerimento di tipo testuale non può autorizzare il trasferimento di proprietà. Questa conservazione dei metadati non stabilisce una pulizia generica completa né una copertura dei distruttori nativi.

## Linearità e protocolli {#linearity-and-protocols}

I metodi di un protocollo possono ricevere `self`, `&self` o `&mut self`. Su un tipo lineare, `fn(self)` **consuma** il ricevitore:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // consuma
    fn size(&self) -> Int { fs_size(self.fd) } // prende in prestito
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

I protocolli che vogliono essere implementabili da tipi lineari devono dichiarare attentamente il ricevitore — altrimenti gli implementatori non possono fornire il metodo.

## Stato di implementazione {#implementation-status}

| Funzionalità | Stato | Note |
|---|---|---|
| `type_def` `linear` / `affine` | **Stabile** | dichiarato a livello di tipo |
| Tracciamento del kind di risorsa | **Stabile** | tre kind: Copy / Affine / Linear |
| Regola di contagio (kind guidato dai campi) | **Stabile** | un record eredita il kind del campo più restrittivo |
| Consumo singolo su `self` lineare | **Stabile** | applicato nell'inferenza |
| Drop-check attraverso i rami `if`/`match` | **In maturazione** | ogni ramo deve consumare / spostare in modo equivalente |
| Drop-check attraverso i cicli | **Sperimentale** | coperto dalla suite di test sulla linearità |
| Vincoli di kind `Linear` / `Affine` nei generici | **Sperimentale** | il parser li riconosce, inferenza parziale |
| Destrutturazione di tuple affini e lineari | **Supportato** | variabili locali possedute con nome, parametri, `(k, _)` parziali e alias trasparenti su Livello 0 e Livello 1 AOT |
| Trasferimento affine in record e varianti | Parziale | dichiarazioni locali risolte nell'interprete; la proprietà generica resta incompleta |
| Distruzione automatica nativa | Incompleta | un modificatore di risorsa non è garanzia di esecuzione del distruttore nativo |
| Frecce polimorfiche rispetto alla linearità | Non supportato | — |

Le fixture di conformità si trovano sotto `vcs/specs/L0-critical/memory-safety/`
(incluse `cbgr-analysis/linear_types.vr` e
`linear_unconsumed_on_one_branch.vr`). I controlli d'uso a tempo di compilazione
e la pulizia a runtime sono requisiti separati; superare l'uno non dimostra l'altro.

## FAQ {#faq}

**La linearità è ereditata da `&T`?** No. I riferimenti sono sempre privi di restrizioni; viene tracciato solo il proprietario sottostante.

**Posso implementare `Clone` per un tipo lineare?** Sì. Un `clone` esplicito può costruire una risorsa fresca che porta con sé il proprio obbligo di consumo. Dichiarare il marcatore canonico `Copy` sullo stesso spazio lineare produce E405.

**La linearità influisce sulle prestazioni a runtime?** No. È una disciplina a tempo di compilazione. Il codice generato è identico a quello che un programmatore Rust scriverebbe a mano.

**Che dire di `Shared<T>` e `Heap<T>`?** `Shared<T>` è basato su conteggio dei riferimenti ed è quindi duplicabile, perciò non può avvolgere direttamente un payload lineare. `Heap<T>` è un box a proprietà unica e trasporta liberamente payload lineari.

**Qual è la differenza rispetto all'ownership di Rust?** I tipi non-`Copy` di Rust sono già affini — solo spostamento, scartabili. Verum aggiunge il livello **lineare** per i tipi che devono essere consumati, e rende entrambi i livelli dichiarazioni di prima classe sul tipo.

**Posso mescolare campi lineari e non lineari?** Sì. Il kind del record è il più restrittivo tra i suoi campi. Leggere un campo non lineare tramite pattern match consuma il record.

## Vedi anche {#see-also}

- [Riferimenti e CBGR](./references.md) — come i prestiti interagiscono con la linearità.
- [Modello di memoria](./memory-model.md) — semantica move/copy/drop in Verum.
- [Ricetta cookbook per typestate](../cookbook/shape-safe.md) — un esempio completo di typestate.
- [Sistema di contesti](./context-system.md) — dependency injection compatibile con la linearità.

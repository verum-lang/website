---
sidebar_position: 15
title: Async e concorrenza
description: "Documentazione di Verum: Async e concorrenza."
locale: "it"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/it/docs/language/async-concurrency"
---

# Async e concorrenza {#async-and-concurrency}

Verum fornisce la sintassi `async` / `.await`, future espliciti, task
avviati con `spawn` e concorrenza strutturata. Per comporre correttamente
questi costrutti, occorre distinguere un'operazione già eseguita da un
valore che necessita ancora di polling.

## Funzioni `async` {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

La chiamata a una `async fn` esegue il suo corpo in modo eager e ne
restituisce il risultato dichiarato. Questo è il modello di chiamata del
linguaggio nell'interprete e nel lowering nativo. Il marcatore `async` non
racchiude tale risultato in un future e l'aggiunta di `.await` a una
chiamata diretta non rinvia il lavoro già eseguito.

Un blocco `async { … }` segue la stessa regola eager: viene eseguito
immediatamente e ha il tipo del risultato del suo corpo. Consente `.await`
all'interno del blocco senza rendere la funzione contenitore un contesto
async. I riferimenti restituiti dal blocco mantengono le normali
restrizioni di borrow e lifetime; `async` non estende il lifetime di un
valore locale. Usa `spawn { … }` quando il lavoro deve appartenere a un
task separato.

I future espliciti e i task avviati con `spawn` hanno meccanismi di
completamento separati. La loro pianificazione, cancellazione e i limiti
tra i diversi livelli sono descritti di seguito; la regola di chiamata
eager non stabilisce che tali meccanismi siano completi.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // La chiamata eager fornisce direttamente Int.
    print(takes_int(answer()));
}
```

Questo aspetto è importante quando si passa del lavoro a un timeout, a un
confine di cancellazione o a un gestore di panic: gli argomenti vengono
valutati prima che la funzione ricevente venga eseguita. Un wrapper che
riceve un `Result` già calcolato non può interrompere o intercettare il
lavoro che lo ha prodotto. Usa la forma di operazione differita dell'API
(una closure o un future esplicito) quando il confine deve circondare
l'operazione stessa. Differire la chiamata è solo il primo requisito per
un timeout: una closure bloccante può comunque occupare il proprio thread
fino al ritorno. L'API dell'operazione e del timeout deve supportare il
polling cooperativo o un altro meccanismo di interruzione esplicito.

## `.await` {#await}

Esistono tre casi distinti:

| Espressione attesa | Che cosa guida il completamento |
|---|---|
| Un valore esplicito che implementa `Future` | Il suo metodo `poll` restituisce `Poll.Pending` o `Poll.Ready(value)`; `.await` produce l'`Output` dichiarato. |
| Un handle inferito dalla parola chiave `spawn` | Il completamento del task avviato, producendo il risultato del suo corpo. |
| Una chiamata diretta a `async fn` | Il risultato calcolato in modo eager; la chiamata in sé non crea un future. |

Il protocollo esplicito è dichiarato in `core.async.future`. Il suo
`Output` è un tipo associato, quindi un future può produrre uno scalare,
un record o un `Result<T, E>`. `Poll.Ready(Result.Err(error))` indica che
il future è stato completato con un errore; è distinto da `Poll.Pending`.

I future archiviati posseduti il cui `Output` si espande attraverso alias
di tipo generici o rinominati — come `WriteFuture<TcpStream>` che produce
`IoResult<Int>` — risolvono il proprio layout di output posseduto
direttamente a `.await`, mentre i future che trasportano riferimenti in
prestito attraverso i confini di sospensione o ritorno vengono rifiutati
dal controllo dei prestiti (`E312`).

**Limitazione nota:** output generici arbitrariamente annidati di future e
combinazioni personalizzate di tipi associati al di fuori di wrapper
posseduti verificati richiedono la verifica nella modalità di esecuzione
utilizzata dall'applicazione.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn` produce un handle di task. Usa un blocco quando l'operazione
stessa deve essere eseguita all'interno del task figlio:

```verum
let handle = spawn { fetch(url).await };
```

Il completamento dell'handle e `Future.poll` esplicito sono meccanismi
separati dal lowering eager di una chiamata diretta a `async fn`.

La libreria `core.async.task.JoinHandle<T>` dichiara un `Future.Output` di
`Result<T, JoinError>`. La rappresentazione del task della parola chiave e
questo record di libreria non condividono un unico percorso di completamento
verificato: un handle inferito dalla parola chiave può produrre `T`
direttamente. Un'annotazione di tipo di libreria non stabilisce il
supporto alla cancellazione né inserisce un livello di join-error. Vedi
[confini dei risultati dei task](/it/docs/cookbook/async-basics#task-results-and-join-errors)
per la distinzione, soprattutto quando `T` è a sua volta un `Result`.

**Limitazione nota:** l'attesa dello stesso handle due volte è attualmente
accettata. Non fare affidamento sul verificatore per imporre una disciplina
di handle a singolo consumatore. Consuma gli handle per valore quando
raccogli i risultati dei task.

### Inoltro dei contesti {#context-forwarding}

Per impostazione predefinita, un task avviato con `spawn` **eredita lo
stack di contesti del genitore** — il task vede gli stessi contesti
`Database`, `Logger`, `Http` e gli altri che il genitore aveva al momento
della chiamata a `spawn`.

L'inoltro esplicito indica quali contesti passano al figlio; gli altri
vengono scartati:

```verum
spawn using [Database, Logger] async { ... }
// ─ il task figlio vede solo Database e Logger, niente Http / niente Clock / ...
```

Questa è sia una funzionalità di sicurezza (impedisce fughe di capability
oltre i confini dei task) sia uno strumento di audit (ogni `spawn` elenca
esattamente ciò che il figlio può usare).

## `select` {#select}

`select` esegue il polling di valori `Future` espliciti o di handle
prodotti dalla parola chiave `spawn`. Un ramo pronto fornisce il proprio
risultato al corpo del ramo. Un ramo in sospeso non impedisce agli altri
rami di ricevere il polling.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

Questo esempio stampa `7`: il primo ramo è in sospeso quando il secondo
diventa pronto. Ogni operando deve usare `.await`. Un risultato eager
diretto di `async fn` non può partecipare a meno che il valore restituito
non implementi a sua volta `Future`.

Le guardie vengono eseguite una sola volta, in ordine sorgente,
all'ingresso della selezione. Una guardia falsa impedisce la costruzione
del future di quel ramo. Un risultato completato che non corrisponde al
suo pattern disabilita il ramo in modo permanente per questa selezione; non
riceverà più polling. Un ramo `else` viene eseguito dopo una scansione se
nessun ramo abilitato produce un risultato pronto corrispondente. Senza
`else`, l'esaurimento di tutti i rami idonei genera un errore.

Con `biased`, ogni scansione parte dal primo ramo. Altrimenti, la
selezione sceglie un ramo iniziale casuale e visita i rami ciclicamente.
L'ordine casuale non fornisce una garanzia deterministica di equità o un
limite di latenza.

I future con nome e i future raggiunti tramite campi o riferimenti vengono
presi in prestito: le mutazioni effettuate da `poll`, inclusa la
sostituzione del ricevitore, restano visibili al loro proprietario. I
future temporanei appartengono alla selezione. La loro pulizia viene
eseguita prima del corpo selezionato e un risultato pronto scartato viene
ripulito usando il suo tipo di output dichiarato. Metadati di proprietà non
supportati vengono rifiutati; i grafi di dichiarazioni possedute ricorsive
non sono supportati da questo percorso di pulizia.

**Limite di esecuzione:** il driver cede cooperativamente tra le scansioni
in sospeso. Non si sospende in attesa di notifiche di prontezza. Un
metodo `poll` bloccante blocca il driver e una selezione permanentemente in
sospeso continua a eseguire polling. Il lowering completo a macchina a
stati async e l'integrazione con il reattore sono necessari per
un'esecuzione asincrona scalabile generale.

## `nursery` — concorrenza strutturata {#nursery-structured-concurrency}

Una nursery delimita l'ambito dei task avviati al suo interno.
Nell'interprete, ogni uscita attende i figli prima di rilasciare i valori
locali del corpo. Ciò include un `return` anticipato, un'uscita dal ciclo
e un'eccezione. Anche un normale `spawn` all'interno di un figlio
appartiene all'ambito. Una nursery annidata traccia i propri figli ed
eredita la scadenza anteriore.

Il parametro di `recover` ha tipo `core.async.nursery.NurseryError`.
Questo esempio restituisce `37`. Il figlio fornisce il messaggio
ispezionato dal genitore.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### Opzioni {#options}

| Opzione | Tipo sorgente o valori accettati | Comportamento nell'interprete |
|---|---|---|
| `timeout` | `Duration` o millisecondi interi | Un intero imposta una scadenza monotonica in millisecondi. La scadenza interrompe i figli in sospeso nei punti di sospensione cooperativa e segnala `NurseryError.Timeout` dopo la loro terminazione. |
| `max_tasks` | `Int` | Registra il limite configurato. Lo scheduler dell'interprete può avviare più task. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | Registra la politica. Al termine del corpo l'interprete attende i figli, inclusi i fratelli rimanenti dopo un fallimento. Il valore predefinito è `cancel_all`. |

### Completamento e ripristino {#completion-and-recovery}

Una nursery completata con successo restituisce il valore del proprio
corpo. In caso di fallimento di un figlio, il genitore riceve un
`NurseryError`. Un blocco `recover` può restituire un valore sostitutivo
dello stesso tipo del corpo. Una nursery senza blocco `recover` propaga
il fallimento. Un `throw 37` nel sorgente che sfugge da un figlio appare
come `NurseryError.Panic` con il messaggio `unhandled exception: 37`.

Il timeout registra quanti figli diretti erano in sospeso e quanti avevano
terminato con successo quando lo scheduler ha osservato la scadenza. Un
task che blocca il proprio thread, o cattura l'interruzione, può
prolungare l'attesa. L'eccezione originale del corpo sopravvive alla
pulizia. La sintassi `on_cancel` richiede un supporto esterno di
cancellazione dello scheduler non disponibile nell'interprete.

## Generatori: `fn*` e `async fn*` {#generators-fn-and-async-fn}

Verum dispone dei generatori come funzionalità di primo livello del
linguaggio, ortogonali ad async. Un **generatore sincrono** `fn*` produce
un iteratore; un **generatore asincrono** `async fn*` produce un
iteratore asincrono.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### Consumo {#consumption}

```verum
// Generatore sincrono → normale ciclo for:
for i in range(10) { print(i); }

// Generatore asincrono → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### Grammatica {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield` è valido solo all'interno del corpo di `fn*` o `async fn*`.
- I generatori non possono usare `return expr` (solo `return` nudo per fermarsi).
- Tutte le espressioni `yield` devono produrre tipi compatibili.

### Generatori vs. `cofix` {#generators-vs-cofix}

I generatori sono la forma produttiva *imperativa*; `cofix` è la forma
produttiva *osservazionale*. Vedi
[copattern](/it/docs/language/copatterns) per sapere quando ciascuna è la
scelta migliore.

## Cancellazione {#cancellation}

La cancellazione è cooperativa. Un task viene marcato come cancellato; il
successivo `.await` (o checkpoint di cancellazione) osserva il flag e lo
propaga. Il contratto della concorrenza strutturata include la pulizia e
i gestori `on_cancel`. La pulizia nativa delle risorse presenta la
limitazione descritta in [Mutex / RwLock](#mutex-rwlock); la sola sintassi
di cancellazione non garantisce che una guardia sia stata rilasciata.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5` e `join_all` attendono tutti i future;
`try_join`, `try_join3` e `try_join_all` falliscono rapidamente al primo
`Err`.

## Canali {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

Tipi di canale, in base al costruttore che li crea:
- `bounded<T>(n)` / `channel<T>()` — MPSC: molti produttori, UN consumatore.
  La coppia è `(Sender<T>, Receiver<T>)`; `Sender` è clonabile,
  `Receiver` deliberatamente non lo è.
- `broadcast_channel<T>(n)` — molti produttori, molti consumatori (ogni
  ricevitore vede ogni messaggio). La coppia è
  `(BroadcastSender<T>, BroadcastReceiver<T>)` e `tx.subscribe()`
  distribuisce ulteriori ricevitori.
- `oneshot<T>()` — singolo invio, singola ricezione:
  `(OneshotSender<T>, OneshotReceiver<T>)`. Pubblicazione, drop del
  mittente, poll del ricevitore e drop del ricevitore si sincronizzano
  sotto un unico lock di stato in modo che un valore inviato venga
  consumato al massimo una volta senza `RecvError` spuri, il drop di
  entrambi gli estremi ripulisca tempestivamente i waker in sospeso e i
  valori non consumati, e tutte le callback dei waker e i drop vengano
  eseguiti al di fuori della guardia del mutex.

`Channel<T>` stesso è il semplice anello limitato sottostante —
costruiscilo con `Channel.new(capacity)` quando desideri un unico oggetto
anziché una coppia mittente/ricevitore.

I canali sono `Send`-safe quando `T: Send`.

## Send / Sync {#send-sync}

- `Send` — i valori di questo tipo possono essere spostati tra thread.
- `Sync` — `&T` può essere condiviso tra thread (equivalente a `&T: Send`).

Entrambi sono derivati automaticamente. Usa `!Send` / `!Sync` per
escluderli esplicitamente.

## Operazioni atomiche {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic` espone i tipi atomici standard con ordinamento di
memoria esplicito (`Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`).

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()` è un'operazione **sincrona e bloccante**.
Restituisce `Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`; non
diventa asincrona scrivendo `.await` dopo la chiamata. Evita di bloccare un
thread di un esecutore cooperativo mentre attendi un lock conteso.

Una guardia fornisce accesso al valore protetto tramite `Deref`. Accesso e
lifetime della risorsa sono contratti separati: una lettura riuscita
attraverso una guardia non dimostra che il suo drop sblocchi il mutex.

**Limitazione nota:** il lifetime della guardia è incompleto in entrambi i
backend. L'interprete può segnalare un mutex sbloccato mentre la sua
guardia rimane nello scope. La pulizia nativa può lasciare un lock
acquisito dopo l'uscita dallo scope. Verifica la proprietà durante l'uso
della guardia così come al rilascio; la RAII nativa generale e la pulizia
alla cancellazione non sono garantite. Vedi
[riferimenti e lifetime delle risorse](/it/docs/language/references#resource-lifetime).

## Esecutore work-stealing {#work-stealing-executor}

Il runtime contiene uno scheduler work-stealing e driver I/O di
piattaforma. Questi componenti non rendono sospendibile il corpo di una
funzione eager. Affinché un'operazione partecipi al polling cooperativo,
la sua API deve effettivamente restituire un future e segnalare la
prontezza tramite quel future.

L'interprete e il backend nativo richiedono una convalida separata per
l'API scelta. Vedi
[modalità di esecuzione](/it/docs/architecture/runtime-tiers#axis-1-execution-mode).

## Configurazioni del runtime {#runtime-configurations}

La configurazione dello scheduler utilizza la sezione `[runtime]`:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # conteggio automatico dei worker
```

La modalità di esecuzione viene selezionata separatamente tramite
`[codegen].tier` o i flag della CLI. I profili di runtime proposti sono
descritti in
[profili di runtime](/it/docs/architecture/runtime-tiers#axis-3-runtime-profiles);
`[runtime] kind = "full"` non è un selettore di profilo supportato.

## Pattern applicativi {#worked-patterns}

### Fan-out / fan-in con concorrenza limitata {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

Vedi **[Cookbook → nursery](/it/docs/cookbook/nursery)** per saperne di più.

### Produttore / consumatore con backpressure {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // si sospende se pieno
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

La pipeline completa si trova nel **[tutorial sulla pipeline asincrona](/it/docs/tutorials/async-pipeline)**.

### Corsa con timeout {#racing-with-timeout}

Avvia il timeout attorno a un'operazione differita. Se `fetch(url)` è una
`async fn` eager, passare `fetch(url)` in un helper di timeout valuta il
fetch prima che tale helper inizi. Passare una closure o un future
esplicito è utile solo quando l'API di quell'helper lo accetta e lo guida.
Una closure che si blocca senza cedere il controllo non diventa
interrompibile semplicemente essendo passata come callback.

Per un'operazione in più fasi, decidi se la scadenza copre l'intera
operazione o ogni singolo tentativo. Reimpostare un timeout dopo ogni
byte ricevuto, ad esempio, consente a un peer lento di estendere
indefinitamente il tempo totale della richiesta.

Vedi [Cookbook → resilienza](/it/docs/cookbook/resilience) per il
vocabolario di composizione e verifica il contratto di valutazione di
ciascuna API.

## Vedi anche {#see-also}

- **[Stdlib → async](/it/docs/stdlib/async)** — future, esecutori, timer.
- **[Stdlib → sync](/it/docs/stdlib/sync)** — atomici, lock, barriere.
- **[Sistema di contesti](/it/docs/language/context-system)** — propagazione.
- **[Livelli di runtime](/it/docs/architecture/runtime-tiers)** — come funziona.
- **[Architettura → ambiente di esecuzione (θ+)](/it/docs/architecture/execution-environment)**
  — struttura del contesto per singolo task.
- **[Cookbook → basi di async](/it/docs/cookbook/async-basics)**
- **[Cookbook → canali](/it/docs/cookbook/channels)**
- **[Cookbook → generatori](/it/docs/cookbook/generators)**
- **[Cookbook → nursery](/it/docs/cookbook/nursery)**
- **[Cookbook → scheduler](/it/docs/cookbook/scheduler)**
- **[Tutorial sulla pipeline asincrona](/it/docs/tutorials/async-pipeline)**

---
sidebar_position: 1
title: async
description: "Future, task, canali, stream, timer, nursery, select, parallel."
status: partial
status_detail: "La copertura di conformità varia in base all'API e al backend. Alcuni programmi asincroni vengono compilati ed eseguiti nativamente, ma ciò non stabilisce la parità per ogni executor, scadenza, cancellazione o percorso di pulizia. La sequenza LocalExecutor prescritta da questa pagina va in panic non appena ha un task da eseguire, e anche block_on fallisce; spawn seguito dall'await dell'handle funziona — vedere la sezione LocalExecutor."
locale: "it"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/it/docs/stdlib/async"
---

# `core.async` — Esecuzione asincrona {#core-async-asynchronous-execution}

**Verifiche sui backend:** le verifiche HTTP nell'interprete coprono
le risposte binarie, le scadenze sugli header, la cancellazione prima della lettura e una
scadenza complessiva su header che arrivano lentamente. Lo stesso percorso HTTP
completo non dispone di validazione AOT nativa. Le verifiche native coprono il successo di handler
eager, gli errori tipizzati e i panic catturati; non stabiliscono la correttezza
generale della cancellazione o della pulizia delle risorse. Vedere
[valutazione asincrona eager](/it/docs/language/async-concurrency#async-functions)
e [durata di vita dei guard](/it/docs/language/async-concurrency#mutex-rwlock).

Toolkit asincrono completo nel **Ring 3 (`runtime`)**: protocollo `Future`,
executor, canali, stream asincroni, timer e intervalli, concorrenza strutturata
(`nursery`), racing (`select`), protocolli di I/O asincrono, barriere contro il panic,
diagnostica, circuit breaker, politiche di retry e helper paralleli.

## Scegliere una primitiva asincrona {#choosing-an-async-primitive}

Inizia dalla primitiva di alto livello che corrisponde al tuo schema di coordinamento; scendi a `Poll<T>` e `Waker` sotto solo quando implementi future o stream personalizzati.

| Esigenza | Usa | Modulo |
|---|---|---|
| Singola operazione asincrona | `async fn` + `.await` | Costrutto nativo del linguaggio + `core.async.future` |
| Task figli concorrenti confinati in uno scope | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Task in background staccato | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Scambio di messaggi punto-punto (MPSC / limitato) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Eventi fan-out uno-a-molti | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Competizione tra più rami asincroni | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Sequenza asincrona di valori | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Limitare le operazioni concorrenti | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Attesa, timeout o tick periodico | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Isolare i panic all'interno di un future esplicito | `panic_safe(future)` | `core.async.panic_fence` |

## Avvio rapido {#quick-start}

Scrivi `async fn` e `.await` direttamente, oppure componi macchine a stati tipizzate `Poll<T>` quando implementi future personalizzati:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Stato dei moduli {#module-status}

Ogni modulo `core.async.*` riporta uno stato di conformità esplicito
che descrive la copertura misurata e l'ambito del backend di ciascuna superficie API.
Lo stato rappresenta la tavola di verità sulla superficie API del modulo come
esercitata da `core-tests/async/<module>/` sia con `verum test
--interp` (interprete VBC di Livello 0) sia con `verum test --aot` (LLVM
AOT di Livello 1, `--test-threads 1`).

| Stato | Significato |
|---|---|
| **complete** | Tutto ciò che **stable** richiede, più la soglia di copertura fissata dall'inventario di conformità per la valutazione massima: leggi algebriche fissate da test di proprietà, integrazione cross-stdlib verificata e risultati dell'audit del modulo integrati o instradati. Il completamento richiede inoltre verifiche end-to-end sia nell'interprete sia nel backend AOT nativo; **stable** da solo non implica questo. |
| **stable** | La suite coperta supera i test nell'interprete. La copertura nativa deve essere indicata separatamente; questo stato non stabilisce la parità tra backend. Vedere la [convenzione condivisa sullo stato](./status-convention.md#status-keywords). |
| **partial** | Solo un sottoinsieme dell'API ha una copertura misurata. Consultare le limitazioni specifiche del backend prima dell'uso; un test superato o non ignorato da solo non costituisce una garanzia di sicurezza in produzione. |
| **regression-only** | Il modulo è bloccato da difetti a monte nella stdlib o a livello di linguaggio. I test sulle API pubbliche non passano; solo le regressioni marcate `@ignore` fissano le forme di errore note. Evitare in produzione. |
| **undocumented** | La documentazione in questo riferimento è autorevole, ma il modulo non è instradato attraverso la suite di conformità `core-tests/`; consultare le dichiarazioni sorgente per i dettagli di runtime. |
| **unverified** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla in questa riga costituisce una misurazione. Distinto da **undocumented**: il modulo È instradato in `core-tests/`, ma nell'inventario di conformità non è registrato alcun risultato. |

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — suite unit, di proprietà, di integrazione e di regressione come guardrail coprono l'algebra a due stati. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` confronta l'indirizzo dei dati e le due callback di wake. Un clone risulta uguale alla propria sorgente. Due valori `noop_waker()` costruiti indipendentemente possono risultare diversi nell'interprete. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — costruzione, varianti `SelectResult` e interoperabilità con `Maybe`. I future auto-guidati possono restituire un valore posseduto o un riferimento mantenuto per il chiamante. `join` e `select` generici hanno ulteriori restrizioni di ownership. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — le varianti di `BackoffStrategy`, la copertura dei `match` e i generatori di ritardo con jitter di `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) supportati da `random_u64` passano sotto `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — le identità dei task e l'algebra degli errori di join hanno una copertura mirata; l'esecuzione completa dello scheduler rimane limitata dall'integrazione con il runtime. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — varianti del ciclo di vita `TaskLifecycleState`, partizione, classificazione dello stato terminale e istogrammi `List`. Modulo di soli tipi di dati puri — nessuna dipendenza dal runtime. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — un osservatore in attesa può sostituire il proprio waker o deregistrarsi quando viene distrutto. La cancellazione risveglia gli osservatori registrati e pubblica il motivo prima di invocare le callback. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — algebra delle varianti `TrySendError` e `TryRecvError`, recupero del payload e classificazione del segnale di retry. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` e interoperabilità con `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` e contabilità degli esiti della race. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — politiche `NurseryErrorBehavior` e ordinamento di priorità/gravità. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, ordinamento `Priority` e classificazione dei riavvii. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — ciclo di vita del circuit breaker `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) e classificazione dei tentativi. |
| `executor.vr`      | **partial** (superficie di configurazione) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — la superficie di configurazione supera i test sotto `--interp`: costruzione di `RuntimeBuilder`, i relativi setter e catene complete di builder, i preset di `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) e la superficie dei setter, contenitori massivi di builder e le leggi algebriche a cui i preset obbediscono. I round-trip live di `block_on(future)` non dispongono di parità nel runtime nativo. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — suite unit, di proprietà, di integrazione e di regressione passano sotto `--interp`, coprendo le leggi di `size_hint` ai confini empty / once / repeat, la persistenza dell'esaurimento nel ciclo di poll, la terminazione guidata dal generatore tramite `stream_from_fn`, lo svuotamento di una `List` tramite un driver di poll manuale e la clonazione di elementi generici. La copertura degli adattatori concatenati (`map` / `filter` / `take` uno sopra l'altro) resta parziale dietro il dispatch vincolato di `implement`. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — legato al runtime; richiede la copertura di un test-bed per executor |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — la superficie di costruzione per `Sleep`, `SleepUntil` e `Delay`, la partizione immediato-contro-primo-tick di `TimerInterval`, i round-trip della macchina a stati per debounce e throttle, il rifiuto di un istante non monotono, reset-poi-acquisizione su intervalli rappresentativi e l'uguaglianza di `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — compensazione della deriva per `Interval.tick()` bloccante, costruttori di `AsyncInterval`, `reset()` e clamping dei periodi negativi; il polling live sullo stream `AsyncInterval` richiede un executor attivo. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — `AsyncRead`, `AsyncWrite`, `AsyncBufRead` e polling di `WriteFuture<W>` posseduto attraverso stati pending, avanzamento parziale, `WriteZero` ed errori di I/O. |
| `parallel.vr` | **partial** (interprete) | Gli helper per collezioni elaborano gli elementi in ordine. L'interprete supporta catture possedute e rifiuta catture mutabili sullo stack all'interno di un visitor. [Test sulle collezioni](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interprete) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — avvolgere un future esplicito con `panic_safe(future)`. Un poll pendente può essere ritentato. Un poll pronto restituisce `Result.Ok(value)`, e un panic durante il poll interno restituisce `Result.Err(info)` con il suo messaggio e la posizione opzionale. Entrambi gli esiti completano la barriera. Eseguirne nuovamente il poll genera un panic. La barriera mantiene il proprio future interno finché la barriera non viene distrutta, così un valore pronto può prenderlo in prestito. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — acquisizione in coda, cancellazione, restituzione del permesso e chiusura. |
| `async_iterator.vr`| **complete** (superficie del protocollo) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — suite unit, di proprietà, di integrazione e di regressione passano sotto l'interprete. Copre l'implementazione di `AsyncIterator` e `IntoAsyncIterator`, i generici con vincoli di protocollo (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), la blanket impl di auto-conversione `IntoAsyncIterator`, la proiezione del tipo associato `B.IntoAsyncIter` ai confini delle funzioni e le firme round-trip `List<A: AsyncIterator>`. Non è fornita una blanket impl `Stream`→`AsyncIterator`; ogni tipo con forma `Stream` porta la propria implementazione diretta di `AsyncIterator` nel modulo proprietario. |
| `intrinsics.vr`    | **partial**  | [Test di polling](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) coprono payload pronti, un future pendente e la notifica di wake fornita dal chiamante. Le operazioni di spawn e sleep richiedono un executor configurato. |

### Copertura dei backend {#backend-coverage}

Un programma asincrono eager di base viene compilato in un eseguibile nativo:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` produce un binario nativo il cui output registrato è `async=42`.
Questo controllo stabilisce l'esecuzione asincrona eager di base, non la piena correttezza
dell'executor o della pulizia delle risorse.

Un permesso di semaforo acquisito consuma uno slot. Sia il rilascio esplicito sia l'uscita
dallo scope restituiscono quello slot una sola volta. I waiter acquisiscono in ordine di coda. Se un
waiter notificato viene distrutto prima di prendere il permesso, viene risvegliato il waiter attivo successivo.
La chiusura del semaforo risveglia gli acquisitori in attesa con `SemaphoreError.Closed`.

## `Poll<T>` — l'algebra a due stati {#poll-the-two-state-algebra}

> **Stato: partial.**
> Coperta da suite unit, di proprietà, di integrazione e di regressione come guardrail
> sotto l'interprete (`--interp`) e AOT (`--aot --test-threads 1`).
> Copre le leggi a forma di `Functor` (identità, composizione, `Pending` come
> elemento assorbente), il round-trip dell'isomorfismo con `Maybe` e i protocolli `Eq` /
> `Clone` / `Default` su un dominio rappresentativo con payload `Int`.
> Suite di conformità:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

L'algebra fondamentale dello stato di poll. Ogni superficie asincrona nella stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, verifiche di
cancellazione, …) restituisce `Poll<T>` come segnale di completamento sul percorso critico.

```verum
public type Poll<T> is
    | Ready(T)      // calcolo completato con valore
    | Pending;      // incompleto — il chiamante deve ripetere il poll
```

### Predicati {#predicates}

```verum
p.is_ready() -> Bool         // O(1), inlined
p.is_pending() -> Bool       // O(1), inlined; is_ready ⊕ is_pending = true ∀ p
```

### Mappa funtoriale {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` è l'elemento assorbente: `Pending.map(f) == Pending` per qualsiasi
`f`; la closure non viene mai invocata. `Ready(t).map(f)` materializza
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Estrazione {#extraction}

```verum
p.unwrap(self)            -> T                  // va in panic se Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` è il ponte canonico verso `Maybe<T>`: `Ready(t) ↔ Some(t)`
e `Pending ↔ None`. La direzione inversa è l'implementazione `From<Maybe<T>>`
sotto; le due insieme formano un isomorfismo strutturale tra
`Poll<T>` e `Maybe<T>` sulla superficie osservabile.

### Conversioni {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Costruzione di `Poll.Ready`.** Viene fornita solo `From<Maybe<T>> for Poll<T>`
> affinché la conversione da `Maybe<U>` non si sovrapponga mai a una blanket
> implementation generica `From<T>`. Scrivere direttamente `Poll.Ready(value)` per incapsulare un valore concreto;
> è esplicito, privo di ambiguità e viene abbassato direttamente al costruttore della variante.

### `Poll<Result<T, E>>` — composizione async-result {#poll-async-result-composition}

`map_ok` / `map_err` risiedono sulla forma `Poll<Result<T, E>>` affinché le
funzioni asincrone il cui `Output` è `Result<T, E>` si compongano senza
destrutturazioni intermedie.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // abbreviazione per Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // abbreviazione per Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` rimane l'elemento assorbente su entrambi i rami:
`Pending.map_ok(f) == Pending` e `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (nessun ri-incapsulamento); simmetrico
per `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implementazioni di protocollo {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // strutturale su Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Leggi algebriche {#algebraic-laws}

Tutte fissate da `core-tests/async/poll/property_test.vr`:

| Legge | Enunciato |
|---|---|
| **Identità del funtore** | `p.map(\|x\| x) == p` |
| **Composizione del funtore** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending assorbe map** | `Pending.map(f) == Pending` |
| **Round-trip di Maybe** | `Poll.from(p.ready()) == p` |
| **Conservazione del ramo Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; simmetrico per `map_err` |
| **Eq riflessiva / simmetrica / transitiva** | leggi standard di uguaglianza sul portatore a due varianti |
| **Invarianza di Default** | `Poll.default() = Pending` per ogni tipo di payload |

### Pattern matching {#pattern-matching}

`Poll<T>` è esaustivo su due rami; annidare con `Maybe` o `Result` per
i comuni pattern composti:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protocollo `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` invoca la propria callback una sola volta, quando il future di ingresso produce `Ready`.
Per esempio, si supponga che `reading` produca `Pending` due volte, poi `Ready(41)`.
Se `adjust` somma `32` a un intero, `reading.map(adjust).await` restituisce `73`.

`FutureExt.block()` consuma il future ed esegue il poll con un waker no-op. Dopo
`Pending` cede il thread corrente ed esegue nuovamente il poll. Va usato per i future che
avanzano nei poll successivi. Per i future che necessitano di un evento di I/O, di un timer
o di un canale per essere risvegliati, usare il runtime asincrono.

Un future può restituire un riferimento fornito dal proprio chiamante. Per esempio, un future
che contiene `source: &Int` può restituire `Pending` mentre aggiorna un campo `Bool`,
poi restituire `Poll.Ready(self.source)`. Il chiamante deve mantenere in vita l'intero
originale mentre utilizza il risultato. Un riferimento a un campo proprio del future
consumato o al contesto temporaneo di polling non può sfuggire da `block()`.

Quando un future concreto restituisce un riferimento fornito dal proprio chiamante, `.await`
preserva la durata di vita di quel riferimento attraverso `Pending` e `Ready`. Se
`poll` restituisce `&self.value`, mantenere il future in un binding locale. Usare il
riferimento prima di eseguire un altro poll o modificare nuovamente il future.

Nell'interprete, eseguire `.await` su un future temporaneo lo distrugge una volta quando il polling
restituisce `Ready` o solleva un errore. Il chiamante riceve il valore originale sollevato.
Eseguire `.await` su un future con nome lo mantiene in vita finché il suo proprietario non lo distrugge.

Eseguire `.await` su un parametro di tipo `F: Future` invoca il suo metodo `poll` selezionato.
Una funzione asincrona generica può inoltrare il future e restituire `F.Output`.
Per un risultato che prende in prestito un valore del chiamante, mantenere quel valore in vita fino
all'ultimo utilizzo del risultato. Nel codice nativo, dereferenziare un riferimento catturato da
un ramo di `select` può restituirne l'indirizzo.

Una funzione generica può pubblicare quale future attende. Per esempio,
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` può essere
importata e chiamata con un future che restituisce un riferimento fornito dal
chiamante. Il chiamante necessita della prova che il `poll` selezionato restituisca quel
riferimento. Un risultato che punta all'interno del future consumato o al suo contesto temporaneo
di polling riceve `E312`. Una funzione che restituisce soltanto un valore di ripiego separato
può accettare lo stesso future senza eseguirne il poll.

Un'implementazione importata il cui archivio fornisce soltanto la dichiarazione di
`poll` può produrre `E312` per un risultato di tipo riferimento, incluso uno restituito da
`Poll.Ready(self.source)`. Il verificatore necessita dell'origine di quel riferimento.

### Factory {#factories}

```verum
ready(value) -> ReadyFuture<T>             // completa immediatamente
pending<T>() -> PendingFuture<T>         // non completa mai
lazy(|| compute()) -> Lazy<F, T>           // closure differita
```

### Combinatori (disponibili anche su `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // per figli che restituiscono Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // fail-fast su Err
select(fut1, fut2)             -> Select2                 // il primo a completare vince
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // vincitore; perdente cancellato
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` esegue il poll dei future nell'ordine di ingresso finché uno non è
pronto. Il suo `value` e l'`index` a base zero identificano il vincitore. La lista
`remaining` trasferisce gli altri future al chiamante nel loro ordine
originale. Un ingresso vuoto restituisce `SelectError.EmptyInput`.

`core.async.select.try_first` attende ciascun future nell'ordine di ingresso finché uno non
ha successo. Restituisce quel valore e rilascia i future non sottoposti a poll. Se ogni
future fallisce, restituisce `TryFirstError.LastError` con l'ultimo errore. Un ingresso
vuoto restituisce `TryFirstError.EmptyInput`.

`try_join_all(futures).await` esegue il poll dei figli nell'ordine di ingresso. Quando un figlio
restituisce un errore, la chiamata restituisce immediatamente quell'errore e rilascia gli altri
figli. In caso di successo, i valori compaiono nell'ordine di ingresso anche quando figli successivi
terminano per primi. Un ingresso vuoto ha successo con una lista vuota.

`join(left, right).await` preserva l'ordine dei due ingressi. Se ciascun figlio
restituisce un riferimento fornito dal chiamante, la coppia contiene quei due riferimenti.
Entrambi i riferimenti puntano ancora agli interi originali. Per esempio, dereferenziare
i risultati per ingressi che si riferiscono a `41` e `32` produce una somma pari a `73`.

Un poll pendente mantiene entrambi i figli in vita. Quando entrambi completano al poll successivo,
`join` restituisce i loro output e rilascia ciascun figlio una sola volta. Con `select`, se il
figlio sinistro è pendente e il figlio destro restituisce `73`, il risultato è
`SelectResult.Right(73)`. Entrambi i figli sono stati rilasciati quando questo poll ritorna.

`core.async.future.select(left, right).await` esegue prima il poll del figlio sinistro.
Se entrambi sono pronti, restituisce `SelectResult.Left` e distrugge il figlio destro.
Il figlio vincitore può restituire un riferimento a un valore posseduto dal chiamante. Ciascun figlio
deve mantenere i riferimenti ai propri campi e al contesto di polling entro il proprio
poll. Se il verificatore non riesce a stabilire tale durata di vita, la chiamata riceve `E312`.

---

## Task {#tasks}

Le API dei task sono dichiarate in
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Ottieni un `TaskId` da `Task.id()`, `JoinHandle.id()` o `TaskId.new()` (il suo
campo `public id: Int` è leggibile direttamente oppure tramite `as_int()`), e
confronta o calcola l'hash degli identificatori tramite `PartialEq`, `Eq`, `Hash`
e `Debug`. `JoinError` implementa `PartialEq`, `Eq`, `Debug` e `Display`; i suoi
casi sono `Cancelled` e `Panicked`.

| Operazione | Risultato / comportamento |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` per il future fornito |
| `spawn_blocking(f)` | `JoinHandle<T>` per una funzione bloccante che restituisce `T` |
| `spawn_detached(future)` | Avvia un task senza un join handle |
| `yield_now()` | `YieldNow`, un future di scheduling cooperativo |
| `h.cancel()` | Richiede la cancellazione di un `JoinHandle` |
| `h.detach()` | Scollega l'handle in modo che il task continui a essere eseguito indipendentemente |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` tramite l'implementazione di `Future` dell'handle |

Una callback bloccante può trasferire un valore posseduto al proprio worker. Passare una funzione
sincrona con nome oppure passare direttamente una closure `move` a `spawn_blocking`.
I valori catturati e il risultato devono implementare `Send`. Per esempio, se
`input` possiede un record `Send` con `n` uguale a `74`, allora
`spawn_blocking(move || { input.n + 3 })` produce un handle che completa
con `Result.Ok(77)`. Catturare un riferimento a una variabile locale del chiamante
non supera la verifica di trasferimento.

La sua implementazione di `Future` aggiunge il risultato di join: per un task il cui `T` è
`Result<Value, WorkError>`, il suo `Output` è
`Result<Result<Value, WorkError>, JoinError>`. Un errore applicativo e un
errore di join occupano livelli diversi; `Cancelled` e `Panicked` non hanno alcun
payload.

**Limitazione nota:** anche la parola chiave `spawn` ha un percorso del compilatore per i task-handle
che produce direttamente il risultato del corpo del task. I metodi del record della libreria
e `Future.Output` non devono essere dati per scontati per ogni handle della parola chiave,
né ottenuti aggiungendo un'annotazione. Vedere
[contratti di completamento dei task](/it/docs/cookbook/async-basics#task-results-and-join-errors)
prima di memorizzare handle in una collezione o in un wrapper generico.

### `JoinSet<T>` — collezione dinamica di task {#joinset-dynamic-task-collection}

Importa esplicitamente `JoinSet` da `core.async.task` (la radice `core.async` non lo riesporta):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` È il future — `implement<T> Future for JoinSet<T>`
// con `Output = Result<T, JoinError>`. Eseguirne l'await restituisce il PRIMO
// task che termina e rimuove quel task dal set, quindi la condizione del ciclo
// è il fatto di essere vuoto. Non esiste `join_next`.
// Espone inoltre `len()`, `cancel_all()` e `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // nessun payload
    }
}
```

---

## Canali {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Ogni estremità è affine. Spostare un sender in un record trasferisce quel sender al
record. Chiamare `tx.clone()` quando due proprietari devono inviare. Distruggere un sender
lascia i suoi peer connessi. Dopo che l'ultimo sender è stato distrutto, il receiver
può svuotare i messaggi in coda, dopodiché `try_recv()` segnala `TryRecvError.Disconnected`.
Distruggere il receiver fa sì che `try_send(value)` restituisca il valore non inviato in
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // illimitato (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias in `core.async.channel`
bounded_channel<T>(cap)                                 // alias in `core.async.channel`

// API sincrona
tx.send(value)  -> Result<(), SendError<T>>               // blocca (futex) se il canale limitato è pieno
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // con scadenza

// API asincrona — attendibile con backpressure basata su waker
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; completa alla chiusura

// Ispezione
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Receiver (implementa anche Future<Output = Maybe<T>> e AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // bloccante sincrono
rx.recv_fut() -> RecvFut<T>                               // Future asincrono esplicito
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // svuotamento in batch dentro buf in un unico lock
rx.recv_batch(max) -> List<T>                             // svuotamento in batch che restituisce List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implementa Stream<Item = T> — funziona con `for await msg in rx { ... }`
// e tutti i combinatori di StreamExt (map, filter, take, ecc.).
```

### Backpressure asincrona {#async-backpressure}

L'estremità di invio può essere clonata. L'estremità di ricezione ha un unico proprietario
e può essere spostata. Un canale limitato accetta immediatamente `send_async(value)`
quando dispone di spazio. Un invio pronto completa senza clonare il proprio waker. Quando la
coda è piena, il polling registra il waker del sender. Se si libera spazio o il
receiver si chiude durante la registrazione, il sender pianifica un altro poll.
La rimozione di un messaggio risveglia i sender in attesa affinché riprovino. Distruggere un invio pendente
rimuove la sua registrazione.

Ogni chiamata a `rx.recv_fut()` crea un future con la propria registrazione di wake.
Più future di ricezione possono attendere sulla stessa estremità. Distruggerne uno annulla
la sua attesa e lascia registrati gli altri lettori. Eseguire nuovamente il poll di una ricezione pendente
sostituisce il relativo waker. Un messaggio nel buffer viene consegnato una sola volta, e un canale chiuso e
svuotato restituisce `Maybe.None`. Entrambi i percorsi pronti evitano di clonare il waker.

La chiusura del receiver risveglia gli invii pendenti. Il poll successivo restituisce
`Result.Err(SendError(value))` con il valore originale non inviato. Un riferimento
memorizzato nel messaggio conserva la durata di vita del proprio referente. I messaggi già presenti
nella coda restano disponibili per il receiver. Una chiamata sincrona
`send(value)` attende sulla stessa condizione di capacità utilizzando una parola di attesa del sistema operativo.

### Integrazione con la cancellazione {#cancellation-integration}

Entrambe le varianti asincrone accettano un parametro `&CancellationToken` tramite
`*_cancellable` — all'attivazione del token il future risolve immediatamente
con `Err(CancellationError)` o `Err(CancellableSendError.Cancelled(..))`,
deregistra il proprio waker e restituisce il controllo. Pattern:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // canale chiuso
        Err(_)      => return,   // shutdown attivato
    },
    _ = idle_timeout.await => return,
}
```

### One-shot — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Ogni estremità ha un unico proprietario. `oneshot<T>()` sincronizza pubblicazione
(`OneshotSender.send`), chiusura per drop del sender (`Drop for OneshotSender<T>`),
polling del receiver (`Future for OneshotReceiver<T>`) e drop del receiver
(`Drop for OneshotReceiver<T>`) sotto un unico lock di stato, in modo che chiamanti
concorrenti non possano osservare un `RecvError` spurio mentre un sender sta pubblicando
e un valore inviato venga consumato al più una volta. Distruggere un sender che non ha inviato nulla risveglia un
receiver in attesa con `Err(RecvError)`. Se il receiver è già stato
distrutto, `send(value)` restituisce il valore non inviato in `Err(value)`. Distruggere
`OneshotReceiver` rilascia immediatamente sia qualsiasi waker pendente sia qualsiasi
valore inviato non consumato, e tutte le callback del waker e i drop di payload o waker
vengono eseguiti al di fuori del guard del mutex.

### Broadcast (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Sender
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // restituisce il numero di ascoltatori
tx.clone() -> BroadcastSender<T>                           // multi-produttore
tx.subscribe() -> BroadcastReceiver<T>                     // nuovo receiver a partire da ora
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Receiver — implementa Future E Stream
rx.recv() -> BroadcastRecv<T>                              // future attendibile
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Politiche di ritardo — `LagPolicy` {#lag-policies-lagpolicy}

Un receiver applica la propria politica di ritardo al poll successivo o alla chiamata successiva a `try_recv()` dopo che l'anello ha sovrascritto un messaggio non letto.

| Variante | Semantica |
|---|---|
| `LagTolerant` (predefinita) | Restituisce `BroadcastRecvError.Lagged(n)`; avanza al messaggio disponibile più vecchio. |
| `DropOldest` | Avanza silenziosamente; non restituisce mai `Lagged`. I sender non si bloccano mai. |
| `DropSlowReceiver` | Chiude quella sottoscrizione e decrementa una sola volta il conteggio dei receiver attivi. Le ricezioni successive restituiscono `Closed`. |

Ogni estremità è affine. Assegnarla a un nuovo binding trasferisce l'handle.
Chiamare `tx.clone()` per un secondo produttore e `tx.subscribe()` per un receiver
con il proprio cursore. Un nuovo receiver parte dalla posizione di pubblicazione corrente.

Ogni ricezione preleva una copia tipizzata del valore pubblicato. I lettori di `Text` possiedono
il proprio testo e le copie di `Shared<T>` mantengono la stessa allocazione. Per distribuire
l'accesso a un oggetto affine, pubblicare un handle `Shared<T>` verso di esso. Leggere un
valore affine non avvolto da un canale broadcast non supera la verifica di ownership.

`BroadcastReceiver<T>` implementa sia `Future<Output = Result<T, BroadcastRecvError>>`
(`.await` diretto) sia `Stream<Item = Result<T, BroadcastRecvError>>` (cicli for-await
e combinatori). Distruggere l'ultimo sender chiude il canale e risveglia i receiver
pendenti. Ciascun receiver può svuotare i propri valori rimanenti prima di osservare
`Closed`. I waker vengono eseguiti dopo che il canale ha rilasciato i propri lock di pubblicazione e
registrazione.

---

## Stream {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` crea un future per l'elemento successivo. Dopo un poll pendente, distruggere il future rilascia il prestito dello stream. Un nuovo future può riprendere il polling dello stesso stream.

### Factory {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // richiede I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // infinito (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // segnaposto leggero per stream; per intervalli temporizzati usare core.async.interval.interval(Duration)
```

`once_future(fut)` continua a eseguire il poll dello stesso future dopo `Pending`. Produce un elemento al completamento. I poll successivi restituiscono la fine dello stream. Il future fornito rimane in vita finché lo stream non viene distrutto.

`stream_repeat_n(item, n)` invoca `clone()` per i primi `n - 1` elementi e sposta fuori il valore memorizzato all'ultimo poll. Un conteggio non positivo produce uno stream vuoto con un `size_hint` esatto pari a zero.

`stream_unfold(initial, step)` chiama `step` con lo stato corrente ed esegue il poll del
future restituito. `Maybe.Some((item, next_state))` produce l'elemento e salva
lo stato successivo. Ciascun cursore mantiene il proprio passo attraverso `Pending`.
Distruggere un cursore distrugge anche il suo passo pendente. Una volta che un passo restituisce `Maybe.None`,
i poll successivi segnalano l'esaurimento senza invocare nuovamente la factory.

### Adattatori (restituiscono nuovi stream) {#adapters-return-new-streams}

`first.chain(second)` accetta due tipi di stream con lo stesso tipo di elemento. Quando il
primo stream restituisce `Pending`, il secondo stream rimane inattivo. Distruggere l'adattatore
in quel punto rilascia entrambi i cursori. Una volta che il primo stream segnala l'esaurimento,
l'adattatore lo distrugge ed esegue il poll del secondo nella stessa chiamata.

Uno stream peekable mantiene un elemento pronto finché `poll_next` non lo trasferisce al chiamante.
Chiamate ripetute a `peek` prendono in prestito lo stesso elemento. Distruggere il cursore rilascia un
elemento nel buffer. Il cursore memorizza nella cache anche la fine dello stream. Dopo `Pending`, il
`peek` successivo esegue nuovamente il poll della sorgente.

`then(make)` esegue il poll di un future mappato alla volta. Se quel future restituisce `Pending`,
il poll successivo lo riprende prima di richiedere un altro elemento della sorgente. Distruggere l'adattatore rilascia il suo future pendente.

Una sorgente pendente lascia invariato il conteggio degli elementi saltati. Sull'ingresso `3`, `5`, `7`, `9`,
`skip(2)` produce `7` e `9`. Un predicato `skip_while` che verifica se un elemento
è minore di `6` esamina `3`, `5` e `7`. Produce `7` e `9` e termina dopo
tre chiamate al predicato.

`intersperse(separator)` produce un clone del separatore tra elementi
adiacenti. Per una sorgente che produce `2`, fa una pausa, poi produce `3` e `5`, usare
`0` come separatore produce `2, 0, 3, 0, 5`. Dopo aver prodotto un separatore,
l'adattatore trattiene l'elemento successivo finché il chiamante non esegue nuovamente il poll o distrugge il cursore.

`fuse()` distrugge la propria sorgente alla prima fine dello stream. I poll successivi restituiscono
immediatamente `Poll.Ready(Maybe.None)`. Distruggere il cursore mentre la sorgente
è pendente rilascia anch'esso la sorgente.

`filter`, `take_while`, `find`, `any` e `all` passano ciascun elemento disponibile al predicato tramite riferimento condiviso. Una sorgente pendente lascia intatto il predicato. Su uno stream di `41`, `6` e `8`, un predicato per numeri pari fa sì che `filter` produca `6` e `8` in ordine. Con lo stesso ingresso, `find` restituisce `6` dopo aver esaminato due elementi. `take_while` si ferma a `41`, e i poll successivi lasciano intatto il predicato.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` invoca `into_stream()` una volta per ciascun elemento esterno. Mantiene il cursore interno attraverso `Pending` ed esegue il poll fino al completamento prima di far avanzare lo stream esterno. Distruggere l'adattatore distrugge anche il suo cursore interno attivo. `flat_map(f)` applica `f` a ciascun elemento esterno, converte il risultato in uno stream e mantiene quel cursore attraverso `Pending`.

`inspect` osserva ciascun elemento pronto e poi lo produce invariato. Con gli ingressi `2`, `3` e `5`, una callback di `scan` che parte da `10`, somma ciascun elemento e restituisce `Maybe.Some(total)` produce `12`, `15` e `20`. Un poll pendente della sorgente lascia entrambe le callback inattive.

`buffered(capacity)` legge in anticipo fino a `capacity` elementi e li produce nell'ordine
della sorgente. La capacità deve essere positiva. Se la sorgente restituisce `Pending`,
l'adattatore può comunque produrre un elemento presente nel buffer. Svuota il buffer prima di
segnalare la fine dello stream.

`StreamExt` non ha alcun metodo `buffer_unordered` né `timeout_each`. Per una scadenza
per singolo elemento, avvolgere ciascun future in un timeout.

### Consumatori (terminali) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` restituisce un future `StreamNext<Self>` il cui `Output`
è `Maybe<Self.Item>` (non esiste alcun metodo `try_next` su `StreamExt`; per gli
stream fallibili, eseguire il match sul `Result<T, E>` restituito dentro `Maybe.Some`).

`for_each_concurrent(limit, f)` restituisce un future che invoca `f` per ciascun elemento
ed esegue il poll dei future risultanti. Ciascuno deve restituire `()`. Usare `Maybe.Some(n)`
con un `n` positivo per limitare il numero di future non terminati. `Maybe.None`
lascia tale numero illimitato.

Se la sorgente restituisce `Pending`, il consumatore rimane pendente anche quando non ci sono
future figli in esecuzione. Completa una volta che la sorgente è terminata e tutti i
figli sono giunti al termine. Con alcune callback, il compilatore può rifiutare chiamate ripetute
a `StreamForEachConcurrent.poll` con `E312`. La logica di polling si trova in
`core/async/stream.vr`.

### Esempio {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Generatori {#generators}

I costruttori in `core.async.generator` producono elementi su richiesta. Tutti
i tipi di generatori sincroni (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` e
`SuccessorGenerator<T, F>`) implementano sia `Iterator` sia `IntoIterator`, quindi
possono essere usati direttamente nei cicli `for`. Una callback
sincrona passata a `Generator.from_fn` o `generator_from_fn` produce ciascun
`Maybe.Some(item)`. Il primo `Maybe.None` rilascia la callback e le sue catture.
`AsyncGenerator.from_fn` accetta una callback di poll con la firma
`fn(&mut Context) -> Poll<Maybe<T>>`. Riceve il contesto del chiamante a ogni
poll. `Pending` mantiene attiva la callback e `Ready(None)` termina lo stream.
`close()` rilascia anticipatamente una callback attiva. I poll successivi segnalano l'esaurimento.

| Costruttore | Sequenza |
| --- | --- |
| `generator_range(start, end)` | Interi da `start` fino al limite esclusivo `end`. Un intervallo vuoto o decrescente non produce alcun elemento. |
| `generator_repeat(value)` | Cloni del seme finché `close()` non lo rilascia. |
| `generator_successors(first, step)` | Il seme, poi i risultati successivi di `step`. L'elemento implementa `Copy` e la callback lo riceve per valore. |
| `generator_unfold(initial, step)` | Ogni chiamata assume l'ownership dello stato e restituisce `(item, next_state)`. Questo accetta stato affine. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` restituisce 15. Un ciclo `for` può guidare un iteratore dotato di callback
attraverso più elementi. Due espressioni `next()` separate sullo stesso
valore locale dotato di callback possono essere rifiutate durante la verifica della durata di vita, anche per
una funzione con nome priva di catture.

Con un generatore di intervallo, concatenare `filter` e `map` può fallire durante la ricerca
dei metodi. Raccogliere un adattatore `take` in una lista può fallire nell'interprete
quando risolve `FromIterator`.

### Sintassi delle funzioni generatore {#generator-function-syntax}

Le funzioni generatore dichiarate con `fn*` utilizzano un frame di linguaggio sospeso. L'interprete
del bytecode può rifiutare la prima ripresa di una funzione come
`fn* numbers(seed: Int) -> Int { yield seed; }` con
`incompatible owned parameter calling conventions`. I costruttori con callback
sopra vengono eseguiti tramite i normali metodi di iteratore e stream. [Sintassi dei generatori ed
esempi](/it/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — generatore sincrono; restituisce `Iterator<Item=T>`.
- `async fn* name(...) -> T` — generatore asincrono; restituisce `AsyncIterator<Item=T>` (uno `Stream<T>`).

All'interno di un generatore:

```verum
yield value;                // emette
// `return` (senza valore) termina il generatore
```

I generatori asincroni supportano `.await`:

```verum
// `Http.get_streaming` e `body.next_chunk()` non esistono —
// `Response` contiene il proprio body come campo `List<Byte>` e una risposta è
// completamente ricevuta nel momento in cui la si detiene. L'`.await` che un generatore può
// utilizzare è la richiesta stessa.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — concorrenza strutturata {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // il nome del campo corrisponde alla sintassi di superficie
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // fallimento di un singolo task
    | Multiple(List<Heap<Error>>)            // WaitAll ha raccolto più fallimenti
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Builder
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias per new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Funzioni con scope della libreria standard:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` passa alla callback uno `Shared<Nursery>`. Chiamare
`scope.get().try_spawn(future)` per inviare un figlio al runtime attivo.
Il future e il suo output devono soddisfare `Send`. Una chiamata riuscita restituisce un
`TaskHandle<T>` per attendere il risultato o richiedere la cancellazione con
`abort()`. Distruggere quell'handle lascia la nursery responsabile del figlio.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Tutte le copie dell'handle osservano lo stesso stato di ammissione. Dopo il normale
completamento dello scope, `try_spawn` restituisce `NurseryError.Closed`. La cancellazione
restituisce `NurseryError.Cancelled`. Il raggiungimento di un limite di concorrenza configurato
restituisce `NurseryError.TaskLimitExceeded { limit, attempted }`. Il metodo di convenienza `spawn`
va in panic su questi fallimenti.

### Una scadenza su una nursery lessicale {#a-deadline-on-a-lexical-nursery}

Nell'interprete, questa funzione restituisce 504. Il task in sleep viene interrotto al suo successivo punto di sospensione, e la nursery attende che termini prima di ritornare. Il budget usa millisecondi interi. Un'operazione bloccante può prolungare l'attesa.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Garanzie {#guarantees}

- Le funzioni con scope attendono finché ogni produttore ammesso non termina, fallisce o
  riconosce la cancellazione. Distruggere una `Nursery` posseduta direttamente richiede
  la cancellazione per i figli rimanenti.
- `spawned_count()` conta le ammissioni. `pending_count()` e
  `completed_count()` riflettono il ritiro dei produttori indipendentemente dal consumo
  dei risultati.
- `CancelAll` richiede la cancellazione dei task fratelli al primo fallimento osservato.
  `WaitAll` raccoglie tutti i fallimenti. `FailFast` preserva il primo fallimento
  osservato, poi cancella e svuota i figli rimanenti prima di ritornare.
- Un timeout registra i conteggi in sospeso e completati e avvia la cancellazione.
  Le funzioni con scope attendono quindi che i produttori rimanenti si ritirino.
- I task avviati con spawn ereditano lo stack di contesti.

---

## Cancellazione {#cancellation}

La cancellazione cooperativa è implementata da `core.async.cancellation`.
Un task cancellato continua a essere eseguito finché non raggiunge un *punto di cancellazione* — un
`.await` su un future consapevole della cancellazione, una verifica esplicita `throw_if_cancelled`,
oppure l'uscita da un `CancelScope`.

### Tipi fondamentali {#core-types}

```verum
// Sorgente per un flag di cancellazione.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // costruttore statico; sorgente figlia che propaga dal genitore
  .token()     -> CancellationToken                  // handle osservatore (clone economico)
  .cancel()                                          // con CancelReason.Cancelled predefinito
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Handle per osservare o cancellare il flag condiviso.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // callback sincrona; deregistra via RAII
  .child_source() -> CancellationTokenSource          // albero di propagazione
  .combine(&[t1, t2, ...]) -> CancellationToken       // aggregazione any-of (fn statica)
  .with_timeout(Duration) -> CancellationToken        // auto-cancellazione (fn statica)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // sentinella; non si attiva mai
```

`CancellationTokenSource.token()` restituisce un osservatore posseduto. È possibile restituirlo insieme alla sua sorgente oppure conservarlo dopo che la sorgente è uscita dallo scope. Anche il token restituito da `core.net.shutdown.GracefulShutdown.token()` (in [`core.net`](/it/docs/stdlib/net), non `core.async.cancellation`) condivide il flag senza prendere in prestito il controller.

### Stato condiviso — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` è il record di stato atomico pubblico condiviso tramite
`Shared<CancellationFlag>` tra ogni `CancellationToken`,
`CancellationTokenSource` e `CancelScope` di un gruppo di cancellazione:

| Metodo | Firma | Comportamento |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Crea un flag attivo (non cancellato) con registri vuoti di waiter, callback e figli deboli. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Verifica lock-free con ordinamento `Acquire` sulla parola di stato della cancellazione. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Restituisce un clone del motivo di cancellazione vincente, oppure `Maybe.None` finché è attivo. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Transita una volta da attivo a cancellato, svuota waiter, callback sincrone e flag figli deboli al di fuori dei rispettivi lock, e restituisce `true` solo per il chiamante vincente. |

`CancellationToken` implementa `Clone`. L'originale e le sue copie condividono un unico flag di cancellazione, incluso quando un token viene copiato all'interno di `Maybe<CancellationToken>`. Chiamare `cancel()` su uno qualsiasi di questi handle rende `is_cancelled()` vero per tutti. Un `CancellationToken.new()` separato ha il proprio flag.

### Motivi strutturati {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implementa `Clone`, `Display`, `Debug`, `PartialEq` ed `Eq`,
ed espone `message(&self) -> Maybe<&Text>` e `is_timeout(&self) -> Bool`.
I figli di un genitore cancellato vedono `ParentCancelled` — non il motivo proprio del
genitore. Ciò rende esplicita la tracciabilità strutturata.

### Integrazione attendibile {#awaitable-integration}

`token.cancelled()` restituisce un `CancelledFuture` che completa con il
`CancelReason` del token. Si compone con `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Poll pendenti ripetuti con un waker equivalente mantengono una sola registrazione. Quando l'indirizzo dei dati o una callback di wake cambia, il poll successivo sostituisce il waker precedente. Cancellare il token risveglia una volta il waker corrente. Distruggere il future pendente rimuove la sua registrazione.

### Ponte per callback sincrone — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... esegue lavoro ...
// Il Drop di `reg` deregistra PRIMA che avvenga la cancellazione. Se la cancellazione
// è già avvenuta, la callback viene eseguita sincronamente dentro `register()`.
```

### Cancellazione con scope — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... lavoro ...
// Distruggere `scope` cancella `token` (a meno che non sia stato chiamato `scope.dismiss()`).
```

Varianti dello scope:

```verum
CancelScope.new()                              // auto-cancellazione al drop
CancelScope.linked_to(&parent_token)           // pattern sorgente figlia
CancelScope.with_timeout(Duration)             // auto-cancellazione + timeout
scope.dismiss()                                // disattiva la cancellazione al drop
scope.cancel()                                 // esplicita
```

### Regole di propagazione (normative) {#propagation-rules-normative}

1. **Genitore → figlio**: `source.cancel()` si propaga a ogni token collegato
   tramite `child_source()` / `linked_to()`. I figli si attivano con
   `CancelReason.ParentCancelled`.
2. **Combinazione**: i token di `CancellationToken.combine(&inputs)` si attivano quando
   uno qualsiasi degli ingressi si attiva.
3. **Idempotenza**: chiamate successive a `cancel_with()` dopo una cancellazione sono
   no-op; vince il motivo della prima chiamata.
4. **Callback e waker registrati** vengono svuotati sotto lock, quindi
   invocati senza il lock acquisito (nessuna rientranza).
5. **Registrazioni / future distrutti** si deregistrano automaticamente.

## Sottoscrizione asincrona ai segnali — `core.signal` {#async-signal-subscription-core-signal}

Su Linux e macOS, `ctrl_c()`, `terminate()` e `hup()` attendono rispettivamente SIGINT, SIGTERM e SIGHUP. Tutti e tre restituiscono `Result<(), SignalStreamError>`. I servizi che gestiscono più segnali di arresto possono usare il segnale restituito per decidere se ricaricarsi o uscire.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Per notifiche ripetute, `signal_stream(&signals)?` crea un `AsyncIterator` di `Result<Signal, SignalStreamError>`. Ogni sottoscrittore può osservare una consegna in modo indipendente e gli arrivi dello stesso segnale possono coalescere. Vedere il [riferimento per la sottoscrizione ai segnali](./signal.md).

## Timer {#timers}

I timer asincroni monotoni risiedono in `core.async.timer`, mentre i tipi per
intervalli periodici risiedono in `core.async.interval` (oltre a `TimerInterval`
in `core.async.timer`).

### Sleep, delay e timeout (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Si noti che **`delay` e `timeout` accettano `duration` PER PRIMO e `future` PER SECONDO**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Struct di stato `Debounce` e `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` e `Throttle` sono struct con stato per il controllo della frequenza
(non funzioni libere che avvolgono un singolo future):

| Tipo | Costruttori e metodi | Semantica |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Ogni `trigger()` sposta in avanti la scadenza di `delay`; `settled().await` completa una volta trascorso `delay` senza un trigger più recente. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Consente al più un'operazione per `interval`; la prima chiamata ha successo immediatamente, le chiamate successive attendono fino a `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // esegue subito alla prima chiamata
    limiter.acquire().await;   // attende fino a 100 ms dopo la chiamata precedente
}
```

### Confronto tra i tipi di intervallo {#interval-types-comparison}

In `core.async` esistono quattro tipi di intervallo per modelli di esecuzione
distinti — scegliere quello adatto a un ciclo bloccante, a un `.tick().await`
asincrono o a uno `Stream` componibile:

| Tipo / Factory | Modulo | Forma dell'API | Comportamento |
|---|---|---|---|
| `Interval` | `core.async.interval` | `tick(&mut self) -> Int` bloccante | Sospende il **thread chiamante** tramite `Time.sleep`; restituisce il conteggio dei periodi trascorsi (`1` normalmente, `> 1` se alcuni tick sono stati persi) e recupera senza deriva. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Stream non bloccante che produce `()` ogni `period` (i periodi negativi vengono portati a `0`); si compone con i combinatori di `StreamExt`. |
| `TimerInterval` | `core.async.timer` | `tick(&mut self).await -> Instant` asincrono | Metodo asincrono che restituisce l'`Instant` monotono programmato di ciascun tick usando `sleep_until`. Costruttori: `TimerInterval.new(period)` e `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Segnaposto leggero a millisecondi interi il cui `poll_next` attualmente restituisce subito `Poll.Ready(Maybe.Some(()))`; preferire `core.async.interval.interval(Duration)` o `TimerInterval` per una cadenza temporizzata reale. |

### Intervalli periodici (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Ticker bloccante sul thread (restituisce il numero di tick trascorsi)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Ticker con metodo asincrono (restituisce l'Instant programmato)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Ticker basato su Stream (si compone con StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Tipo | Costruttori e metodi |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Runtime ed executor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` definisce anche `SelectTimeoutError` come alias `TimeoutError`)
// ExecutionEnv risiede in `core.runtime.env` (`core.runtime`), non in `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // non esiste alcuna variante con scadenza
```

All'interno di un `AsyncRuntime` in esecuzione, `.await` su un `Future` gli fornisce un waker. Mentre quel future è pendente, il runtime serve i task in coda e i timer scaduti. Un task può attendere il `JoinHandle` di un task fratello immediatamente dopo averne eseguito lo spawn. Al di fuori di un runtime registrato, eseguire `.await` su un future autonomo continua a eseguirne il poll dopo cessioni cooperative.

### Helper globali {#global-helpers}

```verum
block_on(future) -> Output                 // ciclo di polling autonomo con noop_context(); non entra in AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Executor single-thread per future `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` NON accetta alcun future e restituisce il
// numero di task eseguiti. Avviare tutto prima, poi eseguire.
// Non esiste `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Limitazione nota:** la sequenza sopra va in panic non appena
c'è un task da eseguire.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Ciascuna chiamata funziona da sola — `new()`, un singolo `spawn_local` e
`run_until_complete` su un executor vuoto ritornano tutti correttamente. Il panic richiede un
task avviato con spawn che venga effettivamente eseguito, quindi una sonda che si fermasse prima di
ciò segnalerebbe l'API come sana. Anche `block_on` fallisce, in modo diverso:
`method 'poll' not found on receiver of runtime kind Int`.

**Guidare un future con `spawn` e `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` restituisce un handle e l'await dell'handle porta il task a
completamento — l'await funziona anche da una `fn main` sincrona. Questo è il
punto di ingresso supportato per guidare task asincroni.

:::

---

## Configurazione dello spawn {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` invia un future al runtime attivo e restituisce un `JoinHandle` per il relativo output. Sia il future sia il suo output devono implementare `Send`. Lo scheduling usa i valori predefiniti del runtime attivo. Le impostazioni di priorità, isolamento, ripristino, riavvio, timeout e nome non hanno alcun effetto sullo scheduling tramite questa funzione.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Retry e circuit breaker {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` invoca un'operazione sincrona che restituisce `Result<T, Text>`. Dopo ciascun fallimento attende per il ritardo base moltiplicato per il numero di tentativi falliti. Restituisce il primo risultato riuscito oppure l'ultimo errore. Un budget di tentativi vuoto restituisce immediatamente un errore.

`execute_with_retry_config(f, config)` applica un backoff esponenziale. `RetryConfig.new` accetta il numero totale di tentativi, il ritardo iniziale in millisecondi, il ritardo massimo in millisecondi e il fattore di crescita intero. Il massimo si applica a ogni ritardo, incluso il primo. Il valore predefinito consente tre tentativi, con un ritardo iniziale di 100 ms, un fattore di due e un tetto di 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Circuit breaker {#circuit-breaker}

`CircuitBreakerConfig.new` accetta il numero di fallimenti consecutivi che apre il circuito, il cooldown in millisecondi e il numero massimo di chiamate di prova durante il ripristino. Tutti e tre i valori devono essere non negativi. Una soglia di fallimento pari a zero apre il circuito al primo fallimento. Un limite di prove pari a zero impedisce a un circuito aperto di ammettere chiamate di ripristino.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Dopo il cooldown, ogni verifica `is_call_allowed()` riuscita riserva una prova. Ulteriori verifiche restituiscono `false` una volta raggiunto il limite delle prove. Una prova riuscita chiude il circuito. Una prova fallita avvia un altro cooldown. Un successo segnalato mentre il circuito è già aperto lo lascia aperto.

---

## Helper paralleli {#parallel-helpers}

Gli helper consumano una lista nell'ordine di ingresso. `parallel_map` restituisce un valore
per ingresso, `parallel_filter_map` conserva ogni payload `Some` e
`parallel_for_each` invoca il proprio visitor una volta per elemento. Un mapper può restituire
un valore posseduto o un riferimento a un argomento esterno che viva abbastanza a lungo.
L'interprete supporta un visitor che cattura uno `Shared<AtomicInt>` per
valore. Rifiuta un visitor che muta una variabile catturata sullo stack.

`parallel_reduce` esegue un fold a sinistra e restituisce `Maybe.None` per una
lista vuota. Questi quattro helper elaborano il proprio ingresso sequenzialmente per qualsiasi
numero di worker, incluso zero.

`parallel_scan_exclusive` (importato da `core.async.parallel`) accetta un'operazione associativa e un valore
iniziale. Il suo primo output è il valore iniziale e ciascun output successivo
include gli ingressi precedenti. Una lista vuota produce una lista vuota.
Una lunghezza non vuota deve essere una potenza di due. Altre lunghezze vanno in panic.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Intrinsic di basso livello (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // riesportate da core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` legge lo slot di contesto thread-local `0` (`SLOT_RUNTIME = 0`)
tramite `core.sys.common.ctx_get(0_u8)`, restituendo `Maybe.Some(ExecutorHandle { handle: ptr as Int })`
quando sul thread è attivo un `AsyncRuntime` e `Maybe.None` altrimenti.
`ExecutorHandle.in_async_context()` restituisce `ExecutorHandle.current().is_some()`.

`future_poll_sync` esegue una volta il poll di un `Future`. Restituisce `Maybe.Some(output)` al completamento e `Maybe.None` mentre è pendente. Il future riceve il waker dal `Context` del chiamante. Per un ciclo di poll manuale, mantenere in vita il waker e creare un contesto da esso a ogni poll. Un output preso in prestito segue la durata di vita della propria sorgente. `yield_now()` restituisce un future `IntrinsicsYieldNow` che invoca `cx.waker().wake_by_ref()` e restituisce `Poll.Pending` al primo poll, poi `Poll.Ready(())` al poll successivo.

---

## `Waker` e `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operazione | Firma / Comportamento |
|---|---|
| `noop_waker()` | `-> Waker` — crea un waker no-op |
| `noop_context()` | `-> Context` — crea un contesto di poll supportato da un waker no-op |
| `Context.from_waker(waker: &Waker)` | `-> Context` — incapsula un waker preso in prestito per il polling |
| `cx.waker()` | `-> &Waker` — prende in prestito il waker da `Context` |
| `waker.wake()` | consuma il waker e accoda il task |
| `waker.wake_by_ref()` | accoda il task senza consumare il waker |
| `waker.will_wake(&other)` | `-> Bool` — indica se due waker puntano allo stesso task |
| `waker.clone()` | `-> Waker` — clona l'handle di notifica |

Un clone possiede il proprio handle di notifica e può sopravvivere al waker originale o
al contesto di poll. Gli adattatori che implementano callback raw costruiscono un waker
con `unsafe { Waker.from_raw(raw) }`. Il chiamante trasferisce un handle attivo
e garantisce che ciascun clone mantenga dati e callback validi.
`wake_by_ref` preserva l'handle. Sia `wake` sia `drop` lo consumano.

---

## Ereditarietà del contesto attraverso `.await` e `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` preserva invariato lo stack di contesti corrente.
- `spawn` acquisisce uno snapshot dello stack di contesti del genitore al momento dello spawn.
- `nursery { spawn ... }` — i task ereditano i contesti della nursery.
- I canali **non** propagano i contesti (sono pure pipeline di dati).

Vedere **[Linguaggio → sistema di contesti](/it/docs/language/context-system)** per le regole.

---

## `semaphore` — limitatore cooperativo di task {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Usare `try_acquire()` per tentare l'acquisizione senza attendere. Trasferire il
permesso all'operazione che detiene lo slot, oppure chiamare `permit.release()` per
restituirlo anticipatamente. `add_permits(n)` aumenta la capacità disponibile.
Chiudere il semaforo rifiuta nuove acquisizioni e risveglia i waiter pendenti.

Impieghi tipici:

  - fan-out in uscita limitato (N richieste HTTP concorrenti)
  - checkout dal pool di connessioni al DB
  - limitazione della frequenza per task asincroni CPU-bound (N inferenze parallele)
  - backpressure produttore/consumatore senza un canale

## `backoff` — politiche di ritardo per i retry {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Quattro strategie standard di settore:

| Strategia | Formula | Note |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | deterministica |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | predefinita AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | whitepaper AWS; ottimale per grandi flotte |
| `FibonacciFullJitter` | `base × F(n+1)` con jitter | rampa più graduale |

Aritmetica intera protetta contro l'overflow sui microsecondi. Una volta che
`base × 2^attempt` causerebbe overflow di UInt64, il valore grezzo
satura a `cap_us` — valori patologici di `max_attempts`
si stabilizzano sul tetto configurato invece di andare in wrap-around.

---

## Protocolli di I/O asincrono (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protocolli di I/O asincrono basati su poll e adattatori future one-shot
posseduti (con riesportazione di `IoResult`, `IoErrorKind` e `StreamError` da `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adattatore / Factory | Firma | Comportamento |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; esegue il poll di `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; itera attraverso scritture parziali finché tutti i byte non sono stati scritti, segnalando `WriteZero` su una scrittura nulla per input non vuoto e `InvalidData` per un conteggio di byte fuori intervallo. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; esegue il poll di `writer.poll_flush(cx)`. |

Vedere [`core.io`](/it/docs/stdlib/io) per i protocolli sincroni `Read`/`Write`/`Seek`/`BufRead`
e i wrapper concreti di file e stream.

---

## Barriera asincrona contro il panic (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` avvolge un `Future` esplicito in modo che i panic sollevati durante
`F.poll` vengano catturati e convertiti in `Result.Err(IntrinsicPanicInfo)` invece di
effettuare l'unwinding silenzioso del task dell'executor:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Ritentabile finché pendente:** `Poll.Pending` reimposta il flag di completamento così i poll successivi fanno avanzare normalmente il future interno.
- **Completamento one-shot:** sia `Poll.Ready(Result.Ok(value))` sia un panic catturato (`Poll.Ready(Result.Err(info))`) completano la barriera; eseguire nuovamente il poll va in panic con `"PanicFence polled after completion"`.
- **Ownership sul posto:** la barriera mantiene in vita `inner` finché la barriera stessa non viene distrutta, consentendo a un valore pronto di prendere in prestito da `inner` o dal contesto del chiamante.
- **Confine esplicito di `Future`:** passare un valore `Future` esplicito; le normali chiamate eager a `async fn` eseguono al momento dell'invocazione e richiedono un confine al sito di chiamata. Riservare `panic_safe` ai confini per richiesta o per connessione dei gestori piuttosto che avvolgere indistintamente l'infrastruttura dell'executor.

---

## Diagnostica di runtime (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Istantanee di introspezione in sola lettura dello stato di un task asincrono senza
superficie di mutazione e senza fughe di continuazione (complementare a
`core.mem.diagnostics` e `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Implementa `Display` (in minuscolo `"pending"`..`"failed"`), `Debug`, `PartialEq` ed `Eq`:

| Variante | Terminale? | Significato |
|---|---|---|
| `Pending` | No | Avviato con spawn ma non ancora sottoposto a poll. |
| `Running` | No | Attualmente in esecuzione su un executor. |
| `Parked` | No | Ha restituito `Poll.Pending`; in attesa su un `Waker`. |
| `Completed` | Sì | Terminato normalmente con un valore. |
| `Cancelled` | Sì | Cancellato esplicitamente prima di produrre un valore. |
| `Failed` | Sì | Andato in panic durante l'esecuzione (messaggio in `last_error`). |

### `TaskInfo` {#taskinfo}

Implementa `Display` (riepilogo di log su riga singola) e `Debug` (dump post-mortem su più righe):

| Membro | Firma / Tipo | Descrizione |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Costruisce un'istantanea del task. |
| `id` | `fn id(&self) -> &TaskId` | Identificatore stabile del task. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` per `Completed`, `Cancelled` o `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Blocco del contesto di panic indentato di due spazi che include `id`, `state`, `name`, `poll_count` e l'eventuale `last_error`. |

---

## Vedere anche {#see-also}

- **[sync](/it/docs/stdlib/sync)** — atomiche, mutex, condvar usati dal codice asincrono.
- **[runtime](/it/docs/stdlib/runtime)** — `ExecutionEnv`, supervisione.
- **[time](/it/docs/stdlib/time)** — `Duration`, `Instant`, intrinsic temporali.
- **[Linguaggio → async e concorrenza](/it/docs/language/async-concurrency)** — sintassi di superficie (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architettura → livelli di runtime](/it/docs/architecture/runtime-tiers)** — dettagli interni dell'executor.

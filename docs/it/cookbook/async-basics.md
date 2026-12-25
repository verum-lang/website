---
title: "Fondamenti di async / await"
description: "Chiamate async eager, future espliciti, task avviati con spawn e gestione corretta del completamento."
locale: "it"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/it/docs/cookbook/async-basics"
---

# Fondamenti di async / await {#async-await-basics}

L'implementazione attuale presenta percorsi di completamento differenti per
le chiamate `async fn`, i valori espliciti che implementano `Future` e i
task creati con `spawn`. Le limitazioni seguenti contano quando li si
compone. Per la sintassi, vedi
[Async e Concorrenza](/it/docs/language/async-concurrency).

## Una `async fn` {#an-async-fn}

**Limitazione attuale dell'implementazione:** chiamare una `async fn` ne
esegue il corpo in modo eager e ne restituisce il risultato. Il lowering non
crea un future sospeso che attende `.await` per avviarsi. Il modificatore
`async` consente punti di await all'interno della funzione; non ritarda gli
effetti collaterali della chiamata.

Un blocco `spawn` colloca l'operazione in un task figlio. Attendere tramite
`.await` l'handle di task della parola chiave recupera il risultato di quel
task:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

Output atteso:

```text
before call
double ran
after call
double ran
async-basics: ok
```

La prima chiamata a `double` viene eseguita prima che venga stampato
`after call`. La seconda viene eseguita dentro il blocco avviato con
`spawn`. `.await` su una chiamata async diretta è un punto di yield attorno
a un valore calcolato in modo eager; `.await` sull'handle della parola
chiave attende il task figlio. Vedi la
[semantica delle chiamate async](/it/docs/language/async-concurrency#async-functions)
e il [gestore di await della parola chiave](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs).

## Pilotare un future esplicito {#driving-an-explicit-future}

Un future esplicito implementa `core.async.future.Future`. Il suo metodo
`poll` restituisce `Poll.Pending` finché resta lavoro da svolgere e
`Poll.Ready(output)` al completamento. `.await` produce il tipo associato
`Output`; tale output può a sua volta essere un `Result`.

Questo è diverso dall'assegnare il risultato di una chiamata async eager a
una variabile. Aggiungere un'annotazione di protocollo `Future` non rende
differita una chiamata eager a `async fn`.

`block_on` (`core.async.executor.block_on`) è un'API dell'esecutore per un
future esplicito. Non passarle un risultato async già calcolato
aspettandoti che l'esecutore esegua i suoi effetti collaterali precedenti.
Consulta le
[limitazioni dell'esecutore](/it/docs/stdlib/async#localexecutor) prima di
scegliere quel percorso; `block_on` e le API esplicite dell'esecutore non
hanno la stessa copertura validata dell'esempio con la parola chiave qui
sopra.

## Risultati dei task ed errori di join {#task-results-and-join-errors}

L'implementazione attuale espone due percorsi di completamento distinti:

| Valore su cui si attende | Valore al completamento |
|---|---|
| Un handle inferito dalla parola chiave `spawn` | Il risultato `T` del corpo del task sul percorso corrente della parola chiave. Se il corpo restituisce `Result<T, E>`, quello è il risultato ricevuto. |
| La libreria `core.async.task.JoinHandle<T>` tramite la sua implementazione dichiarata di `Future` | `Result<T, JoinError>`. Se `T` è già `Result<Value, WorkError>`, il completamento presenta due livelli di `Result`. |

La funzione di libreria `core.async.task.spawn(future)` pianifica il
valore `Future + Send` fornito sull'`AsyncRuntime` attivo
(`current_runtime()`) e restituisce `JoinHandle<F.Output>`. Chiamare
`core.async.task.spawn` al di fuori di un `AsyncRuntime` attivo genera un
panic esplicito. Al contrario, l'esempio eseguibile sopra utilizza la parola
chiave `spawn { ... }`, che viene eseguita sul percorso di task della parola
chiave del compilatore e produce direttamente `T`.

Per il contratto della libreria `JoinHandle<T>`,
`Result.Ok(Result.Ok(value))` indica successo applicativo,
`Result.Ok(Result.Err(error))` indica rifiuto applicativo e
`Result.Err(JoinError.Cancelled)` o `Result.Err(JoinError.Panicked)` indica
un errore di join. Le due varianti di `JoinError` non hanno payload. Il suo
metodo di cancellazione è `cancel()`.

**Limitazione nota:** la rappresentazione di task della parola chiave e il
record di libreria `JoinHandle<T>` non sono intercambiabili. Annotazioni
esplicite, campi di record e wrapper generici importati possono selezionare
un percorso di controllo o di await differente. Non aggiungere un'annotazione
di handle della libreria a un task della parola chiave per ottenere la
cancellazione o un livello d'errore aggiuntivo. In particolare, non è
garantito che il fallimento di un task della parola chiave arrivi come
`JoinError` solo perché quella variante è dichiarata nella libreria. La
distinzione è visibile nelle
[regole di await del type checker](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs),
nel [lowering di await](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs)
e nell'[implementazione dei task della libreria](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).

Gli handle della parola chiave possono essere raccolti in una lista
inferita, ad esempio inizializzata con `let mut pending = List.new()`.
Mantieni il tipo di handle inferito invece di annotare la collezione con il
record di libreria non correlato.

Quando raccogli i risultati dei task, consuma ciascun handle una sola volta.
Se la tua operazione deve attendere il completamento di tutti i figli prima
di eseguire il commit dei dati, conserva gli errori mentre fai il join dei
figli rimanenti, poi decidi se eseguire il commit. Uscire al primo errore
applicativo non garantisce che i task fratelli siano terminati. Gli esempi
che mostrano solo il caso di successo non dimostrano la pulizia in caso di
panic o cancellazione; valida quei percorsi nella modalità di esecuzione in
cui distribuisci.

## Timeout e cancellazione {#timeouts-and-cancellation}

Gli argomenti vengono valutati prima che una funzione li riceva. Passare
una chiamata async eager a `timeout`, `join` o a un altro combinatore di
future non rende quella chiamata lazy. Usa un future esplicito oppure la
forma a operazione differita documentata dell'API quando il confine deve
racchiudere l'operazione. Anche una chiamata bloccante differita necessita
di un meccanismo di interruzione o di polling cooperativo affinché un
timeout possa arrestarne il lavoro.

Un `.await` non è un controllo universale di cancellazione. La cancellazione
e la pulizia dipendono dall'operazione, dall'esecutore e dal backend. Tieni
il lavoro bloccante fuori dalle sezioni critiche ed evita di mantenere un
lock mentre attendi I/O non correlato. Vedi le
[API di cancellazione](/it/docs/stdlib/async#cancellation) e le
[limitazioni sul tempo di vita delle guardie](/it/docs/language/async-concurrency#mutex-rwlock).

## Risultati scartati {#discarded-results}

Scartare il risultato di una chiamata async eager ne esegue comunque il
corpo. Scartare un future esplicito non guida la sua implementazione di
`poll`, e scartare un handle di task non garantisce che il figlio sia
terminato. Gestisci il risultato applicativo e conserva il relativo future o
handle di task finché i requisiti di completamento della tua operazione non
sono soddisfatti.

## Vedi anche {#see-also}

- [Async e Concorrenza](/it/docs/language/async-concurrency) — sintassi e confini di esecuzione.
- [`core.async`](/it/docs/stdlib/async) — firme delle API e limitazioni dei backend.
- [Nursery](/it/docs/cookbook/nursery) — scope dei task.
- [Canali](/it/docs/cookbook/channels) — comunicazione tra task.
- [Generatori](/it/docs/cookbook/generators) — `fn*` e `async fn*`.

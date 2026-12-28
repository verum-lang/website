---
title: Concorrenza strutturata con nursery
description: Raggruppare task figli, unirli alla fine di un blocco e gestire un errore tipizzato.
locale: "it"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/it/docs/cookbook/nursery"
---

# Concorrenza strutturata con `nursery` {#structured-concurrency-with-nursery}

Una **nursery** raggruppa task figli. L'interprete li unisce a ogni uscita dal
blocco, mentre i suoi valori locali sono ancora vivi. Un figlio può segnalare
un fallimento tipizzato al blocco `recover` circostante.

La grammatica della nursery in Verum:

```ebnf
nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_handlers = nursery_cancel , [ nursery_recover ] | nursery_recover ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

## Recuperare un errore di un figlio {#recover-a-child-failure}

Il worker e il chiamante condividono la dichiarazione `NurseryError`. Il
chiamante controlla il messaggio effettivo e restituisce `37`.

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

## Opzioni di scheduling {#scheduling-options}

Un timeout intero imposta il budget in millisecondi. L'interprete controlla la
scadenza monotonica quando un figlio cede il controllo o esegue un await. Se il
tempo scade, la nursery interrompe il lavoro pendente e attende che si ritiri.
Un figlio che gestisce l'interruzione o blocca il proprio thread può prolungare
questa attesa. L'interprete registra `max_tasks` e `on_error`. Il loro
comportamento di scheduling è descritto nel riferimento del linguaggio. [Opzioni della nursery](/it/docs/language/async-concurrency#options)

## Parallelismo limitato {#bounded-parallelism}

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

async fn process_bounded<T, U, F>(
    items: List<T>,
    concurrency: Int,
    f: fn(T) -> F,
) -> Result<List<U>, Error>
where
    F: Future<Output = Result<U, Error>> + Send,
{
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out = Shared.new(Mutex.new(List.with_capacity(items.len())));

    nursery(on_error: cancel_all) {
        for item in items {
            let sem = sem.clone();
            let out = out.clone();
            spawn async move {
                let _permit = sem.get().acquire().await.unwrap();
                let r = f(item).await?;
                out.get().lock().unwrap().push(r);
                Result.Ok(())
            };
        }
    }

    let mut guard = out.get().lock().unwrap();
    let len = guard.len();
    Result.Ok(guard.drain(0, len).collect())
}

// Utilizzo:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) fornisce il limite di concorrenza
non bloccante; `Mutex.lock()` (`core.sync.mutex`) è sincrono e viene acquisito
solo dopo il completamento di `.await`. All'uscita normale la nursery unisce
tutti i figli.

## Fire-and-forget con supervisione {#fire-and-forget-with-supervision}

Per task in background a lunga esecuzione che richiedono semantica di riavvio —
usa `Supervisor` invece di `nursery`:

`Supervisor` è un **protocollo** privo di implementatore nell'albero;
`SupervisorHandle` è l'implementazione concreta. La funzione di avvio di un
figlio è un argomento passato a `supervise`, non un campo della sua specifica —
`ChildSpec` contiene soltanto le politiche: `name`, `restart`,
`shutdown_timeout_ms`, `max_restarts`, `restart_window_secs`, `priority`.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;
mount core.runtime.supervisor.{
    ChildSpec, SupervisorConfig, SupervisorError, SupervisorHandle,
};

type MetricsPublisher is {};
implement Send for MetricsPublisher {}
implement Future for MetricsPublisher {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

type CacheSweeper is {};
implement Send for CacheSweeper {}
implement Future for CacheSweeper {
    type Output = ();
    fn poll(&mut self, _cx: &mut Context) -> Poll<()> { Poll.Ready(()) }
}

async fn main() -> Result<(), SupervisorError> {
    let sup = SupervisorHandle.root(SupervisorConfig.one_for_one("root"));

    sup.supervise(
        || MetricsPublisher {},
        ChildSpec.permanent("metrics-publisher")
            .with_restart_limits(5, 60),        // 5 riavvii ogni 60s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

I supervisori estendono la semantica delle nursery con politiche di riavvio —
vedi [`stdlib/runtime`](/it/docs/stdlib/runtime).

## Gestori {#handlers}

Usa `recover |error| { ... }` per gestire il fallimento di un figlio. Il corpo
e la sua espressione di recupero devono produrre lo stesso tipo. Un
`NurseryError` lanciato conserva la propria variante e il payload. La funzione
circostante riceve l'errore quando la nursery non ha alcun gestore di recupero.

Un ritorno anticipato attende i figli prima di rilasciare i valori locali.
La cancellazione esterna tramite `on_cancel` richiede il supporto dello
scheduler.

## Insidie comuni {#pitfalls}

### Non accedere all'esterno della nursery per le risorse che gestisce {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Una nursery può cancellare un task a metà esecuzione; accedere "all'esterno"
può lasciar trapelare stato costruito a metà:

```verum
// Sbagliato: `result` può contenere stato parziale incoerente in caso di cancellazione
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (rifiutato sintatticamente: `result` è condiviso in modo mutabile senza Mutex)

// Giusto: limita `result` al corpo della nursery e acquisisci il lock solo dopo `.await`
let result = nursery {
    let m = Shared.new(Mutex.new(List.new()));
    for x in items {
        let m = m.clone();
        spawn async move {
            let v = transform(x).await;
            m.get().lock().unwrap().push(v);
        };
    }
    m
};
```

### Usare un `Supervisor` per il riavvio {#use-a-supervisor-for-restart}

I task di `nursery` non vengono riavviati in caso di errore. Per servizi a
lunga esecuzione che richiedono "se il worker va in crash, avviane uno nuovo",
usa `SupervisorHandle`.

### Uno `spawn` senza `nursery` è comunque valido {#a-spawn-without-a-nursery-is-still-legal}

Uno `spawn` isolato senza alcuna nursery racchiudente restituisce un
`JoinHandle` che il chiamante deve attendere con `.await`. Questo è corretto per
join ad-hoc di due task (`let h = spawn work(); ...; h.await;`), ma rende
impossibile garantire che il task non possa sopravvivere al chiamante.

### Nursery annidate {#nesting-nurseries}

Una nursery interna unisce i propri figli. Quando un figlio crea una propria
nursery, lo scope esterno attende quel figlio come un singolo task.

## Vedi anche {#see-also}

- **[async → nursery](/it/docs/stdlib/async)** — API completa.
- **[runtime → supervisione](/it/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/it/docs/language/async-concurrency)** —
  grammatica e riferimento normativo.
- **[Resilienza](/it/docs/cookbook/resilience)** — tentativi ripetuti, circuit
  breaker, bulkhead stratificati sulle nursery.
- **[Canali](/it/docs/cookbook/channels)** — per la comunicazione tra task
  all'interno di una nursery.
- **[Tutorial pipeline asincrona](/it/docs/tutorials/async-pipeline)** —
  esempio con struttura di produzione.

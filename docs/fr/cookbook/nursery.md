---
title: Concurrence structurée avec nursery
description: Regrouper des tâches enfants, les joindre à la fin d’un bloc et récupérer une erreur typée.
locale: "fr"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/fr/docs/cookbook/nursery"
---

# Concurrence structurée avec `nursery` {#structured-concurrency-with-nursery}

Une **nursery** regroupe des tâches enfants. L’interprète les joint à chaque
sortie du corps, tant que ses valeurs locales sont encore en vie. Une tâche enfant
peut signaler une erreur typée au bloc `recover` englobant.

Grammaire de `nursery` en Verum :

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

## Récupérer l’échec d’une tâche enfant {#recover-a-child-failure}

Le travailleur et son appelant partagent la déclaration `NurseryError`. L’appelant
vérifie le message réel et retourne `37`.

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

## Options d’ordonnancement {#scheduling-options}

Un délai entier définit le budget en millisecondes. L’interprète vérifie
l’échéance monotone lorsqu’une tâche enfant cède la main ou attend un travail.
Si le délai expire, la nursery interrompt les travaux en attente et attend qu’ils
se terminent. Une tâche enfant qui gère l’interruption ou bloque son fil
d’exécution peut prolonger cette attente. L’interprète enregistre `max_tasks` et
`on_error`. Leur comportement d’ordonnancement est décrit dans la référence du
langage. [Options de nursery](/fr/docs/language/async-concurrency#options)

## Parallélisme borné {#bounded-parallelism}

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

// Utilisation :
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) fournit la limite de concurrence non
bloquante ; `Mutex.lock()` (`core.sync.mutex`) est synchrone et n’est acquis
qu’une fois `.await` terminé. À la sortie normale, la nursery joint les tâches enfants.

## Lancement supervisé sans attente {#fire-and-forget-with-supervision}

Pour les tâches d’arrière-plan de longue durée nécessitant une sémantique de
redémarrage — utilisez `Supervisor` plutôt que `nursery` :

`Supervisor` est un **protocole** sans implémenteur dans l’arbre ;
`SupervisorHandle` est l’implémentation concrète. La fonction de démarrage d’un
enfant est un argument de `supervise`, et non un champ de sa spécification —
`ChildSpec` ne porte que la politique : `name`, `restart`, `shutdown_timeout_ms`,
`max_restarts`, `restart_window_secs`, `priority`.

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
            .with_restart_limits(5, 60),        // 5 redémarrages par tranche de 60 s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Les superviseurs étendent la sémantique des nurseries avec des politiques de
redémarrage — voir [`stdlib/runtime`](/fr/docs/stdlib/runtime).

## Gestionnaires {#handlers}

Utilisez `recover |error| { ... }` pour traiter l’échec d’une tâche enfant. Le
corps et son expression de récupération doivent produire le même type. Une
`NurseryError` levée conserve sa variante et sa charge utile. La fonction
englobante reçoit l’échec lorsque la nursery n’a pas de gestionnaire de
récupération.

Un retour anticipé attend les tâches enfants avant de libérer les valeurs locales.
L’annulation externe via `on_cancel` nécessite le support de l’ordonnanceur.

## Pièges courants {#pitfalls}

### N’accédez pas à des ressources gérées par la nursery depuis l’extérieur {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Une nursery peut annuler une tâche à mi-parcours ; accéder « à l’extérieur »
risque de laisser fuiter un état partiellement construit :

```verum
// Incorrect : `result` peut contenir un état partiel incohérent en cas d'annulation
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (rejeté syntaxiquement : `result` est partagé de façon mutable sans Mutex)

// Correct : limitez la portée du résultat au corps de la nursery et ne verrouillez qu'après `.await`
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

### Utilisez un `Supervisor` pour le redémarrage {#use-a-supervisor-for-restart}

Les tâches d’une `nursery` ne sont pas redémarrées en cas d’échec. Pour les
services de longue durée qui ont besoin de « si le travailleur plante, en
démarrer un nouveau », utilisez `SupervisorHandle`.

### Un `spawn` sans `nursery` reste légal {#a-spawn-without-a-nursery-is-still-legal}

Un `spawn` isolé sans nursery englobante retourne un `JoinHandle` que l’appelant
doit attendre avec `await`. C’est adapté pour des jointures ad hoc à deux tâches
(`let h = spawn work(); ...; h.await;`) — mais cela rend impossible la garantie
que la tâche ne puisse pas survivre à son appelant.

### Imbriquer des nurseries {#nesting-nurseries}

Une nursery interne joint ses propres enfants. Lorsqu’une tâche enfant crée sa
propre nursery, la portée externe attend cet enfant comme une seule tâche.

## Voir aussi {#see-also}

- **[async → nursery](/fr/docs/stdlib/async)** — API complète.
- **[runtime → supervision](/fr/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/fr/docs/language/async-concurrency)** —
  grammaire et référence normative.
- **[Résilience](/fr/docs/cookbook/resilience)** — nouvelles tentatives,
  disjoncteurs et cloisonnements construits sur les nurseries.
- **[Canaux](/fr/docs/cookbook/channels)** — pour la communication inter-tâches
  à l’intérieur d’une nursery.
- **[Tutoriel pipeline asynchrone](/fr/docs/tutorials/async-pipeline)** —
  exemple dimensionné pour la production.

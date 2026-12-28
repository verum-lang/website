---
title: Concurrencia estructurada con nursery
description: Agrupa tareas hijas, únelas al final de un bloque y recupera un fallo tipado.
locale: "es"
canonicalId: "cookbook/nursery"
canonicalSha256: "5abafb6a451ae2f4"
slug: "/es/docs/cookbook/nursery"
---

# Concurrencia estructurada con `nursery` {#structured-concurrency-with-nursery}

Un **nursery** agrupa tareas hijas. El intérprete las une en cada salida
del cuerpo, mientras sus valores locales siguen vivos. Una tarea hija
puede notificar un fallo tipado al bloque `recover` circundante.

Gramática de `nursery` en Verum:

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

## Recuperar el fallo de una tarea hija {#recover-a-child-failure}

El trabajador y quien lo invoca comparten la declaración `NurseryError`.
Quien invoca comprueba el mensaje real y devuelve `37`.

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

## Opciones de planificación {#scheduling-options}

Un tiempo de espera entero establece el presupuesto en milisegundos. El
intérprete comprueba el plazo monótono cuando una tarea hija cede el
control o espera trabajo con `await`. Si el tiempo expira, el nursery
interrumpe el trabajo pendiente y espera a que concluya. Una tarea hija
que capture la interrupción o bloquee su hilo puede prolongar esta
espera. El intérprete registra `max_tasks` y `on_error`. Su
comportamiento de planificación se describe en la referencia del
lenguaje: [Opciones de nursery](/es/docs/language/async-concurrency#options).

## Paralelismo acotado {#bounded-parallelism}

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

// Uso:
let results = process_bounded(urls, 16, |u| client.get(u)).await?;
```

`AsyncSemaphore` (`core.async.semaphore`) aporta el límite de concurrencia sin
bloqueo; `Mutex.lock()` (`core.sync.mutex`) es síncrono y se adquiere solo
después de completar `.await`. En la salida normal, el nursery une las tareas hijas.

## Ejecución sin espera con supervisión {#fire-and-forget-with-supervision}

Para tareas en segundo plano de larga duración que requieran semántica
de reinicio, utiliza `Supervisor` en lugar de `nursery`:

`Supervisor` es un **protocolo** sin implementador en el árbol;
`SupervisorHandle` es la implementación concreta. La función de inicio de
una tarea hija es un argumento de `supervise`, no un campo de su
especificación — `ChildSpec` solo transporta la política: `name`,
`restart`, `shutdown_timeout_ms`, `max_restarts`, `restart_window_secs`
y `priority`.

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
            .with_restart_limits(5, 60),        // 5 reinicios cada 60 s
    ).await?;

    sup.supervise(
        || CacheSweeper {},
        ChildSpec.temporary("cache-sweeper"),
    ).await?;

    sup.shutdown().await
}
```

Los supervisores amplían la semántica de nursery con políticas de
reinicio — véase [`stdlib/runtime`](/es/docs/stdlib/runtime).

## Manejadores {#handlers}

Usa `recover |error| { ... }` para gestionar el fallo de una tarea hija.
El cuerpo y su expresión de recuperación deben producir el mismo tipo.
Un `NurseryError` lanzado conserva su variante y su carga útil. La
función circundante recibe el fallo cuando el nursery no tiene manejador
de recuperación.

Un retorno anticipado espera a las tareas hijas antes de liberar los
valores locales. La cancelación externa mediante `on_cancel` requiere
soporte del planificador.

## Problemas frecuentes {#pitfalls}

### No accedas fuera del nursery a los recursos que gestiona {#don-t-reach-outside-the-nursery-for-resources-it-manages}

Un nursery puede cancelar una tarea a mitad de ejecución; acceder hacia
«fuera» puede filtrar estado a medio construir:

```verum
// Incorrecto: `result` puede contener estado parcial inconsistente al cancelar
let mut result = List.new();
nursery {
    for x in items { spawn async { result.push(transform(x).await); }; }
}
// (rechazado sintácticamente: `result` se comparte de forma mutable sin Mutex)

// Correcto: acota `result` al cuerpo del nursery y bloquea solo tras `.await`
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

### Usa un `Supervisor` para reiniciar {#use-a-supervisor-for-restart}

Las tareas de un `nursery` no se reinician al fallar. Para servicios de
larga duración que necesiten «si el trabajador falla, inicia uno nuevo»,
usa `SupervisorHandle`.

### Un `spawn` sin `nursery` sigue siendo válido {#a-spawn-without-a-nursery-is-still-legal}

Un `spawn` aislado sin un nursery envolvente devuelve un `JoinHandle` que
quien invoca debe esperar con `await`. Esto es correcto para uniones
puntuales de dos tareas (`let h = spawn work(); ...; h.await;`), pero
hace imposible garantizar que la tarea no pueda sobrevivir a quien la
invocó.

### Anidamiento de nurseries {#nesting-nurseries}

Un nursery interno une a sus propias tareas hijas. Cuando una tarea hija
crea su propio nursery, el ámbito externo espera a esa tarea hija como
una única tarea.

## Véase también {#see-also}

- **[async → nursery](/es/docs/stdlib/async)** — API completa.
- **[runtime → supervisión](/es/docs/stdlib/runtime)** — `Supervisor`.
- **[language/async-concurrency](/es/docs/language/async-concurrency)** —
  gramática y referencia normativa.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos,
  disyuntores y mamparos construidos sobre nurseries.
- **[Canales](/es/docs/cookbook/channels)** — para comunicación entre
  tareas dentro de un nursery.
- **[Tutorial de canalización asíncrona](/es/docs/tutorials/async-pipeline)** —
  ejemplo con estructura de producción.

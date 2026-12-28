---
title: "Programación de tareas con intervalos y cron"
description: "Temporizadores periódicos (TimerInterval, Interval, AsyncInterval), planificaciones cron, jitter y montículos de plazos."
locale: "es"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/es/docs/cookbook/scheduler"
---

# Programación de tareas con intervalos y cron {#scheduling-work-with-intervals-and-cron}

El trabajo periódico —latidos (*heartbeats*), sondeo, volcado de métricas y
planificaciones de calendario— se apoya en tres primitivas de temporizador en
`core.async` más expresiones cron POSIX de 5 campos en `core.time.cron`:

| Primitiva | Módulo | API de tick | Cuándo usarla |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Bucles asíncronos y ramas `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (bloqueante) | Hilos dedicados o bucles bloqueantes que inspeccionan períodos perdidos. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Canalizaciones de flujos (combinadores `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Planificaciones recurrentes por hora de reloj de pared. |

## Inicio rápido {#quick-start}

Analiza una expresión cron POSIX de 5 campos con `CronExpr.parse` y calcula
marcas de tiempo programadas consecutivas con `next_after_unix`:

```verum
mount core.time.cron.{CronExpr};

fn main() {
    let expr = CronExpr.parse(&"*/5 * * * *").unwrap();
    let t0 = 1700000000;
    let next1 = expr.next_after_unix(t0).unwrap();
    let next2 = expr.next_after_unix(next1).unwrap();
    assert(next1 > t0);
    assert_eq(next2 - next1, 300);
    print(f"scheduler ok: next1={next1}, delta={next2 - next1}s");
}
```

### Bucle básico de ticks asíncrono {#basic-async-tick-loop}

Usa `TimerInterval` (`core.async.timer`, también reexportado por `core.async`)
para bucles periódicos no bloqueantes:

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;
mount core.time.Instant;

async fn heartbeat() using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    loop {
        let _fired_at: Instant = ticker.tick().await;
        Logger.info("still alive");
    }
}
```

`TimerInterval.tick().await` devuelve el plazo `Instant` en el que se disparó
el tick y avanza el siguiente plazo en `period`. Usa
`TimerInterval.immediate(period)` si el primer tick debe dispararse de
inmediato, y `ticker.reset()` para reiniciar la cadencia desde ahora.

### Manejo de ticks perdidos (`Interval` bloqueante) {#handling-missed-ticks-blocking-interval}

Al ejecutar un hilo bloqueante dedicado —o cuando necesites saber exactamente
cuántos períodos transcurrieron mientras el bucle estaba ocupado— usa el
`Interval` bloqueante de `core.async.interval`. Su `tick()` es síncrono y
devuelve el número de períodos transcurridos (`Int`): `1` cuando está a tiempo,
o mayor que `1` cuando quien llama se retrasó.

No existe un definidor `set_missed_tick_behavior`; quien llama decide
directamente si omitir el retraso acumulado, reproducir cada período perdido o
reiniciar la cadencia con `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 a tiempo, >1 con retraso
        if elapsed > 1 {
            // Omitir el retraso (atender una vez), reproducir `elapsed` ticks
            // en un bucle para event-sourcing o reiniciar desde ahora:
            ticker.reset();
        }
        poll_once();
    }
}
```

Para combinadores de flujos, `core.async.interval.{interval, interval_ms}`
devuelve un `AsyncInterval` que implementa `Stream<Item = ()>`.

### Ejecución concurrente de varias planificaciones {#running-several-schedules-concurrently}

```verum
mount core.async.timer.TimerInterval;
mount core.context.standard.Logger;

async fn scheduler() using [Logger] {
    let mut fast = TimerInterval.new(500.millis());
    let mut slow = TimerInterval.new(10.secs());
    let mut hourly = TimerInterval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Con una señal de parada {#with-a-stop-signal}

```verum
mount core.async.timer.{TimerInterval, sleep};
mount core.base.memory.Shared;
mount core.context.standard.Logger;
mount core.sync.{AtomicBool, MemoryOrdering};

async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = TimerInterval.new(1.secs());
    while !stop.get().load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await      => do_work().await,
            _ = sleep(50.millis()).await => continue,   // comprobación rápida del indicador
        }
    }
}
```

### Temporizadores con jitter {#jittered-timers}

Las estampidas (*thundering herds*: muchos clientes recargando en el mismo
instante) sobrecargan los servidores aguas abajo. Añade jitter aleatorio
alrededor del intervalo base:

```verum
mount core.async.timer.sleep;
mount core.context.standard.{Logger, Random};

async fn reload_with_jitter() using [Logger, Random] {
    loop {
        // 30s ± 5s de jitter
        let delay_ms = 30_000 + Random.int_range(-5_000, 5_000);
        sleep(delay_ms.millis()).await;
        reload_config().await;
    }
}
```

### Planificaciones cron {#cron-schedules}

`core.time.cron` (también reexportado desde `core.time`) proporciona un
analizador y evaluador cron POSIX de 5 campos (`CronExpr`, `CronError`). Los
campos son `minute hour day-of-month month day-of-week`, con soporte para `*`,
literales, `a-b`, `a-b/s`, `*/s`, listas separadas por comas, `JAN..DEC` y
`SUN..SAT` sin distinguir mayúsculas/minúsculas, y semántica estándar OR de
vixie-cron cuando tanto el día del mes como el día de la semana están
restringidos.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Ejecuta `task` en cada disparo de una expresión cron UTC de 5 campos.
async fn run_cron<F: Future<Output = ()>>(
    spec: &Text,
    task: fn() -> F,
) -> Result<(), CronError>
    using [Clock]
{
    let cron = CronExpr.parse(spec)?;
    loop {
        let now_unix = Clock.system_time().timestamp();
        let next_unix = cron.next_after_unix(now_unix)?;
        let wait_secs = next_unix - now_unix;
        if wait_secs > 0 {
            sleep(Duration.secs(wait_secs)).await;
        }
        task().await;
    }
}

// Ejemplo: cada 5 minutos en horario laboral entre semana (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` descompone segundos Unix en UTC sin consultas a bases de
datos de zonas horarias; desplaza `after_unix` según tu desfase UTC local si tu
planificación se define en hora local. `core.time` también incluye
`Rfc3339Time` (`core.time.rfc3339`) para analizar y formatear marcas temporales
ISO 8601 / RFC 3339, y `core.time.julian` para aritmética de calendario en días
julianos.

### Planificación de alta precisión {#high-precision-scheduling}

Para plazos inferiores al milisegundo, la resolución del temporizador del SO es
demasiado gruesa. Usa un bucle de espera activa (*spin loop*) basado en
`Instant` en ráfagas cortas:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

No ejecutes un bucle de espera activa en un trabajador compartido del ejecutor
asíncrono —mata de inanición a otras tareas. Descárgalo en un hilo dedicado con
`core.async.task.spawn_blocking`.

### Gestión de muchos plazos independientes {#managing-many-independent-deadlines}

Cuando un único planificador rastrea cientos o miles de plazos independientes
(como tiempos límite por conexión o colas de reintentos), almacena un registro
con nombre que implemente `Ord` en un montículo mínimo usando
`core.collections.heap.{BinaryHeap, Reverse}` (las tuplas no implementan `Ord`
y el campo interno de `Reverse` es privado — extráelo con `into_inner()`) y
arma un único `sleep_until` para la entrada más temprana:

```verum
mount core.async.timer.sleep_until;
mount core.base.ordering.Ordering;
mount core.collections.heap.{BinaryHeap, Reverse};
mount core.time.Instant;

@derive(PartialEq, Eq)
type ScheduledTask is {
    deadline: Instant,
    task_id: Int,
};

implement Ord for ScheduledTask {
    fn cmp(&self, other: &ScheduledTask) -> Ordering {
        match self.deadline.cmp(&other.deadline) {
            Ordering.Equal => self.task_id.cmp(&other.task_id),
            ord            => ord,
        }
    }
}

async fn drain_deadlines(mut queue: BinaryHeap<Reverse<ScheduledTask>>) {
    while let Maybe.Some(entry) = queue.pop() {
        let task = entry.into_inner();
        sleep_until(task.deadline).await;
        fire_timeout(task.task_id).await;
    }
}
```

Insertar un nuevo plazo y extraer el siguiente plazo vencido tienen ambos coste
`O(log n)`, sin lanzar una tarea de temporizador por cada elemento pendiente.

### Véase también {#see-also}

- **[time](/es/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/es/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/es/docs/cookbook/nursery)** — si tu planificación lanza
  tareas hijas.

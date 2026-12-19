---
title: "Programación de tareas con `Interval`"
description: "Programación basada en ticks, recurrencia tipo cron y jitter."
locale: "es"
canonicalId: "cookbook/scheduler"
canonicalSha256: "ec4f7b9df97d99a4"
slug: "/es/docs/cookbook/scheduler"
---

# Programación con `Interval` {#scheduling-with-interval}

El trabajo periódico — latidos (heartbeats), sondeo, volcado de métricas — se
construye sobre `Interval`.

### Bucle básico de ticks {#basic-tick-loop}

```verum
mount core.async.*;
mount core.time.*;

async fn heartbeat() using [Logger] {
    let mut ticker = Interval.new(1.secs());
    loop {
        ticker.tick().await;
        Logger.info(&"still alive");
    }
}
```

`ticker.tick().await` devuelve un `Instant`: el momento en que se disparó el
tick. El intervalo es preciso: si `tick().await` llega con 50 ms de retraso,
el siguiente tick seguirá disparándose según el calendario previsto (no 50 ms
más tarde).

### Comportamiento de «recuperación de ticks perdidos» {#catch-up-on-missed-ticks-behaviour}

:::caution{title="No implementado"}
`MissedTickBehavior` y `set_missed_tick_behavior` no existen —
comprobado, no estimado: cero apariciones en el árbol de código. `Interval` es real
(`core/async/interval.vr:69`) con `new(period)` y `tick()`, pero el
comportamiento no es configurable. Lo que hace en su lugar es INFORMAR: `tick()`
devuelve el número de periodos transcurridos desde el último — «normalmente 1, pero
puede devolver más si quien llama fue lento y perdió uno o más ticks» — para que
quien llama decida si recuperarlos o saltarlos.

```verum
let mut ticker = Interval.new(100.millis());
let missed = ticker.tick();           // 1 si va a tiempo, >1 si va atrasado
if missed > 1 { /* salta el retraso o reprodúcelo: tú decides */ }
```

La tabla siguiente muestra la forma que tendría una política configurable.
:::

```verum
let mut ticker = Interval.new(100.millis());
ticker.set_missed_tick_behavior(MissedTickBehavior.Skip);
```

| `MissedTickBehavior` | Qué ocurre si se pierden varios ticks |
|---|---|
| `Burst` | dispara todos los ticks perdidos uno tras otro |
| `Delay` | omite los perdidos y reinicia desde ahora |
| `Skip` (predeterminado) | omite los perdidos y mantiene el calendario original |

Elige `Burst` para *event-sourcing* donde cada tick importa; `Skip` para
actualizaciones de estado donde importa más la frescura que el recuento.

### Ejecutar varias programaciones de forma concurrente {#running-several-schedules-concurrently}

```verum
async fn scheduler() using [Logger] {
    let mut fast = Interval.new(500.millis());
    let mut slow = Interval.new(10.secs());
    let mut hourly = Interval.new(1.hours());

    loop {
        select {
            _ = fast.tick().await   => handle_fast().await,
            _ = slow.tick().await   => handle_slow().await,
            _ = hourly.tick().await => handle_hourly().await,
        }
    }
}
```

### Con señal de parada {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // comprobación rápida del indicador
        }
    }
}
```

### Temporizadores con jitter {#jittered-timers}

Las estampidas (*thundering herds*: muchos clientes recargando al mismo
tiempo) perjudican a los servidores de destino. Añade jitter:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 segundos de jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, no `milliseconds`
        reload_config().await;
    }
}
```

### Recurrencia tipo cron {#cron-like-recurrence}

La biblioteca estándar no incluye un analizador completo de cron, pero para
casos sencillos:

```verum
/// Ejecuta `task` cada día a las HH:MM (hora local).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` tiene UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. No existe `next_at`,
        // y `core/time` no incluye ningún tipo de calendario — ni `Date`
        // ni `DateTime` — así que «la próxima HH:MM» es aritmética que haces
        // tú mismo sobre el segundo epoch, incluidas las cuestiones de
        // desplazamiento local y horario de verano (DST) que la stdlib no resuelve.
        let now  = Clock.system_time();
        let secs = now.timestamp();
        let today_midnight = secs - (secs % 86_400);          // UTC
        let mut target = today_midnight + hour * 3600 + minute * 60;
        if target <= secs { target = target + 86_400; }
        let wait = Duration.secs(target - secs);
        sleep(wait).await;
        task().await;
    }
}
```

### Programación de alta precisión {#high-precision-scheduling}

Para programación por debajo del milisegundo, `Interval` no es ideal debido a
la resolución del temporizador del sistema operativo. Usa bucles activos basados
en `Instant` en ráfagas cortas:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

No hagas esto en un ejecutor compartido: bloquea al trabajador. Dedica un hilo
(`spawn_blocking`).

### Ruedas de temporizadores {#timer-wheels}

Si necesitas miles de plazos independientes (por ejemplo, temporizadores de
retransmisión TCP), consulta `time.TimerWheel` (nivel de biblioteca):
inserción y expiración en O(1) en lugar de O(n) por temporizador.

### Véase también {#see-also}

- **[time](/es/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/es/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, etc.
- **[Nursery](/es/docs/cookbook/nursery)** — si tu programación genera
  tareas.

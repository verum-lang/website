---
title: "Agendando tarefas com `Interval`"
description: "Agendamento baseado em ticks, recorrência estilo cron e jitter."
locale: "pt-br"
canonicalId: "cookbook/scheduler"
canonicalSha256: "29ff9edf99ca477d"
slug: "/pt-br/docs/cookbook/scheduler"
---

# Agendando com `Interval` {#scheduling-with-interval}

Trabalho periódico — heartbeats, polling, envio em lote de métricas — é construído sobre
`Interval`.

### Laço básico de ticks {#basic-tick-loop}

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

`ticker.tick().await` retorna um `Instant` — o momento em que o tick
disparou. O intervalo é preciso: se `tick().await` atrasar 50 ms,
o próximo tick ainda dispara no horário programado (não 50 ms depois).

### Comportamento de "alcançar ticks perdidos" {#catch-up-on-missed-ticks-behaviour}

`Interval` (`core.async.interval`) fornece `Interval.new(period)`,
`Interval.immediate(period)`, `tick()`, `period()` e `reset()`. Não há um
configurador de política de ticks perdidos (`set_missed_tick_behavior` não
existe). Em vez disso, `tick()` informa quantos períodos decorreram desde o tick
anterior — `1` quando no horário, ou maior que `1` quando o chamador ficou atrasado — para
que o chamador escolha diretamente entre pular o acúmulo, reproduzir cada período
perdido ou reiniciar a cadência a partir de agora:

```verum
let mut ticker = Interval.new(100.millis());
let elapsed = ticker.tick();    // 1 quando no horário, >1 quando atrasado
if elapsed > 1 {
    // Pula o acúmulo (padrão ao tratar uma vez), reproduz `elapsed` ticks
    // em um laço para event-sourcing, ou reinicia o agendamento a partir de agora:
    ticker.reset();
}
```

### Executando vários agendamentos simultaneamente {#running-several-schedules-concurrently}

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

### Com sinal de parada {#with-stop-signal}

```verum
async fn run_until_stop(stop: Shared<AtomicBool>) using [Logger] {
    let mut ticker = Interval.new(1.secs());
    while !stop.load(MemoryOrdering.Acquire) {
        select {
            _ = ticker.tick().await => do_work().await,
            _ = sleep(50.millis()).await => continue,     // verificação rápida da flag
        }
    }
}
```

### Temporizadores com jitter {#jittered-timers}

Tempestades sincronizadas / thundering herds (muitos clientes recarregando no mesmo instante) fazem mal
para servidores downstream. Adicione jitter:

```verum
async fn reload_with_jitter() using [Logger, Random] {
    let base = 30.secs();
    loop {
        // ±5 segundos de jitter
        let jitter_ms = Random.int_range(-5000, 5000);
        sleep(base + jitter_ms.millis()).await;   // `millis`, não `milliseconds`
        reload_config().await;
    }
}
```

### Recorrência estilo cron {#cron-like-recurrence}

A biblioteca padrão não inclui um parser completo de cron, mas para casos simples:

```verum
/// Executa `task` todos os dias às HH:MM (horário local).
async fn daily_at(hour: Int, minute: Int, task: fn() -> Future<()>)
    using [Clock]
{
    loop {
        // `SystemTime` possui UNIX_EPOCH / checked_add / checked_sub /
        // duration_since / duration_since_epoch / elapsed /
        // from_timestamp / from_timestamp_millis / now / timestamp /
        // timestamp_millis / timestamp_nanos. Não existe `next_at`,
        // e `core/time` não traz nenhum tipo de calendário — sem `Date`,
        // sem `DateTime` — portanto "o próximo HH:MM" é uma aritmética que
        // você mesmo faz sobre os segundos de epoch, incluindo as questões de
        // fuso local e horário de verão que a stdlib não responde por você.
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

### Agendamento de alta precisão {#high-precision-scheduling}

Para agendamentos submilissegundo, `Interval` não é o ideal — resolução do temporizador
do SO. Use spin-loops baseados em `Instant` em rajadas curtas:

```verum
fn spin_until(deadline: Instant) {
    while Instant.now() < deadline { spin_hint(); }
}
```

Não faça isso em um executor compartilhado — isso bloqueia o worker. Dedique
uma thread (`spawn_blocking`).

### Timer wheels {#timer-wheels}

Se você precisar de milhares de prazos independentes (por exemplo, temporizadores de
retransmissão TCP), veja `time.TimerWheel` (nível de biblioteca):
inserção e expiração em O(1) em vez de O(n) por temporizador.

### Veja também {#see-also}

- **[time](/pt-br/docs/stdlib/time)** — `Duration`, `Instant`, `Interval`.
- **[async → timers](/pt-br/docs/stdlib/async#timers)** — `sleep`,
  `timeout`, etc.
- **[Nursery](/pt-br/docs/cookbook/nursery)** — se o seu agendamento dispara
  tarefas.

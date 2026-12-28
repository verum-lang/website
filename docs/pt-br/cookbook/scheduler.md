---
title: "Agendando tarefas com intervalos e cron"
description: "Temporizadores periódicos (TimerInterval, Interval, AsyncInterval), agendamentos cron, jitter e heaps de prazos."
locale: "pt-br"
canonicalId: "cookbook/scheduler"
canonicalSha256: "4aee94645c31b278"
slug: "/pt-br/docs/cookbook/scheduler"
---

# Agendando tarefas com intervalos e cron {#scheduling-work-with-intervals-and-cron}

Trabalho periódico — heartbeats, polling, envio em lote de métricas e
agendamentos no estilo calendário — baseia-se em três primitivas de temporizador em
`core.async` além de expressões cron POSIX de 5 campos em `core.time.cron`:

| Primitiva | Módulo | API de tick | Use quando |
|---|---|---|---|
| `TimerInterval` | `core.async.timer` | `async fn tick(&mut self) -> Instant` | Laços assíncronos e ramificações de `select`. |
| `Interval` | `core.async.interval` | `fn tick(&mut self) -> Int` (bloqueante) | Threads dedicadas ou laços bloqueantes que inspecionam períodos perdidos. |
| `AsyncInterval` | `core.async.interval` | `Stream<Item = ()>` (`interval(period)`) | Pipelines de fluxo (combinadores `StreamExt`). |
| `CronExpr` | `core.time.cron` | `parse(&Text)` + `next_after_unix(Int)` | Agendamentos recorrentes baseados no relógio de parede. |

## Início rápido {#quick-start}

Analise uma expressão cron POSIX de 5 campos com `CronExpr.parse` e calcule
timestamps agendados consecutivos com `next_after_unix`:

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

### Laço assíncrono básico de ticks {#basic-async-tick-loop}

Use `TimerInterval` (`core.async.timer`, também reexportado por
`core.async`) para laços periódicos não bloqueantes:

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

`TimerInterval.tick().await` retorna o prazo `Instant` no qual
o tick disparou e avança o próximo prazo em `period`. Use
`TimerInterval.immediate(period)` se o primeiro tick dever disparar
imediatamente e `ticker.reset()` para reiniciar a cadência a partir de agora.

### Lidando com ticks perdidos (`Interval` bloqueante) {#handling-missed-ticks-blocking-interval}

Ao executar uma thread bloqueante dedicada — ou quando precisar saber
exatamente quantos períodos decorreram enquanto o laço estava ocupado — use o
`Interval` bloqueante de `core.async.interval`. Seu `tick()` é
síncrono e retorna o número de períodos decorridos (`Int`): `1`
quando no horário, ou maior que `1` quando o chamador ficou atrasado.

Não há um configurador `set_missed_tick_behavior`; o chamador decide
diretamente se deve ignorar um atraso acumulado, reproduzir cada período perdido ou
reiniciar a cadência com `reset()`:

```verum
mount core.async.interval.Interval;

fn run_blocking_poller() {
    let mut ticker = Interval.new(100.millis());
    loop {
        let elapsed = ticker.tick();    // 1 quando no horário, >1 quando atrasado
        if elapsed > 1 {
            // Ignore o atraso (trate uma vez), reproduza `elapsed` ticks em um laço
            // para event-sourcing, ou reinicie o agendamento a partir de agora:
            ticker.reset();
        }
        poll_once();
    }
}
```

Para combinadores de fluxo, `core.async.interval.{interval, interval_ms}`
retorna um `AsyncInterval` que implementa `Stream<Item = ()>`.

### Executando vários agendamentos simultaneamente {#running-several-schedules-concurrently}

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

### Com um sinal de parada {#with-a-stop-signal}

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
            _ = sleep(50.millis()).await => continue,   // verificação rápida da flag
        }
    }
}
```

### Temporizadores com jitter {#jittered-timers}

Efeitos manada (muitos clientes recarregando no mesmo instante) sobrecarregam
servidores downstream. Adicione jitter aleatório em torno do intervalo base:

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

### Agendamentos cron {#cron-schedules}

`core.time.cron` (também reexportado por `core.time`) fornece um analisador e
avaliador cron POSIX de 5 campos (`CronExpr`, `CronError`). Os campos são
`minute hour day-of-month month day-of-week`, com suporte a `*`, literais,
`a-b`, `a-b/s`, `*/s`, listas separadas por vírgula, `JAN..DEC` e `SUN..SAT`
sem distinção entre maiúsculas e minúsculas, além da semântica OR padrão do
vixie-cron quando tanto `day-of-month` quanto `day-of-week` estão restringidos.

```verum
mount core.async.future.Future;
mount core.async.timer.sleep;
mount core.context.standard.Clock;
mount core.time.{CronError, CronExpr, Duration};

/// Executa `task` a cada disparo de uma expressão cron UTC de 5 campos.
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

// Exemplo: a cada 5 minutos durante o horário comercial em dias úteis (UTC)
// run_cron(&"*/5 8-18 * * MON-FRI", || sync_metrics()).await?;
```

`next_after_unix` decompõe segundos Unix em UTC sem consultas a bancos de
dados de fuso horário; desloque `after_unix` pelo seu deslocamento UTC local
se o seu agendamento estiver definido em horário local. `core.time` também inclui
`Rfc3339Time` (`core.time.rfc3339`) para analisar e formatar timestamps
ISO 8601 / RFC 3339, e `core.time.julian` para aritmética de calendário em dias julianos.

### Agendamento de alta precisão {#high-precision-scheduling}

Para prazos abaixo de um milissegundo, a resolução do temporizador do sistema operacional é grosseira demais.
Use um laço de espera ativa baseado em `Instant` em rajadas curtas:

```verum
mount core.intrinsics.platform.spin_hint;
mount core.time.Instant;

fn spin_until(deadline: Instant) {
    while Instant.now() < deadline {
        spin_hint();
    }
}
```

Não execute um laço de espera ativa em um worker compartilhado do executor assíncrono — ele causa inanição
em outras tarefas. Descarregue-o para uma thread dedicada com
`core.async.task.spawn_blocking`.

### Gerenciando muitos prazos independentes {#managing-many-independent-deadlines}

Quando um único agendador rastreia centenas ou milhares de prazos
independentes (como timeouts por conexão ou filas de retentativa), armazene
um registro nomeado que implementa `Ord` em um min-heap usando
`core.collections.heap.{BinaryHeap, Reverse}` (tuplas não implementam
`Ord`, e o campo interno de `Reverse` é privado — extraia-o com
`into_inner()`) e arme um único `sleep_until` para a entrada mais próxima:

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

Inserir um novo prazo e extrair o próximo prazo vencido são ambos
`O(log n)`, sem iniciar uma tarefa de temporizador por item pendente.

### Veja também {#see-also}

- **[time](/pt-br/docs/stdlib/time)** — `Duration`, `Instant`, `SystemTime`,
  `CronExpr`, `Rfc3339Time`.
- **[async → timers](/pt-br/docs/stdlib/async#timers)** — `sleep`,
  `sleep_until`, `timeout`, `TimerInterval`, `Debounce`, `Throttle`.
- **[Nursery](/pt-br/docs/cookbook/nursery)** — se o seu agendamento iniciar
  tarefas filhas.

---
sidebar_position: 2
title: Tempo
description: "Duration, Instant, SystemTime, RFC 3339, cron, análise de duração e Dia Juliano — tempo monotônico e de relógio de parede."
status: partial
status_detail: "Testes de conformidade do interpretador passam para duration_parse, system_time, rfc3339, interval e cron (stable); duration, julian, stopwatch, instant e mod possuem cobertura parcial medida sob o interpretador, enquanto a paridade nativa AOT é rastreada separadamente."
locale: "pt-br"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/pt-br/docs/stdlib/time"
---

# `core.time` — Durações, instantes e calendários {#core-time-durations-instants-calendars}

Tempo monotônico (`Instant`), tempo de relógio de parede (`SystemTime`), durações
com sinal em nanossegundos (`Duration`), carimbos de data/hora RFC 3339,
agendamento crontab POSIX, análise de durações legíveis por humanos e conversões
de Dia Juliano.
`core.time` fica no **Anel 2 (`data`)**; temporizadores repetitivos (`Interval` e
`AsyncInterval`) residem em [`core.async.interval`](/pt-br/docs/stdlib/async#timers)
(Anel 3) porque `AsyncInterval` implementa `Stream`.

| Arquivo | Conteúdo |
|---|---|
| `duration.vr` | `Duration` — intervalo de tempo com sinal em nanossegundos + construtores pós-fixados em `Int` |
| `duration_parse.vr` | Analisador de string de duração legível por humanos (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — ponto monotônico no tempo |
| `stopwatch.vr` | `Stopwatch` — cronômetro monotônico pausável (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, auxiliares de época Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Analisador e formatador de carimbos de data/hora RFC 3339 |
| `cron.vr` | Analisador crontab POSIX de 5 campos e agendador do próximo disparo |
| `julian.vr` | Conversões Dia Juliano ↔ Unix / Gregoriano (Richards 1998) |
| `mod.vr` | Espaço de nomes `Time` + reexportações |

## Início rápido {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### Escolhendo um tipo de tempo {#choosing-a-time-type}

| Necessidade | Use | Garantia de relógio |
|---|---|---|
| Intervalo de tempo, timeout ou delta aritmético | `Duration` (`core.time`) | Nanossegundos com sinal (`Int`); analise strings legíveis por humanos com `core.time.duration_parse.parse` |
| Medir latência decorrida ou prazos | `Instant` / `Stopwatch` | Monotônico — nunca retrocede em ajustes de NTP/horário de verão |
| Carimbo de relógio de parede para logs ou armazenamento | `SystemTime` / `core.time.rfc3339` | UTC civil / época Unix; pode ajustar na sincronização do relógio |
| Agendamento de calendário recorrente (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Cálculo puro do próximo disparo em crontab POSIX de 5 campos em UTC |
| Datas históricas / `julianday` do SQLite | `core.time.julian` | Gregoriano proléptico ↔ Dia Juliano / Dia Juliano Modificado |
| Fluxo assíncrono de ticks periódicos | [`core.async.interval`](/pt-br/docs/stdlib/async#timers) | Implementa `Stream` em executores assíncronos do Anel 3 |

## Status dos módulos {#module-status}

Cada módulo `core.time.*` possui um status explícito de conformidade — mesmo
contrato de [`core.base`](./base.md#module-status) e
[`core.collections`](./collections.md#module-status). A linha de status é
a tabela-verdade sobre a API pública do módulo exercitada por
`core-tests/time/<module>/` tanto no Nível 0 (interpretador) quanto no Nível 1
(AOT). Divergência entre níveis é, por si só, uma falha de teste.

| Status | Significado |
|---|---|
| **complete** | Tudo o que **stable** exige, além do patamar de cobertura que o inventário de conformidade define para sua nota máxima: leis algébricas fixadas por testes de propriedade, integração entre módulos da stdlib verificada e achados de auditoria do módulo integrados ou encaminhados. Um módulo **stable** é promovido a **complete** quando esses itens são concluídos — os dois termos não são sinônimos. |
| **stable** | Todo método público testado em conformidade sob interpretador + AOT; leis algébricas fixadas. |
| **partial** | Subconjunto estável; restante bloqueado por defeitos a montante, documentados por módulo. |
| **regression-only** | Testes bloqueados por defeitos no nível da linguagem (remapeamento de id de função em chamadas auxiliares entre módulos, resolução de `monotonic_nanos` guiada por arquivo, …). |
| **undocumented** | Instantâneo a partir do código-fonte; ainda sem marcação de conformidade em tempo de execução. |
| **unverified** | A suíte de conformidade não foi executada contra este módulo, portanto nada em sua linha é uma medição. Distinto de **undocumented**: o módulo ESTÁ roteado em `core-tests/`, mas nenhum resultado foi registrado desde a verificação de atividade que passou a exigi-lo. |

| Módulo | Status | Suíte de conformidade |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — construtores/acessores baseados em registros, decomposição com sinal, saída Debug negativa e a proteção de multiplicação `Int.MIN × -1` possuem cobertura de regressão. Ordenação de registros e `d / Int` no pipeline de testes permanecem limitações conhecidas. Revalidação nativa mais ampla está pendente. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — passa sob o interpretador e cobre análise de duração legível por humanos e ISO 8601 junto com caminhos de erro estruturados; validação mais ampla de paridade AOT permanece rastreada. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` e `Time.monotonic` usam `core.intrinsics.runtime.time.monotonic_nanos`. Aritmética com sinal, verificações de tempo decorrido e viagens de ida e volta de registros passam sob o interpretador; casos de borda de saturação e ordenação de registros permanecem rastreados separadamente. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` multiplataforma respaldado por `monotonic_nanos` e `Duration`, cobrindo `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` e `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` com sinal normalizados por transporte preservando `nanos ∈ [0, 1e9)`, semântica de linha do tempo com sinal em que `Maybe.None` sinaliza estouro de `Int64` enquanto carimbos pré-época permanecem válidos (consistente com `from_timestamp(-100)`), e entradas negativas normalizadas por piso em `from_timestamp_millis`. Ordenação de registros permanece uma limitação conhecida. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — cobertura do interpretador inclui formatação UTC e com deslocamento, divisão euclidiana de dias pré-1970 e análise de ida e volta. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — cobertura do interpretador inclui a semântica de piso de `decompose` e alinhamento de minutos para instantes antes da época. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — conversões puras de calendário `Int`/`Float` passam sob o interpretador e cobrem quase todos os casos sob AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — controles focados do interpretador cobrem durações de pausa negativas, viagens de ida e volta de construtor/acessor de relógio ao vivo e enquadramento monotônico/`Instant`; casos de borda de formatação permanecem rastreados separadamente. |

Cobertura do interpretador e cobertura nativa são separadas. As auditorias por módulo
registram verificações nativas pendentes, incluindo caminhos de fatia de bytes e despacho de métodos.
Um resultado `stable` no interpretador não estabelece paridade AOT; a promoção para
`complete` exige a cobertura definida na [convenção de status](./status-convention.md).

A tabela de status é a verdade de tempo de execução, não a anotação `lifecycle`
do arquivo: `lifecycle: Lifecycle.Definition` em `@arch_module(...)` é a
declaração de ciclo de vida do módulo-fonte, enquanto a tabela acima registra o que o
tempo de execução entrega atualmente. Quando os dois divergem, a tabela é a fonte da
verdade para os chamadores.

---

## `Duration` {#duration}

Intervalo de tempo com resolução de nanossegundos.

### Construção {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Construtor | Alias curto | Significado |
|---|---|---|
| `Duration.zero()` | — | Duração de comprimento zero (`0 ns`) |
| `Duration.max_value()` | — | Duração máxima representável com sinal (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanossegundos (com sinal) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` microssegundos (com sinal) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milissegundos (com sinal) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` segundos (com sinal) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minutos (com sinal) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` horas (com sinal) |
| `Duration.from_days(n)` | — | `n` dias de 24 horas (com sinal) |
| `Duration.from_weeks(n)` | — | `n` semanas de 7 dias (com sinal) |
| `Duration.from_secs_f64(f)` | — | Segundos fracionários truncados em direção a zero para nanossegundos |

`Duration` possui **sinal**, e todo construtor preserva o sinal:
`Duration.from_nanos(-1).as_nanos()` é `-1`, não zero. A subtração
mantém um resultado negativo em vez de limitar — recorra a
`saturating_sub` quando quiser limitar a zero. É isso que permite que
`duration_parse.parse(&Text.from("-15m"))` signifique quinze minutos
para trás, acompanhando Go, Java e C++ em vez de Rust.

`Duration.zero()` e `Duration.max_value()` são métodos estáticos (não há
constantes associadas `Duration.ZERO` nem `Duration.MAX`). Os construtores
curtos (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) delegam diretamente para a mesma representação que seus equivalentes
`from_*`.

### Açúcar sintático em literais (em qualquer inteiro) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// A família para em `hours` de propósito: ela espelha exatamente os
// construtores curtos da própria `Duration`, sem sinônimos. Para intervalos
// maiores, nomeie o construtor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspeção {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Aritmética {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// O escalonamento é por `Int`. Não há multiplicação por fator flutuante nem
// `saturating_div`: a divisão só pode falhar em um divisor zero, o que
// `checked_div` já informa.
```

Implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` e `Display` (e expõe `public nanos: Int` além das constantes de escala de unidade `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Todos os construtores puros de `Duration`, acessores de unidade, `is_zero()` e
métodos aritméticos `checked_*` / `saturating_*` são declarados como `pure fn`,
de modo que se compõem diretamente dentro de combinadores síncronos como
`Maybe.and_then` sem acionar um erro de restrição `excludes {Async}`.

---

## `Instant` — tempo monotônico {#instant-monotonic-time}

Sempre avança para a frente. Não é afetado por ajustes do relógio de parede (NTP, horário de verão,
alterações manuais de hora). Use para medir tempo decorrido.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // desde este instante
i.duration_since(earlier) -> Maybe<Duration>   // None se i < earlier
i.saturating_duration_since(earlier) -> Duration  // zero se i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // comparação
```

`Instant` implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` e `Display` (além de `Sub<Instant, Output = Duration>`).

Importe `core.base.protocols.Ord` para comparar dois instantes com `cmp`. Para
`early = Instant.from_nanos(17)` e `late = Instant.from_nanos(43)`,
`early.cmp(&late)` retorna `Ordering.Less`. Inverter os argumentos retorna
`Ordering.Greater`. Comparar um instante consigo mesmo retorna `Ordering.Equal`.

### Medição típica {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — cronometragem monotônica pausável {#stopwatch}

Cronômetro monotônico multiplataforma que segue o mesmo padrão de declaração
única que `Instant` e `Duration`. As leituras do relógio delegam para
`core.intrinsics.runtime.time.monotonic_nanos`, e os intervalos decorridos retornam
valores canônicos de `Duration`. Implementa `Clone` e `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // criado em execução
Stopwatch.started() -> Stopwatch    // alias explícito para new()
Stopwatch.stopped() -> Stopwatch    // criado pausado em 0 ns

sw.start()                          // retoma (sem efeito se já estiver em execução)
sw.stop()                           // pausa, preservando o tempo decorrido acumulado
sw.reset()                          // zera o tempo decorrido e para
sw.restart()                        // zera o tempo decorrido e inicia imediatamente
sw.elapsed() -> Duration            // duração total acumulada + execução atual
sw.lap() -> Duration                // retorna o tempo decorrido e zera o contador (mantém estado de execução)
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — tempo de relógio de parede {#systemtime-wall-clock-time}

Vinculado ao tempo do mundo real. Sujeito a ajustes (NTP, horário de verão, segundos bissextos).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (função estática)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // segundos Unix inteiros
t.timestamp_millis() -> Int              // milissegundos Unix
t.timestamp_nanos() -> Int               // nanossegundos Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` é posterior a `self`
    | Overflow;                    // o intervalo não cabe em nanossegundos Int64

err.duration() -> Duration         // o intervalo retrocedido; zero para `Overflow`
```

`core.time.system_time` também exporta funções livres de conveniência para carimbos de data/hora Unix de relógio de parede: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` e `epoch_seconds()` (alias para `now_unix_s()`).

### Auxiliar de época Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Quando usar qual {#when-to-use-which}

| Necessidade | Use |
|---|---|
| Medir tempo decorrido | `Instant` |
| Cronometrar com pausa / retomada / voltas | `Stopwatch` |
| Agendar trabalho futuro | `Instant.now() + duration` |
| Carimbo de data/hora para logs, exibição ao usuário | `SystemTime` |
| Comparar com `mtime` do sistema de arquivos | `SystemTime` |
| Armazenar como registro persistente | `SystemTime` (converter para época UNIX) |

---

## Pausa (sleep) {#sleep}

```verum
Time.sleep(duration)                            // bloqueante
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // assíncrono (de core.async)
sleep_until(instant).await
```

---

## Intervalos repetitivos (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (`tick() -> Int` bloqueante) e `AsyncInterval` (`Stream` com `Item = ()`) residem em **`core.async.interval`** (Anel 3), não em `core.time`, porque `AsyncInterval` depende de `core.async.poll` e `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Veja **[`core.async` → Temporizadores e intervalos](/pt-br/docs/stdlib/async#timers)** para a referência completa da API e a tabela de comparação entre `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` e `core.async.stream.StreamInterval`.

---

## Espaço de nomes `Time` {#time-namespace}

Métodos estáticos de conveniência. O tempo de relógio de parede deliberadamente não está aqui:
ele é uma capacidade, acessada por meio do contexto `Clock`, não um método estático
que qualquer um possa chamar. Para um ponto monotônico, use `Instant.now()`.

```verum
Time.now() -> Duration                  // monotônico, desde a época
Time.monotonic() -> Int                 // nanossegundos brutos
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Intrínsecos de baixo nível {#low-level-intrinsics}

Estes intrínsecos `@requires_runtime` residem em `core.intrinsics.runtime.time`
(não reexportados a partir de `core.time`) e sustentam as APIs de nível mais
alto `Instant`, `SystemTime`, `Stopwatch` e `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / equivalente
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / equivalente
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Carimbos de data/hora para logs {#timestamps-for-logs}

Idioma comum — registrar o tempo absoluto e o tempo monotônico decorrido:

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — carimbos de data/hora ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Análise.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Formatação.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Gramática RFC 3339 completa com aritmética de datas civil-from-days de Howard Hinnant
(sem dependência externa de intrínsecos matemáticos). Separadores `T` / `Z` insensíveis
a maiúsculas e minúsculas, tolerância para espaço no lugar de `T`,
frações com precisão de nanossegundos (preenchidas/truncadas para 9 dígitos),
deslocamento preservado na análise e aplicado para deslocar `unix_seconds`
para UTC verdadeiro. `core.time.rfc3339` também exporta `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` e `diff_seconds`.
`Rfc3339Time` deriva `Eq`, `Clone` e `Debug`, e `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) implementa
`Display`, `Debug`, `PartialEq` e `Eq`. Segundos bissextos `:60` anteriores a 2012 são
aceitos na análise e reduzidos para `:59` na saída em segundos Unix.

## `cron` — avaliador de expressões crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Cronogramas malformados retornam `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implementando `Display`, `Debug`, `PartialEq` e `Eq`).

Analisa o crontab POSIX de 5 campos:

```
┌─── minuto (0-59)
│ ┌── hora (0-23)
│ │ ┌─ dia do mês (1-31)
│ │ │ ┌ mês (1-12; JAN-DEC)
│ │ │ │ ┌ dia da semana (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Todas as formas sintáticas (`*`, literal, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
aliases `JAN..DEC` / `SUN..SAT` insensíveis a maiúsculas e minúsculas e semântica OR
do vixie-cron quando tanto DOM quanto DOW são explicitamente restringidos
(o comportamento padrão do cron desde a reescrita de Paul Vixie em 1987).

`next_after_unix` usa agendamento por salto no campo mais grosso para reduzir
a varredura no pior caso de minuto a minuto para mês a mês
quando distante de uma correspondência. Um teto de busca de 8 anos protege contra
especificações patológicas que não admitem nenhum disparo.

---

## `duration_parse` — strings de duração legíveis por humanos {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // intervalo negativo
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Duas gramáticas reconhecidas:

| Forma | Exemplo | Observações |
|------|---------|-------|
| Estilo compacto Go | `1h30m`, `500ms`, `2h 30m` | espaço em branco tolerado; fracionário aceito |
| Duração ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | arquivos de configuração entre linguagens |

### Unidades suportadas {#supported-units}

| Unidade | Sufixo | Exemplo |
|------|--------|---------|
| nanossegundos | `ns` | `100ns` |
| microssegundos | `us` / `µs` | `250us` |
| milissegundos | `ms` | `500ms` |
| segundos | `s` | `30s` |
| minutos | `m` | `5m` |
| horas | `h` | `2h` |
| dias | `d` | `7d` |
| semanas | `w` | `1w` |

Usado em arquivos de configuração (`timeout = "30s"`), flags de CLI (`--interval 5m`)
e APIs de agendamento. Entradas maiores que `MAX_DURATION_INPUT_BYTES` (`256`)
são rejeitadas antes da análise. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implementa `Display`, `Debug`, `PartialEq` e `Eq`; erros de digitação aparecem como
`DurationParseError.UnknownUnit` em vez de assumirem um valor padrão silenciosamente.

## `julian` — Dia Juliano ↔ Unix / Gregoriano {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

Dia Juliano (JD) é a contagem contínua de dias desde o meio-dia UTC em
4713-01-01 a.C. (calendário juliano proléptico). As funções `julianday(...)` /
`strftime('%J', ...)` do SQLite armazenam carimbos de data/hora nessa
forma; cálculos astronômicos e de efemérides também a utilizam.

### Constantes de época {#epoch-constants}

| Constante | Valor | Referência |
|----------|-------|-----------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Base do Dia Juliano Modificado (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Escalas inteiras de dia (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` para `Float64`) |

### Superfície de conversão {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Os algoritmos são de Richards (*Mapping Time*, 1998). O caminho do número do dia
usa aritmética inteira; apenas a fração do horário do dia usa
`Float64` — a mantissa de 53 bits de `Float64` transporta resolução de milissegundos
sem perdas por ±80 milhões de anos em torno de 1970.

---

## Limitações conhecidas {#open-defects}

`Duration` possui sinal: `Duration.nanos(-1).as_nanos()` e
`Duration.from_nanos(-1).as_nanos()` retornam `-1`, e
`duration_parse.parse(&Text.from("-15m"))` aceita um intervalo negativo.
`duration_since` informa `Overflow` além do intervalo de nanossegundos `Int64`
em vez de dar a volta no resultado. As demais limitações estão listadas abaixo.

| Módulo | Limitação atual | Observações |
|---|---|---|
| `cron.vr` | Sem suporte a extensões do vixie-cron (`@hourly`/`W`/`L`/`#n`). | Apenas expressões crontab POSIX padrão de 5 campos são analisadas. |

## Veja também {#see-also}

- **[async → timers](/pt-br/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/pt-br/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/pt-br/docs/stdlib/sys)** — equivalentes de plataforma `clock_gettime` / libSystem.
- **[`stdlib/database`](/pt-br/docs/stdlib/database)** — SQLite nativo consome `julian` para carimbos de data/hora `julianday(...)` / `date(...)`.

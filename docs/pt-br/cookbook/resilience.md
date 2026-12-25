---
title: Timeouts, tentativas, circuit breakers e bulkheads
description: Padrões para falha graciosa diante de serviços remotos instáveis.
locale: "pt-br"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/pt-br/docs/cookbook/resilience"
---

# Resiliência {#resilience}

Cinco primitivas se compõem para formar clientes robustos:

- **Timeout** — desistir eventualmente.
- **Retry (nova tentativa)** — tentar novamente após backoff.
- **Circuit breaker** — parar de sobrecarregar um serviço indisponível.
- **Bulkhead** — isolar subsistemas com falha dos saudáveis.
- **Rate limiter** — limitar a frequência das requisições de saída.

Esta página mostra cada uma individualmente e, em seguida, como empilhá-las.

## 1. Timeouts {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` cancela o future interno se ele não tiver
concluído dentro de `duration` e retorna `Result<F.Output, TimeoutError>`.
O cancelamento é cooperativo — os próprios pontos de `.await` do future interno
são onde o cancelamento dispara.

### Propagação de prazo (deadline) {#deadline-propagation}

Um **deadline** é o instante absoluto até o qual toda uma cadeia de chamadas deve
terminar, em vez de um timeout renovado a cada chamada. Útil em cadeias de RPC:

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // enxerga o deadline
        let orders = fetch_orders(user.id).await?;  // enxerga o deadline
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

Um contexto `Deadline` distribui um único orçamento pelas chamadas aninhadas.
A chamada mais externa o define; toda chamada interna o respeita.

## 2. Nova tentativa com backoff exponencial {#2-retry-with-exponential-backoff}

Para operações assíncronas, use `core.async.backoff.Backoff` junto com
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

Para operações síncronas, a biblioteca padrão também fornece:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) e
  `retry_with_strategy(operation, options)` (além de `retry`, `retry_jittered`,
  `retry_linear` e `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  e `execute_with_retry_config(op, config)` para closures síncronas
  `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Prefira `Backoff.exponential_full_jitter` ou
`Backoff.exponential_decorrelated` (ou `RetryBackoff.ExponentialJitter`
para tentativas síncronas). Sem jitter, *N* clientes que falham no
mesmo instante tentarão novamente no mesmo instante, sobrecarregando o servidor.
Com jitter, cada cliente espalha sua nova tentativa pela janela.

### Predicado de nova tentativa {#retry-predicate}

Filtre erros para que falhas permanentes falhem rápido em vez de desperdiçar tentativas:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 4xx permanente / status sem nova tentativa
        _ => false,
    }
}
```

Respostas 4xx (exceto 429) normalmente indicam um bug permanente do chamador;
não tente novamente para elas.

## 3. Circuit breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reexportado de `core.async`)
muta sua máquina de estados em `is_call_allowed`, `record_success` e
`record_failure` (todos os três recebem `&mut self`). Envolva-o em
`Shared<Mutex<CircuitBreaker>>` ao compartilhá-lo entre tarefas e
libere o lock antes de qualquer `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Para handlers HTTP do Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
fornece um wrapper de middleware atômico livre de locks (`CircuitBreakerLayer.new(5, 30_000, 2)`
ou `CircuitBreakerLayer.default()`).

Máquina de estados:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N falhas
    Open --> HalfOpen: tempo de espera decorrido
    HalfOpen --> Closed: sucesso
    HalfOpen --> Open: falha
```

- **Closed**: chamadas fluem; falhas incrementam `failure_count`.
- **Open**: chamadas falham rápido até que `reset_timeout_ms` transcorra.
- **HalfOpen**: até `half_open_max_calls` chamadas de teste são admitidas;
  um sucesso retorna para **Closed**, enquanto qualquer falha abre novamente para **Open**.

Ajuste os limiares para corresponder ao seu SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
abre após cinco falhas, aguarda 30 s antes de entrar em **HalfOpen** e
admite uma chamada de teste por vez.

## 4. Bulkhead — isolamento {#4-bulkhead-isolation}

Um bulkhead é um limite de concorrência que impede que um subsistema
consuma todos os recursos. Use `core.async.semaphore.AsyncSemaphore` em
código assíncrono (`core.sync.semaphore.Semaphore` é a contraparte
que bloqueia a thread):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // máx. 20 chamadas de BD em andamento
let ai_sem = AsyncSemaphore.new(2);     // máx. 2 chamadas de IA (caras)

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` já gerencia seu estado compartilhado internamente e entrega
um `SemaphorePermit` RAII que devolve a permissão no drop. Sem
`ai_sem`, um pico de chamadas lentas de sumarização poderia deixar os handlers
de banco de dados sem recursos. Com ele, chamadas excedentes aguardam uma permissão enquanto o lado
do banco de dados permanece responsivo.

## 5. Limitador de taxa {#5-rate-limiter}

`RateLimiter` é um protocolo com um único método síncrono, e a
biblioteca padrão traz implementações concretas em `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` recebe primeiro a capacidade de rajada e
depois a taxa de reabastecimento, portanto "100/s com rajada de 10" é
`TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // o chamador escolhe a política de cadência
            Http.send(req).await
        }
    }
}
```

`try_admit` é estritamente uma decisão — ele nunca bloqueia, enfileira ou estaciona uma
tarefa. Quando o balde está vazio, retorna `RateDecision.NotNow(Duration)`
informando quanto tempo falta até o próximo token estar disponível, deixando você
escolher entre dormir (`sleep`), descartar carga ou falhar rápido com HTTP 429. Quando
compartilhado entre tarefas assíncronas, proteja o limitador com
`Shared<Mutex<TokenBucket>>` e libere o lock antes de `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` e
`SlidingWindow.new(limit, window_ms)` implementam o mesmo protocolo para
suavização de saída e contagem em janela deslizante; `KeyedRateLimiter` distribui
limitadores por chave.

## A pilha completa — compondo tudo {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Limita a taxa de cada tentativa (incluindo novas tentativas)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Timeout por tentativa envolvendo a chamada protegida pelo circuit breaker
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(Error.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

De dentro para fora: **circuit breaker → timeout por tentativa → nova tentativa → limite de taxa**.
Verificar o limitador de taxa a cada tentativa garante que tempestades de novas tentativas permaneçam
dentro do seu orçamento de saída. Colocar `timeout` ao redor de cada tentativa dá a
cada uma seu próprio orçamento; envolva o `loop` inteiro em `timeout`
quando precisar de um único deadline de ponta a ponta.

## O cancelamento coopera bem {#cancellation-plays-nicely}

Todas as cinco primitivas são cooperativas com o cancelamento estruturado
de Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// No timeout: ambas as chamadas são canceladas; sleeps, timeouts e novas tentativas
// honram o cancelamento no próximo ponto de .await.
```

## Observabilidade {#observability}

Emita telemetria de resiliência através do contexto padrão `Metrics`
(`core.context.standard.Metrics`):

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

Incremente um contador sempre que `try_admit` retornar `RateDecision.NotNow(_)`
ou uma nova tentativa disparar (`Metrics.increment("upstream.rate_limited")`), e
roteie `Metrics` para o exportador do seu painel (veja
[`stdlib/context`](/pt-br/docs/stdlib/context)).

## Testando código de resiliência {#testing-resilience-code}

Verifique as transições do breaker de forma determinística em testes unitários sem
tráfego de rede real:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

Para testes assíncronos de ponta a ponta, forneça implementações simuladas (stubs) de `Clock` e
`Http` por meio de `provide ... in { ... }` para que prazos e modos de falha
sejam reproduzíveis sem esperas em tempo de relógio real.

## Veja também {#see-also}

- **[`stdlib/async`](/pt-br/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — novas tentativas em requisições
  reais.
- **[TCP](/pt-br/docs/cookbook/tcp)** — para resiliência de sockets em nível mais baixo.
- **[Agendador](/pt-br/docs/cookbook/scheduler)** — composição de bulkhead no
  nível de tarefa.
- **[Desempenho](/pt-br/docs/guides/performance)** — resiliência vs. latência de
  cauda.

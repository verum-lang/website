---
title: Timeouts, retentativas, circuit breakers e bulkheads
description: Padrões para falha graciosa diante de serviços remotos instáveis — timeouts, backoff exponencial, circuit breakers, bulkheads e limitadores de taxa limitados por chave.
locale: "pt-br"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/pt-br/docs/cookbook/resilience"
---

# Resiliência {#resilience}

Cinco primitivas se compõem para formar clientes e serviços robustos:

- **Timeout** — desistir eventualmente.
- **Retry (retentativa)** — tentar novamente após backoff com jitter.
- **Circuit breaker** — parar de sobrecarregar um serviço a montante não saudável.
- **Bulkhead** — isolar subsistemas com falha dos saudáveis.
- **Rate limiter** — limitar a frequência de requisições de saída ou por cliente.

Esta página mostra cada primitiva individualmente e, em seguida, as empilha em conjunto.

## Início rápido {#quick-start}

Exercite diretamente as camadas integradas de contrapressão (*backpressure*) e
concorrência adaptativa do Verum sem dependências de rede externas:

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## Fronteira compartilhada de HTTP e tipo de erro {#shared-http-seam-and-error-type}

`core.context.standard` não distribui um contexto `Http` global; aplicações
normalmente declaram um `context Http` enxuto apoiado por `core.net.Http1Client`
em produção e um stub em memória nos testes, ao lado de um tipo soma de erro de domínio:

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. Timeouts {#1-timeouts}

`core.net.http.Response` armazena seu corpo em buffer antes de retornar, portanto
ler a carga (`resp.into_body()` ou `resp.body_bytes()`) é síncrono. Envolva a
própria chamada HTTP assíncrona em `core.async.timeout`:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` cancela o future interno caso ele não tenha
concluído dentro de `duration` e retorna `Result<F.Output, TimeoutError>`. O
cancelamento é cooperativo — ele dispara nos pontos `.await` do future interno.

### Propagação de prazos (*deadline*) {#deadline-propagation}

Um **prazo** (*deadline*) é o instante absoluto até o qual toda uma cadeia de
chamadas deve terminar, em vez de um novo timeout por chamada. Declare um
contexto `Deadline`, vincule um provedor concreto por meio da instrução
`provide` e leia o orçamento restante nas chamadas descendentes:

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // observa Deadline
    let orders = fetch_orders(user.id).await?;  // observa Deadline
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

Um contexto `Deadline` distribui um único orçamento entre chamadas aninhadas:
o manipulador mais externo o define com `provide`, e todo chamado descendente
respeita o que resta dele.

## 2. Retentativa com backoff exponencial {#2-retry-with-exponential-backoff}

Para operações assíncronas, combine `core.async.backoff.Backoff` com
`core.async.timer.sleep`:

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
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
`Backoff.exponential_decorrelated` (ou `RetryBackoff.ExponentialJitter` para
retentativas síncronas). Sem jitter, *N* clientes que falham no mesmo instante
tentam novamente em sincronia, amplificando a carga sobre um serviço a montante
em recuperação.

### Predicado de retentativa {#retry-predicate}

Filtre erros para que falhas permanentes falhem rápido em vez de queimar
retentativas:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 4xx permanente / status não passível de retentativa
        _ => false,
    }
}
```

Respostas 4xx (exceto `429`) geralmente indicam um erro permanente do
chamador; não tente novamente nesses casos.

## 3. Circuit breaker {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reexportado de `core.async`) sofre
mutação em sua máquina de estados em `is_call_allowed`, `record_success` e
`record_failure` (todos os três recebem `&mut self`). Envolva-o em
`Shared<Mutex<CircuitBreaker>>` ao compartilhar entre tarefas e libere o lock
antes de qualquer `.await`:

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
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

Para manipuladores HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
fornece um invólucro de middleware atômico livre de locks (`CircuitBreakerLayer.new(5, 30_000, 2)`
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
- **Open**: chamadas falham rápido até que `reset_timeout_ms` decorra.
- **HalfOpen**: até `half_open_max_calls` chamadas de teste são admitidas; um
  sucesso retorna para **Closed**, enquanto qualquer falha abre novamente para **Open**.

Inspecione o `CircuitState` atual do circuit breaker e o contador de falhas
consecutivas a qualquer momento via `breaker.state()` e `breaker.failure_count()`
(ou inspecione seus limiares configurados via `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` dispara após cinco falhas, aguarda
30 s antes de entrar em **HalfOpen** e admite uma chamada de teste por vez.

## 4. Bulkhead — isolamento {#4-bulkhead-isolation}

Um bulkhead é um limite de concorrência que impede que um subsistema lento deixe
subsistemas saudáveis sem recursos. Use `core.async.semaphore.AsyncSemaphore`
em código assíncrono (`core.sync.semaphore.Semaphore` é a contraparte que
bloqueia a thread):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` gerencia seu estado compartilhado internamente e entrega um
`SemaphorePermit` RAII que é liberado ao sair de escopo (`drop`). Isolar `db_sem`
(por exemplo, 20 permissões) de `ai_sem` (por exemplo, 2 permissões) garante que
um pico de chamadas lentas de sumarização não possa esgotar a concorrência do
banco de dados.

## 5. Limitador de taxa (*rate limiter*) {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) é um protocolo com um método
síncrono que retorna um `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Balde de fichas (*token bucket*), balde furado (*leaky bucket*) e janela deslizante de chave única {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` recebe primeiro a capacidade de rajada
e depois a taxa de reabastecimento, de modo que «100/s com rajada de 10» é
`TokenBucket.new(10_u64, 100_u64)`:

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // o chamador escolhe a política de cadenciamento
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` nunca bloqueia nem estaciona uma tarefa. Quando o balde está vazio,
ele retorna `RateDecision.NotNow(Duration)` para que os chamadores decidam se
dormem, descartam carga ou retornam HTTP `429`. Quando compartilhado entre tarefas
assíncronas, proteja o limitador com `Shared<Mutex<TokenBucket>>` e libere o
lock antes de `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` suaviza a saída para uma taxa constante
de drenagem, e `SlidingWindow.new(limit, window_ms)` impõe limites estritos de
janela deslizante em dois baldes sem rajadas acima de `limit`.

### Limitação de taxa limitada por chave com `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Para cotas por IP, por usuário ou por chave de API, `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) instancia de forma preguiçosa um limitador por
chave e limita a memória com um cache LRU `O(1)` (`DEFAULT_MAX_KEYS = 65_536`).

Construa-o com uma função construtora simples via
`KeyedRateLimiter.from_fn(builder, max_keys)` ou com um
`Heap<dyn LimiterFactory<L>>` encaixotado via `KeyedRateLimiter.new(factory)` /
`KeyedRateLimiter.with_max_keys(factory, max_keys)`:

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

Inspecione e gerencie a tabela de chaves ativas com:

| Método | Finalidade |
| --- | --- |
| `try_admit(key, cost, now)` | Admite ou rejeita `key`, construindo um limitador de forma preguiçosa e despejando a chave menos recentemente usada quando cheio. |
| `keys()` / `len()` | Número de chaves atualmente rastreadas. |
| `max_keys()` | Limite de capacidade LRU configurado (`DEFAULT_MAX_KEYS` é `65_536`). |
| `evictions()` | Contagem cumulativa `UInt64` de chaves despejadas por pressão de capacidade LRU. |
| `contains_key(&key)` | Verifica se `key` está atualmente em cache. |
| `remove(&key)` / `clear()` | Descarta explicitamente uma chave ou reinicia o cache (preservando `evictions()`). |

## A pilha completa — compondo tudo {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // Limita a taxa de cada tentativa (incluindo retentativas)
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
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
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

De dentro para fora: **circuit breaker → timeout por tentativa → retentativa → limitador de taxa**.
Verificar o limitador de taxa em cada tentativa mantém tempestades de
retentativas dentro do seu orçamento de saída. Envolver cada tentativa em
`timeout` dá a cada tentativa seu próprio orçamento; envolva o `loop` inteiro
em `timeout` quando precisar de um único prazo ponta a ponta.

## O cancelamento coopera bem {#cancellation-plays-nicely}

Todas as cinco primitivas cooperam com o cancelamento estruturado:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// No timeout: ambas as chamadas são canceladas de forma limpa em seu próximo ponto .await.
```

## Observabilidade {#observability}

Emita telemetria de resiliência por meio do contexto padrão `Metrics`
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
ou uma retentativa disparar (`Metrics.increment("upstream.rate_limited")`), e
monitore `limiters.evictions()` em `KeyedRateLimiter` para detectar saturação
de cardinalidade precocemente. Consulte [`stdlib/context`](/pt-br/docs/stdlib/context).

## Testando código de resiliência {#testing-resilience-code}

Verifique transições do circuit breaker de forma determinística em testes de
unidade sem tráfego de rede real:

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

Para testes assíncronos ponta a ponta, instale implementações stub de `Clock` e
`Http` com `provide Clock = mock_clock, Http = mock_http { ... }` (forma de
bloco de instrução) para que prazos e modos de falha sejam determinísticos sem
esperas em tempo real de relógio.

## Veja também {#see-also}

- **[`stdlib/async`](/pt-br/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — retentativas em requisições reais.
- **[Servidor HTTP](/pt-br/docs/cookbook/http-server)** — contrapressão no lado do servidor e camadas de middleware.
- **[TCP](/pt-br/docs/cookbook/tcp)** — resiliência em sockets de nível mais baixo.
- **[Escalonador](/pt-br/docs/cookbook/scheduler)** — composição de bulkheads no nível de tarefas.
- **[Desempenho](/pt-br/docs/guides/performance)** — resiliência vs. latência de cauda.

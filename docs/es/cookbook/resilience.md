---
title: "Timeouts, reintentos, interruptores de circuito y mamparos"
description: "Patrones para gestionar fallos de forma elegante frente a servicios remotos inestables."
locale: "es"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/es/docs/cookbook/resilience"
---

# Resiliencia {#resilience}

Cinco primitivas se componen para construir clientes robustos:

- **Tiempo de espera (timeout)** — desistir eventualmente.
- **Reintento (retry)** — volver a intentar tras un retroceso.
- **Interruptor de circuito (circuit breaker)** — dejar de bombardear un servicio degradado.
- **Mamparo (bulkhead)** — aislar los subsistemas que fallan de los que funcionan correctamente.
- **Limitador de tasa (rate limiter)** — limitar la frecuencia de las peticiones salientes.

Esta página muestra cada una por separado y luego cómo apilarlas.

## 1. Tiempos de espera (timeouts) {#1-timeouts}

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

`timeout(duration, future)` cancela el futuro interno si no ha finalizado
al cumplirse `duration` y devuelve `Result<F.Output, TimeoutError>`.
La cancelación es cooperativa: los propios puntos `.await` del futuro
interno son donde se dispara la cancelación.

### Propagación de plazos (deadlines) {#deadline-propagation}

Un **plazo (deadline)** es el instante absoluto en el que debe finalizar
toda una cadena de llamadas, en lugar de un tiempo de espera nuevo por
cada llamada. Resulta útil en cadenas RPC:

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
        let user = lookup_user(req.id).await?;      // ve el plazo
        let orders = fetch_orders(user.id).await?;  // ve el plazo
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

Un contexto `Deadline` distribuye un único presupuesto entre llamadas anidadas.
La llamada más externa lo establece; cada llamada interna lo respeta.

## 2. Reintentos con retroceso exponencial {#2-retry-with-exponential-backoff}

Para operaciones asíncronas, usa `core.async.backoff.Backoff` junto con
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

Para operaciones síncronas, la biblioteca estándar también proporciona:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`) y
  `retry_with_strategy(operation, options)` (además de `retry`, `retry_jittered`,
  `retry_linear` y `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  y `execute_with_retry_config(op, config)` para clausuras síncronas
  `fn() -> Result<T, Text>`.

### Jitter {#jitter}

Prefiere `Backoff.exponential_full_jitter` o
`Backoff.exponential_decorrelated` (o `RetryBackoff.ExponentialJitter`
para reintentos síncronos). Sin jitter, *N* clientes que fallen en el
mismo instante reintentarán todos en el mismo instante, saturando el
servidor. Con jitter, cada cliente distribuye su reintento a lo largo de
la ventana.

### Predicado de reintento {#retry-predicate}

Filtra los errores para que los fallos permanentes fallen rápido en lugar
de quemar reintentos:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 4xx permanente / estado no reintentable
        _ => false,
    }
}
```

Las respuestas 4xx (salvo 429) suelen indicar un error permanente del
invocador; no las reintentes.

## 3. Interruptor de circuito (circuit breaker) {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reexportado desde `core.async`)
muta su máquina de estados en `is_call_allowed`, `record_success` y
`record_failure` (los tres toman `&mut self`). Envuélvelo en
`Shared<Mutex<CircuitBreaker>>` al compartirlo entre tareas y libera el
cerrojo antes de cualquier `.await`:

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

Para manejadores HTTP de Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
proporciona un envoltorio de middleware atómico sin bloqueos (`CircuitBreakerLayer.new(5, 30_000, 2)`
o `CircuitBreakerLayer.default()`).

Máquina de estados:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N fallos
    Open --> HalfOpen: enfriamiento transcurrido
    HalfOpen --> Closed: éxito
    HalfOpen --> Open: fallo
```

- **Closed**: las llamadas fluyen; los fallos incrementan `failure_count`.
- **Open**: las llamadas fallan rápido hasta que transcurra `reset_timeout_ms`.
- **HalfOpen**: se admiten hasta `half_open_max_calls` llamadas de prueba;
  un éxito regresa a **Closed**, mientras que cualquier fallo vuelve a **Open**.

Ajusta los umbrales para que coincidan con tu SLO. `CircuitBreakerConfig.new(5, 30_000, 1)`
dispara el interruptor tras cinco fallos, espera 30 s antes de entrar en
**HalfOpen** y admite una llamada de prueba a la vez.

## 4. Mamparo (bulkhead): aislamiento {#4-bulkhead-isolation}

Un mamparo (bulkhead) es un límite de concurrencia que impide que un
subsistema consuma todos los recursos. Usa `core.async.semaphore.AsyncSemaphore`
en código asíncrono (`core.sync.semaphore.Semaphore` es su equivalente
bloqueante a nivel de hilo):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // máx. 20 llamadas a BD en vuelo
let ai_sem = AsyncSemaphore.new(2);     // máx. 2 llamadas a IA (costosas)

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

`AsyncSemaphore` ya gestiona internamente su estado compartido y entrega
un `SemaphorePermit` RAII que devuelve el permiso al descartarse. Sin
`ai_sem`, una ráfaga de llamadas lentas de resumen podría dejar sin
recursos a los manejadores de base de datos. Con él, las llamadas
excedentes esperan un permiso mientras el lado de base de datos sigue
respondiendo.

## 5. Limitador de tasa (rate limiter) {#5-rate-limiter}

`RateLimiter` es un protocolo con un único método síncrono, y la
biblioteca estándar incluye implementaciones concretas en
`core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` recibe primero la capacidad de
ráfaga y después la tasa de recarga, de modo que «100/s con una ráfaga de
10» es `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // quien llama elige la política de control de ritmo
            Http.send(req).await
        }
    }
}
```

`try_admit` es estrictamente una decisión: nunca bloquea, encola ni
aparca una tarea. Cuando el cubo está vacío, devuelve
`RateDecision.NotNow(Duration)` indicando cuánto falta hasta que el
siguiente token esté disponible, dejándote elegir si dormir, descartar
carga o fallar rápido con HTTP 429. Cuando se comparte entre tareas
asíncronas, protege el limitador con `Shared<Mutex<TokenBucket>>` y
libera el cerrojo antes de `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` y
`SlidingWindow.new(limit, window_ms)` implementan el mismo protocolo para
suavizado de salida y conteo por ventana deslizante; `KeyedRateLimiter`
distribuye limitadores por clave.

## La pila completa: componer todo {#the-full-stack-composing-everything}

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
        // Limitar la tasa en cada intento (incluidos los reintentos)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Tiempo de espera por intento envolviendo la llamada protegida por interruptor de circuito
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

De dentro hacia fuera: **interruptor de circuito → tiempo de espera por
intento → reintento → límite de tasa**. Comprobar el limitador de tasa en
cada intento garantiza que las tormentas de reintentos se mantengan
dentro de tu presupuesto de salida. Colocar `timeout` alrededor de cada
intento otorga a cada intento su propio presupuesto; envuelve todo el
`loop` en `timeout` en su lugar cuando necesites un único plazo de
extremo a extremo.

## La cancelación se integra limpiamente {#cancellation-plays-nicely}

Las cinco primitivas cooperan con la cancelación estructurada de Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Al vencer el timeout: ambas llamadas se cancelan; las esperas, tiempos de espera y
// reintentos respetan la cancelación en su siguiente punto .await.
```

## Observabilidad {#observability}

Emite telemetría de resiliencia a través del contexto estándar `Metrics`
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

Incrementa un contador cada vez que `try_admit` devuelva
`RateDecision.NotNow(_)` o se dispare un reintento
(`Metrics.increment("upstream.rate_limited")`), y dirige `Metrics` hacia
el exportador de tu panel de control (consulta
[`stdlib/context`](/es/docs/stdlib/context)).

## Pruebas de código resiliente {#testing-resilience-code}

Verifica las transiciones del interruptor de forma determinista en
pruebas unitarias sin tráfico de red real:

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

Para pruebas asíncronas de extremo a extremo, proporciona
implementaciones simuladas de `Clock` y `Http` mediante
`provide ... in { ... }` para que los plazos y modos de fallo sean
reproducibles sin esperas de reloj real.

## Véase también {#see-also}

- **[`stdlib/async`](/es/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — reintentos en peticiones
  reales.
- **[TCP](/es/docs/cookbook/tcp)** — para resiliencia de sockets a más bajo nivel.
- **[Planificador](/es/docs/cookbook/scheduler)** — composición de mamparos a
  nivel de tarea.
- **[Rendimiento](/es/docs/guides/performance)** — resiliencia frente a latencia
  de cola.

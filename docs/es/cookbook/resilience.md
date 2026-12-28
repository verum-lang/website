---
title: "Timeouts, reintentos, interruptores de circuito y mamparos"
description: "Patrones para gestionar fallos de forma elegante frente a servicios remotos inestables: timeouts, retroceso exponencial, interruptores de circuito, mamparos y limitadores de tasa acotados por clave."
locale: "es"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/es/docs/cookbook/resilience"
---

# Resiliencia {#resilience}

Cinco primitivas se componen para crear clientes y servicios robustos:

- **Tiempo de espera (timeout)** — desistir eventualmente.
- **Reintento (retry)** — volver a intentar tras un retroceso con fluctuación (*jitter*).
- **Interruptor de circuito (circuit breaker)** — dejar de bombardear un servicio degradado.
- **Mamparo (bulkhead)** — aislar los subsistemas que fallan de los que están sanos.
- **Limitador de tasa (rate limiter)** — limitar la frecuencia de peticiones salientes o por cliente.

Esta página muestra cada primitiva por separado y luego cómo apilarlas juntas.

## Inicio rápido {#quick-start}

Ejercita directamente las capas integradas de contrapresión y concurrencia
adaptativa de Verum sin dependencias de red externas:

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

## Costura HTTP compartida y tipo de error {#shared-http-seam-and-error-type}

`core.context.standard` no incluye un contexto `Http` global; las aplicaciones
suelen declarar un `context Http` ligero respaldado por `core.net.Http1Client`
en producción y un stub en memoria en pruebas, junto con un tipo suma de errores
de dominio:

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

## 1. Tiempos de espera (timeouts) {#1-timeouts}

`core.net.http.Response` almacena su cuerpo en búfer antes de retornar, por lo
que leer la carga útil (`resp.into_body()` o `resp.body_bytes()`) es síncrono.
Envuelve la propia llamada HTTP asíncrona en `core.async.timeout`:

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

`timeout(duration, future)` cancela el futuro interno si no ha finalizado al
cabo de `duration` y devuelve `Result<F.Output, TimeoutError>`. La cancelación
es cooperativa: se dispara en los puntos `.await` del futuro interno.

### Propagación de plazos límite {#deadline-propagation}

Un **plazo límite (deadline)** es el instante absoluto en el que debe finalizar
toda una cadena de llamadas, en lugar de un nuevo tiempo de espera por llamada.
Declara un contexto `Deadline`, vincula un proveedor concreto mediante la
sentencia `provide` y lee el presupuesto restante en las llamadas descendentes:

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

Un contexto `Deadline` distribuye un único presupuesto entre llamadas anidadas:
el manejador más externo lo establece con `provide` y cada función llamada
aguas abajo respeta lo que queda.

## 2. Reintentos con retroceso exponencial {#2-retry-with-exponential-backoff}

Para operaciones asíncronas, combina `core.async.backoff.Backoff` con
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

Para operaciones síncronas, la biblioteca estándar también ofrece:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), y
  `retry_with_strategy(operation, options)` (además de `retry`, `retry_jittered`,
  `retry_linear` y `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  y `execute_with_retry_config(op, config)` para clausuras síncronas
  `fn() -> Result<T, Text>`.

### Fluctuación (*jitter*) {#jitter}

Prefiere `Backoff.exponential_full_jitter` o
`Backoff.exponential_decorrelated` (o `RetryBackoff.ExponentialJitter` para
reintentos síncronos). Sin fluctuación, *N* clientes que fallen en el mismo
instante reintentan todos al unísono, amplificando la carga sobre un servicio
en recuperación.

### Predicado de reintento {#retry-predicate}

Filtra los errores para que los fallos permanentes fallen rápido en lugar de
desperdiciar reintentos:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 4xx permanente / estado no reintentable
        _ => false,
    }
}
```

Las respuestas 4xx (excepto `429`) suelen indicar un error permanente del
llamador; no las reintentes.

## 3. Interruptor de circuito {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, reexportado desde `core.async`)
muta su máquina de estados en `is_call_allowed`, `record_success` y
`record_failure` (los tres toman `&mut self`). Envuélvelo en
`Shared<Mutex<CircuitBreaker>>` al compartirlo entre tareas y libera el bloqueo
antes de cualquier `.await`:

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

Para manejadores HTTP de Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
proporciona un envoltorio de middleware atómico sin bloqueos
(`CircuitBreakerLayer.new(5, 30_000, 2)` o `CircuitBreakerLayer.default()`).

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
- **Open**: las llamadas fallan de inmediato hasta que transcurra `reset_timeout_ms`.
- **HalfOpen**: se admiten hasta `half_open_max_calls` llamadas de prueba; un
  éxito vuelve a **Closed**, mientras que cualquier fallo abre de nuevo a **Open**.

Inspecciona el `CircuitState` actual del interruptor de circuito y el contador de
fallos consecutivos en cualquier momento mediante `breaker.state()` y
`breaker.failure_count()` (o inspecciona sus umbrales configurados mediante
`breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` se abre tras cinco fallos, espera 30 s
antes de pasar a **HalfOpen** y admite una llamada de prueba cada vez.

## 4. Mamparo — aislamiento {#4-bulkhead-isolation}

Un mamparo es un límite de concurrencia que impide que un subsistema lento
agote los recursos de los subsistemas sanos. Usa
`core.async.semaphore.AsyncSemaphore` en código asíncrono
(`core.sync.semaphore.Semaphore` es la contraparte bloqueante por hilo):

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

`AsyncSemaphore` gestiona internamente su estado compartido y entrega un
`SemaphorePermit` RAII que se libera al descartarse. Aislar `db_sem` (por
ejemplo, 20 permisos) de `ai_sem` (por ejemplo, 2 permisos) garantiza que una
ráfaga de llamadas lentas de resumen no pueda agotar la concurrencia de la base
de datos.

## 5. Limitador de tasa {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) es un protocolo con un único método
síncrono que devuelve un `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Cubeta de fichas de clave única, cubeta con fugas y ventana deslizante {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` recibe primero la capacidad de ráfaga y
después la tasa de recarga, así que «100/s con ráfaga de 10» es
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
            sleep(wait).await;          // el llamador elige la política de ritmo
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` nunca bloquea ni estaciona una tarea. Cuando la cubeta está vacía,
devuelve `RateDecision.NotNow(Duration)` para que el llamador decida si dormir,
descartar carga o devolver HTTP `429`. Cuando se comparta entre tareas asíncronas,
protege el limitador con `Shared<Mutex<TokenBucket>>` y libera el bloqueo antes
de `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` suaviza la salida a una tasa de drenaje
constante, y `SlidingWindow.new(limit, window_ms)` impone topes estrictos de
ventana deslizante de dos cubetas sin ráfagas por encima de `limit`.

### Limitación de tasa acotada por clave con `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Para cuotas por IP, por usuario o por clave de API, `KeyedRateLimiter<K, L>`
(`core.net.proxy.rate_limit`) instancia perezosamente un limitador por clave y
acota la memoria con una caché LRU O(1) (`DEFAULT_MAX_KEYS = 65_536`).

Constrúyelo ya sea con una función constructora simple mediante
`KeyedRateLimiter.from_fn(builder, max_keys)` o con un `Heap<dyn LimiterFactory<L>>`
en caja mediante `KeyedRateLimiter.new(factory)` /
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

Inspecciona y gestiona la tabla de claves activas con:

| Método | Propósito |
| --- | --- |
| `try_admit(key, cost, now)` | Admite o rechaza `key`, construyendo un limitador perezosamente y expulsando la clave menos usada recientemente cuando está llena. |
| `keys()` / `len()` | Número de claves rastreadas actualmente. |
| `max_keys()` | Tope de capacidad LRU configurado (`DEFAULT_MAX_KEYS` es `65_536`). |
| `evictions()` | Conteo acumulativo `UInt64` de claves expulsadas por presión de capacidad LRU. |
| `contains_key(&key)` | Comprueba si `key` está actualmente en caché. |
| `remove(&key)` / `clear()` | Elimina explícitamente una clave o reinicia la caché (preservando `evictions()`). |

## La pila completa — componiendo todo {#the-full-stack-composing-everything}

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
        // Limitar la tasa de cada intento (incluidos los reintentos)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Tiempo de espera por intento envolviendo la llamada protegida por el interruptor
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

De dentro hacia fuera: **interruptor de circuito → tiempo de espera por intento → reintento → limitador de tasa**.
Comprobar el limitador de tasa en cada intento mantiene las tormentas de
reintentos dentro de tu presupuesto saliente. Envolver cada intento en `timeout`
da a cada prueba su propio presupuesto; envuelve todo el `loop` en `timeout`
cuando necesites un único plazo límite de extremo a extremo.

## La cancelación coopera sin fricciones {#cancellation-plays-nicely}

Las cinco primitivas cooperan con la cancelación estructurada:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Al vencer el tiempo de espera: ambas llamadas se cancelan limpiamente en su siguiente punto .await.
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
(`Metrics.increment("upstream.rate_limited")`), y monitoriza
`limiters.evictions()` en `KeyedRateLimiter` para detectar temprano la
saturación de cardinalidad. Consulta [`stdlib/context`](/es/docs/stdlib/context).

## Pruebas de código resiliente {#testing-resilience-code}

Verifica de forma determinista las transiciones del interruptor en pruebas
unitarias sin tráfico de red real:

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

Para pruebas asíncronas de extremo a extremo, instala implementaciones simuladas de
`Clock` y `Http` con `provide Clock = mock_clock, Http = mock_http { ... }`
(forma de bloque de sentencia) para que los plazos límite y los modos de fallo
sean deterministas sin esperas reales de reloj de pared.

## Véase también {#see-also}

- **[`stdlib/async`](/es/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — reintentos en peticiones reales.
- **[Servidor HTTP](/es/docs/cookbook/http-server)** — contrapresión en el servidor y capas de middleware.
- **[TCP](/es/docs/cookbook/tcp)** — resiliencia en sockets de más bajo nivel.
- **[Planificador](/es/docs/cookbook/scheduler)** — composición de mamparos a nivel de tarea.
- **[Rendimiento](/es/docs/guides/performance)** — resiliencia frente a latencia de cola.

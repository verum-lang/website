---
title: "Timeouts, reintentos, interruptores de circuito y mamparos"
description: "Patrones para gestionar fallos de forma elegante frente a servicios remotos inestables."
locale: "es"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` cancela el futuro interno si no ha finalizado
al cumplirse `duration`. La cancelación es cooperativa: los propios puntos
`.await` del futuro interno son donde se dispara la cancelación.

### Propagación de plazos (deadlines) {#deadline-propagation}

Un **plazo (deadline)** es el instante absoluto en el que algo debe terminar,
en lugar de un tiempo de espera nuevo por cada llamada. Resulta útil en
cadenas RPC:

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // ve el plazo
        let orders = fetch_orders(user.id).await?;  // ve el plazo
        compose(user, orders)
    }
}

async fn fetch_orders(uid: UserId) -> List<Order>
    using [Database, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.ZERO {
        return Result.Err(Error.Deadline);
    }
    timeout(remaining, query_orders(uid)).await?
}
```

Un contexto `Deadline` distribuye un único presupuesto entre llamadas anidadas.
La llamada más externa lo establece; cada llamada interna lo respeta.

## 2. Reintentos con retroceso exponencial {#2-retry-with-exponential-backoff}

```verum
async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    execute_with_retry_config(
        || async { Http.get(url).await?.body().await },
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 10_000,
            backoff_factor: 2.0,
            jitter: true,
            retry_on: |e| matches_transient_error(e),
        },
    ).await
}
```

### Jitter {#jitter}

Establece `jitter: true`. Sin jitter, *N* clientes que fallen en el mismo
instante reintentarán todos en el mismo instante, saturando el servidor.
Con jitter, cada cliente reintenta en un momento aleatorio dentro de la ventana.

### Predicado de reintento {#retry-predicate}

`retry_on` permite elegir qué errores merece la pena reintentar. Forma
habitual:

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // permanente
        _ => false,
    }
}
```

Un código 4xx (salvo 429) suele indicar un error permanente del invocador; no
lo reintentes.

## 3. Interruptor de circuito (circuit breaker) {#3-circuit-breaker}

```verum
let breaker = Shared.new(CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold: 5,
    reset_timeout_ms: 30_000,
    half_open_max_calls: 1,
}));

async fn call_breaker(b: &CircuitBreaker, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    if !b.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match Http.get(url).await {
        Result.Ok(r)  => {
            match r.body().await {
                Result.Ok(v)  => { b.record_success(); Result.Ok(v) }
                Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
            }
        }
        Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
    }
}
```

Máquina de estados:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N fallos
    Open --> HalfOpen: enfriamiento transcurrido
    HalfOpen --> Closed: éxito
    HalfOpen --> Open: fallo
```

- **Closed**: las llamadas fluyen; los fallos incrementan un contador.
- **Open**: las llamadas fallan rápido; periodo de enfriamiento periódico.
- **HalfOpen**: llamadas de prueba limitadas; si tienen éxito, vuelve a
  Closed; si alguna falla, regresa a Open.

Ajusta los umbrales para que coincidan con tu SLO. `failure_threshold: 5` con
`reset_timeout_ms: 30_000` significa «cinco fallos en 30 s disparan el
interruptor».

## 4. Mamparo (bulkhead): aislamiento {#4-bulkhead-isolation}

Un mamparo (bulkhead) es un límite de concurrencia que impide que un subsistema
consuma todos los recursos:

```verum
let db_sem = Shared.new(Semaphore.new(20));    // máx. 20 llamadas a BD en vuelo
let ai_sem = Shared.new(Semaphore.new(2));     // máx. 2 llamadas a IA (costosas)

async fn handle_request(req: Request) -> Response
    using [Database, AiClient]
{
    let db_permit = db_sem.acquire().await;
    let rows = Database.query(&req, List.new()).await?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await;
    let summary = AiClient.summarise(&rows).await?;
    drop(ai_permit);

    Response.new(summary)
}
```

Sin `ai_sem`, una ráfaga de llamadas a IA podría consumir todas las ranuras de
tareas y dejar sin recursos a los manejadores de base de datos. Con él, las
llamadas a IA hacen cola mientras el lado de BD sigue respondiendo.

## 5. Limitador de tasa (rate limiter) {#5-rate-limiter}

`RateLimiter` es un PROTOCOLO con un único método síncrono, y las
implementaciones incluidas son los tipos concretos:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` — `capacity` es la ráfaga, de modo que
«100/s con una ráfaga de 10» es `TokenBucket.new(10, 100)`:

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // TU política de control de ritmo
            Http.send(req).await
        }
    }
}
```

**La espera la escribes tú, y esa es la diferencia que conviene conocer.**
`try_admit` DECIDE; no encola, no bloquea ni espera con `await`. Devuelve
`NotNow(Duration)` — cuánto falta hasta el siguiente token — y quien llama
elige si dormir, descartar la petición o fallar rápido. Antes esta página
mostraba `limiter.acquire(1).await`, lo que prometía un limitador que aparca la
tarea por ti. No existe tal método, y el código escrito contra él ni compilaría
ni regularía el ritmo.

`LeakyBucket.new(capacity, rate_per_s)` y
`SlidingWindow.new(limit, window_ms)` implementan el mismo protocolo para un
control de ritmo estricto y para conteo en ventana fija; `KeyedRateLimiter`
envuelve cualquiera de ellos por clave.

## La pila completa: componer todo {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // límite de tasa
    timeout(10.secs(),                                // plazo global
        execute_with_retry_config(
            || call_breaker(b, url),                    // reintento + interruptor
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

De dentro hacia fuera: **límite de tasa → interruptor → reintento → tiempo de espera**.
El limitador de tasa queda en el exterior para que la limitación se aplique
incluso en tormentas de reintentos. El tiempo de espera está en el interior
dentro de la pila de reintentos (cada intento tiene su propio presupuesto);
intercámbialos si quieres un presupuesto global entre todos los reintentos.

## La cancelación se integra limpiamente {#cancellation-plays-nicely}

Las cinco primitivas cooperan con la cancelación estructurada de Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Al vencer el timeout: ambas llamadas se cancelan; los interruptores y
// reintentos respetan la cancelación y retornan de inmediato.
```

## Observabilidad {#observability}

Cada primitiva expone métricas:

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

Envía estas métricas a un contexto `Metrics` (consulta
[`stdlib/sys`](/es/docs/stdlib/sys)) para paneles de control.

## Pruebas de código resiliente {#testing-resilience-code}

Usa un `FakeClock` + un mock inyectable de `Http`:

```verum
@test
async fn breaker_trips_after_five_failures() {
    let mut mock_http = MockHttp.new()
        .on_get(url, || Result.Err(HttpError.Timeout));
    let breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 5, ..Default.default()
    });

    provide Http = mock_http in {
        for _ in 0..5 {
            let _ = call_breaker(&breaker, &url).await;
        }
        assert(!breaker.is_call_allowed());
    }
}
```

## Véase también {#see-also}

- **[`stdlib/async`](/es/docs/stdlib/async)** — `timeout`, `RateLimiter`,
  `CircuitBreaker`, `execute_with_retry_config`.
- **[Cliente HTTP](/es/docs/cookbook/http-client)** — reintentos en peticiones
  reales.
- **[TCP](/es/docs/cookbook/tcp)** — para resiliencia de sockets a más bajo nivel.
- **[Planificador](/es/docs/cookbook/scheduler)** — composición de mamparos a
  nivel de tarea.
- **[Rendimiento](/es/docs/guides/performance)** — resiliencia frente a latencia
  de cola.

---
sidebar_position: 39
title: "core.net.proxy — Conjunto de herramientas para proxy inverso L7"
description: "Grupos de conexiones upstream, comprobaciones activas de salud, balanceadores de carga (round-robin, aleatorio, menor número de conexiones ponderado), disyuntores estilo Hystrix, capas de reintento con presupuestos y limitadores de tasa por cubo de tokens, cubo con fugas y ventana deslizante."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en 6 de 7 suites de core-tests/net/proxy (paraguas, upstream_pool, loadbalancer, circuit_breaker, health_check y retry); rate_limit supera su suite de regresión mientras su suite unitaria permanece bloqueada por una restricción genérica de Hash en KeyedRateLimiter.from_fn. Los accesorios de reloj en vivo y transporte upstream, así como la paridad AOT nativa, se siguen por separado."
locale: "es"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/es/docs/stdlib/proxy"
---

# `core.net.proxy` — Conjunto de herramientas para proxy inverso L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` es la mitad de resiliencia componible de la pila de proxy inverso de Verum (**Ring 5 — domain** en `core/rings.toml`). Donde [`core.net.weft`](/es/docs/stdlib/net/weft/overview) proporciona el marco de servidor HTTP (enrutamiento, tubería de middleware, tipos de solicitud/respuesta, gestión de conexiones), `core.net.proxy` proporciona los bloques de construcción de resiliencia requeridos por pasarelas de API y planos de datos de malla de servicios: grupos *upstream*, comprobaciones activas de salud, balanceadores de carga, disyuntores (*circuit breakers*), capas de reintento con presupuestos y limitadores de tasa independientes.

Cada primitiva puede usarse por sí sola — por ejemplo, envolviendo un cliente backend con `CircuitBreakerLayer` o aplicando cuotas por invocador con `TokenBucket` — y los tipos de capa se componen directamente dentro de una pila de middleware Weft mediante `core.net.weft.service.{Layer, ServiceBuilder}`.

## Cómo elegir una primitiva de proxy {#choosing-a-proxy-primitive}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Reutilización de flujos TCP inactivos por origen con arrendamientos acotados y expulsión por TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Sondas periódicas en segundo plano y estado de salud atómico compartido | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Distribución de solicitudes entre *upstreams* saludables (round-robin, aleatorio, menor número de conexiones ponderado) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Aislamiento de backends con fallos mediante un disyuntor de tres estados (open/half-open/closed) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Reintento de fallos transitorios bajo un presupuesto compartido y política de idempotencia | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Aplicación de cuotas de admisión por solicitud o por clave (cubo de tokens, cubo con fugas, ventana deslizante) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Enrutamiento completo de servidor HTTP, extractores y tuberías de middleware | [`core.net.weft`](/es/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Inicio rápido {#quick-start}

Defina un backend *upstream* y admita una solicitud a través de un limitador de tasa por cubo de tokens:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Estructura de módulos {#module-layout}

| Submódulo | Ruta de importación (`mount`) | Tipos clave y rol |
| --- | --- | --- |
| Grupo *upstream* | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — reutilización de TCP inactivo por origen |
| Comprobaciones de salud | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Balanceador de carga | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Disyuntor | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — disyuntor de fallos de tres estados |
| Reintento | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Limitación de tasa | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Grupo de conexiones *upstream* (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identifica un origen por `(scheme, host, port)` junto con un `name` legible opcional y un `weight` de planificación (predeterminado `1`). `PartialEq` compara `(scheme, host, port)` para que cambiar `name` o `weight` no modifique la clave del grupo.

`UpstreamPool.acquire(&upstream)` obtiene un flujo TCP inactivo fresco para ese origen o marca un nuevo `TcpStream` de forma asíncrona con el mutex del grupo liberado. El `ConnectionLease` afín devuelto posee el flujo de forma exclusiva hasta que se descarta o se cierra explícitamente.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Descartar `lease` devuelve el flujo al grupo.
    // Tras un error de protocolo, descarta en lugar de devolver:
    lease.close();
    Result.Ok(())
}
```

### Semántica de retención del grupo {#pool-retention-semantics}

- `UpstreamPool.default()` mantiene hasta 100 flujos inactivos en total, 10 por origen, y caduca flujos inactivos tras 90 segundos (con tiempo de vida máximo ilimitado cuando `max_lifetime_ms <= 0`).
- Una capacidad cero (`max_idle <= 0`, `max_per_host <= 0` o `idle_timeout_ms <= 0`) desactiva la retención.
- Cuando un origen alcanza su límite por host, devolver una conexión expulsa el flujo inactivo más antiguo de ese origen. Cuando el límite global está lleno para un origen por debajo de su límite por host, el flujo entrante se cierra al descartarse.
- `acquire` descarta entradas cuya antigüedad inactiva haya alcanzado `idle_timeout_ms` o cuya antigüedad desde la apertura haya alcanzado `max_lifetime_ms` (ambas medidas sobre `Instant` monótono).
- `idle_count(&origin)` informa los flujos inactivos almacenados actualmente para ese origen. Aplica TLS por separado cuando un origen requiera transporte cifrado.

## Comprobaciones de salud (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` empareja un `Upstream` y un `ProxyHealthStatus` compartido (clonado mediante `status.clone_handle()` para que los balanceadores de carga observen los mismos atómicos) con una política `HealthCheck` (`Disabled`, `Active { ... }` o `Passive { ... }`).

Los invocadores suministran un transporte que implemente `HealthProbe`:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Devuelve `Result.Ok(true)` para una respuesta 2xx saludable, `Result.Ok(false)` para un estado HTTP no saludable y `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) para fallos a nivel de transporte.
- `ActiveHealthChecker.tick(&probe)` incrementa `probes_attempted()`, ejecuta una sonda, registra el resultado mediante `record_outcome` y devuelve errores de transporte al invocador.
- `ActiveHealthChecker.run(&probe)` cicla cada `period_ms`, tratando los errores de transporte como sondas fallidas para que fallos de red transitorios no detengan el bucle. `stop()` solicita el apagado ordenado. Las políticas `Disabled` y `Passive` retornan inmediatamente de `run`.
- `HealthCheck.active(period_ms, path)` usa un tiempo de espera de `1000` ms, marca el *upstream* como no saludable tras `3` fallos consecutivos y lo restaura tras `2` éxitos consecutivos.

## Balanceo de carga (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Política | Regla de selección | Cuándo usarla |
| --- | --- | --- |
| `RoundRobin` | Cursor atómico módulo tamaño del grupo, recorriendo hasta la primera entrada saludable | Carga uniforme entre *upstreams* homogéneos |
| `Random` | Desplazamiento determinista a partir de `req_salt` proporcionado por el invocador, recorriendo hasta una entrada saludable | Carga sesgada sin contención de cursor compartido |
| `WeightedLeastConn` | Minimiza `(in_flight * 1000) / max(weight, 1)` entre entradas saludables | Flotas de capacidad mixta o latencia de solicitud variable |

`LbPool.pick(req_salt)` devuelve `Maybe<Int>` que indexa `entries`, o `Maybe.None` cuando el grupo está vacío o no tiene entradas saludables. `LbPool.entry(index)` toma prestado `&UpstreamEntry` (devolviendo `Maybe.None` para índices fuera de rango). Llama a `entry.mark_acquire()` al despachar una solicitud y a `entry.mark_release()` cuando finalice.

:::note{title="Nota sobre especialización nativa"}
Bajo el intérprete, marcar entradas actualiza las selecciones ponderadas posteriores según lo esperado. La especialización AOT nativa en macOS de los contadores atómicos compartidos dentro de `LbPool.new` presenta actualmente una limitación de generación de código.
:::

## Disyuntor (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (almacenado; HalfOpen actualmente cierra tras 1 sonda exitosa)
);
```

### Clasificación de fallos {#failure-classification}

`CircuitBreakerHandler` trata una invocación como fallo si y solo si:

- El manejador interno devolvió `Result.Err(e)` donde `e.category().is_retryable()` es `true` (`Transient` o `Upstream`), o
- El estado de respuesta es `502`, `503` o `504`.

Las respuestas de cliente `4xx` **no** se contabilizan como fallos del disyuntor, evitando que solicitudes de cliente mal formadas disparen el disyuntor para otros invocadores. Cuando está abierto, las solicitudes fallan rápido con `WeftError.Overloaded` sin tocar el manejador interno.

## Capa de reintento con presupuestos (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // tope de reintentos por ventana de recarga
// RetryLayer.new solo recibe max_attempts; retroceso y presupuesto son pasos del constructor.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Retroceso exponencial**: el intento *i* (empezando en `1` para el primer reintento) espera `2^i * backoff_base_ms`, limitado a `backoff_max_ms` (valores predeterminados: `50` ms de base, `5_000` ms máximo).
- **Presupuesto de reintentos**: `RetryBudget` usa un contador atómico compartido (`try_consume` / `refill`) para que una caída generalizada de la flota no desencadene una tormenta de reintentos. Programa una tarea periódica de temporizador para llamar a `budget.refill()`. Si el presupuesto está vacío antes de una espera de reintento, la capa devuelve de inmediato el último error *upstream* (`WeftError.UpstreamIo("upstream 503")` para un HTTP 503, o `WeftError.Overloaded` si no se registró ninguno).
- **Idempotencia**: por defecto (`NonIdempotentPolicy.Disabled`), solo se reintentan métodos HTTP idempotentes (`Method.is_idempotent()`); los métodos no idempotentes como `POST` se reenvían una sola vez. Habilita reintentos con clave de idempotencia mediante `.with_idempotency_key_retry()` (comprueba `idempotency-key`) o `.with_idempotency_header(name)`.

## Limitación de tasa (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` proporciona tres algoritmos de limitación de tasa de un solo propietario (`&mut self`) usando aritmética entera en microsegundos:

| Limitador | Constructor | Semántica | Caso de uso |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Se recarga a `rate_per_s` hasta `capacity`; ráfagas de hasta `capacity` | Límites justos con ráfagas acotadas (claves de API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Drena el volumen encolado a tasa fija `rate_per_s` | Conformado de tráfico saliente y suavizado de salida |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Estimación ponderada de dos cubos en espacio y tiempo O(1) | Cuotas estrictas por ventana sin picos de ráfaga |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Propiedad y concurrencia"}
`TokenBucket`, `LeakyBucket` y `SlidingWindow` son tipos de propietario único `&mut self` sin atómicos ni bloqueos internos. Cuando compartas un mismo limitador entre tareas concurrentes, envuélvelo en `Shared<Mutex<TokenBucket>>`, o usa `core.net.weft.backpressure.RateLimitLayer` para una capa de middleware de cubo de tokens atómica libre de bloqueos.
:::

### Limitadores por clave (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` crea de forma diferida un limitador independiente por clave (como la IP del cliente, el inquilino o el token de API) en la primera admisión y acota la cardinalidad de claves en tiempo O(1) mediante [`core.collections.lru.LruCache<K, L>`](/es/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Construye un limitador por clave con capacidad `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Construye un limitador por clave con un límite LRU explícito (`max_keys < 1` se ajusta a `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Construye un limitador por clave a partir de una función constructora simple sin encajonar `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(requiere `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Actualiza la recencia y delega en el limitador existente mediante `LruCache.get_mut`; construye de forma diferida un limitador nuevo para claves no vistas, expulsando la clave menos usada recientemente al alcanzar `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Devuelve el número de claves activas retenidas actualmente |
| `max_keys` | `fn(&self) -> Int` | Devuelve la capacidad LRU de claves configurada |
| `evictions` | `fn(&self) -> UInt64` | Devuelve el conteo acumulado de claves expulsadas por presión de capacidad LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Comprueba la pertenencia sin alterar la recencia |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Elimina `key` inmediatamente; devuelve `true` si existía |
| `clear` | `fn(&mut self)` | Descarta todas las claves rastreadas y reinicia el orden LRU conservando `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Al igual que los limitadores independientes, `KeyedRateLimiter` es un tipo de propietario único `&mut self`; envuélvelo en `Shared<Mutex<KeyedRateLimiter<K, L>>>` cuando lo compartas entre tareas concurrentes.

## Composición en una tubería Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` acepta cada capa **por referencia** (`&L`) y envuelve los manejadores de dentro hacia fuera:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Límites arquitectónicos clave al componer capas:

- **Capa de límite de tasa frente a protocolo**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) es la `Layer` atómica de Weft. `core.net.proxy.rate_limit.RateLimiter` es el protocolo independiente `&mut self` implementado por `TokenBucket`, `LeakyBucket` y `SlidingWindow`.
- **`ServiceBuilder.layer` toma prestado `&L`**: enlaza cada capa antes de pasar `&layer` a `.layer(&layer)`.
- **`UpstreamPool` no es una capa**: mantén `UpstreamPool` dentro de tu implementación más interna de `Handler`; las capas de middleware envuelven al manejador en lugar de envolver al grupo.

## Concurrencia y perfil de costos {#concurrency-cost-profile}

| Componente | Modelo de sincronización | Costo en ruta crítica |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Propietario único `&mut self` (sin atómicos) | Aritmética entera + `Instant` suministrado por el invocador |
| `KeyedRateLimiter.try_admit` | Propietario único `&mut self` (envolver en `Shared<Mutex<...>>` para compartir) | O(1) prom. en toque `LruCache.get_mut` + O(1) expulsión LRU al superar la capacidad |
| `RateLimitLayer` (`weft.backpressure`) | Bucle CAS atómico libre de bloqueos (`AcqRel` / `Acquire`) | Recarga atómica de subtokens + extracción CAS |
| `CircuitBreakerLayer` | Atómicos compartidos (`Acquire` / `Release` / `AcqRel`) | Lectura de `SystemTime.now()` + carga atómica de estado cuando está `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` compartido (`AcqRel` fetch-sub, restaura en subdesbordamiento) | Una operación RMW atómica por intento de reintento |
| `UpstreamPool.acquire` (acierto) | `Mutex<IdlePool>` + extracción de pila | Adquisición/liberación de bloqueo + comprobación de antigüedad monótona |
| `UpstreamPool.acquire` (fallo) | La marcación se ejecuta fuera del mutex | Acotado por la conexión TCP del SO |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` por entrada (`Acquire`) | Recorrido lineal O(upstreams) |

## Limitaciones conocidas {#deferred}

| Funcionalidad | Estado actual |
| --- | --- |
| Maglev / hashing consistente y *power-of-two-choices* | No implementado |
| Multiplexación HTTP/2 por conexión *upstream* | No implementado — `UpstreamPool` presta un flujo TCP a la vez |
| Actualización a TLS dentro de `UpstreamPool` | Solo TCP plano; envuelve los flujos prestados con `core.net.tls.TlsStream` |
| Traspaso de copia cero KTLS / `io_uring` | No implementado |
| Comprobaciones pasivas de salud basadas en observadores | Existe la configuración de datos (`HealthCheck.Passive`); el cableado del observador de tráfico en vivo está incompleto |

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.proxy` (paraguas) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (la suite de regresión pasa; las pruebas unitarias de `KeyedRateLimiter.from_fn` siguen bloqueadas por la inferencia genérica de `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Véase también {#see-also}

- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — servidor HTTP tipado y marco de middleware.
- [`core.net.weft.backpressure`](/es/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` atómico, `LoadShedLayer`, `CoDelLayer` y `WfqLayer`.
- [`core.net`](/es/docs/stdlib/net) — capas base TCP, UDP, DNS, TLS 1.3 y HTTP.
- [`core.metrics`](/es/docs/stdlib/metrics) — contadores, medidores e histogramas para telemetría del proxy.

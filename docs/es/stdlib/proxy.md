---
title: "core.net.proxy — Conjunto de herramientas para proxy inverso L7"
description: "Grupos de conexiones upstream, comprobaciones activas de salud, balanceadores de carga (round-robin, aleatorio, menor número de conexiones ponderado), disyuntores estilo Hystrix, capas de reintento con presupuestos y limitadores de tasa de cubo de tokens/cubo con fugas/ventana deslizante. Los bloques de construcción para pasarelas de API y planos de datos de malla de servicios."
status: partial
locale: "es"
canonicalId: "stdlib/proxy"
canonicalSha256: "63d9925787427192"
slug: "/es/docs/stdlib/proxy"
---

# `core.net.proxy` — conjunto de herramientas para proxy inverso {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` es la mitad de *middleware componible* de la pila de proxy inverso
de Verum. Donde `core.net.weft` proporciona el marco completo del lado del
servidor (enrutamiento, tubería de middleware, tipos de solicitud/respuesta,
gestión de arenas), `core.net.proxy` proporciona las primitivas individuales de
resiliencia que aparecen en todo proxy de producción: grupos *upstream*,
comprobaciones de salud, balanceadores de carga, disyuntores (*circuit breakers*), capas de reintento,
limitadores de tasa.

Cada módulo puede usarse de forma independiente — el disyuntor puede envolver un
controlador de base de datos, el limitador de tasa puede usar como clave al usuario autenticado — pero
todos ellos se componen limpiamente dentro de una tubería Weft mediante los
protocolos compartidos `Layer` / `Handler`.

## Justificación del diseño {#design-rationale}

La división en seis bloques de construcción (límite de tasa, reintento, tiempo de espera,
grupo *upstream*, comprobación de salud, disyuntor) es la forma convergente
a la que llega todo proxy L7 de producción: Envoy, HAProxy y
Pingora exponen el mismo conjunto bajo nombres diferentes. Compartir
ese vocabulario (estados, umbrales, presupuestos) hace que los componentes de
proxy de Verum sean directamente compatibles a nivel operativo:
los operadores que leen un manual operativo de Envoy pueden manejar la pila de Verum
sin volver a aprender conceptos.

## Estructura del módulo {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — reutilización TCP por origen |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — resultados de sondas y transiciones de salud |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — máquina de estados finitos de tres estados al estilo Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — retroceso exponencial con presupuesto global |
| `core.net.proxy.rate_limit` | protocolo `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + grupo {#upstream-pool}

`Upstream` identifica un origen por esquema, host y puerto. Su etiqueta y peso pueden variar sin cambiar su clave de grupo de conexiones. `UpstreamPool.acquire` abre un flujo TCP o toma prestado un flujo inactivo vigente para ese origen. El `ConnectionLease` devuelto posee el flujo de forma exclusiva hasta su liberación.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Liberación de un flujo {#releasing-a-stream}

Soltar el arrendamiento (*lease*) deja su flujo disponible para reutilización. Tras un error de aplicación o de protocolo, llama a `lease.close()` para descartar el flujo. `lease.stream_mut()` toma prestado el flujo TCP mientras el arrendamiento está activo. Aplica TLS por separado cuando un origen requiera una conexión cifrada.

El grupo predeterminado conserva hasta 100 flujos inactivos entre todos los orígenes y 10 por origen. Una capacidad de cero desactiva la retención. Cuando un origen está lleno, el grupo reemplaza su flujo inactivo más antiguo. Cuando el tope total está lleno, una liberación hacia un origen por debajo de su tope cierra el flujo entrante. `idle_count(&origin)` informa las entradas almacenadas. La extracción descarta entradas cuya edad de inactividad haya alcanzado `idle_timeout_ms` o cuya edad desde la apertura haya alcanzado el tiempo de vida máximo configurado. Ambas edades utilizan tiempo monótono. El tiempo de espera de inactividad predeterminado es de 90 segundos y un tiempo de vida máximo de cero permite una edad ilimitada.

## Comprobaciones de salud {#health-checks}

`ActiveHealthChecker` empareja un `Upstream` y un
`ProxyHealthStatus` compartido con una política `HealthCheck`. Un transporte implementa
el método asíncrono `HealthProbe.probe(&self, upstream, path, timeout_ms)`
y devuelve `Result<Bool, HealthCheckError>`. Una sonda exitosa devuelve
`Ok(true)`, una respuesta no exitosa devuelve `Ok(false)` y un fallo de transporte
devuelve `Err`.

`tick` cuenta un intento y registra una respuesta. Devuelve los errores de
transporte al llamador. El bucle periódico `run` registra cada uno de esos errores como
una sonda fallida y continúa tras el intervalo configurado.
`HealthCheck.active(period_ms, path)` utiliza un tiempo de espera de 1.000 ms, marca el
*upstream* como no saludable tras tres fallos consecutivos y lo restaura
tras dos éxitos consecutivos. `stop()` solicita el fin del bucle.
Las políticas deshabilitadas y pasivas retornan inmediatamente de `run`.

## Balanceadores de carga {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Política | Cuándo usarla |
|----------|---------------|
| `RoundRobin` | Carga uniforme, *upstreams* homogéneos — la opción más simple |
| `Random` | Carga sesgada; evita el coste de coordinación y el efecto manada sobre un contador «siguiente» |
| `WeightedLeastConn` | Capacidad mixta; elige `argmin(in_flight / weight)` — predeterminado en Envoy / HAProxy |

`LbPool.pick(request_salt)` devuelve el índice de la entrada seleccionada como `Maybe<Int>`.
Un grupo vacío o un grupo sin entradas saludables devuelve `Maybe.None`.
`entry(index)` toma prestada la entrada correspondiente y devuelve `Maybe.None` para
un índice negativo o fuera de rango. Llama a `mark_acquire()` al asignar la
solicitud y a `mark_release()` cuando finaliza. Las conexiones mínimas ponderadas
tratan los pesos inferiores a uno como uno. En el intérprete, marcar una entrada actualiza
la siguiente selección. Compilar este grupo para macOS nativo puede fallar al
especializar los contadores atómicos compartidos en su constructor.

## Disyuntor (de tres estados según RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: cualquier fallo
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Clasificación de fallos {#failure-classification}

El disyuntor cuenta una invocación como *fallo* si y solo si **se cumple cualquiera de estas condiciones**:

- El manejador interno devolvió `Err(_)` Y el `ErrorCategory` del error
  es `Transient` o `Upstream` (según la matriz de reintentabilidad del §5.6
  de la especificación de net-framework).
- El estado de la respuesta es `502 / 503 / 504`.

Las respuestas 4xx **no** son fallos — una solicitud mal formada del cliente no
debe disparar el disyuntor para todos los demás clientes. Esta es la idea clave de la
especificación que evita la clase de errores de «reintento ciego ante 400 Bad Request».

## Capa de reintento con presupuestos {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* techo de reintentos/s */ 100);
// `new` toma ÚNICAMENTE el tope de intentos; el retroceso y el presupuesto son pasos
// del constructor fluido, no argumentos del constructor.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Retroceso exponencial: el *i*-ésimo reintento espera `2^i × backoff_base_ms`,
con un tope de `backoff_max_ms`. El `RetryBudget` opcional es un cubo de
tokens compartido que evita *tormentas de reintentos* — cuando todos los *upstreams*
están degradados, reintentar solo amplifica la caída. Una configuración típica
es un 10% de las RPS en vivo como margen; el presupuesto se rellena (`refill`) periódicamente mediante
una tarea temporizadora.

### Reintentabilidad {#retryability}

De forma predeterminada, la capa reenvía una solicitud no idempotente como POST una vez y
devuelve su respuesta *upstream*, incluidos el estado y el cuerpo.
Para una solicitud idempotente como GET, los códigos HTTP 502, 503 y 504 y los errores en las
categorías `Transient` o `Upstream` son elegibles para otro intento.
La capa comprueba el presupuesto compartido antes de esperar el retroceso. Si el presupuesto
está vacío, devuelve el último error *upstream*. Para un HTTP 503 ese error es
`WeftError.UpstreamIo("upstream 503")`. Un reintento exitoso devuelve la nueva
respuesta *upstream*.

## Limitación de tasa {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after para respuestas 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Tres algoritmos clásicos, todos implementando `RateLimiter`:

| Limitador | Semántica | Caso de uso |
|-----------|-----------|-------------|
| `TokenBucket` | Capacidad *C*, tasa de relleno *R* — permite ráfagas hasta *C*, tasa a largo plazo *R* | Límites justos con ráfagas toleradas (claves de API) |
| `LeakyBucket` | Drenaje a tasa fija a través de una cola de capacidad *C* — suaviza la salida a exactamente *R* req/s | Conformado de salida, ajuste de tasa saliente |
| `SlidingWindow` | *N* eventos en los últimos *W* segundos con transición suavizada | Cuotas estrictas de «*N* por minuto», sin ráfagas |

Un parámetro `cost` permite a los llamadores cobrar operaciones no uniformes: p. ej.,
`try_admit(cost = 10)` para un punto final pesado permite que una solicitud consuma
diez tokens del mismo cubo.

### Limitadores por clave {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Despliega un limitador por clave — por IP, por usuario autenticado,
por token de API. El espacio de claves está acotado por capacidad en el mapa más una
política de desalojo LRU para que un llamador malicioso no pueda agotar la memoria con
claves nuevas.

## Composición en una tubería Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` es un PROTOCOLO (`core/net/weft/service.vr`) y no tiene
    // `builder`; el tipo que compone capas es `ServiceBuilder`, y
    // envuelve al servicio MÁS INTERNO — aquí el manejador, que POSEE el grupo —
    // y luego llama a `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Cada `Layer` implementa el mismo protocolo (envolver un `Handler`, producir
un nuevo `Handler`), por lo que el orden de apilamiento anterior se lee *de dentro hacia fuera*:
primero límite de tasa, luego disyuntor, luego reintento y finalmente el
manejador que accede al grupo *upstream*.

Las API de capas utilizan estas declaraciones:

* la capa de límite de tasa es **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), construida con
  `new(rate_per_sec, burst)`. `RateLimiter` es el PROTOCOLO que
  `TokenBucket` y compañía implementan, y no tiene un constructor
  `token_bucket`;
* `RetryLayer.new` toma **un** argumento, `max_attempts`. El retroceso y el
  presupuesto son métodos del constructor fluido — `.with_backoff(base_ms, max_ms)` y
  `.with_budget(..)` — no parámetros posicionales, y el envoltorio es
  `Maybe.Some`, nunca un `Some` sin cualificar;
* **`UpstreamPool` no es una capa.** No tiene `as_layer`, y colocarlo
  en la pila describe mal la arquitectura: el grupo es un recurso
  que retiene el manejador más interno, no un envoltorio alrededor de uno. Una capa envuelve un
  `Handler`; el grupo es adonde el manejador envuelto finalmente envía bytes.

## Notas de rendimiento {#performance-notes}

| Operación | Coste |
|-----------|-------|
| `TokenBucket.try_admit` | 1 × fetch-sub atómico + lectura de reloj — ~15 ns |
| Paso directo de `CircuitBreaker` (estado Closed) | 1 × carga atómica — ~5 ns |
| `UpstreamPool.acquire` (acierto) | 1 × Mutex + extracción FIFO — ~80 ns |
| `UpstreamPool.acquire` (fallo, abrir nueva TCP) | acotado por el SO — 0,1 ms a 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 carga atómica / entrada |

Todas las operaciones atómicas usan `MemoryOrdering.AcqRel` en la ruta de consumo y
`Release` en la ruta de relleno — suficiente para evitar reordenamientos
sin penalizar la ruta caliente con `SeqCst`.

## Limitaciones actuales {#deferred}

| Característica | Estado actual |
|----------------|---------------|
| Hashing consistente / Maglev | Aún no implementado |
| *Power-of-two-choices* | Aún no implementado |
| Multiplexación HTTP/2 por conexión *upstream* | Aún no implementada — actualmente una solicitud por conexión TCP |
| Traspaso KTLS / `io_uring send-zc` | Aún no implementado |
| Salud pasiva basada en observadores | Gancho interno conectado; superficie pública aún no estabilizada |

## Véase también {#see-also}

- [`stdlib/net/weft`](/es/docs/stdlib/net/weft/overview) — el marco más amplio
  de proxy inverso en el que se asientan estas primitivas.
- [`stdlib/net`](/es/docs/stdlib/net) — capas base de TCP, TLS, HTTP.
- [`stdlib/metrics`](/es/docs/stdlib/metrics) — cada capa aquí expone
  contadores / histogramas con forma de Prometheus para visibilidad.

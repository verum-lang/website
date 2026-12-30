---
sidebar_position: 10
title: "Contrapresión y descarte de carga"
description: ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admisión por tiempo de permanencia) y WfqLayer equitativo por inquilino.
status: partial
status_detail: "core-tests/net/weft/backpressure pasa bajo el intérprete cubriendo el agotamiento de ráfagas de RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer y WfqLayer; AdaptiveConcurrencyLayer y la paridad nativa AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/es/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` y `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft aplica contrapresión explícita y tipada en tres ejes:

| Eje | Capa | Mecanismo |
| --- | --- | --- |
| 1. Middleware de admisión | `core.net.weft.{backpressure, adaptive}` | Fallo rápido `WeftError.Overloaded` (HTTP 503) mediante semáforo, cubo de tokens CAS, límite Vegas, puerta de permanencia CoDel o WFQ por inquilino |
| 2. Disponibilidad de servicio y colas acotadas | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` afín y canales acotados |
| 3. Control de flujo de transporte | `core.net.{tcp, http2, quic}` | Ventanas de recepción TCP, `WINDOW_UPDATE` de HTTP/2, créditos de flujo/conexión QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` y `AdaptiveConcurrencyLayer` implementan `Layer<H>` para `H: Handler` donde `H.Error: From<WeftError>`, rechazando el exceso de tráfico con `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implementa `Layer<H>` para cualquier `H: Handler` (sin restricción `From<WeftError>`) y añade una cabecera `retry-after` a las respuestas `Result.Ok` `503` sin emitir `WeftError.Overloaded` por sí misma. Cada capa envuelve a `H` en su tipo de manejador público correspondiente (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Inicio rápido {#quick-start}

Ejercite directamente en memoria los controles de admisión `RateLimitLayer`, `LoadShedLayer` y `AdaptiveConcurrencyLayer` de Vegas:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Impone un tope estricto a las llamadas simultáneas en curso a `handle` mediante un `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // campo privado

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` invoca `permits.try_acquire_guard()` sin bloqueo. Cuando los permisos se agotan, falla rápidamente con `WeftError.Overloaded` en lugar de encolar indefinidamente. El guarda del semáforo se libera automáticamente al completarse el manejador interno.

## `RateLimitLayer` {#ratelimitlayer}

Limitador de tasa por cubo de tokens atómico sin cerrojos compartido entre peticiones concurrentes:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // campo privado (`TokenBucket` es interno)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Almacena reservas de subtokens (`tokens * 1000`) y rellena mediante bucles CAS usando `MemoryOrdering.AcqRel` / `Acquire` para que nunca se pierdan extracciones concurrentes durante el relleno.
- Cuando `try_consume()` devuelve `false`, `RateLimitHandler` falla rápidamente con `WeftError.Overloaded`.
- Prefiera `RateLimitLayer` frente a `core.net.proxy.rate_limit.TokenBucket` (que es de propietario único `&mut self`) siempre que un limitador se comparta entre tareas de manejador.

## `LoadShedLayer` {#loadshedlayer}

Añade una cabecera de respuesta `retry-after` (en segundos) a las respuestas HTTP `503` `Result.Ok` emitidas por manejadores aguas abajo (los valores `Result.Err` pasan sin cambios):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // constructor inherente (1 segundo)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Límite de concurrencia autoajustable en `core.net.weft.adaptive` basado en el algoritmo de congestión TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Rastrea el RTT mínimo observado frente al RTT actual: cuando la latencia sube (indicando encolamiento aguas abajo), estrecha el límite de concurrencia hacia `min_limit`; cuando la latencia permanece cerca del mínimo, lo amplía hacia `max_limit`.

## `CoDelLayer` — admisión por tiempo de permanencia (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Control de admisión Controlled Delay en la capa de aplicación:

```verum
// Todos los campos son privados (`CoDelState` es interno).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // objetivo 5 ms, intervalo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` lee `x-weft-submitted-at` (estampado por `core.net.weft.connection.serve_http1` y `core.net.weft.http3`) para calcular el tiempo de permanencia en milisegundos.
- Rastrea la permanencia mínima observada en cada ventana deslizante `interval_ms`. Cuando el mínimo de la ventana supera `target_ms`, CoDel entra en modo de descarte y rechaza peticiones con `WeftError.Overloaded` al intervalo de control sublineal `interval_ms / sqrt(drop_count)` hasta que el mínimo de la ventana vuelve a `target_ms` o por debajo.

## `WfqLayer` — *deficit round-robin* equitativo por inquilino {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` proporciona admisión *deficit-round-robin* en O(1) entre inquilinos:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // cuanto predeterminado 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` toma un `Text` en propiedad y añade o actualiza el peso positivo de un inquilino conservando su saldo de déficit acumulado.
- `admit(&tenant, cost_us)` toma prestado `&Text`, acredita `quantum_us * weight` y admite la petición si el saldo cubre un `cost_us` positivo, descontando `cost_us` en una única actualización atómica CAS. Los costos no positivos se rechazan.
- `WfqHandler` lee `x-weft-tenant` (por defecto `_default`; los inquilinos no registrados con costo positivo pasan cuando no hay una ranura `_default` registrada) y `x-weft-cost-us` (por defecto `quantum_us`), devolviendo `WeftError.Overloaded` en caso de rechazo.

## Ejemplo de composición {#composition-example}

Pase cada capa **por referencia** (`&layer`) a `ServiceBuilder.layer`. Tenga en cuenta que `LoadShedLayer` solo añade `retry-after` a las respuestas `Result.Ok` `503`; `Result.Err(WeftError.Overloaded)` devuelto por `WfqLayer`, `CoDelLayer` o `AdaptiveConcurrencyLayer` atraviesa `LoadShedHandler` sin cambios a menos que se renderice primero en una `Response`:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Orden de ejecución entrante: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` en bucles de manejador personalizados {#select-biased-in-custom-handler-loops}

Al escribir bucles de eventos priorizados personalizados, `select biased` sondea las ramas en orden de declaración (`select` normal aleatoriza las ramas listas por equidad):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Limitaciones conocidas {#known-limitations}

- El descarte de carga consciente de prioridad mediante cabeceras de petición aún no está implementado en `LoadShedLayer` (todas las peticiones se tratan de manera uniforme).
- La expropiación de SLA entre inquilinos no está implementada en `WfqLayer`.

## Véase también {#see-also}

- [Servicio / Capa / ServiceBuilder](./service)
- [Conexión — canalización HTTP/1.1](./connection)
- [Modelo de errores](./error)
- [`core.net.proxy`](/es/docs/stdlib/proxy) — limitadores de tasa independientes, disyuntor y presupuestos de reintentos.

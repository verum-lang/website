---
sidebar_position: 10
title: "Contrapresión y descarte de carga"
description: "Contrapresión en tres capas (poll_ready / canales acotados / control de flujo). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admisión por tiempo de permanencia), WFQ consciente de inquilinos."
locale: "es"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "6dc8b82ad3e29ae5"
slug: "/es/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Tres capas de contrapresión, ninguna ocultable, todas tipadas y explícitas.

Fuentes:

- `core/net/weft/backpressure.vr` — capas de límite fijo y admisión CoDel por
  tiempo de permanencia.
- `core/net/weft/adaptive.vr` — concurrencia adaptativa Vegas.

## Modelo de tres ejes {#three-axis-model}

| Eje | Dónde | Mecanismo |
|---|---|---|
| 1. `Service.poll_ready` | Nivel de protocolo de servicio | Devuelve `Pending` (capacidad) o `Err(Overloaded)` (rechazo). |
| 2. Canales acotados de nursery | Comunicación entre tareas | El productor se bloquea cuando la cola aguas abajo está llena. |
| 3. Control de flujo de transporte | Nivel de cable | `WINDOW_UPDATE` de HTTP/2, créditos de flujo de HTTP/3, ventana de recepción TCP. |

Las colas ocultas (`mpsc` no acotados, lanzamiento ansioso sin seguimiento) son
**imposibles** de introducir por construcción — el canal acotado de Verum es el
predeterminado y la variante no acotada no está en la biblioteca estándar pública.

## Capa 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Acota las solicitudes disponibles a un entero fijo.

```verum
// Un semáforo vivo, no un límite almacenado: la capa retiene los permisos,
// de modo que el recuento en curso es el del semáforo, sin nada que
// mantener sincronizado aparte de él.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Comportamiento:

- Realiza el seguimiento del recuento disponible actual.
- `poll_ready` devuelve `Pending` cuando se alcanza el tope.
- `call` incrementa antes de despachar y decrementa después.

Caso de uso: proteger un servicio aguas abajo que tiene un límite de
concurrencia conocido (p. ej., una base de datos con un pool de conexiones
pequeño).

## Capa 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Limitador de tasa por cubo de fichas (token bucket).

```verum
// No existe `RateConfig`. Los dos números son argumentos del constructor
// y lo que conserva la capa es el cubo en ejecución.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Comportamiento:

- Rellena fichas a razón de `rps` por segundo.
- Limita el cubo a `burst`.
- `poll_ready` devuelve `Pending` hasta que haya una ficha disponible.
- `call` consume una ficha.

La semántica de `Pending` implica que un cliente consciente de la
contrapresión (o una capa aguas arriba) percibe el límite como una cola, no
como un rechazo. Para rechazar en su lugar, envuelva el servicio interno con
`LoadShedLayer`.

## Capa 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Convierte `Pending` procedente de la capa interna en un `Err(Overloaded)`
inmediato.

```verum
// No es genérico y no envuelve el servicio interno: es un valor de política
// simple que la pila consulta y que transporta el Retry-After que anunciará
// cuando descarte carga.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 segundo
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Un `poll_ready == Pending` del servicio interno se traduce inmediatamente en
`call(req) -> Err(Overloaded)`. La respuesta del marco es 503 Service
Unavailable, con `retry_after_seconds` como cabecera `Retry-After`.

Caso de uso: servidores perimetrales que prefieren fallo rápido frente a una
cola indefinida. El cliente reintenta tras el retardo sugerido, liberando al
servidor de mantener profundidad de cola.

## Capa 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

El algoritmo concurrency-limits de Netflix (Vegas), portado.

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Comportamiento:

- Mide continuamente el RTT mínimo (`alpha`) y el RTT actual.
- Si el RTT actual aumenta respecto a alpha — lo que sugiere acumulación en
  cola aguas abajo — estrecha el límite de concurrencia.
- Si el RTT actual es menor o igual que alpha — la capacidad no es el cuello de
  botella — amplía el límite.
- Los límites escalan hacia arriba hasta un tope y hacia abajo hasta un suelo,
  con un paso amortiguado.

Autoajuste: no hay ningún `max` manual que calibrar. Combínelo con
`LoadShedLayer` para casos de uso en el borde donde se prefiere el rechazo a
encolar bajo sobrecarga.

## Capa 1: `CoDelLayer` — admisión por tiempo de permanencia {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel en la capa de aplicación.

```verum
// No hay `CoDelConfig` ni suelo `min_concurrency`. Los dos parámetros
// ajustables residen en la capa junto al estado en ejecución.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // objetivo 5 ms, intervalo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Comportamiento:

- Lee la cabecera `x-weft-submitted-at` estampada por el listener para calcular
  el tiempo de permanencia por solicitud.
- Realiza el seguimiento del tiempo de permanencia p95.
- Si p95 supera `target_ms` durante `interval_ms` segundos consecutivos,
  reduce el límite de concurrencia interno en un 25 %.
- Si p95 se mantiene por debajo durante `interval_ms`, lo amplía en un 25 %,
  hasta el techo que permita la capa interna.

Caso de uso: proteger la aplicación contra el bufferbloat en la capa de
aplicación, con independencia de la gestión de colas a nivel de kernel.

## Admisión ponderada por inquilino {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` crea un controlador de admisión. El quantum
predeterminado de `WfqLayer.new()` es de 1000 microsegundos. Registre un peso
positivo con `register_tenant(name, weight)`. Actualizar un peso conserva el
crédito acumulado del inquilino.

Cada llamada `admit(tenant, cost_us)` añade `quantum × weight` al crédito de
ese inquilino. Si el saldo cubre el coste positivo, el controlador descuenta el
coste y admite la solicitud. En caso contrario conserva el crédito para el
siguiente intento. Un coste no positivo se rechaza. Los inquilinos no
registrados comparten el saldo `_default` cuando se ha registrado un valor
predeterminado. Sin un valor predeterminado, se admiten las solicitudes de
inquilinos no registrados con coste positivo.

El manejador lee `x-weft-tenant` y `x-weft-cost-us`. Un inquilino ausente
selecciona `_default`. Un coste ausente o no analizable selecciona el quantum
configurado. Un rechazo devuelve `WeftError.Overloaded` al llamador.

## `select biased` para el bucle de eventos del manejador {#select-biased-for-handler-event-loop}

Para autores de manejadores que escriben bucles de eventos de conexión:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` comprueba las ramas en orden de declaración; sin `biased`, el
entorno de ejecución aleatoriza el orden de las ramas para evitar inanición.
Use `biased` para priorización explícita y `select` simple para equidad.

## Orden de composición {#composition-order}

Una pila de contrapresión típica en un servidor perimetral:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // o .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // objetivo 5 ms, intervalo 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // inicial/mín/máx
    .layer(LoadShedLayer.default())              // convierte Pending en Err
    .build();
```

De exterior a interior:

1. WFQ planifica entre inquilinos — compuerta de equidad.
2. CoDel estrecha la concurrencia interna ante bufferbloat — compuerta de salud.
3. Vegas adapta el límite de concurrencia — compuerta de capacidad.
4. LoadShed convierte cualquier `Pending` restante en 503 — compuerta de fallo rápido.

## Política de descarte de carga {#load-shedding-policy}

Cuando `poll_ready() == Err(Overloaded)`, el marco responde:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` con una cabecera
  `Retry-After` (segundos).
- WebSocket: trama `Close` con código 1013 (Try Again Later).
- Connect / gRPC: estado `RESOURCE_EXHAUSTED` más la indicación de reintento
  equivalente.

El valor de retry-after se toma de la indicación de la capa que falló o toma
por defecto una constante específica de la capa.

## Estado {#status}

- **Implementación**: ConcurrencyLimit, RateLimit, LoadShed, adaptativo Vegas,
  CoDel, WFQ — todos completos.
- **Conformidad**: pasan las pruebas `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion`.
- **Fase**: 2 cerrada; la priorización SLA entre inquilinos es un seguimiento de
  la Fase 6.

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Conexión — tubería HTTP/1.1](./connection)
- [Modelo de errores](./error)

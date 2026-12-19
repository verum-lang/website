---
sidebar_position: 12
title: "Pruebas de simulación determinista"
description: "Ingeniería de calidad al nivel de TigerBeetle. Reloj con semilla, RNG, red simulada con inyección de caos, reproducción exacta bit a bit a partir de una sola semilla. Detecta errores lógicos que las pruebas unitarias no alcanzan."
locale: "es"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "d36f386a5196275c"
slug: "/es/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

Las pruebas de simulación determinista (DST, *Deterministic Simulation Testing*)
son el mecanismo de calidad infravalorado detrás del VOPR de 1000 núcleos de
TigerBeetle que ejecuta 2 milenios simulados al día, del recuento casi nulo de
errores que escapan a clientes en FoundationDB y del hipervisor determinista
comercial de Antithesis.

Para un marco verificable por construcción como Weft, SMT detecta errores de
implementación y DST detecta errores lógicos en la especificación.

Fuente: `core/net/weft/dst.vr`.

## ¿Por qué DST? {#why-dst}

Las pruebas unitarias demuestran que la implementación coincide con la
especificación en los casos que al autor de la prueba se le ocurrió escribir.
No alcanzan a detectar:

- Condiciones de carrera en el árbol de supervisores (`OneForAll` reiniciando
  hijos en el orden «incorrecto» ante un fallo simultáneo).
- Fugas de tareas cuando vence el período de gracia de cancelación bajo
  latencia caótica.
- OOM en la ruta de contrapresión cuando un servicio aguas arriba es muy lento y
  la tasa de llegada es muy alta.
- Inconsistencias en la reutilización del pool de conexiones bajo tiempo de
  espera agotado y cierre simultáneos.

DST sustituye tres fuentes de no determinismo por alternativas con semilla:

1. **Tiempo** — `TestClock` devuelve tiempo de simulación, no reloj de pared.
2. **Aleatoriedad** — `SeededRng` alimenta a todo consumidor aleatorio
   (fluctuación de balanceo de carga, retroceso exponencial, elección de
   subprotocolo, decisiones de HPACK).
3. **Red** — `SimNetwork` reemplaza `TcpStream` por una tubería simulada con
   controles de inyección de latencia, pérdida, reordenamiento y partición.

Además, un `TaskSchedule` obliga a que cada orden de eventos `poll` / `yield`
coincida con un entrelazado determinado por semilla — dos semillas idénticas
reproducen exactamente la misma ejecución bit a bit.

## `TestClock` — tiempo con semilla {#testclock-seeded-time}

```verum
public type TestClock is { /* opaco */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Dentro de una prueba DST, cada llamada a `Instant.now()` devuelve tiempo de
simulación. `TestClock.advance` hace avanzar la simulación y dispara cualquier
temporizador cuyo plazo se encuentre dentro de la ventana de avance.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — aleatoriedad determinista {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaco */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Garantía de reproducibilidad: la misma semilla produce el mismo flujo de bytes
entre ejecuciones, compilaciones y plataformas. El simulador utiliza una única
instancia de RNG y la pasa a través de cada consumidor, por lo que el orden de
consumo aleatorio forma parte de la planificación determinista.

## `NetworkEvent` — primitivas de caos {#networkevent-chaos-primitives}

```verum
// Un evento es lo que le ocurre a UNA operación, no una regla con una
// probabilidad adjunta — las probabilidades viven en SimNetworkConfig y
// el flujo ya las ha sorteado.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // descartar este envío o recepción
    | Reorder                         // intercambiar con la siguiente op pendiente
    | LatencySpike(Duration)          // retardo largo puntual
    | PeerPartition { until_ms: Int } // particionar por completo respecto al par
    | PeerReset;                      // forzar RST desde el par
```

`PacketLoss` y `Reorder` no transportan datos: para cuando existe un evento, la
suerte ya está echada para esa operación. `PeerPartition` aísla al par hasta un
plazo en lugar de dividir un conjunto de extremos nombrados — el simulador
modela una conexión, de modo que no existen listas `side_a` / `side_b`.

Los eventos de red se transmiten en flujo al simulador. El simulador los aplica
en orden a los bytes disponibles de forma determinista.

```verum
// Enteros por mil, no tasas Float: un simulador determinista que toma
// una semilla no debe comparar flotantes para decidir si descarta.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // tranquila: 100 us, sin pérdida
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0.5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0.1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaco */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Planificadores {#schedulers}

`TaskSchedule` define qué tarea obtiene el siguiente turno de `poll`:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Una prueba puede elegir la planificación (round-robin para equidad, aleatoria
para caos) más la semilla para controlar todo el entrelazado.

## `WeftSimulator` — el punto de entrada {#weftsimulator-the-entry-point}

```verum
// Sin campo `scheduler` — el determinismo proviene del reloj con semilla y
// del rng, y no hay ningún TaskSchedule que entregar.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // red tranquila
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // red caótica
}

public type WeftSimulator is { /* opaco */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // ejecuta la app de usuario dentro del sim
    public fn advance(&self, by: Duration);              // avanza la simulación
    public fn check<F>(&self, predicate: F);             // registra una propiedad a comprobar
    public fn invariants_ok(&self) -> Bool;              // todas las comprobaciones se cumplieron
    public fn assert_invariant<F>(&self, predicate: F);  // aserción puntual
}
```

## Patrón de pruebas de propiedades {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` tiene exactamente tres campos — clock, rng, network — y
    // una sola semilla controla los tres, lo que hace reproducible una ejecución:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...o `SimConfig.chaos_from_seed(seed)` para el preajuste de pérdida + latencia +
    // reordenamiento + partición. Para ajustarlo manualmente:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // No hay `run` ni `assert_invariant`. El LLAMADOR conduce la ejecución:
    // `advance(by: Duration)` mueve el reloj con semilla e incrementa el contador
    // de ticks, y `check` registra una violación sin abortar.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` toma un cierre NULARIO —
    // no recibe el simulador, por lo que el predicado captura cualquier estado
    // que necesite.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` solo REGISTRA; consulte al final e informe el recuento de ticks
    // para que una semilla que falla sea reproducible hasta el paso exacto.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

La configuración del simulador utiliza estos tipos y métodos:

* el campo de red recibe un **`SimNetworkConfig`**, no un `SimNetwork`.
  `SimNetwork` es un tipo distinto en otro subsistema
  (`core/net/quic/transport/abstraction.vr`, el simulador de datagramas QUIC)
  y no tiene `with_events`. El control de DST en Weft es `SimNetworkConfig`, con
  preajustes `default()` / `chaos()` y constructores por dimensión;
* `SimConfig` **no tiene campo `scheduler`**. La política de planificación es un
  objeto separado — `RoundRobinSchedule.new()` o `RandomSchedule.new(rng)` — y
  el `TaskSchedule` generado se pasa a la ejecución, no a la configuración.

Cada iteración:

1. Genera una semilla nueva.
2. Genera una lista de eventos y una planificación a partir de la semilla.
3. Arranca la aplicación de servidor del usuario dentro del simulador.
4. Conduce la simulación hasta completarse (colas drenadas, sin temporizadores
   pendientes, todas las tareas lanzadas completadas).
5. Evalúa el invariante. Un fallo vuelca la semilla para su reproducción.

## Catálogo de propiedades {#property-catalogue}

El módulo DST pre-registra las propiedades normativas del marco mediante un
nombre simbólico para que la granja de CI pueda agregar tasas de fallo:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Un nuevo invariante se incorpora al catálogo añadiéndolo aquí — ese es el paso
de «registro».

## Reproducción desde semilla {#replay-from-seed}

Cuando falla una propiedad, el simulador vuelca:

- la semilla,
- la traza de planificación,
- el flujo de eventos de red,
- la instantánea del estado final.

Una segunda invocación con la misma semilla reproduce el fallo bit a bit. El
simulador incluye una pasada de reducción (shrinking) que minimiza de forma
determinista la lista de eventos manteniendo la violación de la propiedad.

## Objetivos de escala en CI {#ci-scale-targets}

La cadencia prevista:

| Tubería | Iteraciones | Tiempo real | Cadencia |
|---|---|---|---|
| Por PR | 1 000 semillas únicas por propiedad | ~10 minutos | Cada PR |
| Nocturna | 1 000 000 de semillas por propiedad | ~6 horas en una granja de 64 núcleos | Nocturna |
| Continua | sin límite, distribuida en una granja de 1000 núcleos | 24/7 en segundo plano | Siempre activa |

Los contraejemplos se confirman en un corpus de regresión para que futuras
compilaciones re-ejecuten primero las semillas propensas a fallar.

## Diferencias respecto a la ingeniería del caos {#differences-from-chaos-engineering}

| Aspecto | Caos real (p. ej., Jepsen) | DST |
|---|---|---|
| Velocidad | Reloj de pared real | 1000x más rápido (sin E/S) |
| Determinismo | No determinista, difícil de reproducir | Reproducción exacta bit a bit |
| Coste de recursos | Clúster de nodos | Un único proceso |
| Alcance | Nivel de sistema distribuido | Corrección de un único proceso |
| Mejor para | Comportamiento operativo, latencia real | Invariantes lógicos, condiciones de carrera |

Ambas son valiosas. DST está aguas arriba — detecta lo que las pruebas
unitarias pasan por alto antes de desperdiciar una ejecución de caos en ello.

## Estado {#status}

- **Implementación**: primitivas del simulador completas (`TestClock`,
  `SeededRng`, `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`).
- **Conformidad**: pasa la prueba `dst_basic`.
- **Fase**: 6 cerrada para primitivas; la granja de CI de 1000 núcleos es un
  objetivo de despliegue de la Fase 7.
- **Siguiente**: curación automática del corpus de regresión por propiedad;
  pasada de reducción para minimización de contraejemplos.

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contrapresión](./backpressure)

---
sidebar_position: 5
title: "Oyente — bucle de aceptación, apagado en dos fases, SO_REUSEPORT"
description: "Oyente TCP con bucle de aceptación compartido, protocolo ConnectionRunner para HTTP/1.1 plano y variantes TLS, drenaje ordenado más detención forzosa, aislamiento de tareas por conexión y cumplimiento de presupuesto de concurrencia."
status: partial
status_detail: "core-tests/net/weft/listener pasa bajo el intérprete cubriendo los constructores de ListenerConfig, la liberación RAII al descartar en ConnectionLimiter y los límites de PerIpLimiter; el servicio completo de sockets nativos y el apagado elegante requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/es/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

El oyente gestiona el ciclo de vida de enlace / aceptación. El comportamiento por conexión
es enchufable mediante el protocolo `ConnectionRunner`, de modo que
un mismo bucle de aceptación impulsa variantes TCP plano (`Server<H>.serve()`),
con terminación TLS (`Server<H>.serve_tls(tls)` mediante `TlsHttp1Runner<H>`)
y HTTP/2 en texto claro con conocimiento previo (`Server<H>.serve_h2c(limits)` mediante
`Http2cRunner<H>`) sin código duplicado.

Fuente: `core/net/weft/listener.vr`.

## Inicio rápido {#quick-start}

Configure un `ListenerConfig` con tiempo de gracia de drenaje ordenado, `SO_REUSEPORT` y límites de concurrencia por IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Resumen de API {#api-summary}

| Símbolo | Rol | Comportamiento clave |
|---|---|---|
| `ListenerConfig` | Configuración de bucle de aceptación y drenaje | `default()` establece un máximo de 10.000 conexiones, 30 s de gracia de drenaje, límite de 100 por IP; constructores `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Protocolo por conexión enchufable | `run(&self, stream, peer)` impulsa las conexiones aceptadas; `refuse_overloaded(&self, stream)` rechaza conexiones cuando se agotan los presupuestos. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Ejecutores de protocolo integrados | HTTP/1.1 plano (lanza un escritor de `503` acotado a 1 s en sobrecarga), HTTP/1.1 con terminación TLS y andamiaje h2c con conocimiento previo (actualmente devuelve `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Primitivas de presupuesto de concurrencia | Contadores globales y por IP de conexiones activas con liberación RAII al descartarse. |

:::caution{title="Cobertura de oyente y apagado"}

Los controles focalizados del intérprete y nativos preservan los valores almacenados mediante
`Shared<AtomicBool>` y `Shared<AtomicInt>`. Estas comprobaciones atómicas no
establecen un ciclo de vida completo de oyente, cancelación o apagado.

Los controles HTTP del intérprete cubren respuestas binarias, plazos límite de cabeceras y
cancelación antes de leer. El tiempo de vida del guardia de mutex sigue incompleto, y la
propagación de cancelación nativa y el servicio de extremo a extremo requieren validación
por separado. Trata las API siguientes como contratos sujetos a esos límites; consulta
[cobertura de backends asíncronos](/es/docs/stdlib/async#backend-coverage) y
[tiempo de vida del guardia](/es/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` utiliza un límite de 10.000 conexiones, la configuración
predeterminada de conexión HTTP/1, un periodo de gracia de drenaje de 30 segundos y un límite por IP de
100. `max_connections()` lee el límite de conexiones configurado.

En un `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)` y
`with_listener_config(cfg)` configuran los presupuestos de conexiones y los ajustes
por conexión (`listener_config()` toma prestada la configuración resultante). En
`ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`
y `with_io_uring_strategy` configuran el apagado ordenado, la compartición de puertos,
los límites por par y la selección de estrategia de aceptación en Linux.

## `ConnectionRunner` — estrategia enchufable por conexión {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Conduce una conexión aceptada hasta su finalización. Posee el flujo.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Rechaza una conexión porque se agotó el presupuesto a nivel de oyente.
    /// Se invoca de forma síncrona dentro del bucle de aceptación;
    /// se ejecuta en la tarea de aceptación, no en una tarea generada.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Los implementadores deciden:

- si envuelven el socket en TLS o en cualquier otro transporte,
- qué protocolo hablar (HTTP/1.1, HTTP/2 mediante ALPN, WebSocket),
- qué responder a un cliente rechazado por sobrecarga.

Dos implementadores HTTP/1.1 vienen incluidos en la biblioteca estándar:

- `PlainHttp1Runner<H>` — HTTP/1.1 en texto plano, rechaza la sobrecarga con
  un `503 Service Unavailable` mínimo.
- `TlsHttp1Runner<H>` — envuelve el flujo en TLS antes de HTTP/1.1,
  descarta silenciosamente los sockets sobrecargados (no puede hablar texto plano).

Además de `Http2cRunner<H>` para conexiones HTTP/2 en texto claro con conocimiento
previo (lee directamente el prefacio de cliente HTTP/2 de 24 bytes; actualmente es un
andamiaje que responde `501 Not Implemented` sin despachar `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` implementa `ConnectionRunner`, `Clone` y (para
`H: Send + Sync`) `Send` y `Sync`. `run` invoca `serve_http1` de
`core.net.weft.connection`. `refuse_overloaded` lanza una tarea desacoplada con un
tiempo límite de 1.000 ms para escribir una respuesta fija `503 Service Unavailable` sin
detener nuevas aceptaciones.

## `accept_loop` — núcleo compartido para toda variante de servidor Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Genérico sobre el ejecutor — polimorfismo de coste cero mediante
monomorfización, sin objetos de protocolo en caja en la ruta crítica. El bucle:

1. Comprueba el token de cancelación; se interrumpe si está cancelado.
2. Comprueba el indicador `draining`; se interrumpe si se solicitó drenaje.
3. Invoca `listener.accept_cancellable(&token)`. Ante un error distinto de la
   cancelación (`EMFILE`, etc.), duerme 10 ms antes de reintentar.
4. En caso de éxito, el bucle de aceptación busca al par en su propio mapa y
   adquiere un espacio por par y luego un espacio global de conexión. Una conexión
   rechazada pasa a `runner.refuse_overloaded`.
5. La tarea de conexión recibe su tique y un ejecutor que comparte el
   manejador. Al descartar el tique se liberan los contadores. El mapa de pares
   permanece en el bucle de aceptación.

Tras salir del bucle, drena: espera a que las conexiones disponibles
completen hasta `drain_grace_ms` (basado en sondeo, tic de 50 ms).

## `Server<H>` — servidor HTTP/1.1 sobre TCP plano {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Enlaza un oyente TCP y lo envuelve con el manejador dado.
    /// Respeta config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Drenaje ordenado: deja de aceptar conexiones nuevas y señala a las
    /// conexiones keep-alive que incluyan `Connection: close` a continuación.
    public fn begin_drain(&self)

    /// Apagado completo: drenaje más cancelación del token. Los manejadores en
    /// ejecución observan la cancelación en su siguiente punto await.
    public fn shutdown(&self)

    /// Ejecuta HTTP/1.1 plano hasta que se dispare el token o se drene el oyente.
    public async fn serve(self) -> Result<(), Text>

    /// Ejecuta HTTP/1.1 con terminación TLS mediante `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Ejecuta HTTP/2 en texto claro con conocimiento previo mediante `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Conexiones WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` toma posesión de un
manejador. Cada conexión aceptada pasa su propia `WsSession` al método
`on_connect` de ese manejador. Un contador almacenado en el manejador observa
por tanto cada sesión servida por ese servidor. El tipo del manejador debe implementar
`WsHandler`, `Send` y `Sync` y satisfacer `'static`. Puede mantener estado
que no implemente `Clone`.

## Apagado en dos fases {#two-phase-shutdown}

Etapa 1 — `begin_drain()`:

- El indicador `draining` cambia a `true`.
- El bucle de aceptación comprueba el indicador al inicio de cada iteración y se interrumpe.
- Las conexiones keep-alive existentes detectan el indicador en su siguiente
  mensaje HTTP/1.1 y marcan `Connection: close` en la respuesta,
  de modo que el cliente se desconecta limpiamente tras un intercambio más.

Etapa 2 — `shutdown()`:

- Invoca `begin_drain()`.
- Cancela el token de cancelación.
- Las tareas de conexión que ya están en ejecución observan la cancelación en su siguiente
  punto `.await` consciente de la cancelación a través del token clonado del oyente.
- Tras sondear hasta `drain_grace_ms` (intervalos de 50 ms), `accept_loop`
  devuelve `Result.Ok(())` incluso si las tareas de conexión desacopladas aún no han salido.

Las dos fases dan a los operadores una elección: un drenaje suave (sin conexiones
nuevas, terminar las disponibles) frente a una detención forzosa (cancelar todo
con periodo de gracia).

## Traspaso azul/verde con `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Cuando se configura con `.with_reuseport(true)` (`ListenerConfig.reuseport` es
privado), `ListenerConfig.bind_listener` enlaza mediante `TcpListener.bind_reuseport`,
lo que permite que múltiples procesos enlacen el mismo puerto. Patrón:

1. El proceso nuevo arranca con `reuseport: true`. Tanto el proceso antiguo como el
   nuevo aceptan simultáneamente.
2. El proceso nuevo anuncia que está listo; el proceso antiguo inicia el drenaje.
3. Cuando el proceso antiguo drena todas las conexiones disponibles, finaliza.
4. El proceso nuevo pasa a ser el propietario del puerto.

Cero conexiones perdidas, sin brecha en el oyente.

Para QUIC / UDP, el patrón análogo utiliza un enrutador de ID de conexión eBPF
para que las conexiones QUIC existentes sigan llegando al proceso antiguo
mientras las nuevas van al proceso nuevo. Este soporte de enrutamiento de ID
de conexión eBPF para QUIC aún no está implementado.

## Propagación de cancelación {#cancellation-propagation}

El tiempo de vida de una conexión está acotado por:

- el token de cancelación a nivel de oyente (`shutdown()`),
- el `ConnectionConfig.idle_deadline_ms` por conexión aplicado por `read_until` dentro de `serve_http1`,
- `TimeoutLayer.ms(N)` por petición,
- errores a nivel de protocolo (RST, GOAWAY).

El token del oyente se clona en cada tarea de conexión generada.
Cuando se cancela el token a nivel de oyente, cada conexión disponible
lo ve en su siguiente `.await` — `read_cancellable`,
`write_cancellable`, recepciones de canal, esperas de temporizador — todos comprueban el
token. Estos son los límites de propagación previstos; la corrección completa
del apagado y la limpieza en nativo sigue sujeta a los límites de cobertura anteriores.

## Limitaciones conocidas {#known-limitations}

- Los controles atómicos y HTTP focalizados en el intérprete no establecen un servicio completo en nativo ni la corrección del apagado (véase la advertencia anterior).
- La aceptación multidisparo de `io_uring`, los búferes fijos registrados y el envío de copia cero requieren intrínsecos adicionales del kernel en Linux.
- El enrutamiento por ID de conexión con eBPF para reinicios azul/verde sin pérdidas en UDP/QUIC no está implementado.

## Documentación relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Conexión — tubería HTTP/1.1](./connection)
- [WeftApp](./overview)

---
title: Cliente QUIC
description: Conecta a un servidor QUIC v1 sobre UDP y TLS 1.3, abre flujos multiplexados, intercambia datagramas, gestiona errores y exporta métricas.
locale: "es"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/es/docs/cookbook/quic-client"
---

# Cliente QUIC {#quic-client}

El transporte QUIC en Verum puro (`core.net.quic`) implementa RFC 9000,
RFC 9001 (esquema de claves y handshake TLS 1.3) y RFC 9002 (detección de
pérdidas y control de congestión) directamente sobre UDP. Usa `QuicConfig` y
`QuicConnection` para conexiones cliente activas, y
`core.net.quic.transport_params` / `core.net.quic.stats` para inspección de
parámetros a nivel de cable y observabilidad en Prometheus.

## Conectar e intercambiar bytes en un flujo bidireccional {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Construye una configuración de cliente con `QuicConfig.client(server_name)` (que
habilita la verificación del certificado del par por defecto), selecciona los
protocolos ALPN y los límites de control de flujo, resuelve el `SocketAddr` del
par y conéctate con `QuicConnection.connect(&peer, config).await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // el par envió FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Constructores clave de cliente en `QuicConfig`:

| Constructor | Efecto |
| --- | --- |
| `QuicConfig.client(server_name)` | Rol cliente con SNI `server_name`, `verify_peer = true`, tiempo límite de inactividad de 30 s, ventana de conexión de 16 MiB. |
| `.with_alpn(&[Text])` | Añade identificadores de protocolo ALPN (por ejemplo `&["h3"]` o `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Habilita o deshabilita la validación del certificado del par (mantén `true` en producción). |
| `.with_initial_max_data(UInt64)` | Ventana inicial de control de flujo de recepción a nivel de conexión en bytes. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Ventana inicial de recepción para flujos bidireccionales abiertos localmente. |
| `.with_initial_max_streams_bidi(UInt64)` | Máximo de flujos bidireccionales concurrentes iniciados por el par. |
| `.with_max_idle_timeout(Duration)` | Tiempo límite de inactividad de la conexión (también acota la finalización del handshake). |
| `.with_datagrams(Bool)` | Anuncia soporte para datagramas no fiables según RFC 9221. |
| `.with_early_data(Bool)` | Habilita datos tempranos 0-RTT cuando estén soportados. |

Inspecciona los extremos activos con `conn.local_addr()`, `conn.peer_addr()` y
`conn.is_established()`.

## Flujos unidireccionales y terminación de flujos {#unidirectional-streams-and-stream-termination}

Usa `conn.open_uni_stream().await?` para mensajes de control o telemetría de
tipo «disparar y olvidar» donde no vuelve ninguna respuesta por el mismo flujo.
Cada `QuicStream` expone `stream_id()`, `direction()`
(`StreamDirection.Bidirectional` o `StreamDirection.Unidirectional`),
`write(&[Byte])`, `write_all(&[Byte])`, `read(&mut [Byte])`, `finish()`,
`reset(code)` (`RESET_STREAM`, abortando el lado emisor) y `stop_sending(code)`
(`STOP_SENDING`, abortando el lado receptor):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Eventos de conexión y datagramas no fiables (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Habilita los datagramas en `QuicConfig` con `.with_datagrams(true)` y transmite
cargas útiles con `conn.send_datagram(bytes).await?`. Recibe flujos iniciados
por el par, datagramas entrantes y notificaciones del ciclo de vida consultando
`conn.next_event().await?`:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Manejo de errores {#error-handling}

`core.net.quic.QuicError` distingue fallos al establecer la conexión, errores
de transporte RFC 9000 §20 (`TransportErrorCode`), códigos de cierre y
reinicio a nivel de aplicación (`ApplicationErrorCode`) y tiempos de espera:

| Variante de `QuicError` | Significado |
| --- | --- |
| `ConnectionRefused(Text)` | El par o la tabla de sesiones local rechazó la conexión. |
| `HandshakeFailed(Text)` | Falló el handshake TLS 1.3 o la verificación del certificado. |
| `TransportError { code, frame_type, reason }` | Error de transporte RFC 9000 §20.1 que porta un `TransportErrorCode` y el tipo de trama desencadenante. |
| `ApplicationError { code, reason }` | El par cerró la conexión con un `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | El par reinició `stream_id` mediante `RESET_STREAM`. |
| `IdleTimeout` | Expiró el temporizador de handshake o inactividad sin progreso del par. |
| `StatelessReset` | Se recibió un token de reinicio sin estado del par (RFC 9000 §10.3). |
| `VersionMismatch` | El par no soporta QUIC v1. |
| `InvalidTransportParameter(Text)` | Parámetro de transporte del par malformado o fuera de rango. |
| `Closed` | Se intentó una operación sobre una conexión o flujo cerrado. |

## Parámetros de transporte de bajo nivel y `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Cuando codifiques o valides parámetros de transporte QUIC directamente
(RFC 9000 §18), usa `core.net.quic.transport_params.{TransportParams, encode, decode}`
o `core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` construye una oferta TLS 1.3 y `TransportParams.client_defaults()` con un almacén de confianza vacío (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` carga las anclas de confianza del sistema y `.with_alpn(protocols)` (`List<List<Byte>>`) configura ofertas ALPN codificadas en cable.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

El anuncio predeterminado del cliente ocupa 53 bytes: una ventana de recepción
de conexión de 1 MiB, 256 KiB por flujo, 100 flujos bidireccionales y 100
unidireccionales, un tiempo límite de inactividad de 30 segundos y un límite de
dos IDs de conexión activos.

:::note{title="QuicConnection frente a core.net.quic.api.QuicClient"}

Usa `core.net.quic.QuicConnection.connect` (mostrado arriba) para conexiones
QUIC activas sobre UDP + TLS 1.3. La fachada separada
`core.net.quic.api.QuicClient` resuelve nombres de host mediante
`core.net.dns.resolve_async` (informando `QuicClientError.Resolve` ante fallos
de DNS) y devuelve `QuicClientError.Handshake` porque su gancho de transporte
no está conectado al entorno de ejecución UDP; las llamadas de flujo,
datagrama y cierre en `QuicClient` devuelven `QuicClientError.Closed`.

:::

## Observabilidad {#observability}

Registra los contadores y medidores observados de la conexión en una
instantánea `QuicStats` y exporta el formato de texto de Prometheus con
`render_connection`:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Las muestras renderizadas llevan la etiqueta de conexión `conn="conn-1"`.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo y matriz de contratos.
- [Paquetes](/es/docs/stdlib/net/quic/packets) — formatos de cable QUIC.
- [Parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) — catálogo de parámetros RFC 9000 §18.
- [Servidor QUIC](/es/docs/cookbook/quic-server) — cómo aceptar conexiones y flujos QUIC.
- [Cliente HTTP/3](/es/docs/cookbook/h3-client) — API de petición/respuesta HTTP/3 construida sobre `QuicConnection`.

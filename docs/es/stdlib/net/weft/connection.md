---
sidebar_position: 8
title: "Conexión — tubería HTTP/1.1"
description: "Bucle keep-alive HTTP/1.1 por conexión con codificación de transferencia fragmentada, límite de tamaño de carga útil, negociación de cierre de conexión consciente del drenado y cancelación en cada lectura."
locale: "es"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "a66b8fe7b0078ffc"
slug: "/es/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Tubería HTTP/1.1 por conexión. Una única tarea lanzada impulsa un flujo
TCP / TLS / vsock / UDS a través del bucle keep-alive hasta que el cliente
cierra, el listener drena o se activa el token de cancelación.

Fuente: `core/net/weft/connection.vr`.

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,           // por defecto 1 MiB
    read_buffer_capacity: Int,       // por defecto 16 KiB
    keep_alive: Bool,                // por defecto true
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
        }
    }
}
```

Las anulaciones a nivel de listener fluyen a través de
`ListenerConfig.connection`.

## `serve_http1` — el punto de entrada de la tubería {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    config: ConnectionConfig,
) -> Result<(), ConnError>;
```

El ejecutor es propietario del manejador mientras dura la conexión. El bucle
HTTP/1.1 toma prestado ese manejador a lo largo de cada solicitud.

Comportamiento:

1. **Comprobación de token** al inicio de cada iteración del bucle. Si está
   cancelado, devuelve `Err(Cancelled)`.
2. **Comprobación de drenado** — si la bandera `draining` a nivel de listener
   está activa, la respuesta siguiente se marca con `Connection: close` y el
   bucle sale después del mensaje.
3. **Lectura de la solicitud** — acumula bytes hasta que el analizador declara
   `Done { consumed, body_len, body_start }` o `Error`.
4. **Marca de tiempo de permanencia** — registra `x-weft-submitted-at` (ms) para
   que la capa de admisión CoDel pueda calcular el tiempo en cola aguas abajo.
   Cualquier valor suministrado por el cliente se preserva como
   `x-weft-submitted-at-client` para detectar intentos de inyección.
5. **Lectura del cuerpo** — content-length o fragmentado (chunked). Tope estricto
   en `max_request_size`. El truncamiento devuelve 413.
6. **Despacho** a `app.handle(request)`. Éxito o error renderizado mediante
   `IntoResponse`.
7. **Marcado** de `Connection: keep-alive` o `Connection: close` en la
   respuesta en función de la versión HTTP, la cabecera `Connection` de la
   solicitud, la configuración del servidor y el estado de drenado.
8. **Escritura de la respuesta** — tolerante a escrituras parciales; reintenta
   hasta vaciar completamente el búfer. Los errores de E/S devuelven `Err(Io)`.
9. **Bucle o retorno** — `KeepAlive.Continue` mantiene la conexión;
   `KeepAlive.Close` sale.

## `ConnError` — errores tipados del bucle de conexión {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // el error tipado, no Text
    | Parse(ParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // protección slowloris
    | HandlerError(WeftError);
```

Estos errores nunca llegan al cliente como bytes en el cable — son
clasificaciones internas para registro y métricas. La respuesta en el cable ya
fue escrita (o no pudo escribirse) en el momento en que aflora el error.

## Marcado de tiempo de permanencia {#sojourn-time-stamping}

La marca es una marca de tiempo en milisegundos capturada en el momento en que
el listener comienza a leer la solicitud. La capa CoDel la lee y calcula
`now - stamp` para obtener el tiempo en cola. Si el tiempo de permanencia p95
supera `target` (por defecto 100 ms) durante 5 segundos seguidos, la capa
estrecha el límite de concurrencia — FQ-CoDel en la capa de aplicación.

La marca también resulta útil para trazado: la duración desde la aceptación
hasta el inicio del manejador proporciona la profundidad de la cola sin
instrumentar cada capa intermedia.

## Codificación de transferencia fragmentada {#chunked-transfer-encoding}

La decodificación fragmentada (chunked) de entrada pasa por `ChunkedDecoder` de
`core.net.http_parser`. El decodificador recibe porciones del búfer acumulado y
emite:

- `ChunkOutput { consumed, data_start, data_len }` por cada carga útil de
  fragmento (la conexión añade `data_len` bytes al búfer de salida del cuerpo);
- `ChunkEnd { consumed }` tras el fragmento de longitud cero y el terminador de
  tráileres. El recuento incluye la línea en blanco final.
- `ChunkNeedMore` cuando se necesitan más bytes (la conexión lee más del flujo
  y vuelve a alimentar al decodificador);
- `ChunkErr(error)` ante una violación de protocolo — la conexión escribe una
  respuesta 400 y devuelve el error.

El tope estricto sobre el tamaño total del cuerpo decodificado es
`max_request_size`. Un cliente malicioso o defectuoso no puede agotar la memoria
enviando fragmentos indefinidamente.

La fragmentación de salida (transmisión en flujo de respuestas del lado del
servidor) sigue actualmente un flujo de longitud de contenido fija; la transmisión
de respuestas fragmentadas aún no está implementada.

## Decisión de keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Reglas:

- Si la configuración del servidor desactiva keep-alive o el listener está
  drenando, devuelve `false`.
- Para HTTP/1.1: keep-alive **salvo** que el cliente haya enviado
  `Connection: close`.
- Para HTTP/1.0: keep-alive **solo si** el cliente envió
  `Connection: keep-alive`.
- Para otras versiones: sin keep-alive (HTTP/2 / HTTP/3 usan su propio
  multiplexado; no debería alcanzarse esta ruta).

La comparación utiliza `eq_ignore_case` rápido en ASCII sobre el valor prestado
— sin asignar un `Text` nuevo por solicitud.

## Propagación de cancelación {#cancellation-propagation}

Cada `read_cancellable` y `write_response` comprueba el token de cancelación.
El flujo:

1. `accept_loop` clona el token a nivel de listener dentro de la tarea lanzada.
2. `serve_http1` sondea el token al inicio de cada iteración del bucle.
3. Dentro de `read_cancellable`, el entorno de ejecución registra un manejador
   de cancelación que cancela la llamada al sistema `recv` disponible del kernel.
4. Los puntos `await` del manejador también pueden ver el mismo token propagado
   mediante `provide CancellationToken = ...`.

Resultado: cuando se solicita el apagado, toda conexión disponible ve la
cancelación dentro de `idle_timeout` desde la siguiente lectura, o antes si hay
una escritura en curso. No existe ningún plazo mediante el cual un cliente lento
pueda mantener viva una conexión más allá del apagado.

## Estado {#status}

- **Implementación**: completa (keep-alive, entrada fragmentada, consciente del
  drenado, aplicación de 413, cancelación en todo el recorrido).
- **Conformidad**: cubierta por las pruebas `hello_world`,
  `slow_loris_pool_exhaustion` y `graceful_shutdown`.
- **Fase**: 1 + 2 cerradas.
- **Fuera de alcance para la versión actual**: salida fragmentada (transmisión
  en flujo del lado del servidor), pipelining HTTP/1.1 (múltiples solicitudes en
  vuelo sobre una misma conexión), mecanismo de banda lateral para actualización
  HTTP (p. ej., la actualización a WebSocket la gestiona un `WsRunner`
  separado).

## Documentación relacionada {#related-documentation}

- [Listener](./listener)
- [Transporte](./transport)
- [TLS](../tls/)

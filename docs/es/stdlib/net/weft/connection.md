---
sidebar_position: 8
title: "Conexión — tubería HTTP/1.1"
description: "Bucle keep-alive HTTP/1.1 por conexión con decodificación fragmentada de entrada, plazos límite por fase, límite de tamaño de carga útil, negociación de cierre de conexión consciente del drenado y cancelación en cada lectura."
status: partial
status_detail: "core-tests/net/weft/connection pasa bajo el intérprete cubriendo los valores por defecto y la clonación de ConnectionConfig y las variantes de ConnError; el servicio HTTP/1.1 de extremo a extremo y la paridad nativa AOT requieren validación por separado."
locale: "es"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/es/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Tubería HTTP/1.1 por conexión. Una única tarea lanzada impulsa un flujo
`WeftTransport` (TCP plano, TCP envuelto en TLS o un transporte personalizado)
a través del bucle keep-alive mientras llegan solicitudes, saliendo cuando el
cliente cierra, el listener drena, vence un plazo límite o se activa el token de
cancelación.

Fuente: `core/net/weft/connection.vr`.

## Inicio rápido {#quick-start}

Cree una configuración HTTP/1.1 por conexión utilizando los límites estándar y los plazos límite por fase:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Resumen de API {#api-summary}

| Símbolo | Rol | Comportamiento clave |
|---|---|---|
| `ConnectionConfig` | Límites y plazos por conexión | `default()` establece un máximo de solicitud de 1 MiB, búfer de lectura de 16 KiB, keep-alive activado, plazos de 5 s cabecera / 30 s cuerpo / 60 s inactividad; `with_pool` y `with_arena_pool` habilitan slabs/arenas agrupados. |
| `serve_http1<T, S>(...)` | Bucle de tubería keep-alive HTTP/1.1 | Comprueba `CancellationToken` y la bandera `draining` del oyente en cada turno, aplica plazos por fase, estampa `x-weft-submitted-at` e invoca el `Handler`. |
| `ConnError` | ADT tipado de fallo de conexión | Distingue `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), sintaxis en el cable mal formada (`Parse`) y errores de E/S de transporte; implementa `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // por defecto 1 MiB
    public read_buffer_capacity: Int,       // por defecto 16 KiB
    public keep_alive: Bool,                // por defecto true
    public header_deadline_ms: Int,         // por defecto 5_000 (0 desactiva)
    public body_deadline_ms: Int,           // por defecto 30_000 (0 desactiva)
    public idle_deadline_ms: Int,           // por defecto 60_000 (0 desactiva)
    pool: Maybe<Shared<BufferPool>>,        // privado; por defecto Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privado; por defecto Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implementa `Clone`. Las anulaciones a nivel de aplicación fluyen
a través de `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` es
privado y `ListenerConfig.with_connection_config` es `public(in core.net.weft)`).
Activar `with_pool` concede una ranura `BufferHandle` por mensaje y refleja las
lecturas entrantes en ese bloque; activar `with_arena_pool` concede un
`ArenaLease` por solicitud cuya arena se reinicia al descartarse.

## `serve_http1` — el punto de entrada de la tubería {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

El ejecutor es propietario del manejador mientras dura la conexión. El bucle
HTTP/1.1 toma prestado ese manejador a lo largo de cada solicitud.

Comportamiento:

1. **Comprobación de token** al inicio de cada iteración del bucle. Si está
   cancelado, devuelve `Result.Err(ConnError.Cancelled)`.
2. **Comprobación de drenado** — si la bandera `draining` a nivel de listener
   está activa, se desactiva keep-alive para el siguiente mensaje de modo que la
   respuesta se marca con `Connection: close` y el bucle sale tras escribirla.
3. **Lectura de la solicitud** — acumula bytes mediante `read_until` con el
   plazo límite de fase activo (`header_deadline_ms` en la primera solicitud;
   `idle_deadline_ms` antes del primer byte de solicitudes keep-alive
   posteriores, cambiando a `header_deadline_ms` al llegar el primer byte) y
   alimenta `HttpParser` para obtener
   `ParseProgress.Done { consumed, body_len, body_start }` o `ParseProgress.Error`
   (los errores de análisis de cabeceras devuelven `ConnError.Parse(e)` directamente sin escribir una
   respuesta `400`). Superar `max_request_size` devuelve `413` (`ConnError.TooLarge`);
   el vencimiento de un plazo límite devuelve `408` (`ConnError.ReadTimeout`).
4. **Marca de tiempo de permanencia** — registra `x-weft-submitted-at` (ms) para
   que la capa de admisión CoDel pueda calcular el tiempo en cola aguas abajo.
   Cualquier valor suministrado por el cliente se preserva como
   `x-weft-submitted-at-client` para detectar intentos de inyección.
5. **Lectura del cuerpo** — content-length o fragmentado (chunked) bajo
   `body_deadline_ms`. Tope estricto en `max_request_size`. Los cuerpos
   excedidos devuelven `413` (`ConnError.TooLarge`), los fragmentos malformados
   devuelven `400` (`ConnError.Parse`) y los tiempos de espera agotados del
   cuerpo devuelven `408` (`ConnError.ReadTimeout`).
6. **Despacho** a `app.handle(request)` dentro de una barrera de pánico
   `try ... recover`. Los errores del manejador se renderizan mediante
   `IntoResponse`; un pánico del manejador produce un `500 Internal Server Error`
   genérico con `Connection: close` sin reproducir la carga útil del pánico.
7. **Marcado** de `Connection: keep-alive` o `Connection: close` en la
   respuesta en función de la versión HTTP, la cabecera `Connection` de la
   solicitud, la configuración del servidor, la recuperación de pánico y el
   estado de drenado.
8. **Escritura de la respuesta** — serializa la trama de respuesta en `List<Byte>`
   y la envía mediante `stream.write_frame(out).await`. Los errores de E/S
   devuelven `Result.Err(ConnError.IoFailed(e))`.
9. **Bucle o retorno** — la decisión interna de keep-alive continúa
   con la siguiente solicitud o sale limpiamente con `Result.Ok(())`.

## `ConnError` — errores tipados del bucle de conexión {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // el error tipado, no Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // protección slowloris
    | HandlerError(WeftError);
```

`ConnError` implementa `Display`, `Debug`, `PartialEq` y `Eq`. Estas variantes
nunca llegan al cliente como bytes en el cable — son clasificaciones internas para
registro y métricas. La respuesta en el cable ya fue escrita (o no pudo
escribirse) en el momento en que aflora el error.

## Marcado de tiempo de permanencia {#sojourn-time-stamping}

La marca es una marca de tiempo en milisegundos capturada cuando la conexión
comienza a leer la solicitud. `CoDelLayer` (`core.net.weft.backpressure`) lee
`x-weft-submitted-at` y calcula `now - stamp` como el tiempo de permanencia de
la solicitud. Cuando el mínimo de permanencia observado en una ventana deslizante
`interval_ms` (por defecto `100` ms) supera `target_ms` (por defecto `5` ms),
CoDel entra en modo de descarte y rechaza las solicitudes excedentes con
`WeftError.Overloaded`.

La marca también resulta útil para trazado: la duración desde la aceptación
hasta el inicio del manejador proporciona la profundidad de la cola sin
instrumentar las capas intermedias.

## Codificación de transferencia fragmentada {#chunked-transfer-encoding}

La decodificación fragmentada (chunked) de entrada pasa por `ChunkedDecoder` de
`core.net.http_parser`. El decodificador recibe porciones del búfer acumulado y
emite variantes de `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` por cada carga útil de
  fragmento (la conexión añade `data_len` bytes al búfer de salida del cuerpo);
- `ChunkEnd { consumed }` tras el fragmento de longitud cero y el terminador de
  tráileres. El recuento incluye la línea en blanco final.
- `ChunkNeedMore` cuando se necesitan más bytes (la conexión lee más del flujo
  y vuelve a alimentar al decodificador);
- `ChunkErr(error)` ante una violación de protocolo — la conexión escribe una
  respuesta 400 y devuelve `ConnError.Parse(error)`.

El tope estricto sobre el tamaño total del cuerpo decodificado es
`max_request_size`. Un cliente malicioso o defectuoso no puede agotar la memoria
enviando fragmentos indefinidamente.

Las respuestas del lado del servidor utilizan entramado de longitud de contenido
fija; la transmisión en flujo de respuestas fragmentadas no está disponible.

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

Cada lectura de cabeceras y de cuerpo utiliza `read_until` con el
`CancellationToken` de la conexión y el plazo límite de fase activo. El flujo:

1. `accept_loop` clona el token a nivel de listener dentro de la tarea lanzada.
2. `serve_http1` comprueba `token.is_cancelled()` al inicio de cada iteración del bucle.
3. Dentro de `read_until`, cada sondeo comprueba `token.throw_if_cancelled()` y el
   plazo límite de fase antes de invocar `poll_transport_read`.
4. Los puntos `await` del manejador también pueden observar el mismo token cuando
   se propaga mediante `provide CancellationToken = ...`.

Cuando se solicita el apagado, toda conexión inactiva o en lectura observa la
cancelación en su siguiente sondeo o dentro de `idle_deadline_ms` /
`header_deadline_ms`, mientras que un `write_frame` activo termina de transmitir
su respuesta salvo que el transporte falle o esté semicerrado.

## Limitaciones conocidas {#known-limitations}

- Las respuestas del lado del servidor usan entramado de `Content-Length` fijo; la transmisión en flujo de respuestas fragmentadas no está implementada en `serve_http1`.
- El pipelining de solicitudes HTTP/1.1 (múltiples solicitudes en vuelo simultáneamente sobre un único flujo TCP) no está soportado.
- Las actualizaciones de protocolo HTTP (como WebSocket) se manejan por separado mediante `WsServer` en lugar de actualizarse en el sitio desde `serve_http1`.

## Documentación relacionada {#related-documentation}

- [Listener](./listener)
- [Transporte](./transport)
- [TLS](../tls/)

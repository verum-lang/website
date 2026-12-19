---
title: core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK
description: "Implementación en Verum puro del protocolo de red HTTP/2 (capa de tramas, SETTINGS, máquina de estados de flujo) y compresión de cabeceras HPACK (tablas estática/dinámica, Huffman, formas literales). La base para cualquier cliente, servidor o proxy HTTP/2."
status: undocumented
locale: "es"
canonicalId: "stdlib/http2"
canonicalSha256: "b1d3c713bcadc0cb"
slug: "/es/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementación en Verum puro de HTTP/2 (RFC 7540) y su formato hermano de
compresión de cabeceras HPACK (RFC 7541). `core.net.http2` proporciona las
primitivas a nivel de red — codificación y decodificación de tramas, codificador y
decodificador HPACK, máquina de estados de flujo — a partir de las cuales se
ensambla un cliente, un servidor o un proxy transparente.

## Alineación con especificaciones {#spec-alignment}

| Especificación | Título | Cobertura |
|---|---|---|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Capa de tramas, SETTINGS, máquina de estados de flujo, GOAWAY, códigos de error |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabla estática (§A), tabla dinámica, Huffman (§B), códec de enteros (§5.1), formas literales (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (deja obsoleto a 7540) | Todas las aclaraciones incorporadas; el árbol de prioridades de flujo está obsoleto y no se implementa |

## Organización del módulo {#module-layout}

| Submódulo | Propósito |
|---|---|
| `core.net.http2` (mod) | `PREFACE` (secuencia mágica de 24 bytes), reexportaciones planas de la superficie pública siguiente |
| `core.net.http2.error` | Variante con etiqueta de ámbito `Http2Error`, `ErrorCode` con las 14 constantes del RFC §7 |
| `core.net.http2.frame` | `FrameHeader`, tipo algebraico tipado `Frame`, `FrameType`, `FrameFlags`, codificación / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valores predeterminados del RFC §6.5.2, `apply` con verificación de límites |
| `core.net.http2.huffman` | Codificación Huffman del Apéndice B del RFC 7541 y decodificación acotada con la tabla compartida por HPACK y QPACK |
| `core.net.http2.static_table` | Tabla estática HPACK de 61 entradas (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Prefacio de conexión {#connection-preface}

Toda conexión HTTP/2 se abre con el cliente transmitiendo exactamente
estos 24 bytes (RFC 7540 §3.5) inmediatamente después de completarse el TLS
negociado por ALPN:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Después del prefacio cada par envía una trama `SETTINGS`; las tramas SETTINGS no
son opcionales y aparecen antes que cualquier otro tipo de trama.

## Canalización de tramas {#frame-pipeline}

```mermaid
flowchart LR
    R["Leer cabecera de 9 bytes"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|sí| P["Leer carga útil"]
    P --> F[Frame.decode_payload]
    F --> M["despachar por variante"]
```

Un bucle mínimo:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Decodificación HPACK + paso en la máquina de estados de flujo + despacho a la aplicación.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilización de control de flujo + ensamblado del cuerpo.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM manejados por el controlador de conexión */ }
        }
    }
}
```

## Tipos de trama (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Tipo | Hex | Propósito | ID de flujo válido |
|---|---|---|---|
| `DataFrame` | 0x0 | Datos de aplicación; sujetos a control de flujo | stream ≠ 0 |
| `HeadersFrame` | 0x1 | Bloque de cabeceras de petición / respuesta | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Prioridad informativa (obsoleta en 9113) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Terminar un único flujo | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Parámetros de conexión / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Reserva de push del servidor | stream ≠ 0 |
| `PingFrame` | 0x6 | Keepalive / sonda de RTT | stream = 0 |
| `GoAwayFrame` | 0x7 | Cierre ordenado de conexión | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Crédito de control de flujo | 0 o ID de flujo |
| `ContinuationFrame` | 0x9 | Cola de HEADERS / PUSH_PROMISE | stream ≠ 0 |

Una trama en el ID de flujo incorrecto se manifiesta como un `Http2Error.ConnectionError`
con `ErrorCode.PROTOCOL_ERROR` — .1, `stream 0` está reservado
para tramas de ámbito de conexión y no puede transportar datos de petición o respuesta.

## `SettingId` y `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Valores predeterminados y límites {#default-values-and-bounds}

| Parámetro | Predeterminado RFC | Límites |
|---|---|---|
| HEADER_TABLE_SIZE | 4096 | entero sin signo de 32 bits, sin límite superior estricto |
| ENABLE_PUSH | 1 (true) | 0 o 1 — cualquier otro valor es `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | ilimitado | 0 deshabilita nuevos flujos (válido) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; el desbordamiento es `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; fuera de rango es `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | ilimitado | informativo — los pares aún pueden excederlo |

`Settings.apply(id, value)` realiza estas comprobaciones de límites y devuelve
un `Http2Error.ConnectionError` en caso de infracción, de modo que un par con
comportamiento incorrecto no pueda corromper silenciosamente el estado de la conexión. Los `SettingId`
desconocidos se ignoran (§6.5.2, MUST).

## HPACK {#hpack}

HPACK codifica una secuencia de campos de cabecera como *representaciones*:

| Forma | Prefijo | § | Uso |
|---|---|---|---|
| Campo de cabecera indexado | `0b1xxxxxxx` | 6.1 | Referencia a una entrada de tabla estática/dinámica |
| Literal con indexación incremental | `0b01xxxxxx` | 6.2.1 | Emite + inserta en la tabla dinámica |
| Literal sin indexación | `0b0000xxxx` | 6.2.2 | Emite sin insertar |
| Literal nunca indexado | `0b0001xxxx` | 6.2.3 | Emite; los proxies deben reenviarlo como nunca indexado |
| Actualización de tamaño de tabla dinámica | `0b001xxxxx` | 6.3 | Reduce / amplía la tabla dinámica del decodificador |

### Par codificador / decodificador {#encoder-decoder-pair}

Mantén un codificador y un decodificador para cada dirección de una conexión. Aquí el primer literal entra en la tabla dinámica. El segundo utiliza la representación nunca indexada.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

El decodificador devuelve los campos en orden de transmisión. Los métodos `name()` y `value()` de cada campo toman prestado su texto. Los índices inválidos producen `HpackError.InvalidIndex`.

### Dimensionamiento de la tabla dinámica {#dynamic-table-sizing}

La tabla dinámica comienza en `DEFAULT_HEADER_TABLE_SIZE = 4096` bytes.
Cuando los SETTINGS del par anuncian un `HEADER_TABLE_SIZE` diferente, el
decodificador redimensiona de inmediato (§6.3). El codificador puede programar un cambio de tamaño
mediante `schedule_resize(new_max)` — la siguiente llamada a `encode` emite una
representación de actualización §6.3 delante del bloque de cabeceras.

Cada entrada cuesta la longitud en bytes de su nombre y valor más 32 bytes.
Una inserción mayor que el máximo vacía la tabla dinámica. El campo
sobredimensionado sigue apareciendo en la lista de cabeceras decodificada.

## Tabla estática (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` devuelve `Maybe<HpackStaticEntry>`.
Los índices del 1 al 61 seleccionan entradas desde `:authority` hasta
`www-authenticate`. Cualquier otro índice produce `Maybe.None`. Tanto `name()` como
`value()` toman prestado texto estático. En una búsqueda combinada con `Http2DynamicTable.lookup`,
el índice 62 selecciona la entrada dinámica más reciente.

## Máquina de estados de flujo (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: enviar PUSH_PROMISE
    Idle --> ReservedRemote: recibir PUSH_PROMISE
    Idle --> Open: enviar/recibir HEADERS (sin END_STREAM)
    Idle --> HalfClosedLocal: enviar HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recibir HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: enviar HEADERS
    ReservedRemote --> HalfClosedLocal: recibir HEADERS
    Open --> HalfClosedLocal: enviar END_STREAM
    Open --> HalfClosedRemote: recibir END_STREAM
    HalfClosedLocal --> Closed: recibir END_STREAM o RST_STREAM
    HalfClosedRemote --> Closed: enviar END_STREAM o RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // los flujos del cliente son impares
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Las transiciones inválidas se manifiestan como `StreamTransitionError.InvalidTransition
{ state, event }`; el controlador de conexión las traduce a un
`RST_STREAM` a nivel de flujo con `PROTOCOL_ERROR` o a un `GOAWAY` a nivel de conexión
según la gravedad (§5.4.1 frente a §5.4.2).

### Asignación de ID de flujo {#stream-id-allocation}

| Rol | Paridad | Auxiliar |
|---|---|---|
| Iniciado por el cliente | Impar | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Push del servidor | Par | `next_server_stream_id(current) -> Maybe<UInt32>` |

Ambos devuelven `None` una vez agotado el espacio de identificadores de 31 bits (`0x7FFFFFFF`) — el controlador DEBE entonces enviar `GOAWAY` y cerrar la
conexión (RFC 7540 §5.1.1).

## Modelo de errores {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### Constantes de `ErrorCode` (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Nombre | Significado |
|---|---|---|
| 0x00 | `NO_ERROR` | Cierre limpio |
| 0x01 | `PROTOCOL_ERROR` | Infracción genérica de la especificación |
| 0x02 | `INTERNAL_ERROR` | Error interno del par |
| 0x03 | `FLOW_CONTROL_ERROR` | Contabilización de ventana inconsistente |
| 0x04 | `SETTINGS_TIMEOUT` | El ACK de SETTINGS tardó demasiado |
| 0x05 | `STREAM_CLOSED` | Se recibieron tramas en un flujo cerrado |
| 0x06 | `FRAME_SIZE_ERROR` | La trama superó MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | El servidor rechazó procesar el flujo — es seguro reintentar |
| 0x08 | `CANCEL` | La petición ya no es necesaria |
| 0x09 | `COMPRESSION_ERROR` | Estado HPACK corrupto — fatal para la conexión |
| 0x0A | `CONNECT_ERROR` | Falló el túnel del método CONNECT |
| 0x0B | `ENHANCE_YOUR_CALM` | Control de admisión — reducir la tasa |
| 0x0C | `INADEQUATE_SECURITY` | Parámetros TLS demasiado débiles |
| 0x0D | `HTTP_1_1_REQUIRED` | El par no puede hablar HTTP/2 en esta petición |

`connection_error(code, reason)` y `stream_error(stream_id, code, reason)`
son los constructores canónicos; envuelven el código `u32` sin procesar en
`ErrorCode.new` y clonan el texto del motivo.

## Control de flujo {#flow-control}

`INITIAL_WINDOW_SIZE` (65535 por defecto) acota cuántos datos DATA puede
transmitir cada par antes de recibir un `WINDOW_UPDATE`. Cada trama DATA
decrementa tanto la ventana a nivel de flujo como la ventana a nivel de conexión; una
ventana que llegara a ser negativa es un `FLOW_CONTROL_ERROR`. La capa de tramas
lleva el seguimiento de los enteros de crédito sin procesar; la orquestación de nivel superior
(autoajuste basado en BDP, priorización por flujo) se sitúa por encima de este
módulo y suele implementarse en la capa de middleware weft.

## Diferido {#deferred}

- Árbol de prioridades completo del RFC 7540 §5.3 (declarado obsoleto en RFC 9113 en favor
  del esquema de prioridades extensibles usado por HTTP/3).
- Autoajuste automático de ventana basado en BDP (reside en el controlador de conexión,
  no en la capa de red).
- Enlace de negociación ALPN — `core.net.tls` expone el ALPN seleccionado.

## Véase también {#see-also}

- [`stdlib/net/http3`](/es/docs/stdlib/net/http3/) — HTTP/3 + QPACK; comparte
  la filosofía de diseño de tabla estática.
- [`stdlib/net/tls`](/es/docs/stdlib/net/tls/) — handshake TLS 1.3 que
  transporta el identificador ALPN `h2`.
- [`stdlib/compress`](/es/docs/stdlib/compress) — los cuerpos opcionales
  estilo `permessage-deflate` se sitúan por encima de HPACK, no dentro de él.

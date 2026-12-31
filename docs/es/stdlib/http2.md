---
sidebar_position: 37
title: core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK
description: "Implementación en Verum puro del protocolo de cable HTTP/2 (capa de tramas, SETTINGS, máquina de estados de flujo) y compresión de cabeceras HPACK (tablas estática/dinámica, Huffman, formas literales). La base para cualquier cliente, servidor o proxy HTTP/2."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en los 8 submódulos de core-tests/net/http2: error, hpack, static_table y stream son stable, mientras que las suites paraguas, frame, settings y huffman cuentan con cobertura partial; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/es/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

Implementación en Verum puro de HTTP/2 (RFC 7540 / RFC 9113) y su formato hermano de
compresión de cabeceras HPACK (RFC 7541), ubicada en el **Anillo 5 — domain** en `core/rings.toml`.
`core.net.http2` proporciona las primitivas a nivel de cable —codificación y decodificación de
tramas, codificador y decodificador HPACK, validación de `SETTINGS` y la máquina de estados finitos
por flujo— a partir de las cuales se ensambla un cliente, un servidor o un proxy transparente HTTP/2.

## Cómo elegir un componente HTTP/2 {#choosing-an-http2-component}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Analizar o serializar cabeceras de 9 bytes y tramas tipadas (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Negociar límites de conexión y validar los rangos de RFC §6.5.2 | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Comprimir y descomprimir bloques de cabeceras con tablas estática y dinámica | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| Rastrear transiciones del ciclo de vida de flujo según RFC §5.1 y asignar identificadores de flujo | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Códec Huffman compartido o tabla estática de cabeceras de 61 entradas (reutilizados también por QPACK) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Redes de nivel superior, transporte QUIC/HTTP/3 o planos de control de malla de servicios (*service mesh*) | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) o [`core.mesh`](./mesh) | Módulos hermanos de red / mesh |

## Alineación con especificaciones {#spec-alignment}

| Especificación | Título | Cobertura |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Capa de tramas, SETTINGS, máquina de estados de flujo, GOAWAY, códigos de error |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Tabla estática (§A), tabla dinámica, Huffman (§B), códec de enteros (§5.1), formas literales (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (deja obsoleto a 7540) | Aclaraciones incorporadas; el árbol de prioridades de flujo está obsoleto y no se implementa |

## Organización del módulo {#module-layout}

| Submódulo | Propósito |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (secuencia mágica de 24 bytes) y reexportaciones de los tipos principales de tramas, SETTINGS, codificador/decodificador HPACK, máquina de estados de flujo y errores (importe los submódulos directamente para `StreamEvent`, `PriorityData`, constantes de configuración, `Http2DynamicTable`, `huffman` y `static_table`) |
| `core.net.http2.error` | Variante `Http2Error` etiquetada por ámbito, `ErrorCode` con las 14 constantes RFC §7, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, ADT tipado `Http2Frame`, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, valores predeterminados RFC §6.5.2, `apply` con comprobación de límites |
| `core.net.http2.huffman` | Codificación Huffman del Apéndice B de RFC 7541 y decodificación acotada compartida por HPACK y QPACK |
| `core.net.http2.static_table` | Tabla estática HPACK de 61 entradas (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, asignadores de ID de flujo |

## Inicio rápido {#quick-start}

Codifique y decodifique un bloque de cabeceras HPACK de HTTP/2 y haga avanzar una máquina de estados de flujo de cliente desde `Idle` hasta `Closed`:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Prefacio de conexión {#connection-preface}

Toda conexión HTTP/2 comienza con el cliente transmitiendo exactamente estos 24 bytes (RFC 9113 §3.4) inmediatamente después de completar TLS negociado por ALPN (`h2`):

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// En TcpStream use write_all_bytes(&PREFACE).await (TlsStream expone async write_all).
// El auxiliar read_exact_24 lee 24 bytes del transporte y mapea errores de E/S a Http2Error.IoFailure.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Tras el prefacio, cada par envía una trama `SETTINGS`; las tramas `SETTINGS` son obligatorias y aparecen antes que cualquier otro tipo de trama.

## Canalización de tramas {#frame-pipeline}

```mermaid
flowchart LR
    R[Leer cabecera de 9 bytes] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|sí| P[Leer carga útil]
    P --> F[Http2Frame.decode_payload]
    F --> M[Despachar por variante]
```

Un bucle mínimo de tramas (donde `read_exact_9`, `read_exact_owned` y `send_settings_ack` son auxiliares de transporte que mapean errores de E/S a `Http2Error.IoFailure`):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // Decodificación HPACK + paso de StreamFsm + despacho de aplicación.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Contabilidad de control de flujo + ensamblado del cuerpo.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Tipos de trama (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| Variante de `Http2Frame` | Byte de `FrameType` en cable | Propósito | ID de flujo válido |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Carga útil de aplicación; sujeta a control de flujo | flujo ≠ 0 |
| `HeadersFrame` | `0x1` | Fragmento de bloque de cabeceras de petición / respuesta | flujo ≠ 0 |
| `PriorityFrame` | `0x2` | Prioridad informativa (obsoleta en RFC 9113) | flujo ≠ 0 |
| `RstStreamFrame` | `0x3` | Finaliza un único flujo | flujo ≠ 0 |
| `SettingsFrame` | `0x4` | Parámetros de conexión o ACK | flujo = 0 |
| `PushPromiseFrame` | `0x5` | Reserva de *server-push* | flujo ≠ 0 |
| `PingFrame` | `0x6` | Sonda de latido / RTT (8 bytes opacos) | flujo = 0 |
| `GoAwayFrame` | `0x7` | Cierre ordenado de la conexión | flujo = 0 |
| `WindowUpdateFrame` | `0x8` | Incremento de crédito de control de flujo | 0 o ID de flujo |
| `ContinuationFrame` | `0x9` | Fragmento de continuación de `HEADERS` / `PUSH_PROMISE` | flujo ≠ 0 |
| `UnknownFrame` | `> 0x9` | Trama de extensión no reconocida conservada sin procesar | cualquier ID válido de 31 bits |

Una trama que llega en un ID de flujo incorrecto aparece como `Http2Error.ConnectionError` con `ErrorCode.PROTOCOL_ERROR` — según RFC 9113 §5.1, `stream 0` está reservado para tramas de ámbito de conexión y no puede transportar datos de petición o respuesta. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` valida los IDs de flujo, los límites de carga útil y las dependencias de prioridad antes de añadir bytes a `out`.

## `SettingId` y `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Parámetro | Valor predeterminado RFC | Límites aplicados por `Settings.apply` |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | Entero sin signo de 32 bits, sin límite superior estricto |
| `ENABLE_PUSH` | `1` (`true`) | `0` o `1` — cualquier otro valor devuelve `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (ilimitado) | `0` deshabilita nuevos flujos (válido) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); el desbordamiento devuelve `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) a `16777215` (`2²⁴ − 1`); fuera de rango devuelve `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (ilimitado) | Informativo — los pares pueden seguir enviando listas más grandes |

`Settings.apply(id, value)` realiza estas comprobaciones de límites y devuelve `Http2Error.ConnectionError` ante una infracción para que un par malicioso no pueda corromper silenciosamente el estado de la conexión. Los valores `SettingId` desconocidos se ignoran según RFC 9113 §6.5.2.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK codifica una secuencia de campos de cabecera como representaciones en el cable:

| Forma | Prefijo | Sección RFC 7541 | Uso |
| --- | --- | --- | --- |
| Campo de cabecera indexado | `0b1xxxxxxx` | §6.1 | Referencia a una entrada de la tabla estática o dinámica |
| Literal con indexación incremental | `0b01xxxxxx` | §6.2.1 | Emite e inserta en la tabla dinámica |
| Literal sin indexación | `0b0000xxxx` | §6.2.2 | Emite sin insertar |
| Literal nunca indexado | `0b0001xxxx` | §6.2.3 | Emite; los proxies deben preservar la codificación nunca indexada (para secretos) |
| Actualización de tamaño de tabla dinámica | `0b001xxxxx` | §6.3 | Reduce o amplía la tabla dinámica del decodificador |

### Par codificador / decodificador {#encoder-decoder-pair}

Mantenga un `HpackEncoder` y un `HpackDecoder` por cada sentido de una conexión. En el siguiente ejemplo, la primera cabecera entra en la tabla dinámica mientras que la segunda utiliza la representación nunca indexada:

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

El decodificador devuelve los campos en orden de cable. `name()` y `value()` de cada campo toman prestado su texto. Los índices inválidos producen `HpackError.InvalidIndex`.

### Dimensionamiento de la tabla dinámica {#dynamic-table-sizing}

La tabla dinámica comienza en `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` bytes. Llamar a `decoder.set_max_table_size(size)` actualiza el tope permitido y reduce de inmediato la tabla cuando `size` es menor que el límite actual de la tabla; ampliar el tamaño activo de la tabla ocurre cuando el par emite una instrucción §6.3 de actualización de tamaño de tabla dinámica en un bloque de cabeceras. El codificador programa un redimensionamiento mediante `schedule_resize(new_max)`, emitiendo una actualización de tamaño §6.3 antes del siguiente bloque de cabeceras codificado.

Cada entrada cuesta `name.len() + value.len() + 32` bytes. Insertar una entrada mayor que el tamaño máximo actual vacía la tabla dinámica sin dejar de emitir el campo de cabecera decodificado.

### Códec Huffman (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` expone la codificación de cadenas Huffman de RFC 7541 §5.2 / Apéndice B y su decodificación acotada (compartida con QPACK en `core.net.h3`):

| Función / Tipo | Firma / Variantes | Semántica |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | Añade a `out` una cadena codificada con Huffman y rellena con EOS |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Longitud exacta en bytes codificados incluyendo el relleno final con prefijo EOS |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | Añade hasta `max_output` octetos decodificados y devuelve los bytes añadidos; deja `out` sin cambios en caso de error |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | Rechaza relleno distinto de EOS o de `> 7` bits, símbolos EOS explícitos y salidas que excedan `max_output` (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Tabla estática (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` devuelve `Maybe<HpackStaticEntry>`. Los índices `1` a `61` seleccionan las entradas del Apéndice A de RFC 7541 desde `:authority` hasta `www-authenticate`; cualquier otro índice produce `Maybe.None`. Tanto `name()` como `value()` toman prestado texto estático. En una búsqueda combinada con `Http2DynamicTable.lookup`, el índice `62` selecciona la entrada dinámica más reciente.

## Máquina de estados de flujo (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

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
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // los flujos del cliente son impares
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Las transiciones inválidas aparecen como `StreamTransitionError.InvalidTransition { state, event }`; el controlador de conexión las traduce a un `RST_STREAM` a nivel de flujo con `PROTOCOL_ERROR` o a un `GOAWAY` a nivel de conexión según su gravedad (RFC 9113 §5.4).

### Asignación de ID de flujo {#stream-id-allocation}

| Rol | Paridad | Auxiliar |
| --- | --- | --- |
| Iniciado por cliente | Impar | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Empuje del servidor | Par | `next_server_stream_id(current) -> Maybe<UInt32>` |

Ambos devuelven `Maybe.None` una vez agotado el espacio de IDs de 31 bits (`0x7FFFFFFF`) — el controlador DEBE entonces enviar `GOAWAY` y cerrar la conexión (RFC 9113 §5.1.1).

## Modelo de errores (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### Constantes de `ErrorCode` (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Hex | Constante | Significado |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Cierre limpio |
| `0x01` | `PROTOCOL_ERROR` | Violación genérica del protocolo |
| `0x02` | `INTERNAL_ERROR` | Error interno del par |
| `0x03` | `FLOW_CONTROL_ERROR` | Contabilidad de ventana inconsistente |
| `0x04` | `SETTINGS_TIMEOUT` | El ACK de `SETTINGS` tardó demasiado |
| `0x05` | `STREAM_CLOSED` | Trama recibida en un flujo cerrado |
| `0x06` | `FRAME_SIZE_ERROR` | La trama superó `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | El servidor rechazó procesar el flujo — seguro reintentar |
| `0x08` | `CANCEL` | La petición ya no es necesaria |
| `0x09` | `COMPRESSION_ERROR` | Estado HPACK corrupto — fatal para la conexión |
| `0x0A` | `CONNECT_ERROR` | Falló el túnel `CONNECT` |
| `0x0B` | `ENHANCE_YOUR_CALM` | Control de admisión — retroceda (también emparejado con `ExcessiveRstStream`) |
| `0x0C` | `INADEQUATE_SECURITY` | Parámetros TLS demasiado débiles |
| `0x0D` | `HTTP_1_1_REQUIRED` | El par no puede hablar HTTP/2 en esta petición |

`connection_error(code, reason)` y `stream_error(stream_id, code, reason)` construyen valores `ConnectionError` y `StreamError` envolviendo el código `UInt32` sin procesar en `ErrorCode.new` y clonando `reason`.

## Control de flujo {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`) acota cuántos bytes `DATA` puede transmitir cada par antes de recibir un `WINDOW_UPDATE`. Cada trama `DATA` decrementa tanto la ventana del flujo como la ventana de conexión; una ventana negativa es un `FLOW_CONTROL_ERROR`. La capa de cable rastrea y valida las primitivas de trama; el autoajuste de ventana guiado por BDP y la planificación por flujo pertenecen a la capa del controlador de conexión (como `core.net.weft.http2`).

## Limitaciones conocidas {#known-limitations}

- El árbol de dependencias de prioridad de RFC 7540 §5.3 no está implementado (obsoleto en RFC 9113 a favor de las prioridades extensibles).
- El autoajuste automático de ventana por BDP y la multiplexación completa de conexiones residen por encima de este módulo de capa de cable.
- La negociación ALPN (`h2`) la gestiona `core.net.tls` y se pasa al controlador HTTP/2.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.http2` (paraguas) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Véase también {#see-also}

- [`core.net.http3` / `core.net.h3`](/es/docs/stdlib/net/http3/) — HTTP/3 + QPACK que comparten la tabla Huffman y el modelo de tabla estática.
- [`core.net.tls13`](/es/docs/stdlib/net/tls/) — apretón de manos TLS 1.3 que negocia el identificador ALPN `h2`.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — marco de servidor HTTP que integra conexiones HTTP/2.
- [`core.compress`](/es/docs/stdlib/compress) — la compresión de carga útil reside por encima del entramado HTTP/2, no dentro de HPACK.

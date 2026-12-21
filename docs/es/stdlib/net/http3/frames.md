---
sidebar_position: 2
locale: "es"
title: "Tramas HTTP/3 (RFC 9114 §7)"
description: "Disposición exacta a nivel de bytes de cada tipo de trama HTTP/3 en flujos de petición, respuesta y control."
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/es/docs/stdlib/net/http3/frames"
---

# Tramas HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Toda trama HTTP/3 comparte la misma forma común:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: tamaño de la carga útil en bytes
    Frame Payload (..),
}
```

Las tramas se transportan en:

- **Flujo de control** — flujo unidireccional con prefijo de tipo `0x00`
  abierto una sola vez por cada par; transporta `SETTINGS`, `CANCEL_PUSH`,
  `GOAWAY` y `MAX_PUSH_ID`.
- **Flujos de petición / respuesta** — flujos QUIC bidireccionales iniciados por
  el cliente (identificadores de flujo `4 × N`, hasta `2⁶² − 4`); transportan
  `DATA`, `HEADERS` y (servidor → cliente) `PUSH_PROMISE`.
- **Flujo de push** — flujo unidireccional iniciado por el servidor con prefijo
  de tipo `0x01` seguido del varint `push_id`; transporta `HEADERS` y `DATA`.

Tanto Type como Length son enteros de longitud variable de QUIC (RFC 9000 §16).
Los tipos de trama desconocidos en flujos de petición o control DEBEN ignorarse
(RFC 9114 §7.2.8). Los tipos de trama GREASE `0x1F × N + 0x21` de RFC 8701
ejercitan esa regla.

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Control | Petición | Semántica |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Flujo de bytes del cuerpo |
| 0x01 | `HEADERS` | — | ✓ | Sección de campos codificada con QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rechaza un server push (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Lista de parámetros en pares varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Anuncio de server push (`push_id` + cabeceras) |
| 0x07 | `GOAWAY` | ✓ | — | Cierre ordenado (`stream_id` o `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Amplía el cupo de push (`max_push_id`) |
| cualquiera | `ReservedFrame` | ambos | ambos | Paso directo; ignorado según RFC 9114 §7.2.8 |

En `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` y
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` serializan
y analizan el tipo suma `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Los errores de decodificación se informan
como `H3FrameError` (`Truncated`, `VarintFailure` o `InvalidValue(Text)`).

## Cuerpo de la trama SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificadores registrados (`core.net.h3.frame` y `core.net.h3.settings`):

| ID | Nombre | Valor predeterminado | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Sin especificar | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (desactivado) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (desactivado) | RFC 9297 |

`H3Settings.defaults()` omite el identificador `0x06`. Para anunciar un tamaño
máximo finito de sección de campos sin comprimir, llama a
`with_field_section_limit(n)`. El cero se codifica explícitamente. Los valores
superiores a `2⁶² − 1` (`QUIC_VARINT_MAX`) devuelven `H3Error.SettingOutOfRange`
porque no caben en un entero de longitud variable de QUIC.
`field_section_limit()` devuelve `Maybe.None` cuando el par omitió el ajuste y
`Maybe.Some(n)` cuando proporcionó un valor. Los identificadores desconocidos se
conservan en `H3Settings.extras`.
Consulta [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Trama `SETTINGS` exacta a nivel de bytes con `qpack_max_table_capacity=4` y
`max_field_section_size=8`:

```
[0x04]        ← tipo SETTINGS
[0x04]        ← longitud = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Consulta [`frame_encode_kat`](#references) y
[`settings_codepoints`](#references).

## Validez de las tramas (§7.2) {#frame-legality-7-2}

| Trama | En control | En petición | En push |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | solo primera | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (servidor → cliente) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

El tipo `H3Frame` expone dos métodos predicado:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Una trama ilegal en el flujo equivocado produce
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (y una trama
`SETTINGS` duplicada produce `H3Error.SettingsRepeat`); ambos casos se asignan
al código de aplicación en el cable `H3ErrorCode.H3_FRAME_UNEXPECTED`
(`0x0105`).

## Establecimiento de la conexión {#connection-establishment}

Cada par abre su flujo de control escribiendo el prefijo de tipo de flujo
(varint `0x00` para control), seguido de inmediato por una trama `SETTINGS`:

```
[0x00]                                ← tipo de flujo de control (varint)
[0x04] [len] [settings entries...]    ← trama SETTINGS
[más tramas de control...]
```

Otros tipos de flujos unidireccionales (`UniStreamType`, codificados y
decodificados por `encode_stream_type` y `decode_stream_type`):

- **Flujo de push** — tipo `0x01` (seguido del varint `push_id`, iniciado por el servidor)
- **Flujo codificador QPACK** — tipo `0x02`
- **Flujo decodificador QPACK** — tipo `0x03`

Cada extremo emite sus propios flujos unidireccionales de control, codificador y
decodificador. Consulta [QPACK](./qpack).

## Flujo de server push {#server-push-flow}

El cliente autoriza el push anunciando `MAX_PUSH_ID`; el servidor envía un
`PUSH_PROMISE` en un flujo de petición haciendo referencia al `push_id` del
recurso enviado, y luego abre un flujo unidireccional de push que transporta las
cabeceras y el cuerpo de la respuesta.

Disposición de `PUSH_PROMISE` en el cable:

```
[0x05]                          ← tipo
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← sección de campos QPACK
```

Control de flujo:

- `CANCEL_PUSH(push_id)` — cualquiera de los extremos rechaza un push pendiente.
- `MAX_PUSH_ID(id)` — el cliente amplía el límite de push del servidor.

Consulta [server push](./server-push).

## GOAWAY {#goaway}

Señal de cierre ordenado en el flujo de control. Su carga útil es un único
varint:

- **Desde el servidor:** el último `stream_id` de petición iniciado por el
  cliente que procesará el servidor.
- **Desde el cliente:** el último `push_id` que aceptará el cliente.

Los flujos posteriores por encima de ese identificador se rechazan con
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Referencias {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`

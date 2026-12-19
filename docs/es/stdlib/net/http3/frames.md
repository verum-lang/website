---
sidebar_position: 2
title: "Tramas HTTP/3 (RFC 9114 §7)"
description: "Disposición exacta a nivel de bytes en el cable de cada tipo de trama HTTP/3 en flujos de solicitud, respuesta y control."
locale: "es"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "221f2015c3d103a5"
slug: "/es/docs/stdlib/net/http3/frames"
---

# Tramas HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Toda trama HTTP/3 tiene la forma común:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: recuento de bytes de la carga útil
    Frame Payload (..),
}
```

Las tramas se transportan en:

- **Flujo de control** — flujo unidireccional iniciado por el servidor 0x03;
  SETTINGS, CANCEL_PUSH, GOAWAY, MAX_PUSH_ID.
- **Flujos de solicitud / respuesta** — flujos bidireccionales 0x00–0xFFFFFFFC;
  DATA, HEADERS, PUSH_PROMISE.
- **Flujo de empuje (*push*)** — flujo unidireccional iniciado por el servidor
  0x01; HEADERS, DATA.

Tanto Type como Length son varints QUIC (§16). Los tipos de trama desconocidos
en flujos de solicitud o de control DEBEN ignorarse (§7.2.8). Los tipos de trama
GREASE `0x1F × N + 0x21` del RFC 8701 ejercitan esa disciplina.

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Control | Solicitud | Semántica |
|-----:|--------|:-------:|:---------:|-----------|
| 0x00 | `DATA` | — | ✓ | Flujo de bytes del cuerpo |
| 0x01 | `HEADERS` | — | ✓ | Sección de campos codificada con QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rechazar un empuje del servidor (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Lista de parámetros en pares varint (id, value) |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Anuncio de empuje del servidor (`push_id` + cabeceras) |
| 0x07 | `GOAWAY` | ✓ | — | Cierre elegante (`stream_id` o `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Elevar presupuesto de empuje (`max_push_id`) |
| cualquiera | `ReservedFrame` | ambos | ambos | Paso directo, ignorar .8 |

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

Identificadores registrados:

| ID | Nombre | Valor por defecto | RFC |
|---:|--------|------------------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Sin especificar | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (desactivado) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (desactivado) | RFC 9297 |

`H3Settings.defaults()` omite el identificador 0x06. Para anunciar un tamaño
máximo finito de sección de campos sin comprimir, llame a
`with_field_section_limit(n)`. El cero se codifica explícitamente. Los valores
superiores a 2⁶² − 1 devuelven `H3Error.SettingOutOfRange` porque no caben en un
entero de longitud variable de QUIC. `field_section_limit()` devuelve `Maybe.None`
cuando el par omitió el ajuste y `Maybe.Some(n)` cuando proporcionó un valor.
[RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2)

SETTINGS exacto a nivel de bytes con `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← tipo SETTINGS
[0x04]        ← longitud = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Véase [`frame_encode_kat`](#references) y
[`settings_codepoints`](#references).

## Legalidad de las tramas (§7.2) {#frame-legality-7-2}

| Trama | En control | En solicitud | En empuje |
|-------|:----------:|:------------:|:---------:|
| DATA | ✗ | ✓ | ✓ |
| HEADERS | ✗ | ✓ | ✓ |
| CANCEL_PUSH | ✓ | ✗ | ✗ |
| SETTINGS | solo primero | ✗ | ✗ |
| PUSH_PROMISE | ✗ | ✓ (cliente → servidor) | ✗ |
| GOAWAY | ✓ | ✗ | ✗ |
| MAX_PUSH_ID | ✓ | ✗ | ✗ |
| ReservedFrame | ✓ | ✓ | ✓ |

El ADT incorpora esto en dos métodos predicado:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Una trama ilegal en el flujo equivocado dispara `H3Error.FRAME_UNEXPECTED`.

## Establecimiento de la conexión {#connection-establishment}

El primer byte en el flujo de control debe ser el prefijo de tipo de flujo
(varint `0x00` para control), seguido inmediatamente por una trama SETTINGS:

```
[0x00]                                ← tipo de flujo de control (varint)
[0x04] [len] [settings entries...]    ← trama SETTINGS
[más tramas de control...]
```

Otros flujos unidireccionales iniciados por el servidor:

- **Flujo codificador QPACK** — tipo `0x02`
- **Flujo decodificador QPACK** — tipo `0x03`

El cliente emite sus propios flujos codificador / decodificador reflejando los
roles. Véase [QPACK](./qpack).

## Flujo de empuje del servidor {#server-push-flow}

El cliente permite el empuje anunciando `MAX_PUSH_ID`; el servidor abre un
PUSH_PROMISE en un flujo de solicitud haciendo referencia a un `push_id` de
recurso empujado; posteriormente, el servidor abre un flujo unidireccional de
empuje que transporta las cabeceras y el cuerpo de la respuesta.

Formato en el cable de PUSH_PROMISE:

```
[0x05]                          ← tipo
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← sección de campos QPACK
```

Control de flujo:

- `CANCEL_PUSH(push_id)` — cualquiera de los dos extremos rechaza un empuje pendiente.
- `MAX_PUSH_ID(id)` — el cliente incrementa la asignación de empuje del servidor.

Véase [empuje del servidor](./server-push).

## GOAWAY {#goaway}

Señal de cierre elegante en el flujo de control. La carga útil es un único
varint:

- **Desde el servidor:** el último `stream_id` que procesará el servidor.
- **Desde el cliente:** el último `push_id` que aceptará el cliente.

Los flujos adicionales por encima de ese identificador deben reiniciarse con
`H3_REQUEST_CANCELLED`.

## Referencias {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
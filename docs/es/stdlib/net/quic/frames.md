---
sidebar_position: 2
title: Tramas QUIC (RFC 9000 §19)
description: Disposición en el cable exacta a nivel de bytes y clasificación de cada tipo de trama QUIC en core.net.quic.frame.
locale: "es"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "9d927c0af3db9d76"
slug: "/es/docs/stdlib/net/quic/frames"
---

# Tramas QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Cada paquete QUIC transporta una secuencia de tramas. La capa de tramas reside
en `core.net.quic.frame` y expone un único tipo suma `QuicFrame` con 24
variantes (`core/net/quic/frame.vr:169`). El recuento no coincide con el número
de códigos de tipo del RFC: varios códigos comparten una variante (`AckFrame`
cubre 0x02/0x03) y varias variantes dividen un concepto (`MaxStreamsBidi` /
`MaxStreamsUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). La última es `Datagram`, del RFC 9221.
Cada trama se serializa como:

```
Type (varint QUIC) || [campos específicos de la trama]
```

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Genera ACK | Sondeo | Módulo | KAT |
|-----:|--------|:----------:|:------:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinaciones de indicadores) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (transporte) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (aplicación) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (sin longitud / con longitud) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

La columna «Genera ACK» determina si el par debe enviar un ACK dentro de
`max_ack_delay`. «Sondeo» marca las tramas que PUEDEN viajar por una ruta que
aún no ha sido validada (RFC 9000 §9.1). Ambos atributos son predicados públicos
en `QuicFrame`: `QuicFrame.is_ack_eliciting()` y `QuicFrame.is_probing()`
(`core/net/quic/frame.vr:205`, `:216`).

## Codificación de enteros de longitud variable {#variable-length-integer-encoding}

Todo campo de trama etiquetado `(i)` en el RFC 9000 es un varint QUIC (§16).
Los 2 bits superiores del primer byte codifican la longitud total:

| Prefijo | Longitud | Rango de valores |
|:-------:|:--------:|------------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 bytes | 0 ..= 16,383 |
| `10` | 4 bytes | 0 ..= 2³⁰ − 1 |
| `11` | 8 bytes | 0 ..= 2⁶² − 1 |

La primitiva reside en `core.encoding.varint` como `quic_encode` /
`quic_decode`. Cada ejemplo resuelto del RFC 9000 §A.1 está fijado de forma
exacta a nivel de bytes en [`varint_examples_errors_kat`](#references):

```verum
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let (v, _) = quic_decode(&[0x25_u8], 0).unwrap();
assert(v == 37_u64);

// 0x7b 0xbd → 15293
let (v, _) = quic_decode(&[0x7B_u8, 0xBD_u8], 0).unwrap();
assert(v == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let wire: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v, _) = quic_decode(wire.as_slice(), 0).unwrap();
assert(v == 151_288_809_941_952_652_u64);
```

## Byte de tipo de trama STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) codifica tres bits de indicador en el propio byte de tipo:

```
Type = 0b00001OLF   donde
  O = bit OFF (campo offset presente)
  L = bit LEN (campo length presente)
  F = bit FIN (trama final en este flujo)
```

`core.net.quic.frame.encode_frame` siempre activa `L`, activa `O` si y solo si
`offset > 0`, y activa `F` según el campo `fin` de la trama. Los valores
resultantes del byte de tipo son:

| Tipo | Condición |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Los valores 0x08, 0x09, 0x0C y 0x0D son válidos en el cable (bit LEN en cero —
longitud derivada del paquete contenedor). warp emite únicamente las formas con
`L` activado porque agrupa múltiples tramas por paquete.

`assemble_stream_frames` contabiliza la trama codificada completa frente al
espacio del paquete y a la ventana de congestión. Solo los bytes nuevos de
aplicación consumen el crédito de control de flujo de la conexión. Un flujo
cerrado puede enviar un FIN vacío cuando su cabecera cabe, incluso con crédito
de datos cero. Las tramas nuevas comienzan en el siguiente desplazamiento sin
enviar. El cursor devuelto selecciona el flujo posterior al último que emitió
una trama.

## Disposición de la trama ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← longitud del primer rango
    ACK Range (..) ... ,       ← pares (gap, range_length)
    [ECN Counts (..)],         ← tres varints cuando type = 0x03
}
```

Los rangos se almacenan en orden descendente de PN. La brecha entre el rango
`i` y el rango `i+1` satisface `prev.smallest = curr.largest + gap + 2`
(§19.3.1). La cola `ECN Counts` está presente si y solo si Type = 0x03 y
transporta tres varints para los contadores ECT(0), ECT(1) y CE.

`AckRanges` es un `List<AckRange>` con tipo de refinamiento donde toda secuencia
de llamadas a `insert_pn` está demostrada por la capa SMT para preservar la no
superposición + orden estrictamente descendente + brecha ≥ 2 (teorema V3).

## CONNECTION_CLOSE {#connectionclose}

Dos bytes de tipo distintos codifican errores a nivel de transporte frente a
errores a nivel de aplicación (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

El campo `frame_type` en las variantes de transporte identifica la trama fuente
que desencadenó el error (0 = genérico). Ninguna variante genera ACK (§13.2.1):
el par NO DEBE confirmar con ACK un `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` cataloga los 17 errores de transporte
registrados más el rango `CRYPTO_ERROR_BASE = 0x0100` usado para el reenvío de
alertas TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Dos bytes de tipo distinguen datagramas sin longitud de los que llevan prefijo
de longitud:

```
0x30: type | data (consume el resto del paquete)
0x31: type | length(i) | data
```

Use la forma con longitud cuando el datagrama no sea la última trama del
paquete; la forma sin longitud es más ligera, pero debe ser terminal.
`max_datagram_frame_size` (parámetro de transporte 0x20) anuncia el soporte del
par.

## Referencias {#references}

Archivos KAT, todos superan typecheck:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`

---
sidebar_position: 2
title: Tramas QUIC (RFC 9000 §19)
description: Disposición en el cable exacta a nivel de bytes y clasificación de cada tipo de trama QUIC en core.net.quic.frame.
locale: "es"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/es/docs/stdlib/net/quic/frames"
---

# Tramas QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Cada paquete QUIC transporta una secuencia de tramas. La capa de tramas reside
en `core.net.quic.frame` (`core/net/quic/frame.vr`) y expone un único tipo
suma `QuicFrame` con 24 variantes. El número de variantes difiere del número de
códigos de tipo RFC porque algunos códigos comparten una misma variante
(`AckFrame` cubre `0x02`/`0x03`, `StreamFrame` cubre `0x08`–`0x0F`, `Datagram`
cubre `0x30`/`0x31`) mientras que otros conceptos se dividen en varias
variantes (`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). La última variante es `Datagram`, de RFC 9221.
Cada trama se serializa como:

```
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` y
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` gestionan
la serialización y el análisis en el cable; los errores de decodificación se
informan como `FrameError` (`Truncated`, `InvalidType(UInt64)`,
`InvalidValue(Text)` o `VarintFailure`).

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Solicita ACK | Sondeo | Sección | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinaciones de banderas) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x30/31 | `DATAGRAM` (sin/con longitud) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

La columna «Solicita ACK» determina si el extremo remoto debe enviar un ACK
dentro de `max_ack_delay`. «Sondeo» marca las tramas que PUEDEN viajar por una
ruta aún no validada (RFC 9000 §9.1). `QuicFrame` expone tres predicados
públicos en `core/net/quic/frame.vr`: `is_ack_eliciting()`, `is_probing()` e
`is_flow_controlled()` (`true` únicamente para `StreamFrame`).

## Codificación de enteros de longitud variable {#variable-length-integer-encoding}

Todo campo marcado `(i)` en RFC 9000 es un varint QUIC (§16). Los 2 bits más
significativos del primer byte codifican la longitud total:

| Prefijo | Longitud | Rango de valores |
|:------:|:------:|-------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 bytes | 0 ..= 16,383 |
| `10` | 4 bytes | 0 ..= 2³⁰ − 1 |
| `11` | 8 bytes | 0 ..= 2⁶² − 1 |

La primitiva reside en `core.encoding.varint` como `quic_encode`,
`quic_encode_into` y `quic_decode`. Todos los ejemplos resueltos de RFC 9000
§A.1 están cubiertos en [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Byte de tipo de trama STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) codifica tres bits de bandera directamente en el byte de tipo:

```
Type = 0b00001OLF   donde
  O = bit OFF (campo offset presente)
  L = bit LEN (campo length presente)
  F = bit FIN (trama final de este flujo)
```

`core.net.quic.frame.encode_frame` activa siempre `L`, activa `O` si y solo si
`offset > 0`, y activa `F` según el campo `fin` de la trama. Los bytes de tipo
resultantes son:

| Tipo | Condición |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Los valores `0x08`, `0x09`, `0x0C` y `0x0D` son válidos en el cable (bit `LEN`
a cero — la longitud se deriva del paquete contenedor) y `decode_frame` los
acepta. `encode_frame` emite únicamente las formas con `L` activo para poder
agrupar varias tramas dentro de un mismo paquete.

En `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(combinado con `AssemblyBudget.from_caps`) contabiliza la trama codificada
completa frente al espacio del paquete y la ventana de congestión. Solo los
bytes de aplicación recién emitidos consumen crédito de control de flujo de la
conexión. Un flujo cerrado puede emitir un `FIN` vacío si cabe su cabecera,
incluso con crédito de datos cero. Las tramas nuevas comienzan en el siguiente
desplazamiento sin enviar, y el cursor devuelto selecciona el flujo posterior
al último que emitió una trama.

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

Los rangos se almacenan en orden descendente de PN. El hueco entre el rango
`i` y el rango `i + 1` cumple `prev.smallest = curr.largest + gap + 2`
(§19.3.1). La sección `ECN Counts` está presente si y solo si Type = `0x03` y
transporta tres varints para los contadores ECT(0), ECT(1) y CE.

`AckRanges` (`core.net.quic.ack_ranges`) envuelve `List<AckRange>` para que
cada llamada a `insert_pn` preserve intervalos no solapados y estrictamente
descendentes con una separación ≥ 2 (verificado en tiempo de ejecución mediante
`is_valid()`, y con los pasos de ordenación por pares, singleton y fusión de
adyacentes verificados formalmente mediante `verum verify` en
`v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Dos bytes de tipo distintos diferencian errores de transporte y de aplicación
(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

El campo `frame_type` en las variantes de transporte identifica la trama que
originó el error (`0` = genérico). Ninguna variante solicita ACK (§13.2.1) —
el extremo remoto NO DEBE confirmar un `CONNECTION_CLOSE`.
`core.net.quic.error.TransportErrorCode` cataloga los 17 errores de transporte
registrados (`0x00` a `0x10`) más `CRYPTO_ERROR_BASE = 0x0100`, empleado para
retransmitir alertas TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Dos bytes de tipo distinguen los datagramas sin longitud de los precedidos por
longitud:

```
0x30: type | data (consume el resto del paquete)
0x31: type | length(i) | data
```

Use la forma con longitud (`with_length: true`) cuando el datagrama no sea la
última trama del paquete; la forma sin longitud es más ligera pero debe ir al
final. `max_datagram_frame_size` (parámetro de transporte `0x20`) anuncia el
soporte del extremo remoto.

## Referencias {#references}

Archivos KAT y especificaciones de referencia:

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

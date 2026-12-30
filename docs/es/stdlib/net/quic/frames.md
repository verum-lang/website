---
sidebar_position: 2
title: Tramas QUIC (RFC 9000 §19)
description: Disposición en el cable exacta a nivel de bytes y clasificación de cada tipo de trama QUIC en core.net.quic.frame.
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges y core.net.quic.connection_sm.stream_assembler cuentan con cobertura parcial de pruebas de conformidad del intérprete junto con la suite paraguas core-tests/net/quic; los códecs completos de carga útil y la paridad AOT nativa se siguen por separado."
locale: "es"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/es/docs/stdlib/net/quic/frames"
---

# Tramas QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Cada paquete QUIC transporta una secuencia de tramas. El códec de tramas reside en `core.net.quic.frame` y expone un único tipo suma `QuicFrame` con 24 variantes. El número de variantes difiere del número de códigos de tipo RFC porque varios códigos en el cable comparten una misma variante (`AckFrame` cubre `0x02`/`0x03`, `StreamFrame` cubre `0x08`–`0x0F`, `Datagram` cubre `0x30`/`0x31`) mientras que los conceptos direccionales se dividen en variantes distintas (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Cada trama se serializa como:

```text
Type (QUIC varint) || [frame-specific fields]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` y `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` gestionan la serialización y el análisis. Los fallos de decodificación devuelven `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` o `VarintFailure`).

## Inicio rápido {#quick-start}

Codifique y decodifique ida y vuelta una trama `MAX_DATA` de RFC 9000 en Verum puro:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Catálogo de tramas {#frame-catalogue}

| Tipo | Nombre | Provoca ACK | Sondeo | Especificación |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Sí | RFC 9000 §19.1 |
| `0x01` | `PING` | Sí | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Sí | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Sí | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Sí | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Sí | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 combinaciones de banderas) | Sí | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Sí | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Sí | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Sí | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Sí | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Sí | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Sí | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Sí | Sí | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Sí | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Sí | Sí | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Sí | Sí | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transporte) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (aplicación) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Sí | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (sin longitud / con longitud) | Sí | — | RFC 9221 |

`QuicFrame` expone tres predicados: `is_ack_eliciting()` (activa la obligación de ACK del par dentro de `max_ack_delay`), `is_probing()` (permite la transmisión en rutas no validadas según RFC 9000 §9.1) e `is_flow_controlled()` (`true` únicamente para `StreamFrame`).

## Codificación entera de longitud variable {#variable-length-integer-encoding}

Todo campo de trama marcado `(i)` en RFC 9000 es un entero QUIC de longitud variable (§16). Los dos bits superiores del primer byte seleccionan la anchura en bytes codificada:

| Prefijo | Longitud | Rango de valores |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 bytes | `0 ..= 16,383` |
| `10` | 4 bytes | `0 ..= 2³⁰ − 1` |
| `11` | 8 bytes | `0 ..= 2⁶² − 1` |

El códec reside en `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Byte de tipo de trama `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) empaqueta tres bits de bandera en los bits bajos del byte de tipo:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` activa siempre `L` (de modo que las tramas puedan fusionarse de manera segura en un paquete), activa `O` si y solo si `offset > 0` y activa `F` según `fin`:

| Tipo | Condición |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Las formas en cable `0x08`, `0x09`, `0x0C` y `0x0D` (`LEN` apagado — la trama se extiende hasta el final del paquete) son aceptadas por `decode_frame`.

En `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames` (emparejado con `AssemblyBudget.from_caps`) carga el tamaño completo de la trama codificada contra la capacidad del paquete y la ventana de congestión, mientras que carga únicamente los bytes de aplicación recién emitidos contra el crédito de control de flujo de la conexión. Un flujo cerrado puede emitir una trama `FIN` vacía cuando su cabecera cabe, incluso con cero crédito de datos.

## Disposición de la trama `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // length of first range
    ACK Range (..) ... ,       // (gap, range_length) pairs
    [ECN Counts (..)],         // three varints when Type == 0x03
}
```

Los rangos se ordenan en orden descendente de número de paquete con `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) mantiene intervalos no superpuestos y estrictamente descendentes con hueco ≥ 2 en cada llamada a `insert_pn` (comprobado mediante `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Dos bytes de tipo distintos distinguen los cierres a nivel de transporte y a nivel de aplicación (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Ninguna variante provoca ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` define los 17 códigos de error de transporte registrados (`0x00` a `0x10`) más `CRYPTO_ERROR_BASE = 0x0100` para retransmitir alertas TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consumes remainder of packet)
0x31: type || length(i) || data    (explicit length, safe to coalesce)
```

El soporte del par se anuncia mediante el parámetro de transporte `max_datagram_frame_size` (`0x20`).

## Véase también {#see-also}

- [Visión general de `core.net.quic`](/es/docs/stdlib/net/quic/) — mapa de módulos y estado de conformidad.
- [Paquetes QUIC](/es/docs/stdlib/net/quic/packets) — cómo se envuelven y protegen las tramas codificadas.
- [Recuperación QUIC](/es/docs/stdlib/net/quic/recovery) — `AckRanges` y manejo de detección de pérdidas de tramas que provocan ACK.

---
sidebar_position: 3
title: "Paquetes QUIC (RFC 9000 §17)"
description: "Disposiciones de paquetes con cabecera larga y cabecera corta, negociación de versiones, Retry, codificación de números de paquete y la canalización protegida de construcción/recepción."
status: partial
status_detail: "Los códecs de cabeceras de paquetes, la coalescencia y las canalizaciones TX/RX/Retry cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/quic/packet y core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/es/docs/stdlib/net/quic/packets"
---

# Paquetes QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

El códec de paquetes en texto claro reside en `core.net.quic.packet` y expone el tipo suma `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`, `VersionNegotiation { .. }`) junto con `parse_long`, `parse_short`, `encode_packet_number_len` y `decode_packet_number` (todos los campos de `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` y `Packet.VersionNegotiation` son privados para `core.net.quic.packet`). Las canalizaciones protegidas de TX, RX, coalescencia y Retry que combinan sellado AEAD y protección de cabecera residen en `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Inicio rápido {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Comprueba el soporte de QUIC v1 y la detección de versiones greased de RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Trunca el número de paquete 0x0001_0005 dado largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Decodifica un paquete Initial en texto claro (PN de 1 byte, DCID de 4 bytes, SCID/token vacíos).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Paquetes con cabecera larga (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // bytes PN + carga útil + etiqueta AEAD de 16 bytes
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Los bits de tipo largo `TT` seleccionan `LongPacketType`:

| Bits de tipo | Subtipo | Primer byte (post-HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (sin número de paquete) |

Según RFC 9000 §17.2, los bits reservados `RR` deben ser `0` tras retirar la protección de cabecera (`TransportErrorCode.PROTOCOL_VIOLATION` si hay bits distintos de cero; la validación posterior a HP de los bits reservados y del bit fijo aún no se aplica automáticamente en `packet.vr` / `rx.vr`).

### Initial, Handshake y 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Los paquetes Initial transportan tramas tempranas `CRYPTO` y `ACK`, además de un token opcional Retry o `NEW_TOKEN`. Ejemplo de disposición en texto claro para un paquete Initial con token vacío y un DCID de 4 bytes:

```text
0xC0                                       // primer byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID de 4 bytes
0x00                                       // SCID vacío
0x00                                       // longitud de token vacía
0x04                                       // Length = 4 (1 PN + 3 carga útil)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // carga útil
```

Los paquetes Handshake y 0-RTT usan la misma disposición de cabecera sin los campos de Token, diferenciándose únicamente en los bits de tipo y las claves de cifrado.

### Retry (§17.2.5) {#retry-17-2-5}

Un paquete Retry de QUIC v1 transporta el CID de origen elegido por el servidor, un token Retry opaco y una etiqueta de integridad `AEAD_AES_128_GCM` de 16 bytes calculada sobre la clave y el nonce fijos de RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // primer byte, tipo = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[longitud DCID + DCID]
[longitud SCID + SCID]
[Retry Token (variable)]
[Etiqueta de integridad (16 bytes)]
```

Usa `core.net.quic.connection_sm.retry.build_server_retry` en el servidor y `accept_retry` en el cliente; `accept_retry` verifica la etiqueta y deriva claves Initial frescas a partir del SCID Retry del servidor ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Negociación de versiones (§17.2.1) {#version-negotiation-17-2-1}

Cuando `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` decodifica un paquete de Negociación de Versiones que contiene una lista de versiones soportadas de 4 bytes. `core.net.quic.version` define `VERSION_1` (`0x00000001`), `VERSION_2` (`0x6B3343CF`, RFC 9369) y `VERSION_NEGOTIATION` (`0x00000000`). `is_supported(v)` acepta `VERSION_1`; `is_greased(v)` coincide con valores *greased* de RFC 8701 de la forma `0x?A?A?A?A`.

## Paquetes con cabecera corta (§17.3) {#short-header-packets-17-3}

Los paquetes 1-RTT omiten la longitud del DCID en el cable (conocida a partir de la longitud del CID local):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (obligatorio salvo que se negocie el bit GREASE).
- Bit 5 (`spin`) = bit de giro de latencia de RFC 9000 §17.4.
- Bits 4–3 (`reserved`) = debe ser `0` post-HP.
- Bit 2 (`key_phase`) = conmuta en cada rotación de clave de RFC 9001 §6.
- Bits 1–0 (`pn_len - 1`) = 1, 2, 3 o 4 bytes de PN.

La protección de cabecera enmascara los 5 bits bajos del primer byte y los bytes del PN, dejando observables los bits `form`, `fixed` y `spin`.

## Codificación del número de paquete (§17.1) {#packet-number-encoding-17-1}

Los números de paquete son enteros de 62 bits truncados a 1–4 bytes en el cable. `encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)` elige la codificación inequívoca más corta:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` recupera el número de paquete completo conforme a RFC 9000 §A.3.

## Canalizaciones protegidas de TX, coalescencia y RX {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame para cada uno
  -> construir cabecera en texto claro (primer byte, versión, CIDs, [token], longitud, PN)
  -> sellar AEAD(key, nonce = iv XOR pn, aad = header, payload)
  -> aplicar máscara de protección de cabecera desde sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagrama de cable
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` y `ShortPacketInput.new` toman prestados los CID, las tramas y las claves direccionales `QuicSpaceKeys`, y luego los pasan a `build_long_packet` o `build_short_packet`. Las cargas útiles cortas (como un PN de 1 byte más un `PING` de 1 byte) se rellenan automáticamente mediante `encode_frames` hasta al menos `4 - pn_len` bytes para que la muestra de protección de cabecera de 16 bytes esté disponible sin añadir manualmente `PADDING`. Los números de paquete `>= 2⁶²` fallan con `TxError.InvalidPacketNumber`; pasar `LongPacketType.Retry` devuelve `TxError.InvalidLongPacketType`.
- **Coalescencia (`core.net.quic.connection_sm.coalesce`)**: pasa entradas `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` a `CoalescePlan.new(version, dcid, scid, packets, pad_to)` y llama a `assemble(&plan)`. Como máximo puede aparecer un paquete de cabecera corta, y únicamente al final (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` fija la longitud mínima del datagrama hasta `MAX_PLPMTU` añadiendo `PADDING` dentro de la carga útil autenticada del paquete final (un plan vacío con `pad_to` distinto de cero devuelve `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` y `parse_short_packet` devuelven `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` informa los bytes de cable consumidos entre todas las variantes; `InboundLongPacket` e `InboundShortPacket` exponen `packet_number()` y `payload()`. Los fallos de verificación de etiqueta devuelven `RxError.AeadFailure`.

## Véase también {#see-also}

- [Descripción general de `core.net.quic`](/es/docs/stdlib/net/quic/) — mapa de módulos y estado de conformidad.
- [Tramas QUIC](/es/docs/stdlib/net/quic/frames) — codificación de tramas de carga útil.
- [Criptografía QUIC](/es/docs/stdlib/net/quic/crypto) — claves AEAD, protección de cabecera y etiqueta Retry.

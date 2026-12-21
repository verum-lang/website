---
sidebar_position: 3
title: Paquetes QUIC (RFC 9000 §17)
description: Disposiciones de paquetes con cabecera larga y cabecera corta, negociación de versiones, Retry y el flujo de análisis y construcción.
locale: "es"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/es/docs/stdlib/net/quic/packets"
---

# Paquetes QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

La capa de paquetes en texto claro es `core.net.quic.packet`. Expone un tipo
suma `Packet` con tres variantes — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — además de los códecs de
cabeceras y números de paquete en texto claro (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Los flujos protegidos de
construcción, recepción, coalescencia y Retry que combinan sellado AEAD y
protección de cabecera residen en
`core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Paquetes con cabecera larga (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← primer byte: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← cubre bytes PN + carga útil + etiqueta AEAD de 16 bytes
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Los bits de tipo largo `TT` seleccionan el subtipo (`LongPacketType`):

| Bits de tipo | Subtipo | Primer byte (post-HP) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (sin PN) |

Los bits reservados `RR` DEBEN ser 0 tras retirar la protección de cabecera;
si están activos, el receptor DEBE cerrar la conexión con
`TransportErrorCode.PROTOCOL_VIOLATION`.

### Paquete Initial (§17.2.2) {#initial-packet-17-2-2}

Los paquetes Initial transportan la primera trama `CRYPTO` del apretón de
manos (`ClientHello` / `ServerHello`) además de los ACK. El campo Token
devuelve un token Retry del servidor (tras un Retry) o un token `NEW_TOKEN`
(en conexiones reanudadas); en caso contrario va vacío.

Disposición en el cable de un Initial sin token y DCID mínimo:

```
0xC0                                       ← primer byte, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID de 4 bytes
0x00                                       ← SCID vacío
0x00                                       ← longitud de token vacía
0x04                                       ← Length = 4 (1 PN + 3 carga útil)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← carga útil
```

[`initial_handshake_parse_kat`](#references) ejercita exactamente esta
disposición, una variante con token de 4 bytes (`"tokn"`) y el rechazo de
tokens truncados.

### Handshake y 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Idénticos a Initial sin los campos Token; únicamente cambian los bits de tipo.
Los paquetes Handshake se cifran con las claves AEAD de etapa de negociación
derivadas de `handshake_secret`; 0-RTT emplea las claves de datos tempranos
derivadas durante la reanudación.

### Retry (§17.2.5) {#retry-17-2-5}

Un Retry de QUIC v1 transporta el ID de conexión origen elegido por el
servidor, un token y una etiqueta de integridad de 16 bytes. El ID de destino
replica el ID de origen del cliente tomado de su paquete Initial.

```
0xF0–0xFF                                  ← primer byte, tipo=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[longitud DCID + DCID]
[longitud SCID + SCID]
[Token Retry (variable)]
[Etiqueta de integridad (16 bytes fijos)]
```

La etiqueta se calcula con `AEAD_AES_128_GCM` usando la clave y el nonce fijos
de RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

El AAD es el ID de destino original precedido de su longitud seguido por todos
los bytes recibidos del Retry anteriores a la etiqueta. Para construir un
Retry de servidor, pase la versión, el ID de destino original, el ID origen
del cliente, el ID origen del Retry del servidor y el token a
`build_server_retry` en `core.net.quic.connection_sm.retry`. En el cliente,
`accept_retry` verifica la etiqueta de integridad y deriva las siguientes
claves de protección de paquetes Initial usando el ID origen del Retry del
servidor como material de entrada HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Negociación de versiones (§17.2.1) {#version-negotiation-17-2-1}

Forma especial del primer byte — el campo Version = `0x00000000`
(`VERSION_NEGOTIATION`) selecciona la rama VN independientemente de los bits
de tipo. El cuerpo es una lista de versiones admitidas de 4 bytes:

```
[primer byte: cualquiera]
0x00 0x00 0x00 0x00                        ← version = 0 → centinela VN
[longitud DCID + DCID]
[longitud SCID + SCID]
[Versiones admitidas: 4 bytes cada una, N ≥ 1]
```

`parse_long` despacha al análisis de VN cuando detecta `version == 0`.
`core.net.quic.version` define `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) y `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` acepta actualmente `VERSION_1`; `VERSION_2` está definida
para el análisis de negociación de versiones. `is_greased(v)` reconoce
versiones GREASE conformes a RFC 8701 que siguen el patrón `0x?A?A?A?A` (cada
byte tiene nibble bajo `0xA` — por ejemplo `0xAABAAAAA`). Véanse
[`version_greased_predicate`](#references) y
[`retry_vn_parse_kat`](#references).

## Paquetes con cabecera corta (§17.3) {#short-header-packets-17-3}

Los paquetes 1-RTT usan una cabecera compacta donde la longitud de DCID *no
viaja en el cable* — el receptor la conoce por el contexto de emisión de CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                           |
```

Semántica de bits:

- **Bit 7 (form)** = 0 para cabecera corta.
- **Bit 6 (fixed)** = 1; si se recibe 0 sin negociación GREASE, el receptor
  DEBE cerrar con `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit de latencia spin de RFC 9000 §17.4; señal pasiva
  opcional de RTT.
- **Bits 4-3 (reserved)** — DEBEN ser 0 tras retirar HP.
- **Bit 2 (key phase)** — señal de actualización de clave de RFC 9001 §6
  (alterna en cada rotación).
- **Bits 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

La protección de cabecera enmascara los bits 0–4 (los 5 bits bajos) y los
bytes PN; los bits 5–7 (spin / fixed / form) permanecen visibles. Véanse
[`short_header_fields`](#references) y
[`short_header_parse_roundtrip`](#references).

## Codificación del número de paquete (§17.1) {#packet-number-encoding-17-1}

Los números de paquete son valores completos de 62 bits, pero en el cable se
truncan a 1–4 bytes según los bits de bandera.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
elige la anchura mínima que mantiene la forma truncada sin ambigüedad:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

El decodificador invierte esta operación con `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` aplicando el algoritmo estándar de recuperación de
ventana (RFC 9000 §A.3). Véase [`pn_encoding_kat`](#references).

## Flujo de construcción {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame para cada trama (→ bytes de carga útil)
  → construir cabecera (primer byte | versión | CIDs | [token] | longitud | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = header, payload)
  → aplicar máscara HP desde sample = wire[pn_offset+4..pn_offset+20]
  → datagrama en el cable
```

Los constructores de paquetes en `core.net.quic.connection_sm.tx` aceptan
entradas prestadas. `LongPacketInput.new` recibe el tipo de paquete largo, la
versión, los ID de conexión de destino y origen, el token, el número de
paquete, el mayor número confirmado, las tramas y las claves direccionales
(`QuicSpaceKeys`). `ShortPacketInput.new` recibe el ID de destino, el bit
spin, la fase de clave, el número de paquete, el mayor número confirmado, las
tramas y las claves direccionales. Pase la entrada a `build_long_packet` o
`build_short_packet`. Por ejemplo, un número de paquete de un byte y un `PING`
de un byte requieren dos bytes de `PADDING` para disponer de la muestra de 16
bytes de protección de cabecera que comienza 4 bytes después del desplazamiento
del campo PN. Los números de paquete deben ser menores que 2⁶²
(`TxError.InvalidPacketNumber`), y `LongPacketType.Retry` se rechaza con
`TxError.InvalidLongPacketType` porque los paquetes Retry usan su propio
formato de etiqueta de integridad.

[`build_long_packet_integration_kat`](#references) ejecuta todo el flujo con
las claves iniciales de RFC 9001 §A.1 y verifica los invariantes estructurales
posteriores a HP (bits form/fixed, versión big-endian, DCID preservado y
expansión AEAD acotada). [`build_short_packet_integration_kat`](#references)
es el equivalente 1-RTT.

Para agrupar paquetes en un datagrama, use
`core.net.quic.connection_sm.coalesce`: pase una lista de valores
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` o `.one_rtt` a
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` e invoque
`assemble(&plan)`. Proporcione el número de paquete, el mayor número confirmado
y las claves direccionales para cada espacio numérico. Un paquete de cabecera
corta puede aparecer a lo sumo una vez y solo al final del datagrama
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to` establece el tamaño mínimo del datagrama en bytes (limitado por
`MAX_PLPMTU`). El último paquete transporta las tramas `PADDING` adicionales
dentro de su carga útil autenticada. La longitud Length de un paquete largo
incluye ese relleno, y cruzar un límite de codificación de Length puede hacer
que el datagrama sea ligeramente mayor que el mínimo solicitado. Un plan vacío
produce un datagrama vacío cuando `pad_to` es cero y devuelve
`CoalesceError.InvalidDatagramSize` cuando `pad_to` es distinto de cero.

En `core.net.quic.connection_sm.rx`, `parse_long_packet` y
`parse_short_packet` devuelven `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` devuelve los bytes consumidos en el cable para
todas las variantes (incluida `VersionNegotiation`). Al hacer coincidencia con
`InboundPacket.Long(packet)` o `InboundPacket.Short(packet)` se obtiene
`InboundLongPacket` o `InboundShortPacket`, cuyo método `packet_number()`
devuelve el número reconstruido y cuyo método `payload()` presta los bytes de
tramas autenticados. Un fallo de etiqueta AEAD devuelve `RxError.AeadFailure`.

## Referencias {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`

---
sidebar_position: 3
title: Paquetes QUIC (RFC 9000 §17)
description: Disposiciones de paquetes con cabecera larga y cabecera corta, negociación de versiones, Retry y el flujo de análisis y construcción.
locale: "es"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "e15a4cf96bf42324"
slug: "/es/docs/stdlib/net/quic/packets"
---

# Paquetes QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

La capa de paquetes es `core.net.quic.packet`. Expone un tipo suma `Packet` con
tres variantes —`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }`— además de las funciones de
análisis y construcción situadas entre el transporte UDP y el decodificador de
tramas.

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
| [Solo Initial]     |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← cubre bytes de PN + carga útil + etiqueta AEAD de 16 bytes
| Packet Number (1..4) |
| Payload (..)         |
+-------------------+
```

Los bits de tipo largo `TT` seleccionan el subtipo:

| Bits de tipo | Subtipo | Primer byte (post-HP) |
|:------------:|---------|-----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (sin PN) |

Los bits reservados `RR` DEBEN ser 0 tras retirar la protección de cabecera; si
están activados, el receptor DEBE cerrar la conexión con PROTOCOL_VIOLATION.

### Paquete Initial (§17.2.2) {#initial-packet-17-2-2}

Los paquetes Initial transportan la primera trama CRYPTO del handshake
(ClientHello / ServerHello) además de los ACK. El campo Token repite un token
Retry del servidor (después de Retry) o un token `NEW_TOKEN` (en conexiones
reanudadas); en caso contrario va vacío.

Disposición en el cable para un Initial con token vacío y DCID mínimo:

```
0xC0                                       ← primer byte, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID de 4 bytes
0x00                                       ← SCID vacío
0x00                                       ← longitud de token vacía
0x04                                       ← Length = 4 (1 pn + 3 de carga útil)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← carga útil
```

[`initial_handshake_parse_kat`](#references) ejercita esta misma disposición
más una variante con token de 4 bytes («tokn») y el rechazo de tokens
truncados.

### Handshake y 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Idénticos a Initial salvo la ausencia de los campos de Token. Solo cambian los
bits de tipo. Los paquetes Handshake se cifran con las claves AEAD de etapa
handshake derivadas de `handshake_secret`; 0-RTT usa las claves de datos
tempranos derivadas durante la reanudación.

### Retry (§17.2.5) {#retry-17-2-5}

Un Retry de QUIC v1 transporta el ID de conexión de origen seleccionado por el
servidor, un token y una etiqueta de integridad de 16 bytes. El ID de destino
repite el ID de origen del cliente procedente de su paquete Initial.

```
0xF0–0xFF                                  ← primer byte, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes fijos)]
```

La etiqueta es AEAD_AES_128_GCM con la clave y el nonce fijos del RFC 9001
§5.8:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

El AAD es el ID de destino original con prefijo de longitud seguido de cada
byte recibido del Retry anterior a la etiqueta. Para construir un paquete, pase
la versión, el ID de destino original, el ID de origen del cliente, el ID de
origen Retry del servidor y el token a `build_server_retry` en
`core.net.quic.connection_sm.retry`. El ID de origen Retry del servidor es el
material de clave de entrada HKDF para las siguientes claves Initial.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Negociación de versiones (§17.2.1) {#version-negotiation-17-2-1}

Forma especial del primer byte: el campo Version = `0x00000000` selecciona la
rama VN con independencia de los bits de tipo. El cuerpo es una lista de
versiones admitidas de 4 bytes:

```
[primer byte: cualquiera]
0x00 0x00 0x00 0x00                        ← version = 0 → centinela VN
[DCID length + DCID]
[SCID length + SCID]
[Supported Versions: 4 bytes cada una, N ≥ 1]
```

`parse_long` despacha al análisis de VN cuando observa `version == 0`. QUIC v2
del RFC 9369 (0x6B3343CF) aparece junto a v1 (0x00000001) más versiones
grease conformes al RFC 8701 (cada byte tiene nibble bajo `0xA`; por ejemplo,
`0xAABAAAAA` es grease según la especificación). Véanse
[`version_greased_predicate`](#references) y
[`retry_vn_parse_kat`](#references).

## Paquetes con cabecera corta (§17.3) {#short-header-packets-17-3}

Los paquetes 1-RTT usan una cabecera compacta donde la longitud del DCID *no
viaja en el cable*: el receptor la conoce por el contexto de emisión del CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

Semántica de bits:

- **Bit 7 (form)** = 0 para cabecera corta.
- **Bit 6 (fixed)** = 1; si se recibe 0 sin negociación GREASE, el receptor DEBE
  cerrar con PROTOCOL_VIOLATION.
- **Bit 5 (spin)** — bit de latencia spin del RFC 9000 §17.4; señal pasiva
  opcional de RTT.
- **Bits 4-3 (reserved)** — DEBEN ser 0 post-HP.
- **Bit 2 (key phase)** — señal de actualización de clave del RFC 9001 §6
  (conmuta en cada rotación).
- **Bits 1-0 (pn_len-1)** — 00→1B, 01→2B, 10→3B, 11→4B.

La protección de cabecera enmascara los bits 0-4 (los 5 bits bajos) y los bytes
de PN; los bits 5-7 (spin / fixed / form) permanecen observables. Véanse
[`short_header_fields`](#references) y
[`short_header_parse_roundtrip`](#references).

## Codificación del número de paquete (§17.1) {#packet-number-encoding-17-1}

Los números de paquete son valores completos de 62 bits, pero la forma en el
cable se trunca a 1–4 bytes según los bits de indicador.
`encode_packet_number_len(pn, largest_acked)` elige el ancho mínimo que
mantiene sin ambigüedad la forma truncada:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

El decodificador invierte esto mediante `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` aplicando el algoritmo estándar de recuperación por
ventana (RFC 9000 §A.3). Véase [`pn_encoding_kat`](#references).

## Flujo de construcción {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame para cada una (→ bytes de carga útil)
  → construir cabecera (primer byte | versión | CIDs | [token] | longitud | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = cabecera, carga útil)
  → aplicar máscara HP desde sample = ciphertext[4..20]
  → datagrama en el cable
```

Los constructores de paquetes en `core.net.quic.connection_sm.tx` aceptan
entradas prestadas. `LongPacketInput.new` toma el tipo de paquete largo, la
versión, los IDs de conexión de destino y origen, el token, el número de
paquete, el mayor número confirmado con ACK, las tramas y las claves
direccionales. `ShortPacketInput.new` toma el ID de destino, el bit spin, la
fase de clave, el número de paquete, el mayor número confirmado con ACK, las
tramas y las claves direccionales. Pase la entrada a `build_long_packet` o
`build_short_packet`. Por ejemplo, un número de paquete de un byte y un PING
de un byte requieren dos bytes PADDING para proporcionar la muestra de
protección de cabecera. Los números de paquete deben ser inferiores a 2⁶².
Los paquetes Retry usan su propio formato de etiqueta de integridad.

[`build_long_packet_integration_kat`](#references) ejecuta todo el flujo con
las claves Initial del RFC 9001 §A.1 y verifica los invariantes estructurales
post-HP (bits form/fixed, versión big-endian, DCID preservado, expansión AEAD
acotada). [`build_short_packet_integration_kat`](#references) es el análogo en
1-RTT.

Para agrupar (coalesce) paquetes, pase una lista de valores
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` o `.one_rtt` a
`CoalescePlan.new(version, dcid, scid, packets, pad_to)` y llame a
`assemble(&plan)`. Suministre el número de paquete, el mayor número confirmado
con ACK y las claves direccionales para el espacio de números de cada paquete.
Un paquete con cabecera corta puede aparecer una vez, al final del datagrama.

`pad_to` establece el tamaño mínimo del datagrama en bytes. El último paquete
lleva las tramas PADDING adicionales dentro de su carga útil autenticada. El
campo Length de un paquete largo incluye ese relleno, y cruzar un límite de
codificación de Length puede hacer que el datagrama sea ligeramente mayor que
el mínimo solicitado. Un plan vacío puede producir un datagrama vacío cuando
`pad_to` es cero.

Las funciones de recepción `parse_long_packet` y `parse_short_packet`
devuelven `InboundPacket`. Su método `consumed()` indica el número de bytes en
el cable del paquete, incluido un paquete de negociación de versiones. Para las
variantes `Long` y `Short`, `packet_number()` devuelve el número reconstruido
y `payload()` toma prestados los bytes de trama autenticados. Un fallo de
etiqueta devuelve `RxError.AeadFailure`.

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

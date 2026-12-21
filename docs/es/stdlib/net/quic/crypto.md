---
sidebar_position: 4
title: Criptografía QUIC (RFC 9001)
description: Derivación del secreto inicial, AEAD seal/open por paquete, protección de cabecera, etiqueta de integridad de Retry y actualización de claves.
locale: "es"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "ad9376a46c3df12e"
slug: "/es/docs/stdlib/net/quic/crypto"
---

# Criptografía QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

El esquema de claves de QUIC v1 deriva claves distintas para cada dirección del
tráfico. Las operaciones de paquetes aceptan un valor opaco `QuicSpaceKeys`.

## Derivación del secreto inicial (§5.2) {#initial-secret-derivation-5-2}

El CID de destino del cliente sirve de semilla para el esquema de claves
Initial:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Respuesta conocida del RFC 9001 §A.1 para el DCID del cliente
`0x8394c8f03e515708`:

| Salida | Valor esperado |
|--------|----------------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` acepta el ID de conexión de destino original del
Initial del cliente. Llame a `client_packet_keys()` sobre su resultado para los
paquetes enviados por el cliente, o a `server_packet_keys()` para los paquetes
enviados por el servidor. Ambos métodos devuelven
`Result<QuicSpaceKeys, QuicKeyError>`.

Véanse [`rfc9001_initial_secret_kat`](#references) y
[`initial_salt_label_kat`](#references).

## AEAD por paquete (§5.3) {#per-packet-aead-5-3}

La conexión usa AES-128-GCM para los paquetes Initial. Para el tráfico de
handshake y de aplicación, `derive_space_keys(secret, suite)` recibe un
`TrafficSecret` de TLS y su `AeadKind` negociado. Admite AES-128-GCM,
AES-256-GCM y ChaCha20-Poly1305. Otros conjuntos devuelven
`QuicKeyError.UnsupportedAlgorithm`.

Después de cada paquete recibido, la bomba de conexión instala las claves de
Handshake que TLS haya puesto disponibles antes de abrir el siguiente paquete
del mismo datagrama. El cliente envía con el secreto de tráfico de handshake del
cliente y el servidor envía con el secreto de tráfico de handshake del servidor.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = bytes de cabecera en texto claro (hasta el campo PN inclusive)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = últimos 16 bytes de ciphertext
```

El contador de secuencia es estrictamente monótono creciente: cada `seal` /
`open` exitoso incrementa en exactamente uno el contador de siguiente PN del
espacio (teorema V8, [`v8_aead_seq_theorem`](#references)). Cruzar límites de PN
entre espacios de PN no los acopla entre sí: Initial, Handshake y Application
son independientes (teorema V4, [`v4_pn_monotonic_theorem`](#references)).

## Protección de cabecera (§5.4) {#header-protection-5-4}

Tras sellar la carga útil, QUIC protege el primer byte y los bytes del número
de paquete con una máscara derivada de la muestra del texto cifrado:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = primeros 5 bytes de:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — conjunto AES-128 / AES-256
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — conjunto ChaCha20
```

Bits aplicados:

- **Primer byte:** los 4 bits bajos (cabecera larga) o los 5 bits bajos
  (cabecera corta) mediante XOR con `mask[0]`.
- **Bytes del número de paquete:** cada byte del campo PN realiza XOR con
  `mask[1 + i]`.

La variante de clave HP se codifica como `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])` o `HpKey.ChaCha20Block([Byte;32])`, construida en
el momento de derivación de claves según la familia AEAD.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KATs:

- [`hp_mask_aes_roundtrip`](#references) — máscaras AES-128 / AES-256
  deterministas + aplicación inversa por XOR + acotamiento del primer byte
  (0x0F largo, 0x1F corto).
- [`rfc9001_chacha20_hp_kat`](#references) — derivación HP con ChaCha20.

## Etiqueta de integridad de Retry (§5.8) {#retry-integrity-tag-5-8}

El paquete Retry no lleva carga útil cifrada; sus 16 bytes finales autentican
toda la cabecera Retry más el DCID original:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Constantes fijas:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Pase el ID de destino original con prefijo de longitud y los bytes de Retry
recibidos que preceden a la etiqueta como un único slice a
`compute_retry_integrity_tag(pseudo)`, que devuelve la etiqueta `[Byte; 16]`
directamente. `verify_retry_integrity_tag(pseudo, &wire_tag)` devuelve `Bool`
tras comprobar la etiqueta de 16 bytes.

En la capa de conexión (`core.net.quic.connection_sm.retry`), llame a
`accept_retry(wire, original_dcid, client_scid)` con todo el paquete recibido.
Devuelve `Result<RetryAcceptOutcome, RetryError>`, comprueba el ID de destino y
autentica los bytes originales de la cabecera, incluidos los cuatro bits bajos
del primer byte. En caso de éxito, `into_parts()` devuelve
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — el ID de origen
del servidor, el token de reintento, las claves de escritura del cliente y las
claves de escritura del servidor. Use ese ID como destino para el siguiente
Initial. Los identificadores de clave opacos admiten protección de paquetes QUIC
en sus respectivas direcciones. [Apéndice A.4 del RFC 9001](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Actualización de claves (§6) {#key-update-6}

El RFC 9001 §6 rota las claves de tráfico 1-RTT mediante la cadena de secretos
de tráfico de aplicación de TLS 1.3:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
devuelve `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` con el siguiente
secreto de tráfico direccional, la clave de paquete y el IV. Las claves de
paquete devueltas conservan la clave de protección de cabecera. El bit Key Phase
de una cabecera corta distingue generaciones sucesivas. El emisor puede iniciar
otra actualización después de que un ACK confirme un paquete de la generación
actual.
[RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## Reensamblado del flujo CRYPTO {#crypto-stream-reassembly}

Cada nivel de cifrado tiene un `CryptoStream` separado en
`core.net.quic.connection_sm.handshake_driver`. Su método
`insert(offset, bytes)` devuelve un resultado. Almacena en búfer rangos
desordenados, une rangos adyacentes y acepta retransmisiones coincidentes. Un
solapamiento en búfer en conflicto y los desplazamientos más allá del límite de
flujo de 62 bits devuelven `TlsError.IllegalParameter`. Los bytes por debajo del
cursor de lectura ya han sido entregados. `drain_readable()` devuelve el prefijo
contiguo, y `reserve_outbound(n)` reserva un rango comprobado para bytes
salientes.

El controlador de handshake espera a la cabecera y el cuerpo completos del
handshake TLS antes de avanzar el estado TLS. `completion()` toma prestado el
resultado completado del handshake de cliente o servidor. La bomba deriva las
claves de envío y recepción de aplicación según el rol del extremo.

## Referencias {#references}

- `vcs/specs/L2-standard/net/kat/rfc9001_client_initial.vr`
- `vcs/specs/L2-standard/net/kat/rfc9001_server_initial.vr`
- `vcs/specs/L2-standard/net/quic/initial_salt_label_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_initial_secret_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_chacha20_hp_kat.vr`
- `vcs/specs/L2-standard/net/quic/hp_mask_aes_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/retry_constants_surface.vr`
- `vcs/specs/L2-standard/net/quic/key_update_actions.vr`
- `vcs/specs/L2-standard/net/quic/key_update_limits.vr`
- `vcs/specs/L2-standard/net/quic/key_update_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`

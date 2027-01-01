---
sidebar_position: 4
title: "Criptografía QUIC (RFC 9001)"
description: "Derivación del secreto inicial, sellado y apertura AEAD por paquete, protección de cabecera, etiqueta de integridad de Retry, actualización de claves y reensamblaje de CRYPTO."
status: partial
status_detail: "Las etiquetas criptográficas QUIC, la derivación de claves Initial, la protección de cabecera, la etiqueta de integridad de Retry, la actualización de claves y el reensamblaje del flujo CRYPTO cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead permanece sin verificar."
locale: "es"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/es/docs/stdlib/net/quic/crypto"
---

# Criptografía QUIC — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` y `core.net.quic.connection_sm.keys` derivan claves
separadas de protección de paquetes y protección de cabeceras para cada nivel de
cifrado y dirección de tráfico, expuestas mediante el manejador opaco
`QuicSpaceKeys`.

## Inicio rápido {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Deriva las claves Initial de cliente y servidor de QUIC v1 a partir del DCID de RFC 9001 §A.1.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Calcula y verifica una etiqueta de integridad Retry, y luego rechaza una alteración de 1 bit.
    let pseudo: [Byte; 16] = [
        0x08_u8, 0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8, 0x3e_u8, 0x51_u8, 0x57_u8,
        0x08_u8, 0xf0_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8,
    ];
    let tag = compute_retry_integrity_tag(&pseudo[..]);
    assert(verify_retry_integrity_tag(&pseudo[..], &tag));

    let mut bad = tag;
    bad[0] = bad[0] ^ 0x01_u8;
    assert(!verify_retry_integrity_tag(&pseudo[..], &bad));
    print("quic initial keys + retry tag ok\n");
}
```

## Derivación del secreto inicial (§5.2) {#initial-secret-derivation-5-2}

El ID de conexión de destino original del cliente sirve de semilla para el
esquema de claves Initial de QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Vector de prueba de RFC 9001 §A.1 para el DCID de cliente `0x8394c8f03e515708`:

| Salida | Hexadecimal esperado |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` acepta el DCID original y devuelve
`Result<InitialSecrets, HkdfError>`; llame a `client_packet_keys()` o
`server_packet_keys()` sobre el `InitialSecrets` desenvuelto para obtener un
`Result<QuicSpaceKeys, QuicKeyError>` direccional.

## AEAD por paquete (§5.3) {#per-packet-aead-5-3}

Los paquetes Initial utilizan siempre `AES-128-GCM`. Para tráfico Handshake y
1-RTT, `derive_space_keys(&secret, &suite)` toma prestados un `&TrafficSecret`
de TLS 1.3 y un `&AeadKind` negociado, admitiendo `Aes128Gcm`, `Aes256Gcm` y
`ChaCha20Poly1305` (otros algoritmos devuelven
`QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (up through the packet number field)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = trailing 16 bytes of ciphertext
```

Después de cada paquete entrante, la bomba de conexión instala las claves
Handshake recién disponibles antes de procesar los paquetes coalescentes
posteriores en el mismo datagrama. Los espacios de números de paquete (`Initial`,
`Handshake`, `Application`) mantienen números de secuencia estrictamente
independientes y monótonamente crecientes.

## Protección de cabecera (§5.4) {#header-protection-5-4}

Tras el sellado AEAD, QUIC enmascara el primer byte de la cabecera y los bytes
del número de paquete utilizando una máscara de 5 bytes derivada de una muestra
de texto cifrado de 16 bytes:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bytes
mask   = primeros 5 bytes de:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // suites AES
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // suite ChaCha20
```

- **Primer byte**: los 4 bits bajos (`0x0F`, cabecera larga) o los 5 bits bajos (`0x1F`, cabecera corta) XOR `mask[0]`.
- **Bytes del número de paquete**: cada byte en `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` porta `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` o
`ChaCha20Block([Byte; 32])`:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

fn protect_header(
    hp_key: &HpKey,
    sample: &[Byte; 16],
    wire: &mut List<Byte>,
    pn_offset: Int,
    pn_len: Int,
) {
    let mask: HpMask = compute_hp_mask(hp_key, sample);
    apply_hp_mask(wire.as_mut_slice(), true, pn_offset, pn_len, &mask);
}

fn main() {
    let key = HpKey.AesEcb128([0x1f as Byte; 16]);
    let sample: [Byte; 16] = [0xaa as Byte; 16];
    let mut wire: List<Byte> = [0xc3_u8, 0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8, 0x00_u8, 0x00_u8, 0x02_u8];
    let orig_first = wire[0];
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert(wire[0] != orig_first || wire[4] != 0x01_u8);
    // Applying the XOR mask a second time restores the header
    protect_header(&key, &sample, &mut wire, 4, 2);
    assert_eq(wire[0], orig_first);
    print("quic hp round-trip ok\n");
}
```

## Etiqueta de integridad de Retry (§5.8) {#retry-integrity-tag-5-8}

Los últimos 16 bytes de un paquete Retry autentican el DCID original y la
cabecera Retry mediante constantes fijas AES-128-GCM de RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` devuelve `[Byte; 16]`, y
`verify_retry_integrity_tag(pseudo, &wire_tag)` devuelve `Bool`. En la capa de
conexión, `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
valida el CID de destino y la etiqueta y devuelve
`Result<RetryAcceptOutcome, RetryError>`, cuyo `into_parts()` produce
`(server_scid, retry_token, client_keys, server_keys)`.

## Actualización de claves (§6) {#key-update-6}

Las claves de tráfico 1-RTT rotan mediante la cadena de secretos de aplicación de
TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
toma prestados `&TrafficSecret` y `&QuicSpaceKeys`, y devuelve
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` preservando la clave de
protección de cabecera. `core.net.quic.key_update.KeyUpdateSm` rastrea
`KeyPhaseUsage`, límites de confidencialidad y límites de integridad según
RFC 9001 §6.6.

## Reensamblaje del flujo `CRYPTO` {#crypto-stream-reassembly}

Cada nivel de cifrado mantiene un `CryptoStream` independiente en
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)`
almacena en búfer rangos fuera de orden, fusiona segmentos contiguos, tolera
retransmisiones idénticas y rechaza bytes en búfer conflictivos o
desplazamientos más allá del límite de 62 bits con `TlsError.IllegalParameter`.
`drain_readable()` entrega bytes contiguos para el análisis del handshake TLS, y
`reserve_outbound(n)` asigna desplazamientos salientes comprobados.

## Véase también {#see-also}

- [Visión general de `core.net.quic`](/es/docs/stdlib/net/quic/) — mapa de módulos y estado.
- [Esquema de claves de TLS 1.3](/es/docs/stdlib/net/tls/keyschedule) — entradas `TrafficSecret` para la derivación de claves QUIC.
- [Paquetes QUIC](/es/docs/stdlib/net/quic/packets) — cómo envuelven AEAD y la protección de cabeceras las cabeceras largas y cortas.

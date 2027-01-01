---
sidebar_position: 4
title: "QUIC-Kryptografie (RFC 9001)"
description: "Ableitung des Initial-Secrets, paketweises AEAD-Seal und -Open, Header-Schutz, Retry-Integritäts-Tag, Schlüsselaktualisierung und CRYPTO-Reassemblierung."
status: partial
status_detail: "QUIC-Krypto-Labels, Initial-Schlüsselableitung, Header-Schutz, Retry-Integritäts-Tag, Schlüsselaktualisierung und CRYPTO-Stream-Reassemblierung verfügen über partielle Interpreter-Konformitätsabdeckung in core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead bleibt unverifiziert."
locale: "de"
canonicalId: "stdlib/net/quic/crypto"
canonicalSha256: "4bb4c98c5f3b6c2e"
slug: "/de/docs/stdlib/net/quic/crypto"
---

# QUIC-Kryptografie — RFC 9001 {#quic-cryptography-rfc-9001}

`core.net.quic.crypto` und `core.net.quic.connection_sm.keys` leiten für jede
Verschlüsselungsstufe und Verkehrsrichtung getrennte Paketschutz- und
Header-Schutzschlüssel ab, die über das opake Handle `QuicSpaceKeys`
bereitgestellt werden.

## Schnellstart {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. QUIC-v1-Initial-Client- und -Serverschlüssel aus der DCID nach RFC 9001 §A.1 ableiten.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Ein Retry-Integritäts-Tag berechnen und verifizieren, anschließend eine 1-Bit-Manipulation ablehnen.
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

## Ableitung des Initial-Secrets (§5.2) {#initial-secret-derivation-5-2}

Die ursprüngliche Zielverbindungs-ID des Clients dient als Seed für den
Initial-Schlüsselplan von QUIC v1:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

Testvektor nach RFC 9001 §A.1 für Client-DCID `0x8394c8f03e515708`:

| Ausgabe | Erwartetes Hex |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` nimmt die ursprüngliche DCID entgegen und gibt
`Result<InitialSecrets, HkdfError>` zurück; rufen Sie `client_packet_keys()`
oder `server_packet_keys()` auf dem entpackten `InitialSecrets` auf, um
richtungsabhängiges `Result<QuicSpaceKeys, QuicKeyError>` zu erhalten.

## Paketweises AEAD (§5.3) {#per-packet-aead-5-3}

Initial-Pakete verwenden immer `AES-128-GCM`. Für Handshake- und 1-RTT-Verkehr
entlehnt `derive_space_keys(&secret, &suite)` ein TLS-1.3-`&TrafficSecret` und
eine ausgehandelte `&AeadKind` und unterstützt `Aes128Gcm`, `Aes256Gcm` sowie
`ChaCha20Poly1305` (andere Algorithmen liefern
`QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = Klartext-Header-Bytes (bis einschließlich Paketnummernfeld)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = abschließende 16 Bytes des Geheimtexts
```

Nach jedem eingehenden Paket installiert die Verbindungspumpe neu verfügbare
Handshake-Schlüssel, bevor sie nachfolgende zusammengefügte (coalesced) Pakete
im selben Datagramm verarbeitet. Paketnummernräume (`Initial`, `Handshake`,
`Application`) pflegen strikt unabhängige, monoton steigende Sequenznummern.

## Header-Schutz (§5.4) {#header-protection-5-4}

Nach der AEAD-Versiegelung maskiert QUIC das erste Header-Byte und die
Paketnummern-Bytes mithilfe einer 5-Byte-Maske, die aus einer
16-Byte-Geheimtextstichprobe abgeleitet wird:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 Bytes
mask   = erste 5 Bytes von:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES-Suiten
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20-Suite
```

- **Erstes Byte**: untere 4 Bits (`0x0F`, langer Header) oder untere 5 Bits (`0x1F`, kurzer Header) XOR `mask[0]`.
- **Paketnummern-Bytes**: jedes Byte bei `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` trägt `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])` oder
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

## Retry-Integritäts-Tag (§5.8) {#retry-integrity-tag-5-8}

Die abschließenden 16 Bytes eines Retry-Pakets authentifizieren die
ursprüngliche DCID und den Retry-Header mit festen AES-128-GCM-Konstanten nach
RFC 9001 §5.8:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` gibt `[Byte; 16]` zurück, und
`verify_retry_integrity_tag(pseudo, &wire_tag)` gibt `Bool` zurück. Auf
Verbindungsebene validiert `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)`
die Ziel-CID und das Tag und liefert `Result<RetryAcceptOutcome, RetryError>`,
dessen `into_parts()` das Tupel `(server_scid, retry_token, client_keys, server_keys)` zurückgibt.

## Schlüsselaktualisierung (§6) {#key-update-6}

1-RTT-Traffic-Schlüssel rotieren über die Anwendungs-Secret-Kette von TLS 1.3:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)`
entlehnt `&TrafficSecret` und `&QuicSpaceKeys`, gibt
`Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` zurück und bewahrt
dabei den Header-Schutzschlüssel. `core.net.quic.key_update.KeyUpdateSm`
verfolgt `KeyPhaseUsage`, Vertraulichkeitslimits und Integritätslimits gemäß
RFC 9001 §6.6.

## Reassemblierung des `CRYPTO`-Streams {#crypto-stream-reassembly}

Jede Verschlüsselungsstufe unterhält einen unabhängigen `CryptoStream` in
`core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` puffert
Bereiche außerhalb der Reihenfolge, führt zusammenhängende Segmente zusammen,
toleriert identische Neuübertragungen und weist widersprüchliche gepufferte
Bytes oder Offsets jenseits der 62-Bit-Grenze mit `TlsError.IllegalParameter`
ab. `drain_readable()` liefert zusammenhängende Bytes für das TLS-Handshake-Parsing,
und `reserve_outbound(n)` allokiert geprüfte ausgehende Offsets.

## Siehe auch {#see-also}

- [`core.net.quic` Übersicht](/de/docs/stdlib/net/quic/) — Modulübersicht und Status.
- [TLS-1.3-Schlüsselplan](/de/docs/stdlib/net/tls/keyschedule) — `TrafficSecret`-Eingaben für die QUIC-Schlüsselableitung.
- [QUIC-Pakete](/de/docs/stdlib/net/quic/packets) — wie AEAD und Header-Schutz lange und kurze Header umschließen.

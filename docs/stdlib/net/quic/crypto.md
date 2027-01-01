---
sidebar_position: 4
title: QUIC cryptography (RFC 9001)
description: Initial secret derivation, per-packet AEAD seal and open, header protection, Retry integrity tag, key update, and CRYPTO reassembly.
status: partial
status_detail: "QUIC crypto labels, Initial key derivation, header protection, Retry integrity tag, key update, and CRYPTO stream reassembly carry partial interpreter conformance coverage in core-tests/net/quic/{crypto/{labels, initial, header_protection, retry}, key_update, connection_sm/{keys, handshake_driver}}; core-tests/net/quic/connection_sm/aead remains unverified."
---

# QUIC cryptography — RFC 9001

`core.net.quic.crypto` and `core.net.quic.connection_sm.keys` derive separate packet-protection and header-protection keys for each encryption level and traffic direction, exposed through the opaque `QuicSpaceKeys` handle.

## Quick start {#quick-start}

```verum
mount core.net.quic.crypto.initial.{derive_initial_secrets};
mount core.net.quic.crypto.retry.{
    compute_retry_integrity_tag, verify_retry_integrity_tag,
};

fn main() {
    // 1. Derive QUIC v1 Initial client & server keys from the RFC 9001 §A.1 DCID.
    let dcid: [Byte; 8] = [
        0x83_u8, 0x94_u8, 0xc8_u8, 0xf0_u8,
        0x3e_u8, 0x51_u8, 0x57_u8, 0x08_u8,
    ];
    let secrets = derive_initial_secrets(&dcid[..]).unwrap();
    assert(secrets.client_packet_keys().is_ok());
    assert(secrets.server_packet_keys().is_ok());

    // 2. Compute and verify a Retry integrity tag, then reject a 1-bit tamper.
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

## Initial secret derivation (§5.2)

The client's original destination connection ID seeds the QUIC v1 Initial key schedule:

```text
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 test vector for client DCID `0x8394c8f03e515708`:

| Output | Expected hex |
| --- | --- |
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c42d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accepts the original DCID and returns `Result<InitialSecrets, HkdfError>`; call `client_packet_keys()` or `server_packet_keys()` on the unwrapped `InitialSecrets` to obtain directional `Result<QuicSpaceKeys, QuicKeyError>`.

## Per-packet AEAD (§5.3)

Initial packets always use `AES-128-GCM`. For Handshake and 1-RTT traffic, `derive_space_keys(&secret, &suite)` borrows a TLS 1.3 `&TrafficSecret` and negotiated `&AeadKind`, supporting `Aes128Gcm`, `Aes256Gcm`, and `ChaCha20Poly1305` (other algorithms return `QuicKeyError.UnsupportedAlgorithm`).

```text
nonce      = iv XOR pad_left_64(packet_number, 12 bytes)
aad        = plaintext header bytes (up through the packet number field)
ciphertext = AEAD_seal(key, nonce, aad, payload)
tag        = trailing 16 bytes of ciphertext
```

After each inbound packet, the connection pump installs newly available Handshake keys before processing subsequent coalesced packets in the same datagram. Packet-number spaces (`Initial`, `Handshake`, `Application`) maintain strictly independent, monotonically increasing sequence numbers.

## Header protection (§5.4)

After AEAD sealing, QUIC masks the first header byte and packet-number bytes using a 5-byte mask derived from a 16-byte ciphertext sample:

```text
sample = wire[pn_offset + 4 .. pn_offset + 20]         // 16 bytes
mask   = first 5 bytes of:
           AES-128-ECB / AES-256-ECB(hp_key, sample)   // AES suites
           ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                    nonce = sample[4..16], zeros)       // ChaCha20 suite
```

- **First byte**: low 4 bits (`0x0F`, long header) or low 5 bits (`0x1F`, short header) XOR `mask[0]`.
- **Packet number bytes**: each byte at `pn_offset + i` XOR `mask[1 + i]`.

`HpKey` carries `AesEcb128([Byte; 16])`, `AesEcb256([Byte; 32])`, or `ChaCha20Block([Byte; 32])`:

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

## Retry integrity tag (§5.8)

The trailing 16 bytes of a Retry packet authenticate the original DCID and Retry header using fixed RFC 9001 §5.8 AES-128-GCM constants:

```text
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb

pseudo_packet = len(odcid) || odcid || retry_packet_without_tag
integrity_tag = AEAD_AES_128_GCM_tag(key, nonce, aad = pseudo_packet, plain = [])
```

`compute_retry_integrity_tag(pseudo)` returns `[Byte; 16]`, and `verify_retry_integrity_tag(pseudo, &wire_tag)` returns `Bool`. At the connection layer, `core.net.quic.connection_sm.retry.accept_retry(wire, original_dcid, client_scid)` validates the destination CID and tag and returns `Result<RetryAcceptOutcome, RetryError>`, whose `into_parts()` yields `(server_scid, retry_token, client_keys, server_keys)`.

## Key update (§6)

1-RTT traffic keys rotate via the TLS 1.3 application secret chain:

```text
secret_{N+1} = HKDF-Expand-Label(secret_N, "quic ku", "", Hash.len)
key_{N+1}    = HKDF-Expand-Label(secret_{N+1}, "quic key", "", key_len)
iv_{N+1}     = HKDF-Expand-Label(secret_{N+1}, "quic iv",  "", 12)
```

`core.net.quic.connection_sm.keys.rotate_space_keys(&secret, &current_keys)` borrows `&TrafficSecret` and `&QuicSpaceKeys`, returning `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` while preserving the header-protection key. `core.net.quic.key_update.KeyUpdateSm` tracks `KeyPhaseUsage`, confidentiality limits, and integrity limits per RFC 9001 §6.6.

## `CRYPTO` stream reassembly

Each encryption level maintains an independent `CryptoStream` in `core.net.quic.connection_sm.handshake_driver`. `insert(offset, bytes)` buffers out-of-order ranges, merges contiguous segments, tolerates identical retransmissions, and rejects conflicting buffered bytes or offsets past the 62-bit limit with `TlsError.IllegalParameter`. `drain_readable()` yields contiguous bytes for TLS handshake parsing, and `reserve_outbound(n)` allocates checked outbound offsets.

## See also

- [`core.net.quic` overview](/docs/stdlib/net/quic/) — module map and status.
- [TLS 1.3 key schedule](/docs/stdlib/net/tls/keyschedule) — `TrafficSecret` inputs to QUIC key derivation.
- [QUIC packets](/docs/stdlib/net/quic/packets) — how AEAD and header protection wrap long and short headers.

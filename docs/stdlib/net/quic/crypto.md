---
sidebar_position: 4
title: QUIC cryptography (RFC 9001)
description: Initial secret derivation, per-packet AEAD seal/open, header protection, Retry integrity tag, and key update.
---

# QUIC cryptography — RFC 9001

The QUIC v1 key schedule derives distinct keys for each traffic direction.
Packet operations accept an opaque `QuicSpaceKeys` value.

## Initial secret derivation (§5.2)

The client's destination CID seeds the Initial key schedule:

```
initial_salt = 0x38762cf7f55934b34d179ae6a4c80cadccbb7f0a

initial_secret          = HKDF-Extract(initial_salt, client_dst_cid)
client_initial_secret   = HKDF-Expand-Label(initial_secret, "client in", "", 32)
server_initial_secret   = HKDF-Expand-Label(initial_secret, "server in", "", 32)

client_key / server_key = HKDF-Expand-Label(role_secret, "quic key", "", 16)
client_iv  / server_iv  = HKDF-Expand-Label(role_secret, "quic iv",  "", 12)
client_hp  / server_hp  = HKDF-Expand-Label(role_secret, "quic hp",  "", 16)
```

RFC 9001 §A.1 known-answer for client DCID `0x8394c8f03e515708`:

| Output | Expected |
|--------|----------|
| `client_initial_secret` | `c00cf151ca5be075ed0ebfb5c80323c4 2d6b7db67881289af4008f1f6c357aea` |
| `client_initial_key` | `1f369613dd76d5467730efcbe3b1a22d` |
| `client_initial_iv` | `fa044b2f42a3fd3b46fb255c` |
| `client_initial_hp` | `9f50449e04a0e810283a1e9933adedd2` |

`derive_initial_secrets(dcid)` accepts the original destination connection
ID from the client's Initial. Call `client_packet_keys()` on its result for
packets sent by the client, or `server_packet_keys()` for packets sent by
the server. Both methods return `Result<QuicSpaceKeys, QuicKeyError>`.

See [`rfc9001_initial_secret_kat`](#references) and
[`initial_salt_label_kat`](#references).

## Per-packet AEAD (§5.3)

The connection uses AES-128-GCM for Initial packets. For handshake and
application traffic, `derive_space_keys(secret, suite)` takes a TLS
`TrafficSecret` and its negotiated `AeadKind`. It supports AES-128-GCM,
AES-256-GCM and ChaCha20-Poly1305. Other suites return
`QuicKeyError.UnsupportedAlgorithm`.

After each received packet, the connection pump installs any Handshake keys
made available by TLS before opening the next packet in the same datagram.
The client sends with the client handshake traffic secret and the server sends
with the server handshake traffic secret.

```
nonce       = iv XOR pad_left_64(packet_number, 12 bytes)
aad         = plaintext header bytes (up through PN field)
ciphertext  = AEAD_seal(key, nonce, aad, payload)
tag         = last 16 bytes of ciphertext
```

The sequence counter is strictly monotonically increasing — every
successful `seal` / `open` increments the space's next-PN counter
by exactly one (V8 theorem,
[`v8_aead_seq_theorem`](#references)). Crossing PN boundaries across
PN spaces does not tie them together: Initial, Handshake, and
Application are independent (V4 theorem,
[`v4_pn_monotonic_theorem`](#references)).

## Header protection (§5.4)

After sealing the payload, QUIC protects the first byte and the
packet-number bytes with a mask derived from the ciphertext sample:

```
sample = ciphertext[offset_of_PN_start + 4 ..= offset_of_PN_start + 19]   (16 bytes)
mask   = first 5 bytes of:
           * AES-128-ECB / AES-256-ECB(hp_key, sample) — AES-128 / AES-256 suite
           * ChaCha20(hp_key, counter = u32_le(sample[0..4]),
                              nonce   = sample[4..16],
                              zeros)                  — ChaCha20 suite
```

Applied bits:

- **First byte:** low 4 bits (long header) or low 5 bits (short
  header) XOR `mask[0]`.
- **Packet number bytes:** every byte in the PN field XORs with
  `mask[1 + i]`.

The HP key flavour is encoded as `HpKey.AesEcb128([Byte;16])`,
`HpKey.AesEcb256([Byte;32])`, or `HpKey.ChaCha20Block([Byte;32])`
— constructed at key-derivation time based on the AEAD family.

API:

```verum
mount core.net.quic.crypto.header_protection.{
    HpKey, HpMask, compute_hp_mask, apply_hp_mask,
};

let mask: HpMask = compute_hp_mask(&hp_key, &sample);
apply_hp_mask(&mut wire, /* is_long */ true, pn_offset, pn_len, &mask);
```

KATs:

- [`hp_mask_aes_roundtrip`](#references) — AES-128 / AES-256 masks
  deterministic + apply is XOR-inverse + first-byte clamp (0x0F long,
  0x1F short).
- [`rfc9001_chacha20_hp_kat`](#references) — ChaCha20 HP derivation.

## Retry integrity tag (§5.8)

The Retry packet carries no encrypted payload; its trailing 16 bytes
authenticate the entire Retry header plus the original DCID:

```
pseudo_packet  = len(odcid) || odcid || retry_packet_without_tag
integrity_tag  = AEAD_AES_128_GCM_tag(
                   key    = RETRY_INTEGRITY_KEY_V1,
                   nonce  = RETRY_INTEGRITY_NONCE_V1,
                   aad    = pseudo_packet,
                   plain  = [])
```

Fixed constants:

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

Pass the length-prefixed original destination ID and the received Retry bytes
preceding the tag as one slice to `compute_retry_integrity_tag(pseudo)`, which
returns the `[Byte; 16]` tag directly. `verify_retry_integrity_tag(pseudo, &wire_tag)`
returns `Bool` after checking the 16-byte tag.

At the connection layer (`core.net.quic.connection_sm.retry`), call
`accept_retry(wire, original_dcid, client_scid)` with the entire received
packet. It returns `Result<RetryAcceptOutcome, RetryError>`, checking the
destination ID and authenticating the original header bytes, including the low
four bits of the first byte. On success, `into_parts()` returns
`(ConnectionId, List<Byte>, QuicSpaceKeys, QuicSpaceKeys)` — the server's source
ID, the retry token, the client write keys and the server write keys. Use that
ID as the destination for the next Initial. The opaque key handles support QUIC
packet protection in their respective directions. [RFC 9001 Appendix A.4](https://www.rfc-editor.org/rfc/rfc9001#appendix-A.4)

## Key update (§6)

RFC 9001 §6 rotates the 1-RTT traffic keys via the TLS 1.3
application-traffic secret chain:

```
current_secret_N+1 = HKDF-Expand-Label(current_secret_N, "quic ku", "", Hash.len)
key_N+1            = HKDF-Expand-Label(current_secret_N+1, "quic key", "", key_len)
iv_N+1             = HKDF-Expand-Label(current_secret_N+1, "quic iv",  "", 12)
```

`rotate_space_keys(secret, current_keys)` (`core.net.quic.connection_sm.keys`)
returns `Result<(TrafficSecret, QuicSpaceKeys), QuicKeyError>` containing the
next directional traffic secret, packet key and IV. The returned packet keys
retain the header-protection key. The Key Phase bit of a short header distinguishes
successive generations. The sender can initiate another update after an ACK
confirms a packet from the current generation. [RFC 9001 §6](https://www.rfc-editor.org/rfc/rfc9001.html#section-6)

## CRYPTO stream reassembly

Each encryption level has a separate `CryptoStream` in
`core.net.quic.connection_sm.handshake_driver`. Its
`insert(offset, bytes)` method returns a result. It buffers out-of-order
ranges, joins adjacent ranges and accepts matching retransmissions.
Conflicting buffered overlap and offsets beyond the 62-bit stream limit
return `TlsError.IllegalParameter`. Bytes below the read cursor have
already been delivered. `drain_readable()` returns the contiguous prefix,
and `reserve_outbound(n)` reserves a checked range for outgoing bytes.

The handshake driver waits for the complete TLS handshake header and body
before advancing the TLS state. `completion()` borrows the completed
client or server handshake result. The pump derives application sending
and receiving keys according to the endpoint role.

## References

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

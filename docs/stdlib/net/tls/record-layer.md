---
sidebar_position: 5
title: TLS 1.3 record layer (RFC 8446 §5)
description: Outer plaintext framing, inner plaintext padding, AEAD seal/open, and sequence-counter monotonicity.
---

# TLS 1.3 record layer — RFC 8446 §5

`core.net.tls13.record` implements the record wrapping that sits
between handshake-message emission and the network. It has two
carriers:

- **TLSPlaintext** — pre-encryption records (early handshake, dummy
  ChangeCipherSpec for middlebox compatibility).
- **TLSCiphertext** — AEAD-sealed records after key installation.

## Outer record (TLSPlaintext, §5.1)

```
struct {
    ContentType type;            ← u8, one of {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` codepoints (`core.net.tls13.record.content_type`):

| Code | Name | Use |
|:---:|------|-----|
| 0 | `Invalid` | Never written; rejected on receipt |
| 20 | `ChangeCipherSpec` | Legacy dummy, §D.4 middlebox compat |
| 21 | `Alert` | Warning/fatal alerts (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | All encrypted records' outer type |
| other | `Unknown(UInt8)` | Unrecognized wire codepoint |

Constants: `legacy_record_version` is always `0x0303` on the wire
(the TLS 1.2 sentinel — the real version is negotiated via
`supported_versions`).

Fragment length caps in `core.net.tls13.record.plaintext`:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) and `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rejects fragments larger than
`MAX_PLAINTEXT_SIZE` with `RecordEncodeError.FragmentTooLarge(Int)`.
`TlsPlaintext`'s fields are `public(in core.net)`, so plaintext records are
constructed by the handshake and session layers inside `core.net`:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Byte-exact layout for an empty Handshake record:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

See [`tls_plaintext_encode_kat`](#references).

## Inner plaintext (TLSInnerPlaintext, §5.2)

After key installation the wire carries ciphertext; the decrypted
inner blob has this shape:

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← real type
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

The *outer* ContentType is always `ApplicationData` (23) regardless
of the inner type. Post-decrypt, `parse_inner_plaintext` scans trailing zero
bytes backwards to find the real `ContentType` byte:

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Reject conditions (`RecordDecodeError` in `core.net.tls13.record.plaintext`):

- **`RecordDecodeError.NoContentType`** — empty or all-zero blob (nothing but
  padding; no non-zero content-type byte exists).
- **`RecordDecodeError.InvalidInnerType`** — reserved error variant when the
  decoded inner content type is `ContentType.Invalid` (`0`).

See [`inner_plaintext_roundtrip`](#references).

## AEAD seal / open (§5.2)

Per-direction `AeadState` holds the traffic key, static IV, and monotonically
increasing sequence counter (fields are private; construct with
`AeadState.new(kind, key, iv)` and inspect the counter with `seq(&self)`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Per-record nonce (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` is XORed in big-endian byte order into the *last 8 bytes* of `iv`; the
first 4 bytes of `iv` pass through unchanged.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Return `Tls13RecordError.SequenceOverflow` if `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Build inner plaintext (`content || content_type || zeros[padding_len]`).
   Reject with `Tls13RecordError.PlaintextTooLarge(inner.len())` if
   `inner.len() > MAX_PLAINTEXT_SIZE` (an unpadded record therefore carries at
   most `MAX_PLAINTEXT_SIZE - 1` content bytes).
3. Compute AAD = 5-byte outer header `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   where `ct_len = inner.len() + tag_len`.
4. Compute nonce per above and seal `inner` with `(key, nonce, aad)`.
5. Increment `seq += 1` and emit outer header + ciphertext.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Reject with `SequenceOverflow` if `seq >= 0xFFFFFFFFFFFFFFFF_u64`, and
   `CiphertextTooShort` if `record.len() < 5 + tag_len`.
2. Require outer type `ApplicationData` (otherwise `BadContentType`). Check that
   the 16-bit header length `ct_len <= MAX_CIPHERTEXT_SIZE` and
   `record.len() == 5 + ct_len` (otherwise `CiphertextTooShort`).
3. Derive the nonce from the static IV and current sequence number, and
   authenticate the ciphertext with the 5-byte outer header as AAD. An invalid
   tag or wrong key returns `Tls13RecordError.AeadFailure` and leaves `seq`
   unchanged.
4. After authentication succeeds, increment `seq += 1` and parse the inner
   content type and payload. A malformed inner plaintext returns
   `Tls13RecordError.InnerPlaintextMalformed` after the increment.

The sequence-counter monotonicity contract is checked in
[`v8_aead_seq_theorem`](#references).

## Error catalogue

Mount `Tls13RecordError` from `core.net.tls13` (or `core.net.tls13.record`) to
match record-layer failures:

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — sequence counter reached `UInt64` maximum (`2⁶⁴ − 1`);
  the caller must rekey or close the connection.
- `AeadFailure` — tag verification failed, key length did not match `AeadKind`,
  or the cipher family is unsupported for sealing/opening. Both tamper and
  wrong-key cases are covered in [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — inner plaintext length exceeded
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — record shorter than `5 + tag_len`, length field above
  `MAX_CIPHERTEXT_SIZE`, or outer length mismatch with buffer length.
- `BadContentType` — received outer record's type ≠ `ApplicationData`
  after key installation.
- `InnerPlaintextMalformed` — authenticated payload contained no valid inner
  `ContentType`.

## AEAD cipher families

```verum
public type AeadKind is
      Aes128Gcm                  // key 16, tag 16 — mandatory §9.1
    | Aes256Gcm                  // key 32, tag 16 — recommended §9.1
    | ChaCha20Poly1305           // key 32, tag 16 — mandatory §9.1
    | Aes128Ccm                  // key 16, tag 16 — parsed, not negotiated
    | Aes128Ccm8                 // key 16, tag 8  — parsed, not negotiated
    | Unknown;
```

`AeadKind` exposes `key_len()`, `iv_len()` (always `12`), and `tag_len()`
(`8` for `Aes128Ccm8`, `16` otherwise); see [`aead_kind_sizes`](#references).
`AeadState.seal` and `AeadState.open` implement `Aes128Gcm`, `Aes256Gcm`, and
`ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8`, and `Unknown` are parsed for
cipher-suite diagnostics and return `Tls13RecordError.AeadFailure` if passed to
`seal` or `open`.

## Fragmentation (§5.1)

`core.net.tls13.record.fragment` provides two helpers:

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  splits `data` into chunks of up to `MAX_PLAINTEXT_SIZE` bytes and seals each
  with zero padding (an empty slice emits zero bytes and does not advance
  `seq`). Note that `AeadState.seal` checks `inner.len() <= MAX_PLAINTEXT_SIZE`
  after appending the 1-byte inner `ContentType`, so a single unpadded record
  accommodates up to `MAX_PLAINTEXT_SIZE - 1` content bytes; chunks of full
  `MAX_PLAINTEXT_SIZE` bytes trigger `PlaintextTooLarge`.
- `HandshakeReassembler` — buffers opened `Handshake` record payloads via
  `push(&mut self, bytes: &[Byte])`, reports buffered length with
  `buffered(&self) -> Int`, and drains complete 4-byte-framed handshake
  messages (1-byte type + 24-bit big-endian length + body) with
  `take_next(&mut self) -> Maybe<List<Byte>>`.

See [`fragment_reassembler`](#references) and
[`seal_all_fragmenting`](#references).

## References

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`

---
sidebar_position: 5
title: TLS 1.3 record layer (RFC 8446 §5)
description: Outer plaintext framing, inner plaintext padding, AEAD seal/open, sequence-counter monotonicity, and handshake fragment reassembly.
status: partial
status_detail: "All core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} suites and the umbrella core-tests/net/tls13 suite pass under the interpreter covering TlsPlaintext/TLSInnerPlaintext framing, AES-128-GCM and ChaCha20-Poly1305 AeadState seal/open and tamper rejection, seal_all, and HandshakeReassembler; native AOT parity is tracked separately."
---

# TLS 1.3 record layer — RFC 8446 §5

`core.net.tls13.record` implements the record framing sitting between TLS 1.3 handshake/application payloads and the transport stream. It models two RFC 8446 carriers:

- **`TlsPlaintext`** — pre-encryption records (initial handshake flights and legacy `ChangeCipherSpec` compatibility records).
- **`TLSCiphertext`** — AEAD-protected records sealed and opened by `AeadState` after traffic keys are installed.

## Quick start {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Seal with 3 bytes of inner padding; outer content type is always 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Tampered tag fails with AeadFailure and does not advance rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Restoring the tag authenticates the inner plaintext and advances rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Outer record (`TlsPlaintext`, §5.1)

```text
TLSPlaintext {
    ContentType     type;                      // u8 in {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // always 0x0303 on the wire
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` codepoints (`core.net.tls13.record.content_type`):

| Code | Variant | Use |
| :---: | --- | --- |
| `0` | `Invalid` | Never written; rejected on receipt |
| `20` | `ChangeCipherSpec` | Legacy middlebox compatibility (§D.4) |
| `21` | `Alert` | Warning and fatal alerts (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello`, and other handshake messages |
| `23` | `ApplicationData` | Outer record type for all encrypted TLS 1.3 records |
| other | `Unknown(UInt8)` | Unrecognized wire codepoint |

Length limits in `core.net.tls13.record.plaintext`: `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) and `MAX_CIPHERTEXT_SIZE = 16640` (2¹⁴ + 256). `TlsPlaintext.encode` rejects fragments exceeding `MAX_PLAINTEXT_SIZE` with `RecordEncodeError.FragmentTooLarge(Int)`. Fields on `TlsPlaintext` carry `public(in core.net)` visibility:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

An empty `Handshake` record encodes as the 5-byte header `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Inner plaintext (`TLSInnerPlaintext`, §5.2)

Encrypted records always carry outer content type `ApplicationData` (`23`). Inside the AEAD ciphertext, the decrypted inner payload has the layout:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // real inner ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` scans backward past trailing zero padding bytes to locate the real `ContentType`:

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Error variants in `RecordDecodeError`:

- `RecordDecodeError.NoContentType` — empty or all-zero decrypted buffer with no non-zero content-type byte.
- `RecordDecodeError.InvalidInnerType` — decoded inner content type is `ContentType.Invalid` (`0`).

## AEAD seal and open (`AeadState`, §5.2–§5.3)

Each traffic direction owns an `AeadState` initialized via `AeadState.new(kind, key, iv)` (inspect the sequence counter via `seq(&self) -> UInt64`):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Per-record 12-byte nonce (§5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` is XORed in big-endian byte order into the last 8 bytes of `iv`; the leading 4 bytes of `iv` pass through unchanged.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. Return `Tls13RecordError.SequenceOverflow` if `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Build inner plaintext (`content || content_type || zeros[padding_len]`). Return `Tls13RecordError.PlaintextTooLarge(inner.len())` if `inner.len() > MAX_PLAINTEXT_SIZE` (an unpadded record holds at most `MAX_PLAINTEXT_SIZE - 1` content bytes).
3. Form the 5-byte outer header `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) as AAD.
4. Seal `inner` under `(key, nonce, aad)`, increment `seq += 1`, and return `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. Reject with `SequenceOverflow` at `UInt64` max, or `CiphertextTooShort` if `record.len() < 5 + tag_len`.
2. Require outer type `ApplicationData` (else `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE`, and `record.len() == 5 + ct_len` (else `CiphertextTooShort`).
3. Verify the AEAD tag using the 5-byte outer header as AAD; tag failure returns `Tls13RecordError.AeadFailure` without advancing `seq`.
4. Advance `seq += 1` and strip inner padding/type; malformed inner plaintext returns `Tls13RecordError.InnerPlaintextMalformed`.

## Error catalogue (`Tls13RecordError`)

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Variant | Cause |
| --- | --- |
| `SequenceOverflow` | Sequence counter reached `2⁶⁴ − 1`; caller must rekey (`KeyUpdate`) or close |
| `AeadFailure` | AEAD tag verification failed, key length mismatched `AeadKind`, or unsupported cipher family |
| `PlaintextTooLarge(Int)` | Inner plaintext exceeded `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Record shorter than `5 + tag_len`, length above `MAX_CIPHERTEXT_SIZE`, or outer length mismatch |
| `BadContentType` | Outer record type was not `ApplicationData` (`23`) after encryption enabled |
| `InnerPlaintextMalformed` | Authenticated plaintext lacked a valid inner `ContentType` |

## AEAD cipher families (`AeadKind`)

```verum
public type AeadKind is
      Aes128Gcm                  // key 16, tag 16 — mandatory §9.1
    | Aes256Gcm                  // key 32, tag 16 — recommended §9.1
    | ChaCha20Poly1305           // key 32, tag 16 — mandatory §9.1
    | Aes128Ccm                  // key 16, tag 16 — parsed, not negotiated
    | Aes128Ccm8                 // key 16, tag 8  — parsed, not negotiated
    | Unknown;
```

`AeadKind` exposes `key_len()`, `iv_len()` (`12`), and `tag_len()` (`8` for `Aes128Ccm8`, `16` otherwise). `AeadState.seal` and `AeadState.open` execute `Aes128Gcm`, `Aes256Gcm`, and `ChaCha20Poly1305`; `Aes128Ccm`, `Aes128Ccm8`, and `Unknown` return `Tls13RecordError.AeadFailure`.

## Fragmentation and handshake reassembly (`record.fragment`)

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — chunks `data` and seals each piece with zero padding (an empty slice emits zero bytes and leaves `seq` unchanged). Because `AeadState.seal` enforces `inner.len() <= MAX_PLAINTEXT_SIZE` after appending the 1-byte inner `ContentType`, chunks of a full `MAX_PLAINTEXT_SIZE` bytes trigger `PlaintextTooLarge`.
- `HandshakeReassembler` — buffers decrypted `Handshake` record fragments via `push(&mut self, bytes: &[Byte])`, reports buffered length via `buffered(&self) -> Int`, and extracts complete 4-byte-framed handshake messages via `take_next(&mut self) -> Maybe<List<Byte>>`.

## See also

- [`core.net.tls13` overview](/docs/stdlib/net/tls/) — module map and conformance status.
- [Key schedule](/docs/stdlib/net/tls/keyschedule) — deriving keys and IVs for `AeadState`.
- [`core.net.tls`](/docs/stdlib/net#tls-transport) — `TlsStream` and Linux kTLS offload (`enable_ktls`).

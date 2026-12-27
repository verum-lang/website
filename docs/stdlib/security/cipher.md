---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Block cipher (AES) and stream cipher (ChaCha20) primitives. Used internally by the AEAD constructions; rarely used directly.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Pure-Verum AES-128/256 and ChaCha20 implementations. Conformance suites remain unverified in the inventory; single-block AES FIPS 197 vectors pass on interpreter and AOT, and ChaCha20 passes under the interpreter."
---

# `core.security.cipher` — symmetric ciphers

**Ring 1.5 (`byte-primitive`) — Pure-Verum AES-128/256 block cipher and ChaCha20 stream cipher**

## Quick start {#quick-start}

Encrypt and decrypt a single 16-byte block using the NIST FIPS 197 Appendix B test vector (for application data, prefer [`core.security.aead`](/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 Appendix B key and plaintext block
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // FIPS 197 Appendix B ciphertext begins with 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Two ciphers, both used through AEAD

Verum ships two symmetric ciphers, each of a different *family*:

- **AES** — a *block cipher*. Encrypts or decrypts one fixed-size block
  (16 bytes) at a time. Block ciphers become useful encryption schemes
  only when wrapped in a *mode* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — a *stream cipher*. Produces a keystream that you XOR
  with plaintext. Naturally encrypts any length; no blocks, no padding.

In production Verum code you will almost never use these directly —
you'll use the [`aead`](/docs/stdlib/security/aead) layer, which pairs
each cipher with an authenticator and produces the complete
sealed/opened API that TLS 1.3 and QUIC need.

This module exists because:

1. The AEAD constructions need a clean, isolated, auditable cipher core.
   Separating the cipher from the authentication makes the audit trail
   cleaner.
2. Some protocols legitimately use raw ciphers — e.g. QUIC's **header
   protection** uses single-block AES (no mode) to mask packet numbers.
   That builds directly on `aes.vr`, bypassing the AEAD layer.
3. Rarely, an application wants bespoke keystream-XOR usage (e.g. custom
   stream-based protocols).

If you want to encrypt application data, **skip this page and use
[`aead`](/docs/stdlib/security/aead).**

## Which cipher underneath?

The choice shows up mainly in the AEAD layer:

| AEAD | Underlying cipher | Constant-time software behaviour |
|---|---|---|
| AES-128-GCM | AES-128 | Table-driven pure-Verum reference (see [Side channels](#side-channels)) |
| AES-256-GCM | AES-256 | Table-driven pure-Verum reference (256-bit key) |
| ChaCha20-Poly1305 | ChaCha20 | Naturally constant-time in pure software (ARX only, no table lookups) |

Selection guidance:

- Prefer **ChaCha20-Poly1305** when you need predictable constant-time
  behaviour in pure software or when deploying across diverse hardware.
- Use **AES-128-GCM** or **AES-256-GCM** when protocol compatibility
  requires AES-GCM (e.g. TLS 1.3 / QUIC suites) or when 256-bit key
  margin is mandated.

---

## AES — `core.security.cipher.aes` {#aes}

### What is AES?

AES (Advanced Encryption Standard) is the world's most widely deployed
symmetric cipher. NIST FIPS 197, 2001. Block size 128 bits, key sizes
128/192/256 bits. Verum supports 128 and 256 — AES-192 is intentionally
omitted because no modern protocol negotiates it.

AES alone is not an encryption scheme — it's a pseudorandom permutation
(PRP). You give it a 16-byte block + a key, it gives back a 16-byte
transformed block. To encrypt longer data you combine it with a **mode
of operation** — CTR/GCM for AEAD, CBC for legacy interop, single-block
ECB only for rare specialised uses (QUIC header protection).

### API

```verum
mount core.security.cipher.aes.{
    // Fixed constants
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — number of rounds
    AES128_NK,                   // 4  — key length in u32 words
    AES128_RK_WORDS,             // 44 — total round-key u32 words

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Typed keys and round-key state
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operations
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Concepts — round keys, SubBytes, ShiftRows, MixColumns

AES processes each 16-byte block through:

1. An **initial key addition** (XOR the block with round-key 0).
2. Some number of **full rounds** (9 for AES-128, 13 for AES-256),
   each consisting of:
   - **SubBytes** — substitute each byte via the fixed 256-entry S-box.
   - **ShiftRows** — rotate byte positions in the state matrix.
   - **MixColumns** — multiply each column by a fixed polynomial in
     GF(2^8). Diffuses every byte across a column.
   - **AddRoundKey** — XOR with the next round key.
3. A **final round** identical to the full round but without MixColumns.

The sequence of round keys (44 `UInt32` for AES-128, 60 for AES-256) is
expanded once from the cipher key via `RoundKeys128.expand` or
`RoundKeys256.expand`. Storing them lets block operations skip
re-derivation on every block.

### Quick example — encrypt one block

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — the canonical AES-128 test vector.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Single-block decryption (FIPS 197 §5.3)

`aes128_decrypt_block` and `aes256_decrypt_block` implement the FIPS 197
§5.3 inverse cipher (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`) traversing the **same** expanded `RoundKeys128` /
`RoundKeys256` schedule in reverse round order, so callers do not need a
separate decryption key schedule.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Modern AEAD modes such as AES-GCM are counter-mode based and invoke only
`aes128_encrypt_block` / `aes256_encrypt_block` for both encryption and
decryption. The inverse block functions exist for callers interoperating
with block-mode protocols; for application data, always prefer
[`core.security.aead`](/docs/stdlib/security/aead).

### Why no AES-192?

AES-192 offers security between AES-128 and AES-256 at the cost of an
awkward key size (24 bytes) that is protocol-rare. TLS 1.3 does not
negotiate AES-192 and QUIC does not negotiate it. Excluding it keeps the
audit surface smaller.

### Algorithm deep-dive — for professionals

#### Key expansion (FIPS 197 §5.2)

For AES-128 (Nk = 4, Nr = 10, total `Nk × (Nr+1) = 44` u32 words):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

For AES-256 (Nk = 8, Nr = 14, total `4 * 15 = 60` words) the loop also
does `if i mod Nk == 4: temp = SubWord(temp)` to match the spec — this
extra SubWord every 4 words compensates for the longer key schedule.

Verum's `RoundKeys128.expand` and `RoundKeys256.expand` are direct
translations.

#### Round function (FIPS 197 §5.1 & §5.3)

The forward round reads the 16 state bytes through the 256-byte forward
S-box (`SBOX`), maps the ShiftRows column indices directly, applies
MixColumns, and XORs the round key.

**MixColumns** multiplies each column by `{03}x^3 + {01}x^2 + {01}x + {02}`
in GF(2^8). The `xtime` helper implements multiplication by `{02}`
(shift-left with reduction polynomial `{1b}`); `xtime(x) ^ x` gives
`{03}x`. The inverse round uses `INV_SBOX` and composes `xtime` to form
the GF(2^8) multipliers `{09}`, `{0b}`, `{0d}`, `{0e}` for
`InvMixColumns`.

#### Field arithmetic

GF(2^8) elements are represented as `Byte` (unsigned 8-bit). The
reduction polynomial for AES is `x^8 + x^4 + x^3 + x + 1` (= `0x11b` as
a 9-bit value). `xtime` shifts left by 1, masks to 8 bits, tests the
high bit (`b & 0x80`), and conditionally XORs `0x1B` when set.

### Side channels {#side-channels}

`core/security/cipher/aes.vr` ships the pure-Verum reference
implementation using 256-byte lookup tables (`SBOX` and `INV_SBOX`) and
a data-dependent branch in `xtime`. **Table lookups into a 256-byte
S-box are cache-timing susceptible on shared hardware** — an attacker
co-located on the same physical CPU can observe cache-line accesses and
recover key bytes statistically. Hardware AES-NI / ARMv8 Crypto
Extension substitution is not part of the pure-Verum reference module.

When constant-time software execution is required on shared or untrusted
hardware without hardware AES instructions, prefer **ChaCha20** (via
[`core.security.aead.chacha20_poly1305`](/docs/stdlib/security/aead#chacha20-poly1305)),
which uses only constant-time ARX operations.

### Test vectors — FIPS 197 Appendix C

Single-block AES-128 (FIPS 197 Appendix C.1) and AES-256 (Appendix C.3)
encrypt/decrypt round-trip vectors match the published FIPS 197 outputs
on both interpreter and AOT execution.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### What is ChaCha20?

ChaCha20 is a stream cipher by Daniel J. Bernstein, standardised in
[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Key features:

- 256-bit key, 96-bit nonce (IETF variant), 32-bit counter.
- Produces a 64-byte keystream block per (key, counter, nonce).
- Encryption = plaintext XOR keystream. Decryption is identical.
- **Naturally constant-time in software.** No tables, no data-dependent
  branches. Just ADD / XOR / ROT on 32-bit words.

Preferred choice for:

- Platforms without AES hardware (mobile, embedded, older CPUs).
- Situations where predictable constant-time software execution matters.
- TLS 1.3's `TLS_CHACHA20_POLY1305_SHA256` cipher-suite.

### API

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Quick example — raw keystream

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Quick example — encrypt and decrypt a message

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 per RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Decrypt is identical — XOR is its own inverse
    xor_stream(key, nonce, ct.as_slice())
}
```

### Counter starting value

- Counter **0** is reserved for deriving the one-time Poly1305 key in
  the ChaCha20-Poly1305 AEAD.
- Counter **1** is where body encryption begins.

If you're using raw ChaCha20 outside of the AEAD, start at `counter = 0`
if you need the full keystream; start at `counter = 1` if you're
following RFC 8439 conventions for interop.

### Algorithm — for professionals

#### The state matrix (RFC 8439 §2.3)

ChaCha20 operates on a 4×4 matrix of `UInt32`:

```
row 0:  c   c   c   c       constants "expand 32-byte k" in little-endian
row 1:  k0  k1  k2  k3      key words 0..4
row 2:  k4  k5  k6  k7      key words 4..8
row 3:  n0  n1  n2  n3      n0 = counter, n1..n3 = nonce
```

#### Quarter-round

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

One double-round applies the quarter-round to:

- Four column-quartets: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Four diagonal-quartets: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Total 20 rounds (= 10 column + 10 diagonal). After the rounds, add the
initial state back (wrapping 32-bit addition) and serialise
little-endian → 64 bytes.

#### Counter and nonce evolution

Per block, `counter` increments by 1 (wrapping; callers such as TLS and
QUIC enforce the 2^32 × 64-byte maximum plaintext per nonce so a
counter never wraps under the same key/nonce pair). The nonce stays
fixed for the whole message.

### ChaCha20 side-channel profile

ChaCha20 is natively constant-time in software — no table lookups, no
branches on secrets. `core/security/cipher/chacha20.vr` implements the
rounds purely with 32-bit wrapping addition, XOR, and bit rotation,
preserving constant-time execution in pure Verum without special
hardware.

### Test vectors — RFC 8439 §2.3.2

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## File layout

| File | Role |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 block encrypt and decrypt core |
| `core/security/cipher/chacha20.vr` | ChaCha20 block + XOR stream |

## Related modules

- [`core.security.aead.aes_gcm`](/docs/stdlib/security/aead#aes-gcm)
  — AES in GCM mode, with authentication.
- [`core.security.aead.chacha20_poly1305`](/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 paired with Poly1305.
- [`core.mac.poly1305`](/docs/stdlib/mac#poly1305)
  — the one-time authenticator paired with ChaCha20 in the AEAD.

## References

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 specification
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — the AES design book.

---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: Keyed message-authentication codes — HMAC-SHA-{256, 384, 512, 1} and Poly1305 one-time authenticator.
status: partial
status_detail: "Pure-Verum HMAC and Poly1305 implementations. Interpreter conformance suites in core-tests/mac/hmac and core-tests/mac/poly1305 verify RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), streaming chunk parity, long-key pre-hashing, and constant-time verify positive/negative checks; native AOT parity requires separate validation."
---

# `core.mac` — message authentication codes (keyed)

**Ring 1.5 (`byte-primitive`) — Pure-Verum keyed message authentication codes**

A **Message Authentication Code (MAC)** computes a fixed-size tag from a
secret shared key and a message, proving both **authenticity** (created
by a key holder) and **integrity** (unmodified in transit).

| Primitive | Secret? | Public verifier? | Typical use |
|---|---|---|---|
| Hash (`core.hash.crypto`) | None | Anyone | Content identity, commitments |
| MAC (`core.mac`) | Shared key | Only key holders | Cookies, API tokens, HKDF/PBKDF2, AEAD tags |
| Signature (`core.security.ecc`, `core.security.sig`) | Private signing key | Anyone with public key | Certificates, release signing, JWT RS/EdDSA |

Two MAC families ship in `core.mac`:

- **[HMAC](#hmac)** (`core.mac.hmac`) — general-purpose keyed hash over
  SHA-256, SHA-384, SHA-512, and legacy SHA-1. Works with any key length
  and reusable across messages. Choose **HMAC-SHA-256** by default.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — fast 16-byte
  **one-time** authenticator used inside `ChaCha20Poly1305`. A Poly1305
  key must never authenticate more than one message.

## Choosing a MAC primitive {#choosing-a-mac-primitive}

| Need | API | Tag size | Key discipline |
|---|---|---|---|
| General-purpose message authentication (cookies, webhooks, API tokens, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` bytes | Reusable shared key of any length (default choice) |
| High-frequency signing/verification under one long-lived key | `PreparedHmacSha256` | `32` bytes | Pre-absorbs inner/outer pad blocks once; treat value as secret material |
| Wide-output MAC or TLS 1.3 / JWT HS384 & HS512 interop | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` bytes | Reusable shared key; SHA-512 block size is `128` bytes |
| Legacy protocol compatibility (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` bytes | Legacy wire interop only; prefer `hmac_sha256` for new protocols |
| Custom AEAD or guaranteed single-use authenticator | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` bytes | **Strictly one-time** 32-byte key — reusing a key breaks authenticity |
| Confidentiality and integrity together (authenticated encryption) | [`core.security.aead`](/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` bytes | Manages per-message nonce + tag derivation automatically |

---

## HMAC {#hmac}

`core.mac.hmac` implements [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
in pure Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

The double-hash construction resists length-extension attacks that break
naive `H(key || message)` schemes over Merkle–Damgård hashes.

### API surface

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Type / Function | Output size | Methods / Signature | Typical use |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | Default MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Pre-absorbed inner/outer pads for repeated MACs and constant-time verification under one key |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, wide-output key derivation |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Legacy protocol interop (RFC 4226 HOTP, RFC 6238 TOTP) |

All `.verify(...)` methods and `verify_hmac_*` free functions delegate directly to [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle) so callers never fall into early-exit `==` comparisons.

### Key reuse with `PreparedHmacSha256`

When many messages share the same key, `PreparedHmacSha256.new(key)`
absorbs the keyed inner and outer pads once and forks those states on
each `mac(data)` call, avoiding repeated key padding and initial block
compression. Treat a `PreparedHmacSha256` value as secret key material.
Native AOT execution of array-returning crypto calls requires separate
validation per [native array storage limits](/docs/architecture/codegen#storage-of-array-call-results).

### Quick start — signing and verifying a cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Always use constant_time_eq, never `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Load the 32-byte key from your secret manager in production.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Streaming — large messages

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` and legacy interop

Although SHA-1 is broken for collision resistance in digital signatures,
RFC 6151 notes that HMAC's keyed construction does not collapse in the
same way. `HmacSha1` and `hmac_sha1` exist for protocols that mandate
HMAC-SHA-1 (notably RFC 4226 HOTP and RFC 6238 TOTP defaults). Prefer
`hmac_sha256` for all new protocols.

### Reference test vectors (RFC 4231 / RFC 2202)

For `key = 0x0b` repeated 20 times and `data = b"Hi There"`:

| Algorithm | Expected tag (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Security considerations

- **Constant-time verification is mandatory.** Compare tags with
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle),
  never `==`.
- **Key sizing.** RFC 2104 recommends keys at least as long as the hash
  output `L`. Keys longer than the block size (`64` B for SHA-1/SHA-256,
  `128` B for SHA-384/SHA-512) are pre-hashed to `L` bytes.
- **Verify before parsing.** Authenticate wire frames before running
  complex body parsers.
- **Domain-separate keys.** Derive separate HMAC keys per protocol via
  HKDF rather than reusing one key across contexts.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implements [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
a Wegman–Carter **one-time** authenticator in GF(2^130 − 5) producing a
16-byte tag from a 32-byte key.

:::caution{title="One-time key invariant — never reuse a Poly1305 key"}
Authenticating two distinct messages under the same 32-byte Poly1305
key leaks the secret `r` parameter and enables arbitrary tag forgery.
Application code should almost always use
[`core.security.aead.chacha20_poly1305`](/docs/stdlib/security/aead#chacha20-poly1305),
which derives a fresh one-time key from `ChaCha20(key, counter = 0, nonce)`
per message. Use `Poly1305` directly only when building a custom AEAD
or protocol that supplies a guaranteed single-use key.
:::

### API surface

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// One-shot
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Quick example

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Algorithm and implementation notes

1. Split the 32-byte one-time key into `r = key[0..16]` (low 16 bytes)
   and `s = key[16..32]` (high 16 bytes).
2. `Poly1305.new` clamps `r` automatically (clearing the top 4 bits of
   bytes 3, 7, 11, 15 and the bottom 2 bits of bytes 4, 8, 12).
3. Each 16-byte block is accumulated over five 26-bit `UInt32` limbs
   with `UInt64` intermediate products and lazy carry propagation
   modulo 2^130 − 5.
4. Final reduction uses branch-free carry masking before adding `s`
   modulo 2^128 and serializing little-endian.

`core.mac.poly1305` executes entirely in pure Verum without C FFI or
separate hardware-acceleration feature flags.

### Reference test vector (RFC 8439 §2.5.2)

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## File layout

| File | Role |
|---|---|
| `core/mac/mod.vr` | Umbrella module exporting `hmac` and `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1`, and one-shot functions |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag`, and `poly1305_mac` |

## See also

- [`core.hash`](/docs/stdlib/hash) — underlying SHA-2 and legacy SHA-1 digests
- [`core.security.kdf`](/docs/stdlib/security/kdf) — HKDF and PBKDF2 built on HMAC
- [`core.security.aead`](/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD (recommended wrapper for Poly1305)
- [`core.subtle`](/docs/stdlib/subtle) — timing-safe tag comparison (`constant_time_eq`) and zeroization
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)

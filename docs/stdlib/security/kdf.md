---
sidebar_position: 4
title: kdf — HKDF, PBKDF2, and Argon2id
description: Key-derivation functions — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018), and memory-hard Argon2id (RFC 9106).
status: partial
status_detail: "HKDF and PBKDF2 sit in Ring 1.5 (byte-primitive) and pass under the interpreter (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id sits in Ring 5 (domain) and core-tests/security/kdf/argon2 remains unverified in the conformance inventory."
---

# `core.security.kdf` — key-derivation functions

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Pure-Verum key-derivation and password-stretching functions**

| Submodule | Standard | Ring | Input entropy | Typical use |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | High-entropy IKM (ECDH, CSPRNG, HSM) | TLS 1.3 / QUIC key schedules, domain-separated sub-keys |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Low-entropy passwords | FIPS 140 password stretching, SCRAM-SHA-256, legacy KDFs |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Low-entropy passwords | Modern memory-hard password hashing and key derivation |

## Quick start {#quick-start}

Derive independent domain-separated 32-byte keys from shared input keying material with `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Independent domain-separation context produces a distinct key
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## What is a KDF and why do we need one?

A **Key Derivation Function** (KDF) turns one secret into many
secrets. You have a "root" secret — maybe the output of a
Diffie-Hellman exchange, a master password, or a secret loaded from
HSM — and you need from it:

- an AEAD encryption key,
- a separate MAC key,
- an IV / nonce,
- application-specific sub-keys (one per session, one per tenant, …),

all cryptographically independent. You can't just split the root
secret: what if it's 128 bits but you need three 256-bit keys? What
if you need cryptographic independence between sub-keys so that
leaking one doesn't compromise the others?

A KDF solves exactly this. Give it:

1. some **input keying material** (IKM) — your root secret,
2. an optional **salt** — a non-secret string used to diversify,
3. a per-output **info** string — a domain-separation tag,
4. the **desired output length**.

It gives back cryptographically strong, independent-looking output
bytes. Different `info` values yield independent keys from the same
IKM; there is no way (given current cryptography) to recover IKM
from output or cross-predict one output from another.

## HKDF — the standard answer

There are several KDFs in the wild (PBKDF2, Argon2, scrypt, KDF1,
KDF2, X9.63). For most modern protocols the right answer is
**HKDF**, defined in [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Standardised.
- Built from HMAC, so its security reduces to the security of the
  underlying hash.
- Supports arbitrary output length.
- Used by TLS 1.3 key schedule, QUIC keying, Signal Protocol, modern
  OAuth token derivation, WireGuard, Noise framework, …

**PBKDF2 / Argon2 / scrypt are different animals** — they are
*password-based* KDFs designed to be slow. Use them for passwords,
not for session-key derivation. HKDF is for when you already have a
high-entropy IKM (DH shared secret, random bytes).

## Two-stage: Extract then Expand

HKDF works in two stages:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** compresses potentially-weak input (IKM + salt) into a
uniformly-distributed *pseudorandom key* (PRK) of fixed size.

**Expand** takes the PRK and a context (`info`) and produces the
requested number of output bytes via a chain of HMACs.

You can combine them in one call (`hkdf_sha256(salt, ikm, info, len, out)`)
or use them separately when you want to reuse the PRK for several
different `info` contexts.

## API

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 variant
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 variant
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 variant
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — returns PRK of fixed size

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` is treated per RFC 5869 §2.2 as a zero-filled string
  of hash-output length (32/48/64 bytes of 0x00). That's safe but
  unsalted HKDF is slightly weaker than salted; always pass a salt
  if you have one.

### Expand — any output length up to 255 × HashLen

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // must be ≥ 32 bytes (HashLen)
    info: &[Byte],    // domain-separation context (can be empty)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Combined — Extract + Expand in one call

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — identical shape, different hash
```

### Errors

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — you asked for more than 255 × HashLen bytes.
  Solution: use a wider hash (SHA-512: 16320 B) or two PRKs with
  different `info` values.
- `InvalidPrk` — the PRK you supplied to `expand` is shorter than
  HashLen. Only happens if you bypassed `extract`.

### Constants

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Quick start — deriving session keys from a shared secret

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Step 1. Diffie-Hellman gives us a 32-byte shared secret (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Step 2. Use HKDF to derive separate keys for encryption +
    //         authentication + a nonce salt, each keyed by a
    //         distinct `info` string for domain separation.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: anything non-secret; session ID, handshake transcript,
    // protocol identifier — all work. Here we use a constant label.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

The three `info` strings (`"aead key"`, `"mac key"`, `"nonce iv"`)
provide **domain separation** — even though all three keys derive
from the same shared secret, the HMAC chain in `expand` ensures they
are cryptographically independent.

## Extract + reuse PRK for several Expands

When you want several keys from the same IKM without re-running
`extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extract once.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expand many times with different info.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

This pattern is how TLS 1.3 derives its whole key schedule from a
single handshake-derived PRK.

## Algorithm — for professionals

### Extract (RFC 5869 §2.2)

```
PRK = HMAC-Hash(salt, IKM)
```

If `salt` is empty, use `HashLen` zero bytes as the salt. The output
is `HashLen` bytes long.

### Expand (RFC 5869 §2.3)

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i is a single byte
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i` is a one-byte counter starting at 1; `N ≤ 255` is what caps
output to `255 × HashLen` bytes.

The chain property (`T(i)` depends on `T(i-1)`) is what gives HKDF
its resistance to parallel-attack weakening.

### Why not just HMAC(PRK, info)?

Because that's a fixed 32-byte output, not arbitrary-length.
HKDF-Expand wraps HMAC in a counter-mode construction that lets you
request any length up to 255 × HashLen.

### Why chained T(i) instead of HMAC(PRK, info || i)?

The chain defeats a class of attacks where the attacker obtains an
early output and tries to use it to predict a later output. With
the chain, computing T(3) requires first computing T(1) and T(2);
there is no shortcut.

## Which variant should I use?

| Protocol you're implementing | Use |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (inherits from negotiated TLS 1.3 cipher) | whichever TLS chose |
| Noise framework | HKDF-SHA-256 (default) or -SHA-512 (high-security) |
| Signal Protocol | HKDF-SHA-256 |
| Custom protocol, 128-bit security target | HKDF-SHA-256 |
| Custom protocol, 256-bit security target or PQ-ready | HKDF-SHA-512 |

For a new design, **HKDF-SHA-256 is almost always right**.
HKDF-SHA-512 doubles the output budget and provides a larger
security margin against future attacks but costs about 2× in
throughput.

## TLS 1.3 HKDF-Expand-Label

TLS 1.3 defines a layer on top of HKDF-Expand with a specific
`info` encoding:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

That `HkdfLabel` struct becomes the `info` parameter. The
`"tls13 "` prefix gives TLS 1.3 its own domain separation from
other protocols using the same HKDF.

Verum's stdlib provides HKDF at the primitive level; TLS 1.3's
`HKDF-Expand-Label` wrapper (`hkdf_expand_label`) lives in
`core.net.tls13.keyschedule.hkdf_label` because its encoding is
TLS-specific. QUIC's equivalent key derivation (RFC 9001) reuses
TLS 1.3's `HKDF-Expand-Label` verbatim.

## Performance

HKDF-Expand's cost is dominated by the HMAC calls in its chain:
one HMAC per `HashLen` bytes of output. With the pure-Verum HMAC
reference:

| Output size | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Test vectors — RFC 5869 §A

Spot check:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Security considerations

- **Salt reuse is OK** — unlike nonces, HKDF salts can (and
  typically should) be stable per-deployment. The common pattern
  is a protocol identifier like `"tls13 key"` or
  `"my-app-v1 session"`.

- **PRK reuse across domains is fine if `info` differs.** HKDF is
  specifically designed to let you extract once and expand many
  times.

- **IKM should have ≥ `HashLen` × 8 bits of entropy** to get full
  security from the underlying hash.

- **Truncating output is safe** — unlike a MAC tag, HKDF output can
  be used at any length up to its max without compromising security
  (the output bytes are cryptographically independent).

- **HKDF is NOT a password hash.** If your IKM is a user password
  (low entropy, 10-30 bits), use PBKDF2 / Argon2 / scrypt instead.
  HKDF assumes the IKM is high-entropy already.

## Common mistakes

1. **Using empty `info` everywhere.** Different use-cases for keys
   derived from the same IKM MUST have different `info` values.
   Otherwise you're deriving the same key for different purposes,
   which breaks domain separation.

2. **Using HKDF to hash passwords.** HKDF is not designed to be
   slow. Password hashing needs a memory-hard, tunable-cost function
   (Argon2id, scrypt).

3. **Requesting more than 255 × HashLen bytes.** This is a hard
   limit of the construction — the 1-byte counter in Expand. If you
   need more, use SHA-512 (16 KiB max), or extract twice with
   different salts.

4. **Passing the PRK as IKM to a second extract.** That's not how
   HKDF is designed. Instead, extract once, expand many times.

## `pbkdf2` — password-based KDF (RFC 8018 §5.2)

`core.security.kdf.pbkdf2` (Ring 1.5) implements iteration-based key
stretching for low-entropy passwords and FIPS 140 / SCRAM
interoperability across all three SHA-2 HMAC widths.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Constraint | Value | Error on violation |
|---|---|---|
| `out_len` | `1..=1_048_576` (1 MiB cap) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` uses `PreparedHmacSha256` internally so the
password's inner and outer HMAC pads are absorbed once per derivation
rather than once per iteration.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B recommends >= 600,000 iterations for HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

For PHC-formatted password storage with an enforced minimum iteration
floor (`MIN_PBKDF2_ITERATIONS = 100_000`) and constant-time verification,
see [`core.security.password_hash`](/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — Argon2id memory-hard KDF (RFC 9106)

`core.security.kdf.argon2` (Ring 5) implements pure-Verum RFC 9106
Argon2id (version `0x13`) backed by RFC 7693 BLAKE2b, variable-length
`H'`, BlaMka `G`/`P` compression, and hybrid data-independent /
data-dependent block indexing. It provides both:

- **`Argon2idHasher`** — OWASP-floored password hashing implementing
  `PasswordHasher` (also re-exported from `core.security.password_hash`)
  producing and verifying standard PHC strings
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — direct RFC 9106 key derivation supporting optional
  `secret` (pepper) and `associated_data` inputs.

### Constants and named profiles

| Constant / Profile | Value | Notes |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Frozen RFC 9106 version |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Default password-hash salt is 16 bytes (`derive_raw` accepts `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Default hasher tag is 32 bytes (`derive_raw` accepts `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Enforced by `validate_params` and `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Enforced by `validate_params` and `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Enforced alongside `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP sensitive default (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Interactive login profile |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | High-security offline key protection |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Operator-supplied | Constructed directly or via `Argon2idProfile.custom(m, t, p)` |

### API surface

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Quick examples — PHC password hashing and raw key derivation

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive defaults: 19 MiB, 2 iterations, 1 lane, 16-byte CSPRNG salt, 32-byte tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` enforces RFC 9106 §3 specification bounds (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`)
so RFC 9106 test vectors and custom KDF callers work directly; for user
password storage, always prefer `Argon2idHasher`, which enforces the
higher OWASP memory and iteration floors on both `hash` and `verify`.

## File layout

| File | Role |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Pure-Verum Argon2id + BLAKE2b (RFC 9106, Ring 5) |

## Related modules

- [`core.mac.hmac`](/docs/stdlib/mac) — underlying PRF for HKDF and PBKDF2.
- [`core.hash.crypto`](/docs/stdlib/hash) — underlying SHA-2 hashes.
- [`core.security.password_hash`](/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` protocol and PHC modular-format wrappers.
- [`core.net.tls`](/docs/stdlib/net/tls/) — consumes HKDF for the TLS 1.3 key schedule.

## References

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — password-verifier iteration guidance
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF security proof.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.

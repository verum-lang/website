---
sidebar_position: 8
title: pq — post-quantum (ML-KEM, ML-DSA, SPHINCS+)
description: NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — post-quantum KEM and signatures.
status: partial
status_detail: "Ring 5 (domain). Pure-Verum FIPS 203 ML-KEM, FIPS 204 ML-DSA, and FIPS 205 SLH-DSA implementations; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} pass under the interpreter, with native AOT parity tracked separately."
---

# `core.security.pq` — post-quantum cryptography

**Ring 5 (`domain`) — Pure-Verum NIST post-quantum key encapsulation and signatures**

:::info{title="Pure-Verum implementation"}

All three NIST post-quantum standards—**ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204),
and **SLH-DSA / SPHINCS+** (FIPS 205, all 12 SHA-2 and SHAKE parameter sets)—are
implemented directly in pure Verum inside `core/security/pq/` over Verum's
SHA-2, SHA-3, SHAKE, and CSPRNG modules, with zero C/C++ shims and zero
unregistered runtime intrinsics.

:::


## Quick start {#quick-start}

Run a deterministic FIPS 203 ML-KEM-768 keygen, encapsulation, and decapsulation round-trip in pure Verum:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Why post-quantum now?

Classical public-key cryptography (RSA, ECDH, ECDSA) is secured by
the hardness of integer factorisation and discrete logarithm.
**Shor's algorithm**, running on a sufficiently large quantum
computer, solves both in polynomial time. No such quantum computer
exists today, but:

- "Record now, decrypt later" — an adversary recording today's TLS
  handshakes can decrypt them once a quantum computer arrives.
  Data with long confidentiality lifetime (health records, state
  secrets) is already at risk *today*.
- NIST finalised three PQ standards in August 2024. Browsers and
  major CDNs have deployed them in production:
  - Chrome 131+ (default X25519MLKEM768).
  - Cloudflare (wide deployment across HTTPS traffic).
  - Apple iMessage (PQ3 rollout).

Verum ships all three NIST PQ standards finalised in August 2024:

| Standard | Purpose | Role |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, né Kyber) | Key Encapsulation Mechanism | Classical ECDH replacement / hybrid |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, né Dilithium) | Digital Signature | Classical RSA / ECDSA replacement |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, né SPHINCS+) | Digital Signature | Hedge against algebraic-structure breaks of ML-DSA — security rests on hash collision-resistance only |

## When do I need PQ crypto?

Right now, for protocols requiring harvest-now-decrypt-later protection:
compose a **hybrid** `X25519 + ML-KEM-768` key exchange using
`core.security.ecc.x25519`, `core.security.pq.ml_kem`, and
`core.security.kdf.hkdf` (note: `core.net.tls` / `core.net.tls13`
currently negotiates classical `X25519` and `Secp256r1` and does not yet
wire `X25519MLKEM768` into TLS 1.3 handshakes).

Hybrid means: run X25519 AND ML-KEM-768 simultaneously, combine the
two shared secrets via HKDF. Secure as long as EITHER scheme holds —
belt-and-braces against both:

- A classical break of ML-KEM (the PQ scheme is newer, less-studied).
- A quantum break of X25519 (the long-term threat).

For signatures on certificates / software updates: the ecosystem is
still transitioning. ML-DSA is FIPS-approved but very few X.509
chains use it today (certificate compression / size is a deployment
obstacle). Use it for internal service-to-service auth where you
control both ends; defer for public PKI until CA ecosystem catches up.

## Architecture: pure Verum

All three post-quantum modules are implemented directly in pure Verum with no
C/C++ interlayers and no external FFI dependencies:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 with NTT polynomial arithmetic over `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) and `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 with NTT arithmetic, rejection sampling, hedged/deterministic signing, and context-bound signing/verification.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA across all 12 parameter sets (SHA-2 and SHAKE, `s`/`f`) using strictly iterative, zero-recursion treehash construction.

---

## ML-KEM — `core.security.pq.ml_kem`

### What is ML-KEM?

A **Key Encapsulation Mechanism** (KEM) is a two-message variant of
public-key encryption:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` is the shared secret (32 bytes for ML-KEM). After one round of
PKs and one round of CTs, both sides have `ss`. Unlike ECDH, this
is asymmetric — only the holder of `sk_A` can decapsulate.

### Parameter sets

FIPS 203 §8 defines three parameter sets:

| Variant | NIST category | Security | PK | SK | CT | Use |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Category 1 | ~128-bit | 800 B | 1632 B | 768 B | Size-constrained |
| ML-KEM-768 | Category 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **Recommended default** (TLS) |
| ML-KEM-1024 | Category 5 | ~256-bit | 1568 B | 3168 B | 1568 B | High-security margin |

TLS 1.3 / QUIC hybrid `X25519MLKEM768` uses the middle variant
because it balances security margin against handshake bandwidth.

### API

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Length constants
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operations
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // length = variant.public_key_len()
    public secret_key: List<Byte>,    // length = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // length = variant.ciphertext_len()
    public shared_secret: List<Byte>, // length = 32 always
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Deterministic FIPS 203 internal entry points (for known-answer tests):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Helper methods on the variant:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // always 32
}
```

### Errors

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // rare — only for malformed inputs
```

Note: in correct deployments **decapsulation never fails for a
genuinely-invalid ciphertext**. ML-KEM is IND-CCA2-secure via the
Fujisaki-Okamoto transform; an attacker's ciphertext produces a
deterministic "implicit-rejection" shared secret that the peer will
use, leading to a downstream authentication mismatch rather than
an observable error. This protects against chosen-ciphertext oracles.

### Quick start — full PQ-KEM round trip

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice generates a keypair.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice publishes alice.public_key; Bob fetches it.
    // … wire …

    // 3. Bob encapsulates against Alice's PK.
    //    He gets: a ciphertext to send, and a shared secret to keep.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … send bob_enc.ciphertext to Alice …

    // 4. Alice decapsulates with her secret key.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### PQ-hybrid KEX with X25519

The canonical TLS 1.3 / QUIC pattern:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Client advertises BOTH a classical share and a PQ share.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// The client's `key_share` sent on the wire = ecdh_pk || pq_kp.public_key

// Server receives, encapsulates, sends back both shares:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Combine: the "hybrid" shared secret is ecdh_ss || pq_ss, then HKDF'd.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Applications that need hybrid post-quantum key agreement can wire this
composition directly over `X25519`, `ml_kem`, and `hkdf_sha256` (built-in
TLS 1.3 handshakes in `core.net.tls` currently negotiate `X25519` and
`Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa`

### What is ML-DSA?

A digital signature scheme. Alice signs a message with her secret
key; anyone holding her public key can verify the signature. Unlike
ECDH/ML-KEM (shared secret between two parties), signatures are
*public verifiability*.

### Parameter sets

FIPS 204 §3.6:

| Variant | NIST category | Security | PK | SK | Sig | Use |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Category 2 | ~128-bit | 1312 B | 2560 B | 2420 B | Size-constrained |
| ML-DSA-65 | Category 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **Recommended default** |
| ML-DSA-87 | Category 5 | ~256-bit | 2592 B | 4896 B | 4627 B | High-security margin |

Signatures are much larger than classical (ECDSA P-256 sig = 64
bytes). Certificate chains become noticeable bandwidth cost — this
is the main adoption blocker in public PKI today.

### API

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Constants
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operations
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Note `ml_dsa_verify` returns `Result<Bool, PqError>`:

- `Result.Ok(true)` — signature valid.
- `Result.Ok(false)` — signature invalid (including wrong signature length or context longer than 255 bytes).
- `Result.Err(PqError.InvalidKeyLength { ... })` — wrong public key length.

### Quick example

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Signer
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Verifier (separate party, already holds kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Hedged signing

FIPS 204 §6 defines both **deterministic** and **hedged**
signatures. Verum's `ml_dsa_sign` uses hedged signing: each
signature samples fresh randomness from the runtime CSPRNG,
combined with the message hash. This defends against fault-
injection attacks on deterministic signatures while retaining the
security properties of both modes.

---

## SPHINCS+ — `core.security.pq.sphincs_plus`

### What is SPHINCS+

A *stateless hash-based* digital-signature scheme. Security rests
on **collision-resistance + second-preimage-resistance** of the
underlying hash function — and nothing else. No algebraic
structure, no lattice assumptions, no number-theoretic problems.

This makes SPHINCS+ the most conservative PQ option available:
known quantum algorithms (Grover and Brassard's variant) bound the
attack to a generic O(2^(n/2)) work factor, which is the same
floor every hash-based primitive faces. If lattice cryptanalysis
advances faster than expected and ML-DSA falls, SPHINCS+ is the
fallback that does not share the failure mode.

### Trade-offs vs ML-DSA

| Property | SPHINCS+ | ML-DSA |
|---|---|---|
| Public key | 32–64 B | 1.3–2.6 KB |
| Secret key | 64–128 B | 2.5–4.9 KB |
| Signature | 7.8–49.9 KB | 2.4–4.6 KB |
| Sign throughput | slow (~3–100 ms) | fast (~0.5–2 ms) |
| Verify throughput | fast (~30–200 µs) | fast (~50–200 µs) |
| Security assumption | hash collision-resistance only | lattice (M-LWE / M-SIS) |

Most production deployments use ML-DSA as the primary signature
and SPHINCS+ as a hedge — for example, X.509 hybrid certificates
that cross-sign with both schemes. The application is allowed to
trust the union; an attacker has to break both.

### Twelve parameter sets

Twelve standardised parameter sets (FIPS 205 §10.1 Table 2):

* **Hash family** — SHA-2 or SHAKE.
* **Security level** — 128 / 192 / 256 bits PQ.
* **Variant** — `s` (small signature, slower sign) or `f` (fast sign, larger signature).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Per-variant size accessors mirror ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3, or 5
    public fn is_fast(&self) -> Bool;          // true for `f` variants
}
```

### API

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Hedged signing (default)

`slh_dsa_sign` is hedged per FIPS 205 Alg. 19/22: fresh `n`-byte
randomness (`opt_rand`) is drawn from `core.random.secure.secure_random_bytes(n)`
and fed directly into `PRF_msg(SK.prf, opt_rand, M')`. If the CSPRNG
returns fewer than `n` bytes, it falls back to `PK.seed` (deterministic
mode) — the signature stays valid; the only loss is fault-injection
resistance. Deterministic (`slh_dsa_sign_deterministic`) and
context-bound (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`)
entry points are also exported.

### When to choose which variant

| Scenario | Recommended |
|---|---|
| Tiny on-chain pubkey budget; sign-once | `SlhDsaSha2_128s` |
| Fast signing for high-throughput log-streaming | `SlhDsaSha2_128f` |
| Top-tier 256-bit PQ floor; sign-once-verify-many | `SlhDsaSha2_256s` |
| All-SHAKE crypto stack | corresponding `SlhDsaShake_*` |

---

## Security considerations

### Implicit rejection in ML-KEM

ML-KEM's `decapsulate` **never** returns a clean "invalid
ciphertext" error to a correctly-formed input of the right length.
An attacker who submits a garbage ciphertext gets back a
deterministic shared secret — specifically, `Hash(sk, ct)` — that
they cannot predict without sk.

This is the Fujisaki-Okamoto transform's key property: downstream
use of the "wrong" shared secret leads to authentication failures
far away from the decapsulation, giving the attacker nothing to
learn.

Your protocol must continue to use the returned shared secret and
let the normal AEAD authentication fail. **Do not** special-case
a "looks wrong" ciphertext by rejecting early — that leaks
information.

### Key storage

- ML-KEM secret keys are 1.6–3.2 KiB — not a single dense value like
  a 32-byte ECDH scalar. Store them carefully; do not swap pieces
  with other keys.
- ML-DSA secret keys are 2.5–4.9 KiB.
- Wipe memory on drop; prefer hardware keystores for long-term keys.

### Side channels

- All three schemes are implemented in pure Verum with constant-time
  discipline; lattice and hash-tree operations avoid branching on secret
  bits.
- Polynomial multiplication (the hot path) uses number-theoretic
  transforms (NTT) that are natively constant-time.
- Zero tables indexed by secret bits.

### Hybrid with classical — recommended

Neither PQ scheme has had the decades of cryptanalytic scrutiny
that RSA / ECC have. The community consensus (NIST, IETF, Chrome,
Cloudflare, …) is to deploy **hybrids** for the foreseeable future.
Even if a break of ML-KEM is discovered, the classical X25519 leg
keeps the handshake secure.

Compose `X25519` + `ml_kem` + `hkdf_sha256` whenever a protocol requires
hybrid key exchange (`core.net.tls` currently negotiates classical
`X25519` and `Secp256r1`).

### Signature replay

ML-DSA provides *non-repudiation* of who signed a message but NOT
replay prevention. Always include a unique identifier (nonce,
timestamp, sequence number) in the signed message if replay is a
concern.

---

## Performance characteristics

All three schemes execute through pure-Verum NTT, SHA-2, and
SHA-3/SHAKE implementations without external C libraries. ML-KEM
operations are sub-millisecond in native code (several times slower
than X25519 ECDH); ML-DSA signing has variable latency due to the
rejection-sampling loop; SLH-DSA `f` variants optimize signing latency
at the expense of larger signatures, whereas `s` variants minimize
signature size.

## Test vectors

Published NIST ACVP known-answer vectors cover ML-KEM, ML-DSA, and
SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Conformance test directories live under `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa`, and `core-tests/security/pq/sphincs_plus`
(passing under the interpreter; native AOT parity is tracked separately).

---

## File layout

| File | Role |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 parameter sets |
| `core/security/pq/mod.vr`          | Public re-exports |

## Related modules

- [`core.security.ecc.x25519`](/docs/stdlib/security/ecc) — pair
  with ML-KEM for PQ-hybrid KEX.
- [`core.security.kdf.hkdf`](/docs/stdlib/security/kdf) — combine
  hybrid shared secrets via HKDF.
- [`core.net.tls`](/docs/stdlib/net/tls/) — TLS 1.3 transport (currently negotiates `X25519` and `Secp256r1`).

## References

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS hybrid design
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*

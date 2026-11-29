---
title: Auth primitives
description: JWT, COSE, TOTP/HOTP, password hashing, token generation, Merkle trees
---

# `core.security` auth primitives

High-level authentication and authorization primitives layered on
top of the low-level crypto. Every web service, mobile app, and
2FA flow reaches for one of these.

## At a glance

| Module | Format | Typical use |
| ------ | ------ | ----------- |
| `jwt` | JSON-based | API bearer tokens, OAuth/OIDC |
| `cose` | CBOR-based | WebAuthn passkeys, CWT, mDoc |
| `otp` | Digit string | 2FA / email-verification codes |
| `password_hash` | PHC string | User-account password storage |
| `token` | Text/bytes | Session IDs, CSRF tokens, API keys |
| `hpke` | Binary envelope | ECH, MLS, Privacy Pass |
| `merkle` | Hash tree | Transparency logs, Sigstore, TUF |

## `jwt` — JSON Web Tokens (RFC 7519 + 7515)

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Sign

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verify

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Supported algorithms

| ID | Kind | Key |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Security posture

- **`"alg":"none"`** rejected unconditionally (CVE-2015-2951
  bypass cannot be re-enabled).
- **Algorithm confusion** blocked by the typed `JwtKey` enum —
  an HMAC secret cannot pass where an asymmetric key is
  expected.
- **`allowed_algorithms`** is mandatory on verify — wildcard
  "accept whatever the token claims" is not a posture.
- **Signature compare** via `constant_time_eq`.
- **Claim enforcement** — `exp` / `nbf` with configurable
  clock skew, `iss` / `aud` optional equality check.

## `cose` — CBOR Object Signing (RFC 9052)

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

The CBOR-based signing envelope behind WebAuthn passkeys, CWT
(CBOR Web Token, RFC 8392), mDoc mobile driving licenses
(ISO 18013-5), and OAuth DPoP-bound tokens.

### Sign1 (single-signer)

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Verify on the peer.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (single-recipient MAC)

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Wire layout

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Protected headers ({1: alg, [4: kid]}) are serialised via
`cbor.encode_canonical` so verifier and signer see byte-identical
inputs regardless of CBOR map-key insertion order.

## `otp` — HOTP + TOTP (RFC 4226 / 6238)

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Generate + verify

```verum
// 32-byte shared secret.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Classic 30-s step, 6-digit code, SHA-256 (recommended over SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verify with ±1 step clock-drift tolerance.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Verify uses `constant_time_eq` — wrong-code timing is
indistinguishable from right-code timing.

### Enrollment QR

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password consume this
URI directly via QR-code scan.

### Digit uniformity

`generate_numeric(digits)` uses rejection sampling over a 32-bit
uniform draw to eliminate modulo-bias — every digit at every
position is equally probable, even for non-power-of-10 alphabets.

## `password_hash` — PHC modular format

Two backends plug in behind the same `PasswordHasher` protocol:
**Argon2id** (the OWASP-recommended default for new deployments) and
**PBKDF2-HMAC-SHA256** (FIPS-mode fallback / legacy compatibility).
Both round-trip the canonical PHC string format
(`$<id>$<params>$<base64u-salt>$<base64u-tag>`) so verification
doesn't need side-channel knowledge of the hasher configuration.

### `Argon2idHasher` — Argon2id (RFC 9106), OWASP 2024 defaults

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, Argon2idParams,
    PasswordHasher, PasswordHashError,
};
```

```verum
// OWASP 2024 Sensitive profile (the registry-canonical default).
let hasher = Argon2idHasher.from_profile(Argon2idProfile.Sensitive)?;

let phc: Text = hasher.hash(password_bytes)?;
// "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

let ok: Bool = hasher.verify(password_bytes, &phc)?;
```

#### Tuned profiles (OWASP password-storage cheatsheet, 2024)

| Profile | `m` (KiB) | `t` | `p` | Wall-clock target | Use case |
|---|---|---|---|---|---|
| `Sensitive` | 19,456 (19 MiB) | 2 | 1 | ~500 ms | Login + token-creation; OWASP recommended default |
| `Interactive` | 65,536 (64 MiB) | 3 | 4 | ~180 ms | High-throughput auth on multicore (libsodium classic) |
| `Paranoid` | 262,144 (256 MiB) | 8 | 1 | ~5 s | KEK derivation; resists GPU farms |
| `Custom { memory_kib, iterations, parallelism }` | — | — | — | — | Operator-tuned, subject to floor checks |

#### Parameter floors

`Argon2idParams` are validated by `validate_params(p)` on every hash
AND every verify (so a hostile PHC string can't push a verifier into
DoS-amplified rounds):

| Constraint | Threshold | Action below |
|---|---|---|
| `memory_kib` | `ARGON2_OWASP_MIN_MEMORY_KIB` = 12,288 (12 MiB) | `WeakParameters` |
| `iterations` | `ARGON2_OWASP_MIN_TIME` = 2 | `WeakParameters` |
| `parallelism` | `[ARGON2_MIN_PARALLELISM=1, ARGON2_MAX_PARALLELISM=64]` | `WeakParameters` |
| RFC 9106 §3 | `m ≥ 8 × p` | `WeakParameters` |
| `memory_kib` ceiling | `ARGON2_MAX_MEMORY_KIB` = 4 GiB | `WeakParameters` |
| Salt | 16-256 bytes | `WeakParameters` |
| Tag | 16-64 bytes | `WeakParameters` |

#### Why Argon2id (not 2d, not 2i, not PBKDF2)

* **Argon2d** — data-DEPENDENT memory access; faster but vulnerable
  to side-channel timing leaks if attacker controls co-resident
  silicon.  Best for cryptocurrencies; **bad** for password hashing
  in shared-tenancy environments.
* **Argon2i** — data-INDEPENDENT memory access; resistant to
  side-channel attacks but slower for the same memory cost.
* **Argon2id (default)** — hybrid: first half-pass uses 2i, rest uses
  2d.  RFC 9106 §4 designates this as the recommended default for
  password hashing — gets 2d's GPU-resistance with 2i's
  side-channel defence on the early passes that matter.
* **PBKDF2** — required FIPS-mode fallback only; new deployments
  should reach for `Argon2idHasher.from_profile(Sensitive)`.

#### Performance

The memory-hard kernel is routed through `@intrinsic("verum.argon2id.derive")`
so the runtime can back it with a constant-time native implementation.
A pure-bytecode Argon2id would run ~50× slower (≈25 s per Sensitive
hash) — operationally untenable for the login flow.

### `Pbkdf2Sha256Hasher` — FIPS-mode fallback

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Bound | Floor | Action below |
| ----- | ----- | ------------ |
| Iterations | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Salt bytes | 8 | `WeakParameters` |
| Output bytes | 16 | `WeakParameters` |
| Iterations ceiling | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

PBKDF2 stays primarily for FIPS 140 mode + verifying historical
hashes; Argon2id is preferred for new deployments.

Any below-floor configuration is rejected at hash time — no
silent fallback. The PHC string carries every parameter, so
verification doesn't need side-channel knowledge of what the
hasher was configured with.

## `token` — session / CSRF / OTP tokens

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP default — URL-safe base64, 256 bits entropy.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Hex is friendlier in logs.
let api_key = token.generate_hex(16);

// Verification check in time independent of leading-byte matches.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

All constructors funnel through `fill_secure` (CSPRNG); no
weak-PRNG fallback. `MIN_TOKEN_BYTES = 16` clamps any accidental
short-token request up to 128-bit entropy.

## `hpke` — Hybrid Public Key Encryption (RFC 9180)

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

One-suite implementation — the common HPKE profile every
deployment supports:

| Role | ID | Value |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

Used by ECH (Encrypted ClientHello, TLS 1.3), MLS messaging,
Privacy Pass, Oblivious DoH.

### Sender

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Receiver

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Sequence numbers monotonically increment; wrap-around is fatal
per RFC 9180 §5.2. Plaintext is never exposed on AEAD open
failure.

## `merkle` — Binary Merkle tree (RFC 6962 §2.1)

Each leaf commits to its original bytes and position. A verifier uses the
authenticated root and tree size to check an inclusion proof.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

To transmit a proof, call `proof.into_siblings()`. The result contains the
32-byte SHA-256 sibling hashes in leaf-to-root order. Reconstruct the proof
with `InclusionProof.from_siblings(siblings)` and verify it against the
authenticated root, tree size, leaf index and original leaf bytes. An
extra or missing sibling makes verification fail.

For an append-only log, `core.security.transparency_log.consistency_proof`
produces a path between two prefix sizes, including a historical head.
`verify_consistency` checks that path against both supplied tree heads.
It rejects malformed hash lengths, changed roots for nonempty prefixes,
and extra siblings. Verify each head's signature against the expected
operator key before trusting it. [RFC 9162, Merkle consistency proofs](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Domain-separated hashing

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

The 0x00 / 0x01 prefix bytes prevent second-preimage collisions
across leaves and internal nodes (Halevi-Krawczyk 1997).

For Rekor v1 entries, `core.security.sigstore.entry_id.RekorEntryId.parse`
accepts a 64-character hex leaf hash with an optional 16-character hex tree
ID prefix. Its `decode_body` method returns the decoded bytes when their leaf
hash matches. To establish inclusion, verify the audit path against an
authenticated checkpoint.

### Odd-leaf handling

When a level has an odd number of entries, the last entry is
promoted unchanged to the next level — matches RFC 6962 and
avoids the Bitcoin-family CVE-2012-2459 duplication collision
where two distinct trees could hash to the same root.

## Sigstore responses

`core.security.sigstore.fulcio.parse_signing_cert_response` takes a byte
slice containing a Fulcio v2 response. It accepts one embedded or detached
SCT variant and returns each PEM certificate as DER, in the order supplied.
The detached variant also returns the decoded `signedCertificateTimestamp`
bytes in `scts_raw`. Embedded timestamps stay in the certificate. The parser
checks the 256 KiB limit, UTF-8, duplicate JSON keys and the label and number
of PEM blocks in each array element. A `P256PublicKey` supplies its SEC 1 encoding through
`into_bytes()`. Fulcio public-key and proof-of-possession helpers return a
`Result` so callers can propagate a P-256 key operation failure.

`core.security.sigstore.rekor.parse_log_entry_response` takes a byte list
containing a single Rekor v1 entry. It checks the UUID against the exact
decoded body and retains the original Base64 body and signed entry timestamp.
It decodes hashedrekord 0.0.1, intoto 0.0.2 and dsse 0.0.1. Other kinds
and versions carry their original JSON in `EntryBody.Raw`. The parsed digest
provides its algorithm and hexadecimal string through `algorithm()` and `hex()`.
`EntryBody` implements `PartialEq`. Its `Raw` variant compares the preserved
JSON structurally.

`core.security.sigstore.rekor.verify_inclusion_proof` checks membership at
the proof's shard-local index. The entry also carries its signed virtual
log index. Authenticate the checkpoint and the SET to use the result as
signed log evidence.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
constructs a Rekor checkpoint from authenticated shard metadata. An unsharded
log starts at zero. A proof at position 2 in a shard starting at 1000 must
accompany a signed entry at index 1002. The verifier requires the same log,
tree size and root, verifies the signed entry timestamp, and recomputes the
Merkle path. Invalid hashes and unrepresentable index ranges return `None`.

`IdentityMatcher.matches(subject)` tests an exact subject, a glob or a domain.
A `?` in a glob matches one Unicode scalar. A domain matches the host of an
HTTP or HTTPS subject URI, or the domain of an email subject. URL user
information, paths, queries and fragments do not supply the host. Fulcio's
current OIDC issuer extension encodes one DER UTF8String. When a certificate
also carries the legacy issuer extension, their text must agree.

Create the verifier inputs with `ExpectedIdentity.new(issuer, matcher)` and
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
A `RekorClientConfig.new(base_url, public_key, log_id_hex)` takes the P-256
key and log identifier from the caller's trusted metadata and checks the
32-byte identifier encoding. The log ID and SET use the exact recorded bytes.

A parsed `X509Certificate` exposes the original bytes through immutable
slices. `der_bytes()` returns the entire certificate, `tbs_der_bytes()`
returns the complete DER-encoded TBSCertificate that the issuer signed, and
`signature_bytes()` returns the signature octets after the BIT STRING's
unused-bit count. Each slice borrows its certificate. Verifiers can compare
or hash the original bytes without re-encoding the certificate.

`validate_chain` takes the end-entity certificate first, followed by any
intermediates and optionally the trust anchor. An empty path or a path
containing only the trusted anchor returns `ChainError.EmptyChain`.
`TrustStore.contains` compares the encoded subject name and public key.
An unknown issuer, a leaf before its validity window and an expired leaf
produce distinct errors.

DNS name constraints use the permitted and excluded `GeneralSubtrees`
fields in the certificate. Matching is ASCII case-insensitive and respects
label boundaries. An excluded subtree also excludes its descendants.
Ed25519 certificate authentication requires a registered
`verum.ed25519.verify` operation. The interpreter traps when verification
reaches that operation in a build without it.

## Further reading

- [`hash`](/docs/stdlib/hash) — underlying SHA / CRC /
  non-crypto fingerprint primitives.
- [`ecc`](/docs/stdlib/security/ecc) — Ed25519 / X25519 / P-256
  curves these primitives build on.
- [encoding/cbor](/docs/stdlib/encoding) + [encoding/jcs](/docs/stdlib/encoding)
  — the serialisation layers COSE + JCS-signed JSON run over.

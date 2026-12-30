---
sidebar_position: 15
title: Auth primitives
description: JWT, COSE, TOTP/HOTP, password hashing (Argon2id and PBKDF2), token generation, HPKE, and Merkle trees
status: partial
status_detail: "Ring 5 (domain) and Ring 5.5 (supply-chain verifiers). Interpreter conformance suites pass across core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify}, and x509 submodules; native AOT parity is tracked separately."
---

# `core.security` auth primitives

**Ring 5 (`domain`) — High-level authentication, signing, password hashing, and commitment primitives**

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

## Quick start {#quick-start}

Sign and verify a compact HS256 JWT with explicit algorithm allow-listing:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515)

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Sign

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verify

`VerifyOptions` exposes its five configuration fields publicly
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) alongside ergonomic constructors: build it with
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
passing Unix epoch seconds as `Int` — and chain `.with_iss(...)` and
`.with_aud(...)` as needed:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Use `decode_header_only(&token)` when you need to inspect `header.key_id()`
or `header.algorithm()` to select a verification key before calling
`verify_compact` (never trust an unverified header). Access verified
claims via `parsed.claims()`. Tokens exceeding `MAX_JWT_TOKEN_BYTES`
(64 KiB) are rejected with `JwtError.TokenTooLong` before parsing.

### Supported algorithms

| ID | Kind | Key |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` also declares JOSE variants (`RS256`..`ES512`, `None`);
currently `parse_header` (used by both `verify_compact` and
`decode_header_only`) recognizes `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"`, and `"none"` (rejecting `"none"` with `JwtError.AlgNone`
and unrecognized `"RS256"`..`"ES512"` headers with
`JwtError.AlgorithmMismatch`), while `sign_compact` rejects `None` and
unimplemented RSA/ECDSA variants with `JwtError.WrongKeyKind`.

### Security posture

- **`"alg":"none"`** rejected unconditionally (`JwtError.AlgNone`).
- **Algorithm confusion** blocked by the typed `JwtKey` enum —
  an HMAC secret cannot pass where an asymmetric key is expected.
- **`allowed_algorithms`** is mandatory on verify — wildcard
  algorithm acceptance is disallowed.
- **Signature compare** via `constant_time_eq`.
- **Claim enforcement** — `exp` / `nbf` with configurable
  `clock_skew_sec` against Unix epoch `now_unix: Int`, plus optional
  `iss` / `aud` equality checks.

## `cose` — CBOR Object Signing (RFC 9052)

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

The CBOR-based signing envelope behind WebAuthn passkeys, CWT
(CBOR Web Token, RFC 8392), mDoc mobile driving licenses
(ISO 18013-5), and OAuth DPoP-bound tokens. `CoseHeaders` fields are
private; construct headers via `CoseHeaders.new(alg)` and attach an
optional key ID with `.with_kid(kid_bytes)`.

### Sign1 (single-signer)

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (single-recipient MAC)

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Wire layout

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Protected headers (`{1: alg, [4: kid]}`) are serialised via
`core.encoding.cbor.encode_canonical` so verifier and signer see
byte-identical inputs regardless of CBOR map-key insertion order.

## `otp` — HOTP + TOTP (RFC 4226 / 6238)

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Generate + verify

`totp` and `totp_verify` take Unix epoch seconds as `UInt64` (not
`Instant.now()`). `step_sec == 0` returns `OtpError.InvalidStep`, and
`totp_verify` rejects negative drift windows or windows above
`MAX_TOTP_WINDOW` (`100` steps).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-byte CSPRNG shared secret (clamped to >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30-second step, 6-digit code, HMAC-SHA-256 (recommended over SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verify with ±1 step clock-drift tolerance (constant-time comparison)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Enrollment QR

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP, and 1Password consume this URI
directly via QR scan. `OtpHash.Sha1` is available for legacy
authenticator compatibility alongside `OtpHash.Sha256` and
`OtpHash.Sha512`.

## `password_hash` — PHC modular format {#passwordhash-phc-modular-format}

The `PasswordHasher` protocol exposes `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
and `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Each PHC string carries its algorithm identifier, validated parameters,
salt, and tag, and verification compares tags in constant time.

### Argon2id support {#argon2id-support}

Pure-Verum RFC 9106 **Argon2id** (version `0x13`) backed by RFC 7693
BLAKE2b is implemented in `core.security.kdf.argon2` and re-exported by
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). For raw key
derivation with optional secret (pepper) and associated data, call
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive defaults: 19,456 KiB, 2 iterations, 1 lane, 16 B salt, 32 B tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` validates the profile parameters
against OWASP floors and constructs a hasher with a 16-byte CSPRNG salt
and 32-byte tag:

| Profile | Memory (KiB) | Iterations | Parallelism |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (or
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) is
validated against the same bounds: `12_288..=4_194_304` KiB memory,
`2..=2_147_483_647` iterations, `1..=64` lanes, and
`memory_kib >= 8 * parallelism`. Out-of-range values return
`PasswordHashError.WeakParameters`. See
[`core.security.kdf`](/docs/stdlib/security/kdf) for `derive_raw` and
full parameter constants.

### `Pbkdf2Sha256Hasher`

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Bound | Limit | Action outside range |
| ----- | ----- | -------------------- |
| Iterations floor | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Iterations ceiling | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (enforced during PHC `verify`; `pbkdf2_hmac_sha256` maps ceiling violation during `hash` to `EncodingError`) |
| Salt bytes | `>= 8` (default `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Output bytes | `>= 16` (default `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` and `Pbkdf2Sha256Hasher` never silently downgrade or
switch algorithms: a PHC string with a different algorithm identifier
returns `PasswordHashError.UnsupportedBackend` when segment counts
match, or `PasswordHashError.MalformedHash` when the `$`-segment count
differs (`6` segments for Argon2id vs `5` segments for PBKDF2-SHA256).

## `token` — session / CSRF / numeric verification tokens

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP default — URL-safe Base64, 256 bits entropy (32 bytes)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Lowercase hex token (128 bits entropy = 16 bytes)
let api_key = generate_hex(16);

// Uniform decimal verification code (rejection-sampled to eliminate modulo bias)
let email_code = generate_numeric(6);

// Constant-time comparison
let ok = compare_tokens(&incoming, &stored_in_db);
```

All constructors draw from `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` clamps short byte-length requests up to 128 bits
of entropy. `generate_numeric(digits)` uses rejection sampling over a
32-bit uniform draw so every decimal digit at every position is equally
probable without modulo bias.

## `hpke` — Hybrid Public Key Encryption (RFC 9180)

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

One-suite implementation — the common HPKE profile every
deployment supports:

| Role | ID | Value |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

Used by ECH (Encrypted ClientHello, TLS 1.3), MLS messaging,
Privacy Pass, and Oblivious DoH.

### Sender

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Receiver

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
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
Ed25519 certificate signatures are verified directly through the pure-Verum
RFC 8032 implementation in `core.security.ecc.ed25519` (ref10-style
GF(2^255 − 19) arithmetic with strict canonical-encoding and small-order
checks), without requiring any external library or separate host intrinsic.

## Further reading

- [`hash`](/docs/stdlib/hash) — underlying SHA / CRC /
  non-crypto fingerprint primitives.
- [`ecc`](/docs/stdlib/security/ecc) — Ed25519 / X25519 / P-256
  curves these primitives build on.
- [encoding/cbor](/docs/stdlib/encoding) + [encoding/jcs](/docs/stdlib/encoding)
  — the serialisation layers COSE + JCS-signed JSON run over.

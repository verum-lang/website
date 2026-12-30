---
sidebar_position: 2
title: security
description: The security stdlib — cryptographic primitives, runtime classification tags, workload identity, secrets, and regions.
status: partial
status_detail: "Cryptographic primitives (KDF including Argon2id, ciphers, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (types, COSE keys, authenticator data, attestation, registration, and end-to-end Ed25519 authentication), security labels, capabilities, secrets, regions, SPIFFE, X.509, TUF, Sigstore, and constant-time/zeroize utilities carry partial interpreter coverage across core-tests/security/*; live external KMS/OIDC endpoints and native AOT parity are tracked separately."
---

# `core.security`

`core.security` covers cryptographic constructions, credentials, PKI,
supply-chain verification, workload identity, secret stores, runtime
classification tags, and region-based isolation:

- **Cryptographic constructions** — KDFs (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), symmetric
  ciphers (`cipher`: AES, ChaCha20), AEADs (`aead`: AES-GCM,
  ChaCha20-Poly1305), elliptic-curve cryptography (`ecc`: Ed25519,
  X25519, P-256, ECVRF, BLS12-381 pairing), RSA signatures and encryption
  (`sig`, `encrypt`), post-quantum cryptography (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180), and zero-knowledge proof systems
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **High-level auth and credential primitives** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), password hashing with PHC
  modular format (`password_hash`), session/CSRF/OTP tokens (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`), and AWS
  credentials (`aws_credentials`).
- **Integrity, PKI, and provenance** — Merkle trees (`merkle`, RFC 6962),
  transparency logs (`transparency_log`), SLSA/DSSE/in-toto provenance (`provenance`), TUF (`tuf`), Sigstore (`sigstore`), and
  X.509 (`x509`) + RFC 6125 server-identity verification.
- **Runtime classification tags** (`labels`) and explicit flow comparisons.
- **Workload identity** (`spiffe` — SPIFFE / SPIRE).
- **Secret stores** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Region-based isolation** (`regions`) and runtime capability gating
  (`permission`).

## Quick start {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Choosing a security submodule {#choosing-a-security-submodule}

| Goal | Submodule | Guide |
|---|---|---|
| Derive keys or hash passwords | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Authenticated encryption (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Digital signatures & key exchange | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Web / API tokens & auth | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Cloud secrets & workload identity | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, Merkle logs, supply chain | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Covered below |
| Runtime labels, regions, permissions | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Constant-time compare & zeroization | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hashes, MACs, randomness, and constant-time primitives live in Ring 1.5"}
Byte-level digest, MAC, entropy, and constant-time/zeroization primitives do
**not** live under `core.security`. They live below it in Ring 1.5 so lower
layers (`core.collections`, `core.encoding`, `core.storage`) can use them
without depending on the security stack:

- [`core.hash`](/docs/stdlib/hash) — checksums, fast non-crypto hashes, SHA-2 / SHA-3 / BLAKE3, legacy SHA-1
- [`core.mac`](/docs/stdlib/mac) — HMAC-SHA-2 and Poly1305
- [`core.random`](/docs/stdlib/random) — secure CSPRNG (`core.random.secure`) and deterministic PRNG (`core.random.deterministic`)
- [`core.subtle`](/docs/stdlib/subtle) — constant-time comparison and volatile memory zeroization

`core.security` re-exports selected high-frequency types (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) for convenience, but their canonical homes
are the Ring 1.5 modules above.
:::

For the full map and architectural context, start at the
**[security overview](/docs/stdlib/security/overview)**.

## Certificate identity, paths and revocation

`parse_certificate` retains the bytes of the certificate, the signed
TBSCertificate and the signature. Cloning an `X509Certificate` shares its
immutable parse result. `verify_server_identity` matches DNS names against
DNS subject alternative names and IP literals against IP entries. A DNS
entry containing an IP address cannot satisfy an IP reference.

`build_paths` returns candidate chains ending at an anchor from the supplied
trust store. Callers must validate the selected chain. `build_ocsp_request`
encodes the leaf serial number and hashes of the issuer's encoded subject
name and public-key bit string. The OCSP and CRL response parsers currently
return errors. Hard-fail revocation checking therefore cannot establish a
good status from a fetched response. A poisoned CRL cache lock returns
`CrlOperationError.CachePoisoned`.

WebAuthn packed and FIDO U2F attestations verify the signature using the
credential or the leaf attestation certificate, as specified by the format.
The caller checks an attestation certificate chain against its configured
trust roots. Apple attestation returns `WebAuthnError.InvalidAttestation`
because its certificate nonce and credential-key binding are unsupported.

`core.security.x509.SpkiRsaPublicKey` represents the RSA components decoded
from SubjectPublicKeyInfo. The signature verifier takes the separate
`core.security.sig.rsa.RsaPublicKey` type.

## X.509 object identifiers

`core.security.x509.oid.Oid` stores an ordered sequence of `UInt32` arc
values. `Oid.from` copies the supplied slice. It implements `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display`, and `Debug`; equality compares the
complete sequence and `Hash` uses the canonical `List` hash, including the
sequence length and each arc. Separately allocated identifiers with equal arcs
compare equal and feed the same values into a hasher. Generic functions can
require these protocols.

## Provenance value equality

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` and
`SlsaProvenance` implement `PartialEq`. They use JSON value equality
for annotations and build parameters.

## TUF role signatures

`core.security.tuf.role_verify.verify_role_signatures` checks the canonical
bytes of the envelope's `signed` member against a `RoleDef` and a trusted
key map. Each authorized key identifier counts once after a successful
verification. Repeated signatures and keys outside the role do not increase
the count. `RoleDef.new(keyids, threshold)` returns `Maybe.None` for a
threshold below one. When a role falls short, `InsufficientSignatures`
reports the verified count and the required threshold.

The Verum TUF profile uses RFC 8785 JSON Canonicalization Scheme (JCS).
`verify_one_signature` supports four pure-Verum signature schemes:

- `ed25519` — 32-byte public key (hex or PEM `PUBLIC KEY` SubjectPublicKeyInfo)
  and 64-byte hexadecimal signature via `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — P-256 public key (hex or PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) and hexadecimal DER signature via
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` and `rsassa-pss-sha256` — RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) with a modulus of at least 2048 bits and hexadecimal
  signature (PSS uses SHA-256 for MGF1 and a 32-byte salt).

Unrecognized scheme names return `UnsupportedScheme`, and mismatched key-type /
scheme pairs return `MalformedKey`.

The lower-level `core.security.sig.rsa` functions verify PKCS#1 v1.5 and
PSS with SHA-256, SHA-384 or SHA-512. `verify_pkcs1_v15` and `verify_pss`
take message bytes. Their `_prehashed` counterparts take a digest of the
selected hash's exact length. Both PSS functions take an explicit salt length.
[Role verification](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
and [RSA verification](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Local TUF repositories

`TufKey` compares its key type, scheme and JSON key material through
`PartialEq`.

`core.security.tuf.repository.LocalRepository` reads metadata and targets through
`core.io.file.read_async`. A request for root version 2 reads
`metadata/2.root.json` in either snapshot mode. Timestamp always uses
`metadata/timestamp.json`. In consistent-snapshot mode, a requested version
also prefixes the names of snapshot, targets and delegated metadata.
`compose_metadata_url` follows the same naming rules for HTTP repositories.
Both transports apply the size limit for the requested role or target.

An operating-system `NotFound` error becomes `RepoError.NotFound` for metadata
or `RepoError.TargetNotFound` for a target. Other file errors remain
`RepoError.IoFailure`; permission and path-resolution failures are not reported
as missing content. The methods do not require a filesystem context.

Pass a content-pinned `root.json` envelope to `parse_root_public`, then pass
the resulting root to `trusted_state_new`. `rotate_root(&mut state, bytes)`
accepts exactly the next root version after verifying the signed payload
under the previous root's role and the proposed root's role. On failure,
`state.root_version()` continues to return the previous version.

`update(&mut state, &repository).await` authenticates timestamp, snapshot
and top-level targets metadata. `download_target(&state, &repository, &path)`
fetches matching delegations as needed. Each parent supplies the authorized
keys, signature threshold and path restrictions for its child. A path can
match a signed glob or a SHA-256 prefix of its UTF-8 bytes. The client
checks the downloaded target's length and declared hashes before returning
its bytes.

For offline lookup, `cache_delegated_targets` verifies a signed delegated
envelope against the trusted snapshot and its named parent. `lookup_target`
uses the verified metadata already present in the state. Repository
implementations can return `RepoError.NotFound { role, version }` for a
missing metadata revision.

For a consistent snapshot, both `LocalRepository.fetch_target` and
`compose_target_url` prepend the supplied hash to the target's basename.
For example, the logical path `bin/café` becomes `bin/<hash>.café`. With
consistent snapshots disabled or with no supplied hash, the path stays
`bin/café`.

`repo_cache_insert` stores a byte list and its insertion time.
`repo_cache_lookup` returns an independent copy while the entry is within its
TTL, including the expiration second. A read after expiration, before the
insertion timestamp, or from a poisoned lock yields `Maybe.None`. The first
writer that recovers a poisoned cache replaces its contents with the new entry.

Sources: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repositories, URL composition, and `RepoCache`) and [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets`, and `lookup_target`; mount `parse_root_public`, `rotate_root`, and `cache_delegated_targets` directly from `core.security.tuf.client`).

## Credentials, OIDC, and transparency logs {#credentials-oidc-transparency-log}

Three higher-layer security modules share credentials, federated identity verification, and append-only auditability across `core.storage`, `core.cog`, and `core.security`:

| Module | Role | Key public surface |
|---|---|---|
| `core.security.aws_credentials` | Single authority for AWS IAM / STS credential material shared by `core.security.secrets.aws` and `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` always renders `AwsCredentials([redacted])` |
| `core.security.oidc` | OpenID Connect discovery (`/.well-known/openid-configuration`), TTL-cached JWKS fetching, and RFC 8725 JWT validation (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | RFC 6962 / RFC 9162 tile-addressed append-only transparency log with Ed25519 `SignedTreeHead` commitments and consistency proofs (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Keyless code-signing and verification across Rekor v2, Fulcio CSR certificates, DSSE bundles, and OIDC identity bindings | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Server-side WebAuthn Level 3 / FIDO2 CTAP2 relying-party registration and authentication ceremonies with COSE_Key (Ed25519, EC2, RSA) and attestation checks | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Redacted AWS credential container shared by Secrets Manager and S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // OIDC verifier options for trusted publishing (exact issuer + audience match;
    // OidcAudience provides Single(Text) and OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID value equality and hashing.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Quick links

### Foundational primitives (Ring 1.5 — outside `core.security`)

- [`core.hash`](/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128-bit), legacy SHA-1
- [`core.mac`](/docs/stdlib/mac) — HMAC-SHA-2 family + Poly1305
- [`core.random`](/docs/stdlib/random) — OS CSPRNG (`core.random.secure`) +
  deterministic PRNGs (`core.random.deterministic`)
- [`core.subtle`](/docs/stdlib/subtle) — constant-time comparison
  (`constant_time`) + volatile memory zeroization (`zeroize`)

### Cryptographic constructions in `core.security`

- [`kdf`](/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512), and `argon2` (RFC 9106 Argon2id with OWASP 2024 profiles and PHC formatting)
- [`cipher`](/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), BLS12-381 pairing + threshold sigs
- [`pq`](/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ post-quantum
- [`zk`](/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (PQ-secure)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — the primitive
  behind ECH, MLS, Privacy Pass
- `sig` / `encrypt` — RSA PKCS#1 v1.5 / PSS signature verification and
  RSA-OAEP encryption for legacy interoperability

### Token / credential primitives

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) with HS256/384/512
  and EdDSA; `alg:none` rejected, algorithm-confusion blocked by
  typed `JwtKey`, constant-time signature compare
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — the form behind WebAuthn
  passkeys, CWT, mDoc
- `webauthn` — FIDO2 / WebAuthn Level 2 relying-party verification
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) with COSE key decoding, CBOR attestation
  parsing, `rpIdHash`/UP/UV/signCount enforcement, and Ed25519/ECDSA/RSA
  assertion verification
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); rejection-sampled
  uniform, ±window anti-drift verify, otpauth:// provisioning URI
- `password_hash` — PHC modular format with PBKDF2-HMAC-SHA256
  backend; 100k-iteration floor, constant-time verify
- `token` — CSPRNG-backed session/CSRF/OTP tokens (URL-safe
  base64, hex, numeric) with 128-bit entropy floor
- `merkle` — RFC 6962 CT-style Merkle tree; inclusion proofs with
  odd-leaf promotion (CVE-2012-2459-safe)

`password_hash`, `otp`, and `token` source fresh salts, secrets, and random
bytes through `core.random.secure` (`fill_secure` / `fill_secure_array`) backed
by the operating system CSPRNG.

### Identity, secrets, policy

- [`spiffe`](/docs/stdlib/security/spiffe) — workload identity
- [`secrets`](/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/docs/stdlib/security/labels) — runtime tags and flow comparisons
- [`regions`](/docs/stdlib/security/regions) — region-based isolation
- [`capabilities`](/docs/stdlib/security/capabilities) — capability restrictions and annotation limitations

## Where to start

- **New to crypto?** Read the
  [overview](/docs/stdlib/security/overview) first for
  architectural context and threat model, then follow the quick-start
  in whichever primitive you need.
- **Building TLS / QUIC?** You'll use
  [`aead`](/docs/stdlib/security/aead),
  [`kdf`](/docs/stdlib/security/kdf),
  [`ecc`](/docs/stdlib/security/ecc), and
  [`pq`](/docs/stdlib/security/pq). Most TLS work happens inside
  [`core.net.tls`](/docs/stdlib/net), which consumes these as its
  underlying primitives.
- **Handling PII / regulated data?**
  [`labels`](/docs/stdlib/security/labels) describes runtime tags
  and their limits. Your application must enforce its own policy at
  logs, responses, and other output boundaries.
- **Running in Kubernetes?**
  [`spiffe`](/docs/stdlib/security/spiffe) gives you workload
  identity via SPIRE; [`secrets`](/docs/stdlib/security/secrets)
  hands you Vault / cloud secrets.

## Related guides

- [Security practitioner's guide](/docs/guides/security) — what
  Verum prevents by construction and what requires programmer
  discipline.

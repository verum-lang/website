---
sidebar_position: 6
title: Security
description: Building secure Verum programs — and what to watch for.
---

# Security

Verum's type system and verification pipeline eliminate entire classes
of vulnerabilities. This guide surveys the tools and the residual
risks.

:::caution{title="What this guide recommends, and what this build runs"}

The table lists the execution tiers available for each primitive.

| Recommended here | State in this build |
|---|---|
| ML-DSA signatures, ML-KEM-768 exchange | Pure-Verum FIPS 203 / 204 / 205 implementations in `core.security.pq` (verify target execution tier per algorithm). |
| X25519 key exchange | Public-key derivation and shared-secret calculation run in the interpreter. Native compilation of these public calls can stop during fixed-array lowering. |
| HKDF, HMAC, SHA-2 | Pure Verum; verified under the interpreter; native AOT execution has fixed-array lowering limitations. |
| AES-128 / AES-256 block cipher | Verified against the FIPS-197 vectors on both Tier 0 and Tier 1 AOT. |
| ChaCha20, Poly1305, the AEADs | Pure Verum; verified under the interpreter; native AOT execution has fixed-array lowering limitations. |

So the AEAD advice stands in design and, today, runs only under
`verum run`. Check [`security/overview`](/docs/stdlib/security/overview)
before planning against any row here — it carries the per-primitive
measurement and is updated as the defects close.

:::

## What Verum prevents by construction

| Class | Mechanism |
|---|---|
| Use-after-free | [CBGR](/docs/language/cbgr) generation checks |
| Double-free | CBGR tracks the current generation |
| Null dereference | No `null`; `Maybe<T>` forces handling |
| Buffer overflow | Bounds-checked indexing; refinement types proving in-range |
| Integer overflow | Explicit `checked_*` / `saturating_*` / `wrapping_*` APIs |
| Uninitialised-memory read | `MaybeUninit<T>` + escape check |
| Type confusion | Nominal types; explicit conversions |
| Data races | `Send` / `Sync` enforce thread-safety at compile time |
| Shell command injection | `sh#"..."` auto-escapes interpolated arguments; `Command.new(...).arg(...)` avoids shell parsing |
| SQL / HTML injection | Parameterized query APIs (`core.database`) and explicit HTML encoders (only `json#` and `sh#` perform parse-time checks on the default CLI pipeline) |
| Deserialisation mismatch | Explicit `Deserialize` implementations combined with refinement types |
| Unvalidated user input | Refinement types force validation at boundaries |

## What still requires discipline

- **Cryptographic correctness** — use the vetted stdlib crypto
  primitives under [`core.security`](/docs/stdlib/security/overview):
  [`aead`](/docs/stdlib/security/aead) for authenticated encryption,
  [`ecc`](/docs/stdlib/security/ecc) for X25519, [`pq`](/docs/stdlib/security/pq)
  for ML-KEM / ML-DSA, [`kdf`](/docs/stdlib/security/kdf) for HKDF.
  Don't roll your own primitives — picking the wrong mode or
  truncating tags catastrophically weakens security.
- **Constant-time code** — the compiler doesn't guarantee side-
  channel resistance by default. The stdlib crypto primitives are
  constant-time by construction, and
  [`core.subtle.constant_time.constant_time_eq`](/docs/stdlib/subtle)
  is mandatory for any secret-byte comparison. Don't branch on
  secret bytes in your own code.
- **Supply-chain trust** — see the [trust model](/docs/tooling/cog-packages#trust-model)
  for cog signatures and advisories.
- **Resource exhaustion** — DoS via memory, open FDs, task queues.
  Use bounded channels, semaphores, `nursery` limits.
- **Business-logic bugs** — verification proves *what you wrote*; if
  the spec is wrong, the proof doesn't help. Pair verified code with
  good tests.

## Practical checklist

### Inputs

- All external inputs parsed via typed `Deserialize` implementations with
  refinement types or, for arbitrary JSON shapes, `Data` + explicit validation.
- Validate regexes explicitly via `core.text.regex` (the default CLI pipeline
  does not run `rx#` validation automatically).
- Use parameterized queries through `core.database` rather than interpolating
  untrusted text into SQL strings.
- Run shell commands via `Command.new(...).arg(...)` or `sh#"..."` tagged
  literals (which auto-escape interpolated values) — never string-concatenate.
- Escape untrusted text explicitly before rendering HTML.

### Constant-time checks and secret erasure example {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Authentication / authorisation

- Sensitive operations require `using [Auth]` — no global auth.
- Use capability-restricted types: `Database with [Read]` for views
  that must not write.
- [`security.labels`](/docs/stdlib/security/labels) supplies runtime
  classification tags and explicit comparisons. Apply the result of a
  label comparison in your application policy; wrapping a value in
  `Labeled<T>` does not automatically restrict where it can flow.

- Workload identity (K8s / multi-cluster / multi-cloud) —
  [`security.spiffe`](/docs/stdlib/security/spiffe) gives you
  SPIFFE-ID-based mTLS with automatic rotation.

### Secrets

- Keep secrets out of logs and public responses. Runtime `Labeled<T>`
  tags do not make the logger refuse sensitive data.
- For types holding key material, implement `Drop` to zero the
  buffer before release using [`core.subtle.zeroize`](/docs/stdlib/subtle)
  (`secure_zero` for byte slices, `secure_zero_text` for `Text`).
- Pull secrets from a dedicated store, not env vars: HashiCorp
  Vault, AWS Secrets Manager, or GCP Secret Manager via
  [`security.secrets`](/docs/stdlib/security/secrets).
- Environment variables over on-disk plaintext; container secrets
  over env vars where a store is not available.

### Crypto

- **Authenticated encryption** — use the AEAD layer:
  [AES-128/256-GCM or ChaCha20-Poly1305](/docs/stdlib/security/aead).
  Never raw AES / raw ChaCha20 — those lack authentication.
- **Signatures** — [ML-DSA (post-quantum)](/docs/stdlib/security/pq)
  for post-quantum signing; pure-Verum [Ed25519 and ECDSA-P256](/docs/stdlib/security/ecc)
  for classical and legacy interoperability.
- **Key exchange** — [X25519](/docs/stdlib/security/ecc) paired
  with [ML-KEM-768](/docs/stdlib/security/pq) for PQ-hybrid is the
  TLS 1.3 / QUIC default.
- **KDFs** — [HKDF-SHA-256 / -SHA-384 / -SHA-512](/docs/stdlib/security/kdf)
  for key derivation from high-entropy IKM. The
  [Argon2id interface](/docs/stdlib/security/auth-primitives#argon2id-support)
  validates profiles, but the derivation function returns
  `PasswordHashError.UnsupportedBackend`.
- **MACs** — [HMAC-SHA-256](/docs/stdlib/mac) is the right
  default for cookie signing / token MACs. Always verify tags with
  `constant_time_eq`, never `==`.
- **Never** `unsafe`-cast between `[Byte; N]` and other types
  without zeroisation first.

### Network

- **TLS 1.3 only.** Verum's pure-Verum TLS stack at
  [`core.net.tls13`](/docs/stdlib/net/tls/) is 1.3-only by design;
  there is no `tls12_fallback` flag. Clients detect RFC 8446 §4.1.3
  downgrade sentinels (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) in
  `ServerHello.random` and abort with `ProtocolVersion`.
- Load the system trust store explicitly:
  `ClientOptions.with_system_trust()` (H3) or
  `QuicClientOptions.with_system_trust()` — both wrap
  `TrustStore.system()` with a deterministic fallback to an empty
  store on macOS / Windows backends that fail.
- Certificate pinning: construct a `TrustStore` from your pinned
  DER chains via `TrustStore.from_der(&[...])` and configure it on your
  TLS 1.3 handshake `ClientConfig` (note that `ClientOptions` and
  `QuicClientOptions` keep their `trust` and `verify_hostname` fields
  private today and expose `with_system_trust()` as their public trust
  builder).
- Hostname verification — enabled by default inside `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) via RFC 6125 §6.4 SAN
  matching. CN fallback is **not supported** (deprecated).
- [QUIC](/docs/stdlib/net/quic/) is anti-amplification limited to
  3× received bytes (§21.1) before path validation completes; no
  configuration required — the limit is enforced directly in `path.vr`.
- Rate-limit inbound: `Semaphore` for concurrent connections, leaky
  bucket for per-IP throughput.

### Concurrency

- Use `nursery` with `on_error: cancel_all` to bound task trees.
- Bounded channels (`bounded(N)`) to limit queue depth.
- Avoid mutable shared state; prefer message-passing.
- `@verify(static)` catches `Send` / `Sync` violations at compile time.

### FFI

- Every `extern "C"` block comes with a boundary contract
  (`requires`, `ensures`, `memory_effects`, `thread_safe`,
  `errors_via`, `@ownership`).
- Input pointers: validate non-null, bound-check length.
- Output pointers: zero before return if returning on error.
- Strings crossing the boundary: `Text.from_utf8` — returns
  `Result<Text, Utf8Error>`, so invalid input is a value you handle.

### Verification

- Safety-critical code: `@verify(thorough)`.
- Security-critical lemmas: `@verify(certified)` with a proof term.
- `@verify(certified)` in CI for any module touching crypto,
  auth, or raw memory.

## Auditing

```bash
verum audit                      # scan deps against advisory DB
verum analyze --context          # capability context surface per function
verum analyze --escape           # reference-tier distribution
verum analyze --refinement       # refinement / verification coverage
verum analyze --all              # everything in one pass
verum smt-stats                  # solver-routing stats from the last build
```

## Reporting vulnerabilities

Security issues in Verum itself: email `security@verum-lang.org`
with a PoC. The team follows a 90-day coordinated-disclosure policy.

## See also

- **[security stdlib](/docs/stdlib/security)** — labels, regions.
- **[Tooling → cog packages → trust](/docs/tooling/cog-packages#trust-model)** — supply-chain trust.
- **[Verification → thorough strategy](/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — solver cross-validation.
- **[FFI](/docs/language/ffi)** — boundary contracts.

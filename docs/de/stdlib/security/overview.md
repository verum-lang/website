---
sidebar_position: 1
title: "security — Übersicht"
description: "Sicherheitsprimitive von Verum — Kryptografie, PKI, Lieferkettenverifikation, Laufzeit-Klassifikations-Tags, Regionen, Berechtigungsprüfung, Workload-Identität und Secrets."
status: partial
status_detail: "Umspannt Ring 1.5 (aead, cipher, ecc, kdf.hkdf, kdf.pbkdf2), Ring 5 (Domänensicherheit) und Ring 5.5 (Integrations-Clients). Interpreter-Konformitätssuiten bestehen für aead, cipher, ecc, kdf.{hkdf, pbkdf2}, pq.{ml_kem, ml_dsa, sphincs_plus}, zk.{halo2, stark.air}, Auth-Primitive (jwt, cose, otp, password_hash, token, hpke, merkle), transparency_log, x509-Submodule (einschließlich ext/key_usage, name, ocsp, path_building, path_validation, sct, server_identity, spki, time, trust_store), tuf.{canonical, repository, role_verify}, sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}, webauthn.{attestation, authenticator_data, cose_key}, oidc, provenance, spiffe.{id, svid}, secrets.{core_protocol, aws, gcp, vault}, aws_credentials, permission, labels, regions, sig.rsa und encrypt.rsa_oaep, mit gemessener partieller Abdeckung für kdf.argon2 (schnelle Suiten), sigstore.rekor, util.zeroize und webauthn.types; x509 validity_test, zk.stark.verifier und native AOT-Parität erfordern eine gesonderte Validierung."
locale: "de"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/de/docs/stdlib/security/overview"
---

# `core.security` — Übersicht {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — Konsolidierte Sicherheitsbibliothek in reinem Verum**

Der Teilbaum `core.security` ist Verums konsolidierte Sicherheitsschicht.
Es gibt keine parallelen Krypto-Stacks und keine C-FFI-Shims: TLS 1.3, QUIC,
SPIFFE, WebAuthn, Sigstore, TUF und Anwendungstoken bauen alle auf denselben
Implementierungen in reinem Verum auf.

Byte-Primitive ohne Abhängigkeiten von Vertrauensrichtlinien liegen unterhalb
dieses Teilbaums in Ring 1.5 (`core.hash`, `core.mac`, `core.random`,
`core.subtle`), während reine kryptografische Algorithmen innerhalb von
`core.security` (`cipher`, `aead`, `ecc`, `kdf.hkdf`, `kdf.pbkdf2`) ebenfalls
in Ring 1.5 liegen, damit `core.net` und `core.cog` sie ohne Aufwärtsabhängigkeiten
nutzen können. Netzwerk-Clients (`spiffe.workload_api`,
`x509.{crl_client, ocsp_client, verifier}`, `sigstore`, `tuf`, `oidc`,
`transparency_log`, `secrets`) liegen in Ring 5.5 oberhalb von `core.net`.

## Designprinzipien {#design-principles}

### 1. Eine einzige horizontale Schicht, null Duplizierung {#1-single-horizontal-layer-zero-duplication}

Krypto-Primitive existieren genau einmal und werden über Protokolle und
Benutzercode hinweg geteilt. Wenn QUIC ein Paket versiegelt, ruft es dasselbe
`core.security.aead.chacha20_poly1305` auf, das auch von TLS 1.3 und der
Anwendungstoken-Verschlüsselung verwendet wird.

### 2. Schlüssel und Nonces fester Größe {#2-fixed-size-keys-and-nonces}

Schlüssel- und Nonce-Typen sind Byte-Arrays fester Größe: `AesKey128` ist
`[Byte; 16]`, `AesKey256` ist `[Byte; 32]`, `ChaChaKey` ist `[Byte; 32]`, und
AEAD-Nonces sind `[Byte; 12]`. Falsch dimensionierte Schlüssel oder Nonces
schlagen bereits bei der Typprüfung fehl, statt zur Laufzeit stillschweigend
abgeschnitten zu werden oder eine Panic auszulösen.

### 3. Zeitkonstant durch Konstruktion {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Primitive dieser Schicht sind in reinem Verum implementiert und auf Quellebene
so strukturiert, dass geheimnisabhängige Timing-Lecks vermieden werden:

- keine geheimnisabhängigen Kontrollflussverzweigungen;
- keine geheimnisindizierten Speichernachschläge (mit der erwähnten Ausnahme der
  AES-S-Box-Tabellennachschläge — siehe
  [`cipher`](/de/docs/stdlib/security/cipher#side-channels));
- feste Iterationsgrenzen;
- zeitkonstante Vergleiche über
  [`core.subtle.constant_time.constant_time_eq`](/de/docs/stdlib/subtle).

Alle kryptografischen Algorithmen werden direkt über VBC und native
LLVM-Absenkung ohne externe C-Bibliotheken oder separate
Hardwarebeschleunigungs-Shims kompiliert. Eine automatische, vom Compiler
erzwungene Verifikation auf zeitkonstante Codegenerierung ist noch nicht
aktiviert; siehe [`core.subtle`](/de/docs/stdlib/subtle).

### 4. Standardkonform {#4-standards-aligned}

Die Implementierungen folgen veröffentlichten Standards und
Known-Answer-Testvektoren (der Ausführungsstatus je Algorithmus über
Interpreter- und AOT-Stufe ist unter [Laufzeitstatus](#runtime-status)
zusammengefasst):

- FIPS 180-4 (SHA-2), FIPS 202 (SHA-3 / SHAKE), FIPS 197 (AES), SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC), RFC 5869 (HKDF), RFC 8018 (PBKDF2), RFC 9106 (Argon2id)
- RFC 7748 (X25519), RFC 8032 (Ed25519), FIPS 186-4 (P-256), RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305), RFC 9180 (HPKE), RFC 9381 (ECVRF)
- RFC 5280 (X.509), RFC 7515 / 7519 (JWS / JWT), RFC 9052 (COSE), RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (Certificate / Transparency Logs), TUF, SLSA / in-toto / DSSE, Sigstore, WebAuthn / FIDO2, OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381), Halo2 + KZG10, STARK + FRI

## Modulübersicht {#module-map}

```text
# Ring-1.5-Byte-Primitive unterhalb von core.security:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — sicherer CSPRNG vs. deterministischer PRNG (stdlib/random)
#   core/subtle/  — zeitkonstanter Vergleich, Nullung   (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 Blockchiffre (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 Stromchiffre (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519-Signaturen (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 Pairing, Aggregat- & Schwellenwertsignaturen (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5- und RSA-PSS-Verifikation (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP-Public-Key-Verschlüsselung (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — Halo2 + KZG10 über BLS12-381 (circuit, srs, prover, verifier, engine)
│   └── stark/              — transparente STARK + FRI-Beweise (air, prover, verifier, engine)
├── x509/                   — X.509-DER-Zertifikate, Erweiterungen, Ketten-/Pfadvalidierung,
│                             Trust Store, SPKI, SCT, CRL/OCSP-Clients & -Verifizierer (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) und TOTP (RFC 6238)
├── password_hash.vr        — modulares PHC-Format (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — kryptografische Zufallstokens (URL-sicher, Hex, numerisch)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — binärer Merkle-Baum und Inklusionsbeweise nach RFC 6962
├── transparency_log.vr     — Append-Only-Transparency-Log, Checkpoints, Konsistenzbeweise (Ring 5.5)
├── provenance.vr           — DSSE-Umschläge, in-toto-Statements, SLSA-Build-L3-Attestierungen
├── tuf/                    — The Update Framework (Client, Repository, Rollenverifikation; Ring 5.5)
├── sigstore/               — Verifikation schlüsselloser Signaturen (Fulcio, Rekor, Checkpoints; Ring 5.5)
├── webauthn/               — FIDO2-/WebAuthn-Registrierungs- & -Authentifizierungszeremonien
├── oidc.vr                 — OpenID Connect Discovery, JWKS-Cache, Token-Verifikation (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE-URI-Parsing (Ring 5)
│   ├── svid.vr             — X.509-SVID- und JWT-SVID-Typen (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API Client (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore-Protokoll (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager Client (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager Client (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 Client (Ring 5.5)
├── aws_credentials.vr      — geteiltes AWS-IAM-/-STS-Anmeldematerial (Ring 5)
├── permission.vr           — Laufzeit-Berechtigungsrouter-Gating (`PermissionScope`, `check_permission`)
├── labels.vr               — Laufzeit-Klassifikations-Tags (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin-Regionenkalkül-Modell
```

Das Umbrella-Modul `core.security` re-exportiert `Sha256`, `Sha1`, `Blake3`,
`blake3`, `blake3_keyed`, `blake3_derive_key`, `HmacSha256`,
`hmac_sha256`, `hkdf_extract_sha256`, `hkdf_expand_sha256`,
`hkdf_sha256`, `HkdfError`, `constant_time_eq` und
`constant_time_compare`.

## Ein Sicherheitsmodul wählen {#choosing-a-security-module}

| Bedarf | Modul(e) | Ring | Eigene Seite |
| --- | --- | --- | --- |
| Authentifizierte Verschlüsselung (AES-GCM, ChaCha20-Poly1305) | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| Schlüsselableitung & Passwort-Hashing (HKDF, PBKDF2, Argon2id) | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| Digitale Signaturen & Schlüsselaustausch (Ed25519, P-256, X25519, BLS12-381, RSA) | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| Post-Quanten-KEM und -Signaturen (ML-KEM, ML-DSA, SLH-DSA) | `core.security.pq` | Ring 5 | [Post-Quanten](./pq) |
| Zero-Knowledge-Beweise (Halo2/KZG10, STARK/FRI) | `core.security.zk` | Ring 5 | [Zero-Knowledge](./zk) |
| Tokens, MFA, WebAuthn, HPKE, Merkle & Lieferkette (JWT, COSE, TOTP, TUF, Sigstore) | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [Auth-Primitive](./auth-primitives) |
| Workload-Identität (SPIFFE-/SPIRE-SVIDs) und Cloud-Secret-Stores | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [Secrets](./secrets) |
| Laufzeit-Berechtigungsprüfungen, IFC-Labels und Regionen-Lebensdauern | `core.security.{permission, labels, regions}` | Ring 5 | [Capabilities](./capabilities) · [Labels](./labels) · [Regionen](./regions) |

## Schnellstart {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## Dokumentationsübersicht {#documentation-map}

### Kryptografische Primitive {#cryptographic-primitives}

- [**`kdf`**](/de/docs/stdlib/security/kdf) — HKDF, PBKDF2-HMAC und Argon2id
- [**`cipher`**](/de/docs/stdlib/security/cipher) — AES-128 / AES-256 und ChaCha20
- [**`aead`**](/de/docs/stdlib/security/aead) — AES-GCM und ChaCha20-Poly1305
- [**`ecc`**](/de/docs/stdlib/security/ecc) — Ed25519, NIST P-256, X25519, ECVRF und BLS12-381
- [**`pq`**](/de/docs/stdlib/security/pq) — ML-KEM, ML-DSA und SLH-DSA (SPHINCS+)
- [**`zk`**](/de/docs/stdlib/security/zk) — Halo2 + KZG10 und STARK + FRI

### Authentifizierung, Tokens und höherwertige Primitive {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/de/docs/stdlib/security/auth-primitives) — JWT, COSE, HOTP/TOTP, `token`, PHC `password_hash` (PBKDF2 + Argon2id), HPKE und Merkle-Beweise

### Unterhalb dieses Moduls — Byte-Primitive {#below-this-module-byte-primitives}

- [**`core.hash`**](/de/docs/stdlib/hash) — Digests nach Garantie gruppiert: checksum / fast / crypto / legacy
- [**`core.mac`**](/de/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} und Poly1305
- [**`core.random`**](/de/docs/stdlib/random) — sicherer CSPRNG vs. deterministischer PRNG
- [**`core.subtle`**](/de/docs/stdlib/subtle) — zeitkonstanter Vergleich und volatiles Nullen

### Identität, Secrets und Richtlinien {#identity-secrets-and-policy}

- [**`spiffe`**](/de/docs/stdlib/security/spiffe) — Workload-Identität (SPIFFE / SPIRE)
- [**`secrets`**](/de/docs/stdlib/security/secrets) — AWS-, GCP- und Vault-Secrets-Backends
- [**`capabilities`**](/de/docs/stdlib/security/capabilities) — `core.security.permission`, wertbasierte Capabilities und Grenzen von Compiler-Annotationen
- [**`labels`**](/de/docs/stdlib/security/labels) — Laufzeit-Klassifikations-Tags und Flussvergleiche
- [**`regions`**](/de/docs/stdlib/security/regions) — Tofte-Talpin-Regionenkalkül-Modell

## Abdeckung der TLS-1.3-/QUIC-Ciphersuites {#tls-1-3-quic-cipher-suite-coverage}

Jede von QUIC ausgehandelte TLS-1.3-Ciphersuite setzt sich direkt aus
Ring-1.5-Primitiven zusammen:

| Ciphersuite | Hash | KDF | AEAD | Schlüsselaustausch |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/de/docs/stdlib/hash) | [`hkdf_sha256`](/de/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/de/docs/stdlib/hash) | [`hkdf_sha384`](/de/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/de/docs/stdlib/hash) | [`hkdf_sha256`](/de/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE wird ebenfalls über `NamedGroup.Secp256r1` ausgehandelt; das post-quantum-hybride `X25519MLKEM768` lässt sich manuell mithilfe von Ring-5-[`ml_kem`](/de/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256` zusammensetzen und ist noch nicht in die `core.net.tls13`-Aushandlung eingebunden.)*

## Bedrohungsmodell und Grenzen {#threat-model-and-boundaries}

- **Endpunkt-Kompromittierung.** Prozessinterne Kryptografie kann nicht gegen
  einen kompromittierten Host oder ein Speicherabbild des Prozesses schützen.
  Speichern Sie Wurzelschlüssel in externen KMS-/HSM-Backends über
  [`secrets`](/de/docs/stdlib/security/secrets).
- **Physische Seitenkanäle.** Leistungs-, EM- und Fehler-Injektionsangriffe
  liegen außerhalb des Anwendungsbereichs reiner Software.
- **Einmalschlüssel und Nonces.** Verwenden Sie niemals einen
  Poly1305-Schlüssel oder ein AEAD-`(Schlüssel, Nonce)`-Paar wieder.
- **Entropiequelle.** Kryptografische Zufälligkeit muss aus
  [`core.random.secure`](/de/docs/stdlib/random) stammen, niemals aus
  `core.random.deterministic`.

## Laufzeitstatus {#runtime-status}

| Primitiv | Status | Hinweise |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Teilweise | Reines Verum; `Sha256.digest` stimmt im Interpreter mit FIPS-180-4-Vektoren überein. Native AOT-Ausführung unterliegt Darstellungsbeschränkungen fester Arrays und erfordert je Algorithmus eine gesonderte Validierung; siehe [`core.hash`](/de/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Reines Verum | Keccak-f[1600]-Sponge in reinem Verum zur Unterstützung von `Sha3_256`, `Sha3_512`, `Shake128` und `Shake256` (geteilt mit ML-KEM, ML-DSA und SLH-DSA). |
| SHA-1 (Legacy) | Interpreter | Reines Verum (`core.hash.legacy.sha1`); nur für Legacy-Protokoll-Interop. |
| BLAKE3 | Interpreter | Reines Verum (`core.hash.crypto.blake3`); schlüssellose, geschlüsselte, KDF- und XOF-Modi. |
| HMAC-SHA-{1, 256, 384, 512} | Teilweise | Reines Verum; `hmac_sha256` besteht RFC-4231-Vektoren im Interpreter; natives AOT erfordert eine gesonderte Validierung. Siehe [HMAC](/de/docs/stdlib/mac#hmac). |
| HKDF, PBKDF2, Argon2id | Teilweise / Reines Verum | Reines Verum in `hkdf.vr`, `pbkdf2.vr` und `argon2.vr` (RFC 9106 Argon2id + BLAKE2b); siehe [`kdf`](/de/docs/stdlib/security/kdf). |
| AES-128 / AES-256 (Blockchiffre) | Beide Stufen | Reine Verum-Referenz, verifiziert gegen FIPS-197-C.1-/C.3-Vektoren im Interpreter und unter AOT. |
| AES-GCM | Interpreter | 12-Byte-Nonce-Pfad unter dem Interpreter verifiziert; natives AOT stößt derzeit auf Absenkungsbeschränkungen gepackter Byte-Array-Felder. |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | Reine Verum-RFC-8439-Implementierungen unter dem Interpreter verifiziert; natives AOT teilt die Absenkungsbeschränkungen gepackter Arrays. |
| Ed25519 / P-256 / ECVRF / X25519 | Reines Verum + X25519-Intrinsic | Ed25519, P-256 und ECVRF sind reines Verum in `core/security/ecc/`; X25519 delegiert die Skalarmultiplikation an `@intrinsic("verum.x25519.scalar_mult")` und reproduziert RFC-7748-Vektoren im Interpreter. |
| BLS12-381 | Reines Verum | CIOS-Montgomery-Arithmetik in reinem Verum, Turm `F_{p^2} → F_{p^6} → F_{p^12}`, Optimal-Ate-Pairing, RFC-9380-SSWU-Hash-to-Curve, Aggregation und Shamir-Schwellenwertkombination (`core/security/ecc/bls12_381.vr`). |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Teilweise | Die Verifikation (`core/security/sig/rsa.vr`) verfügt über teilweise Dual-Tier-Abdeckung; OAEP-Verschlüsselung liegt in `core/security/encrypt/rsa_oaep.vr`. |
| ML-KEM / ML-DSA / SLH-DSA | Reines Verum | Implementierungen in reinem Verum gemäß FIPS 203, FIPS 204 und FIPS 205 unter `core/security/pq/`. |
| Halo2 + KZG10 & STARK + FRI | Reines Verum | Engines in reinem Verum unter `core/security/zk/halo2/` und `core/security/zk/stark/`. |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Teilweise | Module in reinem Verum unter `core/security/`; Interpreter-Konformitätssuiten bestehen für `x509`-Submodule (einschließlich `ext/key_usage`, `name`, `ocsp`, `path_building`, `path_validation`, `sct`, `server_identity`, `spki`, `time`, `trust_store`), `tuf.{canonical, repository, role_verify}`, `sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`, `transparency_log`, `webauthn.{attestation, authenticator_data, cose_key}`, `oidc` und `provenance`, während `sigstore/rekor`, `webauthn/types` und `x509/validity_test` unverifiziert bleiben. |
| Labels / JWT / Auth-Primitive | Teilweise | Interpreter-Konformitätssuiten bestehen für `labels`, `jwt`, `cose`, `otp`, `password_hash`, `token`, `hpke`, `merkle`, `permission` und `regions`; native AOT-Parität erfordert eine separate Validierung. |

## Siehe auch {#see-also}

- [Sicherheitsleitfaden](/de/docs/guides/security) — Sicherheitspraktiken für Anwendungen
- [CBGR-Speichersicherheit](/de/docs/language/cbgr) — dreistufiges Referenzmodell
- [Kontrakte und Verifikation](/de/docs/verification/contracts) — formale Kontraktannotationen
- [`core.net`](/de/docs/stdlib/net) — TLS 1.3-, QUIC- und HTTP/3-Konsumenten

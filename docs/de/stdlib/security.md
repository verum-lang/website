---
sidebar_position: 2
title: security
description: Die Sicherheits-Standardbibliothek – kryptografische Primitive, Laufzeit-Klassifizierungstags, Workload-Identität, Geheimnisse und Regionen.
status: partial
status_detail: "Kryptografische Primitive (KDF einschließlich Argon2id, Chiffren, AEAD, ECC, PQ, Halo2-/STARK-ZK), JWT, COSE, OTP, WebAuthn (Typen, COSE-Schlüssel, Authentifikator-Daten, Attestierung, Registrierung und Ende-zu-Ende-Ed25519-Authentifizierung), Sicherheitslabels, Capabilities, Geheimnisse, Regionen, SPIFFE, X.509, TUF, Sigstore sowie Konstantzeit-/Nullungs-Hilfsfunktionen verfügen über partielle Interpreter-Abdeckung in core-tests/security/*; externe Live-KMS-/OIDC-Endpunkte und die native AOT-Parität werden separat verfolgt."
locale: "de"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/de/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` deckt kryptografische Konstruktionen, Zugangsdaten, PKI,
Lieferkettenverifizierung, Workload-Identität, Geheimnisspeicher (Secret Stores),
Laufzeit-Klassifizierungstags sowie regionsbasierte Isolation ab:

- **Kryptografische Konstruktionen** — KDFs (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), symmetrische
  Chiffren (`cipher`: AES, ChaCha20), AEADs (`aead`: AES-GCM,
  ChaCha20-Poly1305), Elliptische-Kurven-Kryptografie (`ecc`: Ed25519,
  X25519, P-256, ECVRF, BLS12-381-Pairing), RSA-Signaturen und -Verschlüsselung
  (`sig`, `encrypt`), Post-Quanten-Kryptografie (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) sowie Zero-Knowledge-Beweissysteme
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **High-Level-Authentifizierungs- und Zugangsdatenprimitive** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), Passwort-Hashing im modularen
  PHC-Format (`password_hash`), Session-/CSRF-/OTP-Tokens (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) und AWS-Zugangsdaten (`aws_credentials`).
- **Integrität, PKI und Provenienz** — Merkle-Bäume (`merkle`, RFC 6962),
  Transparenz-Logs (`transparency_log`), SLSA/DSSE/in-toto-Provenienz (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) sowie
  X.509 (`x509`) + RFC-6125-Serveridentitätsprüfung.
- **Laufzeit-Klassifizierungstags** (`labels`) und explizite Flussvergleiche.
- **Workload-Identität** (`spiffe` — SPIFFE / SPIRE).
- **Geheimnisspeicher (Secret Stores)** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Regionsbasierte Isolation** (`regions`) und Laufzeit-Capability-Steuerung
  (`permission`).

## Schnellstart {#quick-start}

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

## Ein Sicherheits-Submodul wählen {#choosing-a-security-submodule}

| Ziel | Submodul | Leitfaden |
|---|---|---|
| Schlüssel ableiten oder Passwörter hashen | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Authentifizierte Verschlüsselung (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Digitale Signaturen & Schlüsselaustausch | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Web- / API-Tokens & Auth | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Cloud-Geheimnisse & Workload-Identität | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, Merkle-Logs, Lieferkette | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Unten behandelt |
| Laufzeit-Labels, Regionen, Berechtigungen | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Konstantzeit-Vergleich & Nullung | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hashes, MACs, Zufallszahlen und Konstantzeit-Primitive befinden sich in Ring 1.5"}
Hash-, MAC-, Entropie- und Konstantzeit-/Nullungsprimitive auf Byte-Ebene liegen
**nicht** unter `core.security`. Sie befinden sich darunter in Ring 1.5, damit tiefere
Schichten (`core.collections`, `core.encoding`, `core.storage`) sie nutzen können,
ohne vom Sicherheits-Stack abzuhängen:

- [`core.hash`](/de/docs/stdlib/hash) — Prüfsummen, schnelle nicht-kryptografische Hashes, SHA-2 / SHA-3 / BLAKE3, veraltetes SHA-1
- [`core.mac`](/de/docs/stdlib/mac) — HMAC-SHA-2 und Poly1305
- [`core.random`](/de/docs/stdlib/random) — sicherer CSPRNG (`core.random.secure`) und deterministischer PRNG (`core.random.deterministic`)
- [`core.subtle`](/de/docs/stdlib/subtle) — Konstantzeit-Vergleich und volatile Speichernullung

`core.security` re-exportiert ausgewählte häufig genutzte Typen (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) der Bequemlichkeit halber, ihre kanonische Heimat
sind jedoch die oben genannten Ring-1.5-Module.
:::

Für die vollständige Übersicht und den architektonischen Kontext beginnen Sie bei der
**[Sicherheitsübersicht](/de/docs/stdlib/security/overview)**.

## Zertifikatsidentität, Pfade und Widerruf {#certificate-identity-paths-and-revocation}

`parse_certificate` bewahrt die Bytes des Zertifikats, das signierte
TBSCertificate und die Signatur auf. Das Klonen eines `X509Certificate` teilt
sein unveränderliches Analyseergebnis. `verify_server_identity` gleicht DNS-Namen
gegen DNS-Subject-Alternative-Names und IP-Literale gegen IP-Einträge ab. Ein
DNS-Eintrag, der eine IP-Adresse enthält, kann eine IP-Referenz nicht erfüllen.

`build_paths` gibt Kandidatenketten zurück, die an einem Vertrauensanker aus dem
übergebenen Trust-Store enden. Aufrufer müssen die ausgewählte Kette validieren.
`build_ocsp_request` kodiert die Leaf-Seriennummer sowie Hashes des kodierten
Subject-Namens und des Public-Key-Bitstrings des Ausstellers. Die OCSP- und
CRL-Antwortparser geben derzeit Fehler zurück. Eine strikte Widerrufsprüfung
(Hard-Fail) kann daher anhand einer abgerufenen Antwort keinen gültigen Status
feststellen. Eine vergiftete (poisoned) CRL-Cache-Sperre liefert
`CrlOperationError.CachePoisoned`.

WebAuthn-Packed- und FIDO-U2F-Attestierungen verifizieren die Signatur je nach
Formatvorgabe mithilfe des Credentials oder des Leaf-Attestierungszertifikats.
Der Aufrufer prüft eine Attestierungszertifikatskette gegen seine konfigurierten
Vertrauenswurzeln. Die Apple-Attestierung gibt `WebAuthnError.InvalidAttestation`
zurück, da ihre Zertifikats-Nonce und Credential-Schlüsselbindung nicht
unterstützt werden.

`core.security.x509.SpkiRsaPublicKey` repräsentiert die aus SubjectPublicKeyInfo
dekodierten RSA-Komponenten. Der Signaturprüfer erwartet den separaten Typ
`core.security.sig.rsa.RsaPublicKey`.

## X.509-Objektbezeichner {#x-509-object-identifiers}

`core.security.x509.oid.Oid` speichert eine geordnete Folge von `UInt32`-Arc-Werten.
`Oid.from` kopiert den übergebenen Slice. Es implementiert `Clone`, `PartialEq`,
`Eq`, `Hash`, `Display` und `Debug`; die Gleichheit vergleicht die vollständige
Sequenz und `Hash` verwendet den kanonischen `List`-Hash einschließlich der
Sequenzlänge und jedes einzelnen Arcs. Getrennt allozierte Bezeichner mit
gleichen Arcs gelten als gleich und übergeben dieselben Werte an einen Hasher.
Generische Funktionen können diese Protokolle anfordern.

## Wertgleichheit bei Provenienztypen {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` und
`SlsaProvenance` implementieren `PartialEq`. Für Annotationen und Build-Parameter
verwenden sie JSON-Wertgleichheit.

## TUF-Rollensignaturen {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` prüft die kanonischen
Bytes des `signed`-Felds des Umschlags gegen eine `RoleDef` und eine Map
vertrauenswürdiger Schlüssel. Jeder autorisierte Schlüsselbezeichner zählt nach
einer erfolgreichen Verifizierung genau einmal. Wiederholte Signaturen und
Schlüssel außerhalb der Rolle erhöhen den Zähler nicht. `RoleDef.new(keyids, threshold)`
gibt bei einem Schwellenwert unter eins `Maybe.None` zurück. Unterschreitet eine
Rolle den Schwellenwert, meldet `InsufficientSignatures` die verifizierte Anzahl
und den erforderlichen Schwellenwert.

Das Verum-TUF-Profil verwendet das RFC 8785 JSON Canonicalization Scheme (JCS).
`verify_one_signature` unterstützt vier Signaturverfahren in reinem Verum:

- `ed25519` — öffentlicher 32-Byte-Schlüssel (Hex oder PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) und hexadezimale 64-Byte-Signatur über
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — öffentlicher P-256-Schlüssel (Hex oder PEM
  `PUBLIC KEY` SubjectPublicKeyInfo) und hexadezimale DER-Signatur über
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` und `rsassa-pss-sha256` — RSA-PEM-`PUBLIC KEY`
  (SubjectPublicKeyInfo) mit einem Modulus von mindestens 2048 Bit und
  hexadezimaler Signatur (PSS verwendet SHA-256 für MGF1 und einen 32-Byte-Salt).

Unbekannte Verfahrensnamen liefern `UnsupportedScheme`, nicht zusammenpassende
Schlüsseltyp-/Verfahrenspaare liefern `MalformedKey`.

Die Low-Level-Funktionen in `core.security.sig.rsa` verifizieren PKCS#1 v1.5 und
PSS mit SHA-256, SHA-384 oder SHA-512. `verify_pkcs1_v15` und `verify_pss`
nehmen Nachrichtenbytes entgegen. Ihre `_prehashed`-Gegenstücke erwarten einen
Digest in der exakten Länge des gewählten Hashes. Beide PSS-Funktionen erwarten
eine explizite Salt-Länge.
[Rollenverifizierung](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
und [RSA-Verifizierung](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Lokale TUF-Repositories {#local-tuf-repositories}

`TufKey` vergleicht seinen Schlüsseltyp, sein Verfahren und das JSON-Schlüsselmaterial
über `PartialEq`.

`core.security.tuf.repository.LocalRepository` liest Metadaten und Targets über
`core.io.file.read_async`. Eine Anfrage nach Root-Version 2 liest in beiden
Snapshot-Modi `metadata/2.root.json`. Timestamp verwendet immer
`metadata/timestamp.json`. Im Consistent-Snapshot-Modus wird einer angeforderten
Version außerdem die Versionsnummer den Namen von Snapshot-, Targets- und
delegierten Metadaten vorangestellt. `compose_metadata_url` folgt denselben
Benennungsregeln für HTTP-Repositories. Beide Transporte wenden das Größenlimit
für die angeforderte Rolle oder das Target an.

Ein `NotFound`-Fehler des Betriebssystems wird bei Metadaten zu `RepoError.NotFound`
oder bei einem Target zu `RepoError.TargetNotFound`. Andere Dateifehler bleiben
`RepoError.IoFailure`; Berechtigungs- und Pfadauflösungsfehler werden nicht als
fehlender Inhalt gemeldet. Die Methoden erfordern keinen Dateisystem-Kontext.

Übergeben Sie einen inhaltsgepinnten `root.json`-Umschlag an `parse_root_public`
und anschließend das resultierende Root-Objekt an `trusted_state_new`.
`rotate_root(&mut state, bytes)` akzeptiert exakt die nächste Root-Version,
nachdem die signierte Nutzlast unter der Rolle des vorherigen Roots und der Rolle
des vorgeschlagenen Roots verifiziert wurde. Im Fehlerfall gibt
`state.root_version()` weiterhin die vorherige Version zurück.

`update(&mut state, &repository).await` authentifiziert Timestamp-, Snapshot-
und Top-Level-Targets-Metadaten. `download_target(&state, &repository, &path)`
ruft bei Bedarf passende Delegationen ab. Jeder übergeordnete Knoten stellt die
autorisierten Schlüssel, den Signaturschwellenwert und die Pfadbeschränkungen für
sein Kind bereit. Ein Pfad kann auf einen signierten Glob oder ein SHA-256-Präfix
seiner UTF-8-Bytes passen. Der Client prüft Länge und deklarierte Hashes des
heruntergeladenen Targets, bevor er dessen Bytes zurückgibt.

Für das Offline-Lookup verifiziert `cache_delegated_targets` einen signierten
delegierten Umschlag gegen den vertrauenswürdigen Snapshot und seinen benannten
Elternknoten. `lookup_target` verwendet die bereits im Zustand vorhandenen
verifizierten Metadaten. Repository-Implementierungen können bei einer fehlenden
Metadatenrevision `RepoError.NotFound { role, version }` zurückgeben.

Bei einem Consistent Snapshot stellen sowohl `LocalRepository.fetch_target` als
auch `compose_target_url` den übergebenen Hash dem Basisnamen des Targets voran.
Zum Beispiel wird der logische Pfad `bin/café` zu `bin/<hash>.café`. Bei
deaktivierten Consistent Snapshots oder ohne übergebenen Hash bleibt der Pfad
`bin/café`.

`repo_cache_insert` speichert eine Byte-Liste und ihren Einfügezeitpunkt.
`repo_cache_lookup` gibt eine unabhängige Kopie zurück, solange der Eintrag
innerhalb seiner TTL liegt, einschließlich der Ablaufsekunde. Ein Lesezugriff nach
Ablauf, vor dem Einfügezeitstempel oder aus einer vergifteten (poisoned) Sperre
liefert `Maybe.None`. Der erste Schreiber, der einen vergifteten Cache
wiederherstellt, ersetzt dessen Inhalt durch den neuen Eintrag.

Quellen: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (Repositories, URL-Zusammensetzung und `RepoCache`) und [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` und `lookup_target`; binden Sie `parse_root_public`, `rotate_root` und `cache_delegated_targets` direkt aus `core.security.tuf.client` ein).

## Zugangsdaten, OIDC und Transparenz-Logs {#credentials-oidc-transparency-log}

Drei höherstufige Sicherheitsmodule teilen sich Zugangsdaten, föderierte Identitätsprüfung und unveränderliche Append-only-Nachvollziehbarkeit über `core.storage`, `core.cog` und `core.security` hinweg:

| Modul | Rolle | Zentrale öffentliche Oberfläche |
|---|---|---|
| `core.security.aws_credentials` | Einheitliche Quelle für AWS-IAM-/STS-Zugangsdatenmaterial, gemeinsam genutzt von `core.security.secrets.aws` und `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` gibt stets `AwsCredentials([redacted])` aus |
| `core.security.oidc` | OpenID-Connect-Discovery (`/.well-known/openid-configuration`), TTL-gecachtes JWKS-Abrufen und RFC-8725-JWT-Validierung (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | RFC-6962-/RFC-9162-kacheladressiertes Append-only-Transparenz-Log mit Ed25519-`SignedTreeHead`-Commitments und Konsistenzbeweisen (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Schlüssellose Code-Signierung und -Verifizierung über Rekor v2, Fulcio-CSR-Zertifikate, DSSE-Bundles und OIDC-Identitätsbindungen | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Serverseitige WebAuthn-Level-3- / FIDO2-CTAP2-Relying-Party-Registrierungs- und -Authentifizierungszeremonien mit COSE_Key (Ed25519, EC2, RSA) und Attestierungsprüfungen | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Geschwärzter AWS-Zugangsdaten-Container, gemeinsam genutzt von Secrets Manager und S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // OIDC-Prüferoptionen für Trusted Publishing (exakter Abgleich von Issuer + Audience;
    // OidcAudience bietet Single(Text) und OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Wertgleichheit und Hashing von X.509-OIDs.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Schnellzugriff {#quick-links}

### Grundlegende Primitive (Ring 1.5 — außerhalb von `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/de/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 Bit), veraltetes SHA-1
- [`core.mac`](/de/docs/stdlib/mac) — HMAC-SHA-2-Familie + Poly1305
- [`core.random`](/de/docs/stdlib/random) — OS-CSPRNG (`core.random.secure`) +
  deterministische PRNGs (`core.random.deterministic`)
- [`core.subtle`](/de/docs/stdlib/subtle) — Konstantzeit-Vergleich
  (`constant_time`) + volatile Speichernullung (`zeroize`)

### Kryptografische Konstruktionen in `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/de/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) und `argon2` (RFC 9106 Argon2id mit OWASP-2024-Profilen und PHC-Formatierung)
- [`cipher`](/de/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/de/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/de/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), BLS12-381-Pairing + Schwellenwertsignaturen
- [`pq`](/de/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ Post-Quanten
- [`zk`](/de/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (PQ-sicher)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — das Primitiv
  hinter ECH, MLS, Privacy Pass
- `sig` / `encrypt` — RSA-PKCS#1-v1.5-/PSS-Signaturverifizierung und
  RSA-OAEP-Verschlüsselung für Legacy-Interoperabilität

### Token- und Zugangsdatenprimitive {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) mit HS256/384/512
  und EdDSA; `alg:none` wird abgelehnt, Algorithmus-Verwechslung durch
  typisiertes `JwtKey` verhindert, Konstantzeit-Signaturvergleich
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — das Format hinter WebAuthn-Passkeys,
  CWT, mDoc
- `webauthn` — FIDO2- / WebAuthn-Level-2-Relying-Party-Verifizierung
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) mit COSE-Schlüsseldekodierung,
  CBOR-Attestierungsparsing, Durchsetzung von `rpIdHash`/UP/UV/signCount
  sowie Ed25519-/ECDSA-/RSA-Assertionsprüfung
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); mittels Rejection-Sampling
  gleichverteilt, ±Fenster-Anti-Drift-Prüfung, `otpauth://`-Provisioning-URI
- `password_hash` — modulares PHC-Format mit PBKDF2-HMAC-SHA256-Backend;
  Untergrenze von 100k Iterationen, Konstantzeit-Prüfung
- `token` — CSPRNG-gestützte Session-/CSRF-/OTP-Tokens (URL-sicheres
  Base64, Hex, numerisch) mit mindestens 128 Bit Entropie
- `merkle` — RFC-6962-Merkle-Baum im CT-Stil; Inklusionsbeweise mit
  Odd-Leaf-Promotion (geschützt gegen CVE-2012-2459)

`password_hash`, `otp` und `token` beziehen frische Salts, Geheimnisse und
Zufallsbytes über `core.random.secure` (`fill_secure` / `fill_secure_array`)
auf Basis des Betriebssystem-CSPRNG.

### Identität, Geheimnisse, Richtlinien {#identity-secrets-policy}

- [`spiffe`](/de/docs/stdlib/security/spiffe) — Workload-Identität
- [`secrets`](/de/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/de/docs/stdlib/security/labels) — Laufzeit-Tags und Flussvergleiche
- [`regions`](/de/docs/stdlib/security/regions) — regionsbasierte Isolation
- [`capabilities`](/de/docs/stdlib/security/capabilities) — Capability-Einschränkungen und Annotationsgrenzen

## Erste Schritte {#where-to-start}

- **Neu in der Kryptografie?** Lesen Sie zuerst die
  [Übersicht](/de/docs/stdlib/security/overview) für architektonischen
  Kontext und Bedrohungsmodell und folgen Sie dann dem Schnellstart
  des jeweils benötigten Primitivs.
- **Sie bauen TLS / QUIC?** Sie verwenden
  [`aead`](/de/docs/stdlib/security/aead),
  [`kdf`](/de/docs/stdlib/security/kdf),
  [`ecc`](/de/docs/stdlib/security/ecc) und
  [`pq`](/de/docs/stdlib/security/pq). Ein Großteil der TLS-Logik läuft innerhalb von
  [`core.net.tls`](/de/docs/stdlib/net), das diese als zugrunde liegende
  Primitive nutzt.
- **Sie verarbeiten personenbezogene oder regulierte Daten?**
  [`labels`](/de/docs/stdlib/security/labels) beschreibt Laufzeit-Tags
  und ihre Grenzen. Ihre Anwendung muss ihre eigene Richtlinie an
  Protokollen (Logs), Antworten und anderen Ausgabegrenzen durchsetzen.
- **Sie betreiben Workloads in Kubernetes?**
  [`spiffe`](/de/docs/stdlib/security/spiffe) liefert Ihnen Workload-Identität
  über SPIRE; [`secrets`](/de/docs/stdlib/security/secrets)
  stellt Vault-/Cloud-Geheimnisse bereit.

## Verwandte Leitfäden {#related-guides}

- [Leitfaden für Sicherheitspraktiker](/de/docs/guides/security) — was
  Verum konstruktionsbedingt verhindert und was Programmierdisziplin
  erfordert.

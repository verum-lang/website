---
sidebar_position: 2
title: security
description: "Die Sicherheits-Standardbibliothek — kryptografische Primitive, Laufzeit-Klassifikationstags, Workload-Identität, Geheimnisse und Regionen."
status: regression-only
locale: "de"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/de/docs/stdlib/security"
---

# `core.security` {#core-security}

Verums Sicherheits-Standardbibliothek ist ein konsolidierter Teilbaum für:

- **Kryptografische Primitive** — Hash-Funktionen (SHA-2-Familie + BLAKE3 +
  nicht-kryptografisches CRC-32/32C/XXH64/MurmurHash3), MACs, KDFs (HKDF +
  PBKDF2), symmetrische Chiffren, AEADs, Elliptische-Kurven-Kryptografie
  (Ed25519, X25519, P-256, ECVRF, BLS12-381-Pairing), Post-Quanten-Kryptografie
  (ML-KEM, ML-DSA, SPHINCS+), HPKE (RFC 9180) sowie Zero-Knowledge-Beweissysteme
  (Halo2 + KZG10, STARK + FRI).
- **High-Level-Authentifizierungsprimitive** — JWT (RFC 7519/7515), COSE
  (RFC 9052), TOTP/HOTP (RFC 4226/6238), Passwort-Hashing im modularen
  PHC-Format, CSPRNG-basierte Session-/CSRF-/OTP-Tokens.
- **Integrität + Provenienz** — Merkle-Bäume (RFC 6962 CT-Stil),
  X.509- und RFC-6125-Serveridentitätsprüfer.
- **Laufzeit-Klassifikationstags** und explizite Flussvergleiche.
- **Workload-Identität** (SPIFFE / SPIRE).
- **Secret-Stores** (HashiCorp Vault, AWS Secrets Manager, GCP
  Secret Manager).
- **Regionsbasierte Isolation** — `&'r T`-Referenzen ohne Laufzeit-Overhead.

Für die vollständige Übersicht und den architektonischen Kontext beginnen Sie
bei der **[Sicherheitsübersicht](/de/docs/stdlib/security/overview)**.

## Zertifikatsidentität, Pfade und Widerruf {#certificate-identity-paths-and-revocation}

`parse_certificate` behält die Bytes des Zertifikats, das signierte
TBSCertificate sowie die Signatur bei. Das Klonen eines `X509Certificate`
teilt das unveränderliche Parse-Ergebnis. `verify_server_identity` gleicht
DNS-Namen mit DNS-Subject-Alternative-Names und IP-Literale mit IP-Einträgen ab.
Ein DNS-Eintrag, der eine IP-Adresse enthält, kann eine IP-Referenz nicht
erfüllen.

`build_paths` gibt Kandidatenketten zurück, die an einem Vertrauensanker aus
dem übergebenen Trust Store enden. Aufrufer müssen die ausgewählte Kette
validieren. `build_ocsp_request` kodiert die Leaf-Seriennummer sowie Hashes des
kodierten Subject-Namens und des Public-Key-Bitstrings des Ausstellers. Die
OCSP- und CRL-Antwortparser geben derzeit Fehler zurück. Eine strenge
Widerrufsprüfung (Hard-Fail) kann daher aus einer abgerufenen Antwort keinen
gültigen Status ableiten. Ein vergiftetes CRL-Cache-Lock liefert
`CrlOperationError.CachePoisoned`.

WebAuthn-Packed- und FIDO-U2F-Attestierungen verifizieren die Signatur mithilfe
des Credential- oder des Leaf-Attestierungszertifikats, wie im jeweiligen Format
spezifiziert. Der Aufrufer prüft eine Attestierungszertifikatskette gegen
seine konfigurierten Vertrauenswurzeln. Die Apple-Attestierung gibt
`WebAuthnError.InvalidAttestation` zurück, da deren Zertifikats-Nonce und
Credential-Schlüsselbindung nicht unterstützt werden.

`core.security.x509.SpkiRsaPublicKey` repräsentiert die aus
SubjectPublicKeyInfo dekodierten RSA-Komponenten. Der Signaturprüfer verwendet
den separaten Typ `core.security.sig.rsa.RsaPublicKey`.

## X.509-Objektbezeichner {#x-509-object-identifiers}

`core.security.x509.oid.Oid` speichert eine geordnete Sequenz von
`UInt32`-Arc-Werten. `Oid.from` kopiert das übergebene Slice. Die zugehörigen
Implementierungen von `PartialEq` und `Eq` vergleichen die vollständige
Sequenz. Die `Hash`-Implementierung verwendet den kanonischen `List`-Hash
einschließlich der Sequenzlänge und jedes einzelnen Arcs. Getrennt allozierte
Bezeichner mit gleichen Arcs sind gleichwertig und speisen dieselben Werte in
einen Hasher ein. Generische Funktionen können diese Protokolle voraussetzen.

## Wertgleichheit bei Provenienztypen {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` und
`SlsaProvenance` implementieren `PartialEq`. Für Annotationen und
Build-Parameter verwenden sie JSON-Wertgleichheit.

## TUF-Rollensignaturen {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` prüft die kanonischen
Bytes des `signed`-Members des Umschlags gegen eine `RoleDef` und eine Map
vertrauenswürdiger Schlüssel. Jeder autorisierte Schlüsselbezeichner zählt nach
erfolgreicher Verifikation einmal. Wiederholte Signaturen und Schlüssel
außerhalb der Rolle erhöhen den Zähler nicht. `RoleDef.new(keyids, threshold)`
gibt `Maybe.None` zurück, wenn der Schwellenwert kleiner als eins ist. Erreicht
eine Rolle den Schwellenwert nicht, meldet `InsufficientSignatures` die
verifizierte Anzahl sowie den erforderlichen Schwellenwert.

Das Verum-TUF-Profil verwendet das RFC 8785 JSON Canonicalization Scheme (JCS).
Bei RSA enthält der `public`-Wert des Schlüssels einen PEM-Block `PUBLIC KEY`
(SubjectPublicKeyInfo), der Modulus hat mindestens 2048 Bit und die Signatur
ist hexadezimal kodiert. Unterstützte Verfahren sind `rsassa-pkcs1v15-sha256`
und `rsassa-pss-sha256`. PSS verwendet SHA-256 für MGF1 und ein 32-Byte-Salt.
`verify_one_signature` gibt für Ed25519 und P-256 `UnavailableVerifier` zurück.

Die Low-Level-Funktionen in `core.security.sig.rsa` verifizieren PKCS#1 v1.5
und PSS mit SHA-256, SHA-384 oder SHA-512. `verify_pkcs1_v15` und `verify_pss`
nehmen Nachrichtenbytes entgegen. Ihre `_prehashed`-Gegenstücke nehmen einen
Digest in der exakten Länge der gewählten Hash-Funktion entgegen. Beide
PSS-Funktionen akzeptieren eine explizite Salt-Länge.
[Rollenverifikation](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
und [RSA-Verifikation](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Lokale TUF-Repositories {#local-tuf-repositories}

`TufKey` vergleicht Schlüsseltyp, Verfahren und JSON-Schlüsselmaterial über
`PartialEq`.

`core.security.tuf.repository.LocalRepository` liest Metadaten und Targets über
`core.io.file.read_async`. Eine Anfrage für Root-Version 2 liest in beiden
Snapshot-Modi `metadata/2.root.json`. Timestamp verwendet immer
`metadata/timestamp.json`. Im Consistent-Snapshot-Modus wird eine angeforderte
Version auch den Dateinamen von Snapshot-, Targets- und delegierten Metadaten
vorangestellt. `compose_metadata_url` folgt denselben Benennungsregeln für
HTTP-Repositories. Beide Transporte wenden das Größenlimit für die angeforderte
Rolle bzw. das Ziel an.

Ein `NotFound`-Fehler des Betriebssystems wird zu `RepoError.NotFound` für
Metadaten oder `RepoError.TargetNotFound` für ein Target. Andere Dateifehler
bleiben `RepoError.IoFailure`; Berechtigungs- und Pfadauflösungsfehler werden
nicht als fehlender Inhalt gemeldet. Die Methoden erfordern keinen
Dateisystem-Kontext.

Übergeben Sie einen inhaltlich gepinnten `root.json`-Umschlag an
`parse_root_public` und übergeben Sie das resultierende Root-Objekt an
`trusted_state_new`. `rotate_root(&mut state, bytes)` akzeptiert exakt die
nächste Root-Version, nachdem die signierte Nutzlast unter der Rolle des
vorherigen Roots und der Rolle des vorgeschlagenen Roots verifiziert wurde. Im
Fehlerfall gibt `state.root_version()` weiterhin die vorherige Version zurück.

`update(&mut state, &repository).await` authentifiziert Timestamp-, Snapshot-
und Top-Level-Targets-Metadaten. `download_target(&state, &repository, &path)`
ruft bei Bedarf passende Delegationen ab. Jeder Elternknoten liefert die
autorisierten Schlüssel, den Signatur-Schwellenwert und die Pfadbeschränkungen
für seinen Kindknoten. Ein Pfad kann auf einen signierten Glob oder ein
SHA-256-Präfix seiner UTF-8-Bytes passen. Der Client prüft die Länge und die
deklarierten Hashes des heruntergeladenen Targets, bevor er dessen Bytes
zurückgibt.

Für die Offline-Suche verifiziert `cache_delegated_targets` einen signierten
delegierten Umschlag gegen den vertrauenswürdigen Snapshot und seinen benannten
Elternknoten. `lookup_target` verwendet die bereits im Zustand vorhandenen
verifizierten Metadaten. Repository-Implementierungen können
`RepoError.NotFound { role, version }` für eine fehlende Metadaten-Revision
zurückgeben.

Bei einem konsistenten Snapshot stellen sowohl `LocalRepository.fetch_target`
als auch `compose_target_url` den übergebenen Hash dem Basisnamen des Targets
voran. So wird beispielsweise aus dem logischen Pfad `bin/café` der Pfad
`bin/<hash>.café`. Bei deaktivierten konsistenten Snapshots oder ohne
übergebenen Hash bleibt der Pfad `bin/café`.

`repo_cache_insert` speichert eine Byteliste und ihren Einfügezeitpunkt.
`repo_cache_lookup` gibt eine unabhängige Kopie zurück, solange der Eintrag
innerhalb seiner TTL liegt, einschließlich der Ablaufsekunde. Ein Lesezugriff
nach Ablauf, vor dem Einfügezeitstempel oder aus einem vergifteten Lock liefert
`Maybe.None`. Der erste Schreiber, der einen vergifteten Cache wiederherstellt,
ersetzt dessen Inhalt durch den neuen Eintrag.

Quelle: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

## Schnellzugriff {#quick-links}

### Kryptografische Primitive {#cryptographic-primitives}

- [`hash`](/de/docs/stdlib/hash) — SHA-256/384/512, BLAKE3,
  CRC-32/32C, XXH64, MurmurHash3 (32 + 128 Bit)
- [`mac`](/de/docs/stdlib/mac) — HMAC-SHA-Familie + Poly1305
- [`kdf`](/de/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
- [`cipher`](/de/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/de/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/de/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), BLS12-381-Pairing + Schwellenwertsignaturen
- [`pq`](/de/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ Post-Quanten
- [`zk`](/de/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (PQ-sicher)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — das Primitiv
  hinter ECH, MLS, Privacy Pass
- [`util`](/de/docs/stdlib/subtle) — zeitkonstante Operationen, Zeroisierung, RNG

### Token- und Credential-Primitive {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) mit HS256/384/512
  und EdDSA; `alg:none` abgewiesen, Algorithmusverwechslung durch
  typisiertes `JwtKey` verhindert, zeitkonstanter Signaturvergleich
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — das Format hinter WebAuthn
  Passkeys, CWT, mDoc
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); mittels Rejection-Sampling
  gleichverteilt, ±Fenster-Anti-Drift-Prüfung, `otpauth://`-Provisionierungs-URI
- `password_hash` — modulares PHC-Format mit PBKDF2-HMAC-SHA256-Backend;
  Untergrenze von 100.000 Iterationen, zeitkonstante Verifikation
- `token` — CSPRNG-gestützte Session-/CSRF-/OTP-Tokens (URL-sicheres
  Base64, Hex, numerisch) mit mindestens 128 Bit Entropie
- `merkle` — Merkle-Baum im CT-Stil nach RFC 6962; Inklusionsbeweise mit
  Odd-Leaf-Promotion (sicher gegen CVE-2012-2459)

:::caution{title="Alles, was frische Zufallszahlen benötigt, stoppt auf Stufe 0"}
Geprüft. Drei der oben genannten Module können unter dem Interpreter keinen Wert
erzeugen und scheitern genau an der Stelle, an der sie Zufallsbytes anfordern:

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

`random.secure.fill_secure` selbst funktioniert einwandfrei — direkt aus Ihrem
eigenen Programm aufgerufen füllt es einen Puffer korrekt, 4 von 4 Bytes ungleich
null. Was nicht aufgelöst wird, ist der Aufruf von einem
Standardbibliotheksmodul in ein anderes, sodass ein Salt, ein OTP-Geheimnis und
ein Session-Token allesamt nicht generiert werden können, statt schwach
generiert zu werden. Dieselbe Panic stoppt QUIC-Adresstokens und
Stateless-Reset-Schlüssel.

**Lesen Sie dies als „kann nicht ausgeführt werden“, nicht als „läuft schwach“.**
Nichts hier erzeugt einen Wert mit geringer Entropie; der Aufruf bricht ab.
`rsa_oaep.mgf1_sha1`, das keine frische Zufälligkeit benötigt, funktioniert —
der Fehler folgt also exakt der Zufälligkeitsabhängigkeit.
:::

### Identität, Geheimnisse, Richtlinien {#identity-secrets-policy}

- [`spiffe`](/de/docs/stdlib/security/spiffe) — Workload-Identität
- [`secrets`](/de/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/de/docs/stdlib/security/labels) — Laufzeit-Tags und Flussvergleiche
- [`regions`](/de/docs/stdlib/security/regions) — regionsbasierte Isolation
- [`capabilities`](/de/docs/stdlib/security/capabilities) — Capability-Einschränkungen und Annotationsgrenzen

## Wo beginnen {#where-to-start}

- **Neu in der Kryptografie?** Lesen Sie zuerst die
  [Übersicht](/de/docs/stdlib/security/overview) für architektonischen Kontext
  und Bedrohungsmodell, und folgen Sie dann dem Schnellstart für das jeweils
  benötigte Primitiv.
- **Sie bauen TLS / QUIC?** Sie verwenden
  [`aead`](/de/docs/stdlib/security/aead),
  [`kdf`](/de/docs/stdlib/security/kdf),
  [`ecc`](/de/docs/stdlib/security/ecc) und
  [`pq`](/de/docs/stdlib/security/pq). Die meiste TLS-Arbeit findet innerhalb von
  [`core.net.tls`](/de/docs/stdlib/net) statt, das diese als zugrunde liegende
  Primitive nutzt.
- **Sie verarbeiten personenbezogene oder regulierte Daten?**
  [`labels`](/de/docs/stdlib/security/labels) beschreibt Laufzeit-Tags und ihre
  Grenzen. Ihre Anwendung muss ihre eigene Richtlinie an Protokollen, Antworten
  und anderen Ausgabegrenzen durchsetzen.
- **Sie betreiben Verum in Kubernetes?**
  [`spiffe`](/de/docs/stdlib/security/spiffe) liefert Ihnen Workload-Identität
  über SPIRE; [`secrets`](/de/docs/stdlib/security/secrets) stellt Ihnen
  Vault-/Cloud-Geheimnisse bereit.

## Weiterführende Leitfäden {#related-guides}

- [Praxisleitfaden Sicherheit](/de/docs/guides/security) — was Verum bereits
  konstruktionsbedingt verhindert und wo Entwicklerdisziplin erforderlich ist.

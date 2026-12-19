---
sidebar_position: 2
title: security
description: Die Sicherheits-Standardbibliothek – kryptografische Primitive, Laufzeit-Klassifizierungstags, Workload-Identität, Geheimnisse und Regionen.
status: regression-only
locale: "de"
canonicalId: "stdlib/security"
canonicalSha256: "5cab22ed2962c312"
slug: "/de/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` deckt kryptografische Konstruktionen, Zugangsdaten, PKI,
Lieferkettenverifizierung, Workload-Identität, Geheimnisspeicher (Secret Stores),
Laufzeit-Klassifizierungstags sowie regionsbasierte Isolation ab:

- **Kryptografische Konstruktionen** — KDFs (`kdf`: HKDF, PBKDF2), symmetrische
  Chiffren (`cipher`: AES, ChaCha20), AEADs (`aead`: AES-GCM,
  ChaCha20-Poly1305), Elliptische-Kurven-Kryptografie (`ecc`: Ed25519,
  X25519, P-256, ECVRF, BLS12-381-Pairing), RSA-Signaturen und -Verschlüsselung
  (`sig`, `encrypt`), Post-Quanten-Kryptografie (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) sowie Zero-Knowledge-Beweissysteme
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **High-Level-Authentifizierungs- und Zugangsdatenprimitive** — JWT (RFC 7519/7515),
  COSE (RFC 9052), TOTP/HOTP (RFC 4226/6238), Passwort-Hashing im modularen
  PHC-Format, Session-/CSRF-/OTP-Tokens, WebAuthn, OIDC und AWS-Zugangsdaten.
- **Integrität, PKI und Provenienz** — Merkle-Bäume (RFC 6962),
  Transparenz-Logs, SLSA/DSSE/in-toto-Provenienz, TUF, Sigstore sowie
  X.509- und RFC-6125-Serveridentitätsprüfung.
- **Laufzeit-Klassifizierungstags** (`labels`) und explizite Flussvergleiche.
- **Workload-Identität** (`spiffe` — SPIFFE / SPIRE).
- **Geheimnisspeicher (Secret Stores)** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Regionsbasierte Isolation** (`regions`) und Laufzeit-Capability-Steuerung
  (`permission`).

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
`Oid.from` kopiert den übergebenen Slice. Seine `PartialEq`- und `Eq`-Implementierungen
vergleichen die vollständige Sequenz. Seine `Hash`-Implementierung verwendet den
kanonischen `List`-Hash einschließlich der Sequenzlänge und jedes einzelnen Arcs.
Getrennt allozierte Bezeichner mit gleichen Arcs gelten als gleich und übergeben
dieselben Werte an einen Hasher. Generische Funktionen können diese Protokolle
anfordern.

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
Bei RSA enthält der `public`-Wert des Schlüssels einen PEM-`PUBLIC KEY`
(SubjectPublicKeyInfo), der Modulus hat mindestens 2048 Bit und die Signatur
ist hexadezimal kodiert. Unterstützte Verfahren sind `rsassa-pkcs1v15-sha256` und
`rsassa-pss-sha256`. PSS verwendet SHA-256 für MGF1 und einen 32-Byte-Salt.
`verify_one_signature` gibt für Ed25519 und P-256 `UnavailableVerifier` zurück.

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

Quelle: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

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

- [`kdf`](/de/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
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
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); mittels Rejection-Sampling
  gleichverteilt, ±Fenster-Anti-Drift-Prüfung, `otpauth://`-Provisioning-URI
- `password_hash` — modulares PHC-Format mit PBKDF2-HMAC-SHA256-Backend;
  Untergrenze von 100k Iterationen, Konstantzeit-Prüfung
- `token` — CSPRNG-gestützte Session-/CSRF-/OTP-Tokens (URL-sicheres
  Base64, Hex, numerisch) mit mindestens 128 Bit Entropie
- `merkle` — RFC-6962-Merkle-Baum im CT-Stil; Inklusionsbeweise mit
  Odd-Leaf-Promotion (geschützt gegen CVE-2012-2459)

:::caution{title="Alles, was frische Zufallswerte benötigt, stoppt auf Stufe 0"}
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
eigenen Programm aufgerufen, füllt es einen Puffer korrekt (4 von 4 Bytes ungleich
null). Was nicht aufgelöst wird, ist der Aufruf von einem Standardbibliotheksmodul
in ein anderes, sodass sowohl ein Salt als auch ein OTP-Geheimnis und ein
Session-Token bei der Erzeugung scheitern, anstatt schwach erzeugt zu werden.
Dieselbe Panic stoppt QUIC-Adresstokens und Stateless-Reset-Schlüssel.

**Lesen Sie dies als „kann nicht ausgeführt werden“, nicht als „läuft schwach“.**
Nichts hier erzeugt einen Wert mit geringer Entropie; der Aufruf bricht ab.
`rsa_oaep.mgf1_sha1`, das keine frischen Zufallswerte benötigt, funktioniert — der
Fehler korreliert also exakt mit der Zufallszahlen-Abhängigkeit.
:::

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

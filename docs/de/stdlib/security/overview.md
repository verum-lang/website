---
sidebar_position: 1
title: "security — Übersicht"
description: "Sicherheitsprimitive von Verum — Kryptografie, Laufzeit-Klassifikations-Tags, Regionen, Capabilities, Identität, Secrets. Einheitliche Bibliothek nach Industriestandard."
locale: "de"
canonicalId: "stdlib/security/overview"
canonicalSha256: "14cbac91e2f63278"
slug: "/de/docs/stdlib/security/overview"
---

# `core.security` — Übersicht {#core-security-overview}

Der Teilbaum `core.security` ist Verums konsolidierte Sicherheitsschicht.
Sie umfasst Laufzeit-Klassifikations-Tags und explizite Flussvergleiche;
Anwendungen entscheiden selbst, wie diese Vergleiche angewendet werden. Es gibt
weder parallele Krypto-Stacks noch Abkürzungs-FFI-Wrapper — die Schicht unter
TLS, QUIC, SPIFFE, gRPC-Tokens und AEAD-Tokens auf Anwendungsebene ist
**derselbe Code**.

## Designprinzipien {#design-principles}

### 1. Eine einzige horizontale Schicht, null Duplizierung {#1-single-horizontal-layer-zero-duplication}

Die leitende Architekturentscheidung: Krypto-Primitive existieren genau einmal,
in `core.security`, und werden von jedem Protokoll genutzt. Wenn ein QUIC-Paket
AEAD benötigt, ruft es dasselbe `aead.chacha20_poly1305` auf, das auch die
Record-Schicht von TLS 1.3 verwendet — und dasselbe, mit dem die Anwendung
selbst ein Cookie versiegeln kann.

Wenn Sie sich dabei ertappen, für „nur diesen einen Anwendungsfall“ eine andere
Krypto-Bibliothek einbinden zu wollen, liegt ein Fehler vor. Erstellen Sie ein
Issue.

### 2. Verfeinerungstypisierte Schlüssel und Nonces {#2-refinement-typed-keys-and-nonces}

Alle Schlüssel- und Nonce-Typen sind Byte-Arrays fester Größe. `AesKey128` ist
`[Byte; 16]`, `AesKey256` ist `[Byte; 32]`, `ChaChaKey` ist `[Byte; 32]`, und
jede AEAD-Nonce ist `[Byte; 12]` (Konvention nach RFC 8446 / RFC 9001). Falsch
dimensionierte Schlüssel oder Nonces sind ein **Typfehler**, keine
Laufzeitbedingung. Fehler durch Nonce-Wiederverwendung, die Krypto-APIs in
anderen Ökosystemen plagen, werden strukturell erschwert.

### 3. Konstante Zeit durch Konstruktion {#3-constant-time-by-construction-with-hardware-accel-for-perf}

Jedes Primitiv in dieser Schicht ist in reinem Verum implementiert und auf
Algorithmusebene für konstante Ausführungszeit ausgelegt:

- keine datenabhängigen Verzweigungen über geheime Daten;
- keine Speicherzugriffe, die durch geheime Bytes indiziert werden (mit der
  genannten Ausnahme von AES, das S-Box-Lookups nutzt — siehe
  [`cipher`](/de/docs/stdlib/security/cipher#side-channels));
- Iterationen mit fester Anzahl;
- zeitkonstante Vergleiche über
  [`core.subtle.constant_time.constant_time_eq`](/de/docs/stdlib/subtle).

Alle kryptografischen Algorithmen werden direkt über VBC und das native
LLVM-Lowering kompiliert, ohne externe C-Bibliotheken oder separate
Hardwarebeschleunigungs-Shims.

### 4. Produktionsorientiert, standardkonform {#4-production-first-standards-aligned}

Die Algorithmenstandards definieren das erwartete Verhalten und die
Testvektoren. Diese Vektoren in Verum zu erfüllen erfordert eine erfolgreiche
Ausführung der jeweiligen API und des Backends; bekannte Einschränkungen finden
Sie unter [Laufzeitstatus](#runtime-status).

- FIPS 180-4 (SHA-2-Familie)
- FIPS 197 (AES)
- NIST SP 800-38D (AES-GCM)
- NIST FIPS 203 / 204 / 205 (ML-KEM / ML-DSA / SLH-DSA Post-Quantum)
- RFC 2104 (HMAC), 4231 (HMAC-Testvektoren)
- RFC 5869 (HKDF)
- RFC 7748 (Curve25519 / X25519)
- RFC 8032 (Ed25519)
- RFC 8439 (ChaCha20-Poly1305)
- RFC 8446 (TLS 1.3), 9001 (QUIC), 9113 (HTTP/2)
- RFC 9381 (ECVRF — Verifiable Random Function)
- IETF draft-irtf-cfrg-bls-signature (BLS12-381-Signaturen + Schwellenwert-Aggregation)
- IETF draft-irtf-cfrg-pairing-friendly-curves (BLS12-381-Parameterfestlegung)
- BLAKE3-Spezifikation (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020)
- Halo2-Spezifikation (Zcash Foundation, baut auf Bowe / Grigg / Hopwood 2019 auf)
- Ben-Sasson et al. STARK + FRI (2018)

## Modulübersicht {#module-map}

Der Baum unten bildet `core/security/` exakt ab — jeder Dateiname ist mit
einer eigenen Dokumentationsseite verknüpft.

```
# Digests, MACs, Entropie und zeitkonstante Primitive befinden sich NICHT hier:
# sie sind Berechnungen über Bytes, hängen allein von `core` ab und liegen
# unterhalb dieses Moduls, sodass ein Bloom-Filter einen Hash erhalten kann,
# ohne vom Krypto-Stack abzuhängen.
#
#   core/hash/    — Prüfsumme / schnell / Krypto / Legacy  (siehe: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                         (siehe: stdlib/mac)
#   core/random/  — sicher vs. deterministisch             (siehe: stdlib/random)
#   core/subtle/  — zeitkonstanter Vergleich, Nullung      (siehe: stdlib/subtle)
#
# Was unten bleibt, ist das, was tatsächlich über Vertrauen schließt.

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — Blockchiffre AES-128 / AES-256
│   └── chacha20.vr     — Stromchiffre ChaCha20
├── aead/
│   ├── aes_gcm.vr      — AEAD AES-128-GCM / AES-256-GCM
│   └── chacha20_poly1305.vr — AEAD ChaCha20-Poly1305
├── ecc/
│   ├── ed25519.vr      — Ed25519-Signaturen (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381-Pairing-Kurve, Schwellenwert- + aggregierte Signaturen
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 Parametersätze
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (Plonk-artig über BLS12-381)
│   │   ├── circuit.vr  —   Schaltkreis-DSL (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   universelles SRS + Zeremonie
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (PQ-sicher, transparentes Setup)
│       ├── air.vr      —   AIR-DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE-URI-Parsing
│   ├── svid.vr         — X.509-SVID- + JWT-SVID-Typen
│   └── workload_api.vr — SPIRE-Client
├── secrets/
│   ├── core_protocol.vr — Secrets-Backend-Abstraktion
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — Laufzeit-Klassifikations-Tags
└── regions.vr          — Regionbasierte Isolation
```

## Dokumentationsübersicht {#documentation-map}

### Kryptografische Primitive {#cryptographic-primitives}

- [**`kdf`**](/de/docs/stdlib/security/kdf) — HKDF (Extract/Expand)
- [**`cipher`**](/de/docs/stdlib/security/cipher) — AES, ChaCha20
- [**`aead`**](/de/docs/stdlib/security/aead) — AES-GCM, ChaCha20-Poly1305
- [**`ecc`**](/de/docs/stdlib/security/ecc) — Ed25519, P-256, X25519, ECVRF (RFC 9381), BLS12-381 (Pairing + Schwellenwertsignaturen)
- [**`pq`**](/de/docs/stdlib/security/pq) — ML-KEM, ML-DSA, SPHINCS+ Post-Quantum
- [**`zk`**](/de/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) und STARK + FRI (PQ-sicher)

### Unterhalb dieses Moduls — Byte-Primitive, keine Sicherheitsrichtlinie {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/de/docs/stdlib/hash) — Digests nach Garantie gruppiert: Prüfsumme / schnell / Krypto / Legacy
- [**`core.mac`**](/de/docs/stdlib/mac) — HMAC-SHA-Familie + Poly1305
- [**`core.random`**](/de/docs/stdlib/random) — sicher (CSPRNG) vs. deterministisch (reproduzierbar)
- [**`core.subtle`**](/de/docs/stdlib/subtle) — zeitkonstanter Vergleich, Nullung

### Identität, Secrets, Richtlinien {#identity-secrets-policy}

- [**`spiffe`**](/de/docs/stdlib/security/spiffe) — Workload-Identität (SPIFFE/SPIRE)
- [**`secrets`**](/de/docs/stdlib/security/secrets) — Cloud- / Vault-Secret-Backends
- [**`labels`**](/de/docs/stdlib/security/labels) — Laufzeit-Tags und Flussvergleiche
- [**`regions`**](/de/docs/stdlib/security/regions) — regionbasierte Isolation
- [**`capabilities`**](/de/docs/stdlib/security/capabilities) — Capability-Einschränkungen und Annotationsbegrenzungen

## Abdeckung von TLS 1.3 / QUIC Cipher-Suites {#tls-1-3-quic-cipher-suite-coverage}

Diese Matrix ist die konkrete Rechtfertigung für den Anspruch der „einzigen
horizontalen Schicht“. Jede TLS-1.3-Cipher-Suite, die QUIC aushandelt, ist
allein mit Modulen aus diesem Teilbaum implementierbar.

| Cipher-Suite | Hash | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/de/docs/stdlib/hash) | [`hkdf_sha256`](/de/docs/stdlib/security/kdf) | [`aes_gcm-128`](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/de/docs/stdlib/hash) | [`hkdf_sha384`](/de/docs/stdlib/security/kdf) | [`aes_gcm-256`](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/de/docs/stdlib/hash) | [`hkdf_sha256`](/de/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/de/docs/stdlib/security/aead) | [`x25519`](/de/docs/stdlib/security/ecc) |
| `X25519MLKEM768` (PQ-Hybrid) | — | — | — | [`x25519`](/de/docs/stdlib/security/ecc) + [`ml_kem-768`](/de/docs/stdlib/security/pq) |

:::caution{title="Was diese Matrix behauptet und was nicht"}

`X25519`, `ML-KEM`, `ML-DSA`, `SLH-DSA`, `BLS12-381`, `Halo2` und `STARK`
sind in reinem Verum ohne externe C-Shims und ohne unregistrierte Intrinsics
implementiert. Durchgängige Protokollkonformität erfordert weiterhin eine
separate Validierung je Algorithmus und Ausführungsstufe; siehe die
untenstehende Tabelle für den aktuellen Stufenstatus je Primitiv.

:::

## Bedrohungsmodell und was die Schicht NICHT abdeckt {#threat-model-and-what-the-layer-does-not-cover}

- **Endpunkt-Kompromittierung.** Wenn der Prozess kompromittiert wurde,
  verhindert nichts in dieser Bibliothek den Schlüsseldiebstahl. Verwenden Sie
  für hochwertige Schlüssel hardwaregestützte Schlüsselspeicher (Plattform-KMS,
  HSM über [`secrets`](/de/docs/stdlib/security/secrets)).

- **Physische Seitenkanäle.** Leistungsanalyse, elektromagnetische Abstrahlung
  und akustische Angriffe liegen außerhalb des Geltungsbereichs. Wenn Sie
  Widerstandsfähigkeit dagegen benötigen, führen Sie Ihre Secrets in einem TEE
  aus (Intel SGX / TDX, AMD SEV-SNP, ARM CCA). Die Zeitkonstanz-Disziplin der
  Bibliothek schützt ausschließlich vor *Timing*-Seitenkanälen.

- **Kryptanalytische Brüche.** Wenn ein Primitiv gebrochen wird, besteht die
  Gegenmaßnahme der Bibliothek darin, im nächsten Release per Compile-Zeit-Warnung
  eine Missbilligung (Deprecation) zu markieren und einen Migrationspfad
  bereitzustellen. Nachgelagerte Protokolle mit öffentlichen Konfigurationen
  (TLS-1.3-Cipher-Suite-Aushandlung) entfernen das gebrochene Primitiv aus
  ihren Standardwerten und belassen es unter einem expliziten Opt-in-Flag
  verfügbar.

- **Fehlgebrauch von Einmalschlüsseln.** Die Sicherheit von Poly1305 hängt
  davon ab, dass der MAC-Schlüssel **genau einmal** verwendet wird. Die
  [`aead`](/de/docs/stdlib/security/aead)-Konstruktion leitet für jede
  Nachricht einen frischen Poly1305-Schlüssel aus ChaCha20 ab — folgen Sie
  demselben Muster, wenn Sie ein maßgeschneidertes Schema entwerfen.

- **Schwacher RNG.** Alle Zufallszahlen in dieser Bibliothek stammen vom
  Plattform-CSPRNG (`getrandom(2)`, `arc4random_buf`, `BCryptGenRandom`).
  Führen Sie KEINE eigenen „Zufallsbytes“ zu, sofern sie nicht aus einem
  auditierten CSPRNG stammen.

## Beziehung zu anderen Verum-Dokumenten {#relationship-to-other-verum-docs}

- **[guides/security](/de/docs/guides/security)** — der übergeordnete
  Praxisleitfaden: was Verum durch Konstruktion verhindert und was Disziplin
  der Programmierer erfordert.
- **[language/cbgr](/de/docs/language/cbgr)** — Speichersicherheit.
- **[verification/contracts](/de/docs/verification/contracts)** — formale
  Verträge auf Kryptofunktionen (zeitkonstante Verfeinerung, Invarianten zur
  Nicht-Wiederverwendung von Nonces in Arbeit).
- **[stdlib/net](/de/docs/stdlib/net)** — TLS-1.3-Record-Schicht, QUIC und
  HTTP/3 nutzen alle die hiesigen Primitive.

## Laufzeitstatus {#runtime-status}

| Primitiv | Status | Hinweise |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | Teilweise | Implementierungen in reinem Verum; `Sha256.digest` stimmt im Interpreter mit FIPS-180-4-Testvektoren überein. Die native AOT-Digest-Ausführung weist weiterhin Einschränkungen bei der Darstellung fester Arrays auf und erfordert eine separate Validierung je Algorithmus; siehe [`core.hash`](/de/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests). |
| SHA-3 / SHAKE | Reines Verum | Keccak-f[1600]-Sponge in reinem Verum mit Unterstützung für SHA3-256/384/512 und SHAKE128/256 (gemeinsam genutzt mit ML-KEM, ML-DSA und SLH-DSA). |
| SHA-1 (Legacy) | Interpreter | Reines Verum; stimmt im Interpreter mit bekannten Antwortvektoren überein (`abc` → `a9993e36…`); die native AOT-Ausführung bleibt durch das Lowering fester Byte-Array-Felder eingeschränkt. |
| BLAKE3 | Interpreter | Reines Verum; stimmt im Interpreter mit bekannten Antwortvektoren überein (`abc` → `6437b3ac…`); die native AOT-Ausführung bleibt durch das Lowering fester Byte-Array-Felder eingeschränkt. |
| HMAC-SHA-{256,384,512} | Teilweise | Reines Verum; `hmac_sha256` besteht die RFC-4231-Testvektoren im Interpreter; die native AOT-Ausführung erfordert separate Validierung. Siehe [HMAC](/de/docs/stdlib/mac#hmac). |
| HKDF-SHA-{256,384,512} | Teilweise | Reines Verum; `hkdf_sha256` läuft Ende-zu-Ende im Interpreter; die native AOT-Ausführung erfordert separate Validierung. Siehe [HKDF](/de/docs/stdlib/security/kdf). |
| AES-128 (Blockchiffre) | Beide Stufen | Referenzimplementierung in reinem Verum, gegen den FIPS-197-Vektor C.1 auf Tier 0 und im Tier-1-AOT verifiziert (Schlüssel `2b7e151628aed2a6abf7158809cf4f3c`, Klartext `3243f6a8885a308d313198a2e0370734`, Geheimtext `3925841d02dc09fbdc118597196a0b32`). |
| AES-256 (Blockchiffre) | Beide Stufen | Implementierung in reinem Verum, gegen den FIPS-197-Vektor C.3 auf Tier 0 und im Tier-1-AOT verifiziert (Schlüssel `000102…1f`, Klartext `00112233445566778899aabbccddeeff`, Geheimtext `8ea2b7ca516745bfeafc49904b496089`). |
| AES-GCM | Interpreter | Der von TLS/QUIC genutzte 12-Byte-IV-Pfad besteht im Interpreter. Natives AOT stürzt derzeit in `gcm_encrypt_common` ab, wenn der GHASH-Unterschlüssel über eine Referenz auf ein gepacktes Byte-Array-Feld gelesen wird. |
| ChaCha20 | Interpreter | RFC-8439-Chiffre in reinem Verum, im Interpreter verifiziert; natives AOT stürzt derzeit beim Indizieren des zurückgegebenen gepackten `[Byte; 64]`-Blocks ab. |
| Poly1305 | Interpreter | 5 × 26-Bit-Limbs im Interpreter verifiziert; natives AOT stürzt derzeit beim Lesen des gepackten `[Byte; N]`-Pufferfelds innerhalb von `Poly1305.update` ab. |
| ChaCha20-Poly1305 AEAD | Interpreter | RFC-8439-AEAD in reinem Verum, im Interpreter verifiziert; natives AOT teilt die oben genannte Einschränkung beim Lowering gepackter Arrays von ChaCha20 und Poly1305. |
| X25519 | Interpreter | Ableitung öffentlicher Schlüssel und Schlüsselvereinbarung reproduzieren die RFC-7748-Vektoren aus Quellcode und serialisiertem Bytecode. Die native Skalaroperation implementiert die Montgomery-Leiter; native Builds öffentlicher Methoden können weiterhin auf Grenzen beim Fixed-Array-Lowering stoßen. |
| ML-KEM | Reines Verum | FIPS 203 ML-KEM-512 / 768 / 1024 in reinem Verum (`core/security/pq/ml_kem.vr`) über SHA-3 / SHAKE mit NTT-Arithmetik und Entkapselung mit impliziter Zurückweisung implementiert. |
| ML-DSA | Reines Verum | FIPS 204 ML-DSA-44 / 65 / 87 in reinem Verum (`core/security/pq/ml_dsa.vr`) mit Hedged-Signieren und Verifikation implementiert. |
| SLH-DSA (SPHINCS+) | Reines Verum | FIPS 205, alle 12 Parametersätze (SHA-2 und SHAKE, `s`/`f`), in reinem Verum (`core/security/pq/sphincs_plus.vr`) mit iterativem Treehash implementiert. |
| BLS12-381 | Reines Verum | CIOS-Montgomery-Arithmetik mit 32-Bit-Limbs, Erweiterungsturm `F_{p^2} -> F_{p^6} -> F_{p^12}`, Punktdekompression, Optimal-Ate-Pairing, Multi-Pairing, Bilinearität, RFC-9380-SSWU-Hash-to-Curve, IETF-Entwurf-05-Signaturen, Aggregation und Shamir-Schwellenwertkombination (`core/security/ecc/bls12_381.vr`); läuft nativ in Tier 1 AOT und Tier 0 ohne libc außerhalb der dokumentierten Betriebssystem-ABI. |
| Halo2 + KZG10 & STARK + FRI | Reines Verum | Plonkish- + KZG10-Engine in reinem Verum über BLS12-381 (`core/security/zk/halo2/engine.vr`) und STARK- + FRI-Engine über Goldilocks-/BabyBear-/Mersenne31-/benutzerdefinierte Körper (`core/security/zk/stark/engine.vr`). |
| Ed25519 | Reines Verum | RFC-8032-Signaturen in `core/security/ecc/ed25519.vr` (gemeinsam mit ECVRF genutzt). |
| P-256 (ECDSA + ECDHE) | Reines Verum | FIPS-186-4-NIST-P-256-Kurvenarithmetik, ECDH und ECDSA in `core/security/ecc/p256.vr`. |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | Reines Verum | Verifikation (`core/security/sig/rsa.vr`) und OAEP-Verschlüsselung (`core/security/encrypt/rsa_oaep.vr`) in reinem Verum. |
| AES-GCM-SIV | Teilweise | Gegen Nonce-Fehlgebrauch resistentes AEAD. |

## Zitierweise {#citations}

Wenn Sie diese Bibliothek in einem Paper oder Audit-Bericht zitieren, verwenden Sie:

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

Die Implementierungen orientieren sich an:

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001

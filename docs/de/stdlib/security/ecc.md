---
sidebar_position: 7
title: "ecc — Elliptische-Kurven-Kryptografie"
description: "Ed25519-Signaturen, X25519-ECDH, NIST-P-256-ECDSA/ECDH, ECVRF (RFC 9381) und pairingfreundliche BLS12-381-Schwellenwertsignaturen."
status: unverified
status_detail: "Ring 1.5 (Byte-Primitiv). Reine Verum-Implementierungen für Ed25519, NIST P-256, X25519, ECVRF und BLS12-381. Die Konformitätssuiten unter core-tests/security/ecc/* bleiben im Inventar unverifiziert; X25519 reproduziert RFC-7748-Vektoren unter dem Interpreter, und BLS12-381 läuft nativ in Stufe-1-AOT."
locale: "de"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/de/docs/stdlib/security/ecc"
---

# `core.security.ecc` — Elliptische-Kurven-Kryptografie {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — Elliptische-Kurven-Signaturen, Schlüsselaustausch, VRF und Pairings in reinem Verum**

:::info{title="Kurvenimplementierungen in reinem Verum"}

`core.security.ecc` liefert reine Verum-Implementierungen für **Ed25519** (RFC 8032),
**NIST P-256** (FIPS 186-5), **ECVRF** (RFC 9381) und **BLS12-381**
(IETF-Entwurf-05-Signaturen, Pairings und Schwellenwertaggregation) sowie **X25519**
(RFC 7748), gestützt auf das registrierte VBC-Intrinsic `verum.x25519.scalar_mult`,
ohne C/C++-Shims und ohne unregistrierte Intrinsics. Punktdekompression,
Optimal-Ate-Pairing, Multi-Pairing und Bilinearität von BLS12-381 in reinem
Verum laufen nativ in Stufe-1-AOT ohne libc außerhalb der dokumentierten
Betriebssystem-ABI.

:::

Das Modul deklariert fünf Kurvenschnittstellen.

| Primitiv | Kurve | Anwendungsfall |
|---|---|---|
| **`ed25519`** | Edwards25519 | Modernes Standard-Signaturverfahren — SSH, Signal, WireGuard, moderne TLS-1.3-Zertifikate, EdDSA-JWTs. Kompakt (32 B pk / 64 B sig), schnell, deterministisch. |
| **`x25519`** | Curve25519 (Montgomery) | Standard-ECDH-Primitiv — TLS-1.3-/QUIC-Schlüsselaustausch, X3DH-ähnliche Triple-DH-Abläufe. Kombiniert mit `pq.ml_kem` für das PQ-hybride `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | FIPS-validierte Deployments, JWS ES256, TLS-ECDSA-Suites. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Verifiable Random Function — Leader-Wahl, Sortition, Lotterie, NSEC5. Verwendet das Ed25519-Schlüsselpaar wieder. |
| **`bls12_381`** | BLS12-381 (pairingfreundlich) | Schwellenwert-, Multi- und aggregierte Signaturen, ZK-Pairing-Backend (Halo2 / KZG10). Eingesetzt von Eth2 PoS, Drand, Filecoin, Zcash Sapling, Algorand Compact Certs, Chia. |

## Schnellstart {#quick-start}

Leiten Sie einen öffentlichen Ed25519-Schlüssel aus einem 32-Byte-Seed ab, signieren Sie eine Nachricht deterministisch gemäß RFC 8032 und prüfen Sie, dass Manipulationen die Authentifizierung fehlschlagen lassen:

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` implementiert deterministisches Ed25519-Signieren
und strikte Verifikation gemäß RFC 8032 §5.1.7 in reinem Verum über
GF(2^255 − 19). Es ist das moderne Standard-Signaturverfahren für SSH, JWT
(`EdDSA`), COSE, X.509-Zertifikate und Release-Signaturen.

### API-Oberfläche {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| Element | Signatur | Hinweise |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | Bezieht 32 Bytes aus `core.random.secure` |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | Deterministische Public-Key-Ableitung (`SHA-512(seed)`, Clamping, `s * B`) |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | Slice-Eingaben werden auf exakt 32 Byte Seed-Länge geprüft |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | Deterministisches Signieren nach RFC 8032 §5.1.6 (kein RNG zur Signierzeit) |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | Slice-basiertes Signieren mit Rückgabe als festes Array oder `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | Strikte Verifikation nach RFC 8032 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | Slice-basierte strikte Verifikation |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | Erzeugt das 64-Byte-Interop-Layout `seed \|\| public_key` |

### Strikte Validierungssemantik {#strict-validation-semantics}

`verify` und `verify_slices` lehnen nicht-kanonische Kodierungen und Punkte
kleiner Ordnung ab, bevor sie die Signaturgleichung prüfen:

- Skalar `S >= L` liefert `Ed25519Error.Malformed`.
- Eine nicht-kanonische komprimierte Kodierung des öffentlichen Schlüssels oder
  von `R` sowie jeder öffentliche Schlüssel bzw. jedes `R` kleiner Ordnung
  liefert `Ed25519Error.Malformed`.
- Eine nicht passende Signatur liefert das wertblinde
  `Ed25519Error.VerificationFailed` (ohne interne Details preiszugeben).

### Schnellbeispiel — Ed25519-Signatur und -Verifikation {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` implementiert NIST P-256 (`secp256r1`) in reinem
Verum mit 8×32-Bit-CIOS-Montgomery-Arithmetik, vollständiger projektiver
Addition nach Renes–Costello–Batina, deterministischem ECDSA-Signieren gemäß
RFC 6979, nicht-deterministischem ECDSA-Signieren, ECDH-Schlüsselaustausch und
ASN.1-DER-`ECDSA-Sig-Value`-Konvertierung für X.509 / TLS / Sigstore.

### API-Oberfläche {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B komprimiert oder 65 B unkomprimiert SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // feste Breite r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| Kategorie | Methoden auf `P256` / `P256PublicKey` | Hinweise |
|---|---|---|
| Schlüsselerzeugung & Import | `P256.generate_private_key()`, `P256.private_key_from_bytes(&[Byte; 32])`, `P256.public_key(&[Byte; 32])`, `P256.public_key_from_sk_slice(&[Byte])`, `P256.public_key_from_bytes(&[Byte])`, `P256PublicKey.into_bytes(self)` | Prüft private Skalare in `[1, n - 1]` und weist SEC-1-Punkte außerhalb der Kurve oder im Unendlichen ab; `public_key` erzeugt 65 Byte unkomprimiertes SEC 1 (`0x04 \|\| x \|\| y`) |
| ECDH-Schlüsselaustausch | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`, `P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | Liefert die 32-Byte-Big-Endian-`x`-Koordinate des gemeinsamen Geheimnisses; vor symmetrischer Nutzung durch HKDF leiten |
| Deterministisches ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`, `P256.sign_slices(&[Byte], &[Byte])`, `P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`, `P256.sign_prehashed_slices(&[Byte], &[Byte])` | Leitet Nonce `k` deterministisch via HMAC-SHA-256 DRBG ab (schließt Schlüsselwiederherstellung durch Nonce-Wiederverwendung aus) |
| Randomisiertes ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`, `P256.sign_random_slices(&[Byte], &[Byte])` | Bezieht frische CSPRNG-Nonce `k` je Signatur |
| ECDSA-Verifikation | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`, `P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`, `P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`, `P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | Strikte Bereichsprüfungen nach FIPS 186-5 §6.4.2 (`r, s` in `[1, n - 1]`) und wertblindes `VerificationFailed` |
| ASN.1-DER-Interop | `P256.signature_to_der(&[Byte; 64])`, `P256.signature_to_der_slice(&[Byte])`, `P256.signature_from_der(&[Byte])`, `P256.signature_from_der_bytes(&[Byte])` | Konvertiert zwischen fester Breite `r \|\| s` und striktem DER `SEQUENCE { INTEGER r, INTEGER s }` (RFC 3279 §2.2.3) |

### Schnellbeispiel — P-256-ECDSA, DER-Kodierung und ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // Deterministisches RFC-6979-ECDSA + DER-Roundtrip für X.509 / TLS
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH-Schlüsselaustausch
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### Was ist ECDH und warum brauchen wir es? {#what-is-ecdh-and-why-do-we-need-it}

Zwei Parteien wollen sich auf ein gemeinsames Geheimnis einigen, ohne es
jemals über die Leitung zu senden. Klassische Lösung:
[Diffie–Hellman-Schlüsselaustausch](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← zufällig                      b  ← zufällig
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Beide erhalten S = g^(ab)
```

Ein Angreifer, der die Leitung abhört, sieht `A` und `B`, müsste aber zur
Ableitung von `S` den Wert `a` aus `g^a` berechnen (das
**Diskrete-Logarithmus-Problem**, das als schwer gilt).

Die Diffie-Hellman-Konstruktion funktioniert in jeder Gruppe, in der der
diskrete Logarithmus schwer ist. **Elliptic-Curve Diffie-Hellman** (ECDH)
verwendet eine Gruppe von Punkten auf einer elliptischen Kurve statt ganzer
Zahlen modulo einer Primzahl — kleinere Schlüssel bei gleichem
Sicherheitsniveau (32 Byte gegenüber ~400 Byte).

### Warum Curve25519? {#why-curve25519}

Daniel J. Bernstein entwarf Curve25519 im Jahr 2005 mit einigen brillanten
Entscheidungen, die sie heute zur am weitesten verbreiteten ECC-Kurve machen:

1. **Gleichung:** `y^2 = x^3 + 486662 x^2 + x` über dem Primkörper
   `2^255 - 19` (daher „25519“).
2. **Montgomery-Form + Montgomery-Leiter** — die dominante
   Algorithmusstruktur läuft von Natur aus in konstanter Zeit, ohne
   Verzweigungen. Keine besondere Vorsicht nötig, um Timing-Seitenkanäle zu
   vermeiden.
3. **Alle Skalare sind gültig** — keine Notwendigkeit zu prüfen, ob ein
   zufälliger 32-Byte-Skalar im gültigen Bereich liegt. Einfach clampen und
   los.
4. **Keine Untergruppenangriffe auf Primzahlordnung** — Punkte kleiner
   Untergruppen sind genau die „Low-Order-Punkte“, die auf das
   All-Zero-Shared-Secret abbilden, dessen Ablehnung RFC 8446 / RFC 7748
   empfehlen (was unsere Bibliothek automatisch übernimmt).
5. **Schnell in Software.** ~50–100× schneller als P-256 oder P-384 ohne
   Hardware-Beschleunigung. Ideal für Mobilgeräte und Embedded.

Verbreitung: TLS-1.3-Standard (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — im Grunde
jedes moderne Sicherheitsprotokoll.

### Post-Quanten-Kontext {#post-quantum-context}

Klassisches ECDH fällt dem Shor-Algorithmus auf einem Quantencomputer zum
Opfer. Die heutige PQ-hybride Lösung in TLS 1.3 / QUIC ist der
**kombinierte** Schlüsselaustausch `X25519MLKEM768` (Chrome 131+,
Cloudflare ~36 % des HTTPS-Traffics, Apple iMessage): X25519 UND ML-KEM-768
gleichzeitig ausführen und anschließend beide gemeinsamen Geheimnisse per KDF
verbinden. Der Austausch ist sicher, wenn EINES von beiden sicher ist — eine
doppelte Absicherung sowohl gegen klassische Brüche von ML-KEM als auch
gegen Quantenangriffe auf ECDH.

Eine hybride Konstruktion benötigt sowohl die X25519-Skalarmultiplikation
als auch die ML-KEM-Schlüsselkapselung. Verum deklariert die beiden
Schnittstellen getrennt. [ML-KEM-Referenz](/de/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Typen
    X25519SecretKey,        // [Byte; 32] — geclampter Skalar
    X25519PublicKey,        // [Byte; 32] — u-Koordinate
    X25519SharedSecret,     // [Byte; 32] — Ergebnis des DH-Austauschs
    X25519Error,
    // Größen
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — Basispunkt nach RFC 7748 (u=9)
    // Operationen
    X25519,                 // Namensraum-Typ
};

public type X25519Error is
    | AllZeroOutput         // Gegenstelle hat einen Low-Order-Punkt gesendet (Angriff!)
    | BackendNotReady;      // Intrinsic-Backend fehlt (Build-Fehler)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Alle drei 32-Byte-Typen sind semantische Typaliase für `[Byte; 32]`, die
geheime Schlüssel, öffentliche Schlüssel und gemeinsame Geheimnisse in
API-Signaturen klar unterscheiden.

## Schnellstart — vollständiger ECDH-Austausch {#quick-start-full-ecdh-exchange}

### Beide Seiten einrichten {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice (lokal)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (lokal)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Leitungsaustausch: Alice sendet alice_pk an Bob, Bob sendet bob_pk an Alice ---

// Alice berechnet das gemeinsame Geheimnis
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob berechnet das gemeinsame Geheimnis
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Verwendung des gemeinsamen Geheimnisses — immer über HKDF {#using-the-shared-secret-always-via-hkdf}

Das rohe gemeinsame Geheimnis ist **nicht** sicher für die direkte
Verwendung als AEAD-Schlüssel. Führen Sie es immer durch HKDF, um
gleichverteilte Sitzungsschlüssel zu erhalten:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... mac_key, nonce_iv analog ableiten ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Dies ist die Grundform der TLS-1.3-Kette „early secret“ → „handshake
secret“ → „master secret“.

### Deterministische Testvektoren {#deterministic-test-vectors}

Für reproduzierbare Tests übergeben Sie direkt einen geclampten Skalar:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes wendet das Clamping automatisch an
```

Dies ist der `alice`-Skalar aus RFC 7748 §6.1; kombinieren Sie ihn mit Bobs
Skalar aus demselben RFC für deterministische Round-Trip-Tests.

---

## Algorithmusdetails — für Profis {#algorithm-details-for-professionals}

### Skalar-Clamping (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 verlangt, dass Skalare Folgendes erfüllen:

```
scalar[0]  &= 248     // die untersten 3 Bits löschen
scalar[31] &= 127     // das oberste Bit löschen
scalar[31] |=  64     // das zweithöchste Bit setzen
```

Auswirkungen:

1. Das oberste Bit ist fixiert → die Iterationszahl der Montgomery-Leiter ist
   unabhängig vom geheimen Skalar konstant. Entscheidend für konstante
   Laufzeit.
2. Das Löschen der untersten 3 Bits stellt sicher, dass der Skalar ein
   Vielfaches des Kofaktors (8) ist → entfernt jeden Beitrag der
   Twist-Komponente kleiner Ordnung.
3. Das Setzen von Bit 254 stellt sicher, dass Skalare ≥ 2^254 sind → wehrt
   eine Klasse von Angriffen auf schwache Skalare ab.

Unsere Funktionen `secret_key_from_bytes` und `generate_secret_key` wenden
dieses Clamping automatisch an. Aufrufer sehen niemals einen ungeclampten
Skalar.

### Montgomery-Leiter (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Die Skalarmultiplikation `k * P` auf einer Montgomery-Kurve verwendet die
**Montgomery-Leiter**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

In der Praxis verwenden Implementierungen einen **bedingten Tausch**
(`cswap`), um beide Zweige zu einem einzigen Konstantzeit-Codepfad zu
vereinheitlichen. Dadurch ist Curve25519 bekanntermaßen leicht sicher zu
implementieren.

Die X25519-API delegiert die Skalarmultiplikation auf Curve25519 an
`verum.x25519.scalar_mult`, die in der VBC-Intrinsic-Registry registriert ist
und sowohl die Ableitung öffentlicher Schlüssel als auch ECDH bereitstellt.

### Basispunkt {#base-point}

Der Basispunkt nach RFC 7748 ist `u = 9`. Die Berechnung von
`public_key(sk)` führt die Leiter auf dem Basispunkt aus:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G auf Curve25519   # in Montgomery-Darstellung
```

`BASE_POINT` ist öffentlich als `[Byte; 32]` (Little-Endian-Darstellung
von 9) exponiert, für alle, die `sk * G` explizit berechnen müssen — z. B.
bei der Batch-Verifizierung mehrerer öffentlicher Schlüssel.

### Ablehnung von All-Zero-Ausgaben {#all-zero-output-rejection}

Sendet die Gegenstelle einen „Low-Order-Punkt“ (einen der 12 Punkte
kleiner Ordnung auf Curve25519), ist das gemeinsame Geheimnis `sk * peer_pk`
**der All-Zero-Punkt**. Dies kann passieren:

- **Versehentlich** — fehlerhafte Implementierungen, die ungültige Schlüssel
  erzeugen.
- **Böswillig** — in bestimmten Angriffsszenarien auf TLS-Handshakes
  ermöglicht ein `all-zero shared secret` dem Angreifer, die
  Sitzungsschlüssel auf einen bekannten Wert zu zwingen.

RFC 8446 §7.4.2 und RFC 7748 §6.1 schreiben beide die Ablehnung von
All-Zero-Shared-Secrets vor. Verums `diffie_hellman` übernimmt dies
automatisch und gibt `Result.Err(X25519Error.AllZeroOutput)` zurück. Aufrufer
sollten diesen Fehler als fatalen Handshake-Fehlschlag behandeln.

### Größen und Konvertierungen {#sizes-and-conversions}

Alle drei Typen sind auf der Leitung `[Byte; 32]`:

- **Geheimer Schlüssel**: geclampter Skalar, Little-Endian-Bytes. Niemals
  preisgeben.
- **Öffentlicher Schlüssel**: u-Koordinate (Montgomery-X) von `sk * G`. Kann
  im Klartext gesendet werden.
- **Gemeinsames Geheimnis**: u-Koordinate von `sk * peer_pk`. Vor Verwendung
  durch HKDF leiten.

### Kontributorische Eigenschaft — warum `AllZeroOutput` wichtig ist {#contributory-property-why-allzerooutput-matters}

RFC 7748 legt fest, dass `X25519(k, u)` die u-Koordinate von `k * u`
**ist**. Es legt NICHT fest, ob diese für „degenerierte“ u-Werte abgelehnt
werden sollte. Der RFC bezeichnet diese Wahl als „contributory“ versus
„non-contributory“:

- **Kontributorisch** (wie bei TLS 1.3 / QUIC): die All-Zero-Ausgabe
  ablehnen. Erfordert, dass beide Parteien nicht-trivial zum Geheimnis
  beitragen.
- **Nicht-kontributorisch** (wie bei Signal): die All-Zero-Ausgabe
  akzeptieren und weitere Schlüssel daraus ableiten. Dies erlaubt es einem
  Teilnehmer, das gemeinsame Geheimnis einseitig festzulegen.

Wir wählen standardmäßig kontributorisch, da TLS 1.3 genau das benötigt.
Wenn Sie nicht-kontributorisches Verhalten brauchen (Signal, manche
X3DH-Varianten), fangen Sie `AllZeroOutput` ab und fahren Sie fort.

---

## Sicherheitsüberlegungen {#security-considerations}

`X25519.generate_secret_key()` füllt ein festes Array aus dem
Betriebssystem. Beide X25519-Konstruktoren für geheime Schlüssel löschen
die drei untersten Bits des ersten Bytes, löschen das oberste Bit des
letzten Bytes und setzen dessen zweithöchstes Bit. `X25519.diffie_hellman`
prüft alle 32 Bytes nach der Skalarmultiplikation und gibt bei einem
All-Zero-Ergebnis `X25519Error.AllZeroOutput` zurück.

### Was Sie selbst handhaben müssen {#what-you-must-handle}

- **Speicherung geheimer Schlüssel.** Geclampte 32-Byte-Skalare sind ebenso
  sensibel wie Langzeitschlüssel. Speichern Sie sie in einem sicheren
  Keystore; löschen Sie den Speicher beim Drop (siehe
  [`core.subtle`](/de/docs/stdlib/subtle) für `core.subtle.zeroize.secure_zero`).
- **Nachgelagerte KDF.** Verwenden Sie das rohe `X25519SharedSecret`
  niemals als AEAD-Schlüssel. Führen Sie es mit einem protokollspezifischen
  Salt und Info-Kontext durch HKDF (siehe
  [`kdf`](/de/docs/stdlib/security/kdf)).
- **Replay-Schutz.** ECDH allein verhindert keine Replay-Angriffe.
  Kombinieren Sie es mit einer Nonce oder Sequenznummer.
- **Authentifizierung.** Ephemer-ephemeres ECDH bietet Perfect Forward
  Secrecy, ABER keine Authentifizierung. Kombinieren Sie es mit Signaturen
  (Ed25519 oder ML-DSA), wenn Sie sicherstellen müssen, dass Sie mit der
  richtigen Gegenstelle sprechen.

### Low-Order-Punkt-Angriff im Detail {#low-order-point-attack-in-detail}

Wenn die Gegenstelle Folgendes sendet:

- Den Identitätspunkt (`u = 0`),
- Die `y`-Koordinate eines 2-, 4- oder 8-Torsionspunkts oder
- Eine von 9 spezifischen „Small-Order“-u-Koordinaten, die unter
  [Curve25519](https://cr.yp.to/ecdh.html) aufgeführt sind,

dann ergibt `sk * peer_pk` unabhängig von Ihrem geheimen Schlüssel immer
die Identität. Das bedeutet, dass das gemeinsame Geheimnis für jeden
Teilnehmer identisch ist — der Angreifer kennt es.

Unser `diffie_hellman` berechnet das Ergebnis, prüft es gegen das
All-Zero-Muster und gibt `AllZeroOutput` zurück, sodass der Handshake
sicher fehlschlägt.

### Unauthentifiziertes DH — die fehlende Hälfte {#unauthenticated-dh-the-missing-half}

X25519 bietet **Vertraulichkeit** (ein Angreifer kann das gemeinsame
Geheimnis nicht erfahren), aber KEINE **Authentifizierung** (ein Angreifer
könnte sich per Man-in-the-Middle als Gegenstelle ausgeben). Echte
Protokolle kombinieren ECDH mit:

- **Zertifikatssignierten ephemeren Schlüsseln** (TLS 1.3 mit
  `CertificateVerify`).
- **Vorab geteilten Identitätsschlüsseln** (Signal, Noise).
- **TOFU / Fingerprint-Verifizierung** (SSH `known-hosts`).

Das `X25519`-Primitiv allein ist nur eine Schicht eines größeren
Authentifizierungs-Stacks. Verwenden Sie es nicht nackt, es sei denn,
beide Seiten verfügen bereits über einen authentifizierten Kanal.

---

## Testvektoren — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Diese Werte stammen aus RFC 7748 und liefern die erwarteten Ergebnisse für
die Skalarmultiplikation. Die verfügbare Clamping-Operation kann separat
getestet werden.

---

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/ecc/ed25519.vr`   | Ed25519-Signaturen in reinem Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | NIST P-256 ECDH & ECDSA in reinem Verum (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 Montgomery-Ladder-ECDH (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI in reinem Verum gemäß RFC 9381 |
| `core/security/ecc/bls12_381.vr` | BLS12-381-Gruppenoperationen, Optimal-Ate-Pairing, IETF-Signaturen & Threshold in reinem Verum |

## Verwandte Module {#related-modules}

- [`core.security.pq.ml_kem`](/de/docs/stdlib/security/pq) — mit X25519
  für PQ-hybrides `X25519MLKEM768` kombinieren.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) — das
  gemeinsame Geheimnis immer über HKDF nachverarbeiten.
- [`core.subtle`](/de/docs/stdlib/subtle) — `core.subtle.zeroize.secure_zero` zum Löschen von
  Skalar-Speicher; `core.subtle.constant_time.constant_time_eq`, falls Sie öffentliche Schlüssel
  vergleichen.
- [`core.net.tls`](/de/docs/stdlib/net/tls/) — nutzt X25519 im
  `key_share` des TLS-1.3-Handshakes.

## Referenzen {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 `key_share`
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — Forschung zur Synthese verifizierter Körperarithmetik
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Recommendations for Discrete Logarithm-based Cryptography

---

## ECVRF — Verifiable Random Function (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

Eine VRF ist eine „verifizierbare“ pseudozufällige Funktion: Der Inhaber
des geheimen Schlüssels erzeugt für jede Eingabe eine eindeutige Ausgabe
sowie einen *Beweis* der Korrektheit; jeder mit dem öffentlichen Schlüssel
kann den Beweis prüfen. Die Ausgabe ist fälschungssicher und selbst relativ
zum öffentlichen Schlüssel pseudozufällig.

### Wo VRFs eingesetzt werden {#where-vrfs-are-used}

* **Faire Leader-Wahl** — Block-Proposer per VRF über einen Runden-Seed
  auswählen. Die Führungsrolle ist verifizierbar, aber nicht im Voraus
  vorhersagbar.
* **Sortition** in stake-gewichteten Komitees (Algorand, drand).
* **Anti-Enumeration in DNS** — NSEC5 nutzt VRF, um die Existenzmenge von
  Zoneneinträgen zu verbergen.
* **Lotterie / VRF-NFT-Verteilung** — nachweislich faire On-Chain-Zufälligkeit.

### Ciphersuite {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — Edwards25519-Gruppe +
SHA-512-Hash + Try-and-Increment Hash-to-Curve. Dies ist die von
`core.security.ecc.vrf` bereitgestellte Standard-ECVRF-Ciphersuite.

### Wire-Größen {#wire-sizes}

| Objekt | Größe |
|--------|------|
| Geheimer Schlüssel (= Ed25519-Seed) | 32 B |
| Öffentlicher Schlüssel | 32 B |
| Beweis π (Γ‖c‖s = 32+16+32) | 80 B |
| Ausgabe β (SHA-512 der kanonischen Γ-Kodierung) | 64 B |

### Schlüssel-Wiederverwendung mit Ed25519 {#key-reuse-with-ed25519}

Der 32-Byte-`sk` **ist** bitgenau der Ed25519-Seed; der 32-Byte-`pk`
**ist** bitgenau der öffentliche Ed25519-Schlüssel. Die Domänentrennung
erfolgt über das ECVRF-Suite-Tag (`0x03`), das jedem internen Hash
vorangestellt wird, sodass ein einzelner Kontoschlüssel ohne
protokollübergreifende Fälschungsgefahr für beide Protokolle dient
(RFC 9381 §3 billigt diese Doppelnutzung ausdrücklich).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Prove — deterministisch; gleiches (sk, alpha) → gleiches (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — pseudozufällig)

// Verify — Ablehnung im Strict-Modus (s ≥ L, Γ außerhalb der Kurve, Low-Order-pk)
// erscheint als typisierter VrfError.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Numerische Ziehung in [0, modulus) — verzerrungsfrei durch Rejection.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinismus {#determinism}

Wie beim Signieren mit Ed25519 ist `prove` bei ECVRF **vollständig
deterministisch**. Beim Beweisen wird keine frische Zufälligkeit benötigt.
Die deterministische Nonce wird gemäß RFC 9381 §5.4.2.2 über SHA-512 aus
`sk` und `alpha` abgeleitet.

### Referenzen {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG Draft-Historie — `draft-irtf-cfrg-vrf-15` (erratabereinigt in RFC 9381 überführt).

---

## BLS12-381 — pairingfreundliche Schwellenwertsignaturen {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 ist die pairingfreundliche elliptische Kurve, die von modernen
Protokollen eingesetzt wird, welche kurze Signaturen plus
Schwellenwert-/Aggregat-Komposition benötigen: Eth2 PoS, Drand, Filecoin,
Zcash Sapling/Orchard, Algorand Compact Certificates, Chia.

### Kurvenzusammenfassung {#curve-summary}

* Primkörper 𝔽_p mit p ≈ 2³⁸¹ (~128 Bit klassische Sicherheit).
* G1: Untergruppe von E(𝔽_p) von Primzahlordnung r ≈ 2²⁵⁵.
  Komprimierter Punkt: **48 B**.
* G2: Untergruppe von E'(𝔽_p²) derselben Ordnung r.
  Komprimierter Punkt: **96 B**.
* GT: r-te Einheitswurzeln in 𝔽_p¹². Zielgruppe des Pairings. **576 B**
  (12 × 48 B).
* Pairing e: G1 × G2 → GT (Optimal-Ate, ~64-Bit-Miller-Schleife).

### Zwei Ciphersuites {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1-Pubkey (48 B), G2-Sig (96 B) — Eth2-/Drand-Standard
    | MinSig;   // G2-Pubkey (96 B), G1-Sig (48 B) — Filecoin StorageMarket
```

Der IETF-Entwurf legt beide fest. `MinPk` ist kanonisch für
Schwellenwert- und Multi-Sig-Validator-BFT (jede moderne Validator-Set-Chain
nutzt es). `MinSig` ist kanonisch, wo einzelne Signaturen dominieren.

Das Mischen von Suites innerhalb eines Aggregats löst zur Laufzeit
`BlsError.AggregateMismatch` aus — die tragende Regel, die die meisten
Produktionsfehler bei BLS verhindert.

### API-Oberfläche {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Schlüsselerzeugung.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Signieren + Verifizieren.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Multi-Sig (alle signieren dasselbe m). PoP zuerst erforderlich.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Aggregate-Verify (jeder Unterzeichner hat eine eigene Nachricht).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` implementiert `Display`, `Debug`, `PartialEq` und `Eq` und
ermöglicht direkte Gleichheitszusicherungen (`==` / `!=`) sowie formatierte
Diagnosen über alle acht Fehlervarianten hinweg.

### Schwellenwert (t-aus-n Shamir) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// ≥ t Anteile zu einer vollständigen Signatur unter dem Gruppen-Public-Key kombinieren.
// Lagrange-Interpolation in 𝔽_r über eindeutige Share-IDs.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-Curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` und `G2Point.hash_to_curve(msg, dst)`
implementieren RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Die DST-Tags sind
gemäß IETF-Entwurf §4.2.3 durch `BlsCipherSuite.dst()` festgelegt.

### Implementierung in reinem Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` ist eine vollständige Implementierung in
**100 % reinem Verum** ohne FFI, ohne C/C++-Shims und ohne unregistrierte
Intrinsics:

- **Körper- und Turmarithmetik**: CIOS-Montgomery-Arithmetik mit 32-Bit-Limbs über `UInt64` (12 Limbs für `F_p`, 8 Limbs für `F_r`) sowie der vollständige Erweiterungsturm `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Gruppengesetze & Untergruppenprüfungen**: Vollständige projektive `E_1`-/`E_2`-Additionsformeln, schnelle `G1`-/`G2`-Untergruppenmitgliedschaftsprüfungen sowie RFC-9380-SSWU-Hash-to-Curve mit 11-Isogenie-/3-Isogenie-Abbildungen und Kofaktor-Bereinigung.
- **Pairings & Signaturen**: Optimal-Ate-Pairing (`pairing`) und Multi-Pairing (`multi_pairing`) mit optimaler finaler Exponentiation, BLS-Signieren/-Verifizieren gemäß IETF-Entwurf-05, Besitznachweise (`prove_possession` / `verify_possession`), Signatur- und Public-Key-Aggregation sowie `t`-aus-`n`-Shamir-Schwellenwertrekonstruktion (`threshold_combine`).
- **Native Ausführung in Stufe-1-AOT**: Punktdekompression (`G1Point.from_compressed` / `G2Point.from_compressed`), Optimal-Ate-Pairing, Multi-Pairing und Bilinearität laufen nativ sowohl in Stufe-1-AOT als auch in Stufe 0 — ohne libc außerhalb der dokumentierten Betriebssystem-ABI.

### Referenzen {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS Signatures
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381-Parameterfestlegung
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — Hashing to Elliptic Curves
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — Anti-Rogue-Key-Trick

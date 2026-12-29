---
sidebar_position: 8
title: "pq — Post-Quantum (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — Post-Quantum-KEM und -Signaturen."
status: partial
status_detail: "Ring 5 (Domain). Reine Verum-Implementierungen für FIPS 203 ML-KEM, FIPS 204 ML-DSA und FIPS 205 SLH-DSA; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} bestehen im Interpreter, während die native AOT-Parität separat nachverfolgt wird."
locale: "de"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/de/docs/stdlib/security/pq"
---

# `core.security.pq` — Post-Quantum-Kryptografie {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — NIST-Post-Quantum-Schlüsselkapselung und -Signaturen in reinem Verum**

:::info{title="Implementierung in reinem Verum"}

Alle drei NIST-Post-Quantum-Standards — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
und **SLH-DSA / SPHINCS+** (FIPS 205, alle 12 SHA-2- und SHAKE-Parametersätze) —
sind direkt in reinem Verum unter `core/security/pq/` über Verums
SHA-2-, SHA-3-, SHAKE- und CSPRNG-Module implementiert, ohne C/C++-Shims und
ohne unregistrierte Laufzeit-Intrinsics.

:::


## Schnellstart {#quick-start}

Führen Sie einen deterministischen FIPS-203-ML-KEM-768-Round-Trip aus Schlüsselgenerierung, Kapselung und Entkapselung in reinem Verum aus:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Warum Post-Quantum schon jetzt? {#why-post-quantum-now}

Klassische Public-Key-Kryptografie (RSA, ECDH, ECDSA) beruht auf der Härte
der Ganzzahlfaktorisierung und des diskreten Logarithmus. **Shors
Algorithmus**, ausgeführt auf einem hinreichend großen Quantencomputer, löst
beide Probleme in Polynomialzeit. Ein solcher Quantencomputer existiert heute
noch nicht, aber:

- „Jetzt aufzeichnen, später entschlüsseln“ (Record now, decrypt later) — ein
  Angreifer, der heutige TLS-Handshakes aufzeichnet, kann sie entschlüsseln,
  sobald ein Quantencomputer verfügbar ist. Daten mit langer
  Vertraulichkeitsdauer (Gesundheitsdaten, Staatsgeheimnisse) sind bereits
  *heute* gefährdet.
- Das NIST hat im August 2024 drei PQ-Standards finalisiert. Browser und große
  CDNs haben sie produktiv ausgerollt:
  - Chrome 131+ (standardmäßig `X25519MLKEM768`).
  - Cloudflare (breite Bereitstellung im HTTPS-Datenverkehr).
  - Apple iMessage (PQ3-Rollout).

Verum liefert alle drei im August 2024 finalisierten NIST-PQ-Standards aus:

| Standard | Zweck | Rolle |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, vormals Kyber) | Schlüsselkapselungsmechanismus (KEM) | Ersatz für klassisches ECDH / Hybrid |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, vormals Dilithium) | Digitale Signatur | Ersatz für klassisches RSA / ECDSA |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, vormals SPHINCS+) | Digitale Signatur | Absicherung gegen Brüche der algebraischen Struktur von ML-DSA — die Sicherheit beruht allein auf der Kollisionsresistenz der Hashfunktion |

## Wann benötige ich PQ-Kryptografie? {#when-do-i-need-pq-crypto}

Ab sofort für Protokolle, die Schutz gegen „Harvest-now-decrypt-later“
benötigen: setzen Sie einen **hybriden** Schlüsselaustausch aus
`X25519 + ML-KEM-768` mithilfe von `core.security.ecc.x25519`,
`core.security.pq.ml_kem` und `core.security.kdf.hkdf` zusammen (Hinweis:
`core.net.tls` / `core.net.tls13` handelt derzeit klassisches `X25519` und
`Secp256r1` aus und bindet `X25519MLKEM768` noch nicht in
TLS-1.3-Handshakes ein).

Hybrid bedeutet: X25519 UND ML-KEM-768 gleichzeitig ausführen und die beiden
gemeinsamen Geheimnisse über HKDF kombinieren. Sicher, solange MINDESTENS
EINES der beiden Schemata standhält — doppelte Absicherung gegen beides:

- Einen klassischen Bruch von ML-KEM (das PQ-Schema ist neuer und weniger
  erforscht).
- Einen Quanten-Bruch von X25519 (die langfristige Bedrohung).

Für Signaturen auf Zertifikaten / Software-Updates: Das Ökosystem befindet sich
noch im Übergang. ML-DSA ist FIPS-zugelassen, aber nur sehr wenige
X.509-Ketten verwenden es heute (Zertifikatskompression / -größe ist ein
Rollout-Hindernis). Verwenden Sie es für interne Service-zu-Service-Authentifizierung,
bei der Sie beide Seiten kontrollieren; für öffentliche PKI sollten Sie warten,
bis das CA-Ökosystem nachzieht.

## Architektur: reines Verum {#architecture-pure-verum}

Alle drei Post-Quantum-Module sind direkt in reinem Verum implementiert — ohne
C/C++-Zwischenschichten und ohne externe FFI-Abhängigkeiten:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 mit NTT-Polynomarithmetik über `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) und `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 mit NTT-Arithmetik, Rejection Sampling, abgesichertem/deterministischem Signieren sowie kontextgebundenem Signieren/Prüfen.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA über alle 12 Parametersätze (SHA-2 und SHAKE, `s`/`f`) mittels strikt iterativer, rekursionsfreier Treehash-Konstruktion.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Was ist ML-KEM? {#what-is-ml-kem}

Ein **Schlüsselkapselungsmechanismus** (Key Encapsulation Mechanism, KEM) ist
eine Zwei-Nachrichten-Variante der Public-Key-Verschlüsselung:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   nutzt pk_A,  │
                                  │   erzeugt      │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  nutzt sk_A, │
   │  gewinnt ss  │
   └──────────────┘
```

`ss` ist das gemeinsame Geheimnis (32 Bytes bei ML-KEM). Nach einer Runde PKs
und einer Runde CTs besitzen beide Seiten `ss`. Im Gegensatz zu ECDH ist dies
asymmetrisch — nur der Inhaber von `sk_A` kann entkapseln.

### Parametersätze {#parameter-sets}

FIPS 203 §8 definiert drei Parametersätze:

| Variante | NIST-Kategorie | Sicherheit | PK | SK | CT | Einsatz |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Kategorie 1 | ~128-Bit | 800 B | 1632 B | 768 B | Größenbeschränkt |
| ML-KEM-768 | Kategorie 3 | ~192-Bit | 1184 B | 2400 B | 1088 B | **Empfohlener Standard** (TLS) |
| ML-KEM-1024 | Kategorie 5 | ~256-Bit | 1568 B | 3168 B | 1568 B | Hohe Sicherheitsmarge |

Der TLS-1.3-/QUIC-Hybrid `X25519MLKEM768` verwendet die mittlere Variante, weil
sie ein ausgewogenes Verhältnis zwischen Sicherheitsmarge und
Handshake-Bandbreite bietet.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Längenkonstanten
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operationen
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // Länge = variant.public_key_len()
    public secret_key: List<Byte>,    // Länge = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // Länge = variant.ciphertext_len()
    public shared_secret: List<Byte>, // Länge = immer 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Deterministische interne FIPS-203-Einstiegspunkte (für Known-Answer-Tests):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Hilfsmethoden auf der Variante:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // immer 32
}
```

### Fehler {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // selten — nur bei fehlerhaft geformten Eingaben
```

Hinweis: In korrekten Deployments **schlägt die Entkapselung für einen echt
ungültigen Geheimtext niemals fehl**. ML-KEM ist durch die
Fujisaki-Okamoto-Transformation IND-CCA2-sicher; der Geheimtext eines
Angreifers erzeugt ein deterministisches „Implicit-Rejection“-Geheimnis, das
die Gegenseite verwendet, was zu einem nachgelagerten Authentifizierungsfehler
statt zu einem beobachtbaren Fehler führt. Dies schützt vor
Chosen-Ciphertext-Orakeln.

### Schnellstart — vollständiger PQ-KEM-Durchlauf {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice erzeugt ein Schlüsselpaar.
    let alice = ml_kem_keygen(v)?;

    // 2. Alice veröffentlicht alice.public_key; Bob ruft ihn ab.
    // … Übertragung …

    // 3. Bob kapselt gegen Alices PK.
    //    Er erhält: einen Geheimtext zum Senden und ein gemeinsames Geheimnis zum Behalten.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … sendet bob_enc.ciphertext an Alice …

    // 4. Alice entkapselt mit ihrem geheimen Schlüssel.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### PQ-hybrider KEX mit X25519 {#pq-hybrid-kex-with-x25519}

Das kanonische TLS-1.3-/QUIC-Muster:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Client kündigt SOWOHL einen klassischen Anteil als auch einen PQ-Anteil an.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// Der auf der Leitung gesendete `key_share` des Clients = ecdh_pk || pq_kp.public_key

// Server empfängt, kapselt, sendet beide Anteile zurück:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Kombinieren: Das „hybride“ gemeinsame Geheimnis ist ecdh_ss || pq_ss, dann mit HKDF abgeleitet.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Anwendungen, die eine hybride Post-Quantum-Schlüsselvereinbarung benötigen,
können diese Zusammensetzung direkt über `X25519`, `ml_kem` und `hkdf_sha256`
verdrahten (eingebaute TLS-1.3-Handshakes in `core.net.tls` handeln derzeit
`X25519` und `Secp256r1` aus).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Was ist ML-DSA? {#what-is-ml-dsa}

Ein digitales Signaturverfahren. Alice signiert eine Nachricht mit ihrem
geheimen Schlüssel; jeder, der ihren öffentlichen Schlüssel besitzt, kann die
Signatur prüfen. Anders als ECDH/ML-KEM (gemeinsames Geheimnis zwischen zwei
Parteien) bieten Signaturen *öffentliche Verifizierbarkeit*.

### Parametersätze {#parameter-sets-1}

FIPS 204 §3.6:

| Variante | NIST-Kategorie | Sicherheit | PK | SK | Sig | Einsatz |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Kategorie 2 | ~128-Bit | 1312 B | 2560 B | 2420 B | Größenbeschränkt |
| ML-DSA-65 | Kategorie 3 | ~192-Bit | 1952 B | 4032 B | 3309 B | **Empfohlener Standard** |
| ML-DSA-87 | Kategorie 5 | ~256-Bit | 2592 B | 4896 B | 4627 B | Hohe Sicherheitsmarge |

Signaturen sind deutlich größer als klassische (ECDSA-P-256-Signatur = 64
Bytes). Zertifikatsketten verursachen spürbare Bandbreitenkosten — dies ist
heute das Haupthindernis für die Verbreitung in öffentlichen PKIs.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Konstanten
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operationen
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Beachten Sie, dass `ml_dsa_verify` `Result<Bool, PqError>` zurückgibt:

- `Result.Ok(true)` — Signatur gültig.
- `Result.Ok(false)` — Signatur ungültig (einschließlich falscher Signaturlänge oder eines Kontexts länger als 255 Bytes).
- `Result.Err(PqError.InvalidKeyLength { ... })` — falsche Länge des öffentlichen Schlüssels.

### Kurzbeispiel {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Signierender
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Prüfer (separate Partei, besitzt bereits kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Abgesichertes Signieren (Hedged Signing) {#hedged-signing}

FIPS 204 §6 definiert sowohl **deterministische** als auch **abgesicherte
(hedged)** Signaturen. Verums `ml_dsa_sign` verwendet abgesichertes Signieren:
Jede Signatur entnimmt dem Laufzeit-CSPRNG frische Zufallswerte, kombiniert mit
dem Nachrichten-Hash. Dies schützt vor Fault-Injection-Angriffen auf
deterministische Signaturen und bewahrt zugleich die Sicherheitseigenschaften
beider Modi.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Was ist SPHINCS+ {#what-is-sphincs}

Ein *zustandsloses hashbasiertes* digitales Signaturverfahren. Die Sicherheit
beruht auf **Kollisionsresistenz + Second-Preimage-Resistenz** der
zugrunde liegenden Hashfunktion — und auf nichts anderem. Keine algebraische
Struktur, keine Gitterannahmen, keine zahlentheoretischen Probleme.

Dies macht SPHINCS+ zur konservativsten verfügbaren PQ-Option: Bekannte
Quantenalgorithmen (Grover und die Variante von Brassard) beschränken den
Angriff auf einen generischen Arbeitsaufwand von O(2^(n/2)), was dieselbe
Untergrenze ist, der jedes hashbasierte Primitiv gegenübersteht. Wenn die
Gitterkryptanalyse schneller voranschreitet als erwartet und ML-DSA fällt,
ist SPHINCS+ das Fallback, das denselben Ausfallmodus nicht teilt.

### Abwägungen gegenüber ML-DSA {#trade-offs-vs-ml-dsa}

| Eigenschaft | SPHINCS+ | ML-DSA |
|---|---|---|
| Öffentlicher Schlüssel | 32–64 B | 1,3–2,6 KB |
| Geheimer Schlüssel | 64–128 B | 2,5–4,9 KB |
| Signatur | 7,8–49,9 KB | 2,4–4,6 KB |
| Signier-Durchsatz | langsam (~3–100 ms) | schnell (~0,5–2 ms) |
| Prüf-Durchsatz | schnell (~30–200 µs) | schnell (~50–200 µs) |
| Sicherheitsannahme | nur Hash-Kollisionsresistenz | Gitter (M-LWE / M-SIS) |

Die meisten produktiven Deployments verwenden ML-DSA als primäre Signatur und
SPHINCS+ als Absicherung — zum Beispiel hybride X.509-Zertifikate, die mit
beiden Schemata gegenzeichnen. Die Anwendung darf der Vereinigung vertrauen;
ein Angreifer muss beide brechen.

### Zwölf Parametersätze {#twelve-parameter-sets}

Zwölf standardisierte Parametersätze (FIPS 205 §10.1 Tabelle 2):

* **Hash-Familie** — SHA-2 oder SHAKE.
* **Sicherheitsniveau** — 128 / 192 / 256 Bit PQ.
* **Variante** — `s` (kleine Signatur, langsameres Signieren) oder `f` (schnelles Signieren, größere Signatur).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Größenzugriffsmethoden pro Variante spiegeln ML-DSA wider:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 oder 5
    public fn is_fast(&self) -> Bool;          // true für `f`-Varianten
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Abgesichertes Signieren (Standard) {#hedged-signing-default}

`slh_dsa_sign` ist gemäß FIPS 205 Alg. 19/22 abgesichert (hedged): Frische
`n`-Byte-Zufallsdaten (`opt_rand`) werden aus
`core.random.secure.secure_random_bytes(n)` bezogen und direkt in
`PRF_msg(SK.prf, opt_rand, M')` eingespeist. Liefert der CSPRNG weniger als
`n` Bytes, fällt die Funktion auf `PK.seed` zurück (deterministischer Modus) —
die Signatur bleibt gültig; der einzige Verlust ist die Resistenz gegen
Fault-Injection. Deterministische (`slh_dsa_sign_deterministic`) und
kontextgebundene (`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`)
Einstiegspunkte werden ebenfalls exportiert.

### Wann welche Variante wählen {#when-to-choose-which-variant}

| Szenario | Empfohlen |
|---|---|
| Winziges On-Chain-Pubkey-Budget; einmal signieren | `SlhDsaSha2_128s` |
| Schnelles Signieren für Log-Streaming mit hohem Durchsatz | `SlhDsaSha2_128f` |
| Höchste 256-Bit-PQ-Untergrenze; einmal signieren, oft prüfen | `SlhDsaSha2_256s` |
| Reiner SHAKE-Krypto-Stack | entsprechendes `SlhDsaShake_*` |

---

## Sicherheitsbetrachtungen {#security-considerations}

### Implizite Ablehnung in ML-KEM {#implicit-rejection-in-ml-kem}

ML-KEMs `decapsulate` gibt **niemals** einen sauberen Fehler „ungültiger
Geheimtext“ für eine wohlgeformte Eingabe passender Länge zurück. Ein Angreifer,
der einen sinnlosen Geheimtext einreicht, erhält ein deterministisches
gemeinsames Geheimnis — konkret `Hash(sk, ct)` —, das er ohne `sk` nicht
vorhersagen kann.

Dies ist die Schlüsseleigenschaft der Fujisaki-Okamoto-Transformation: Die
nachgelagerte Verwendung des „falschen“ gemeinsamen Geheimnisses führt zu
Authentifizierungsfehlern weit entfernt von der Entkapselung, sodass der
Angreifer nichts daraus lernen kann.

Ihr Protokoll muss weiterhin das zurückgegebene gemeinsame Geheimnis verwenden
und die normale AEAD-Authentifizierung fehlschlagen lassen. Behandeln Sie einen
„falsch aussehenden“ Geheimtext **nicht** gesondert durch frühe Ablehnung —
das leakt Informationen.

### Schlüsselspeicherung {#key-storage}

- Geheime ML-KEM-Schlüssel sind 1,6–3,2 KiB groß — kein einzelner dichter Wert
  wie ein 32-Byte-ECDH-Skalar. Bewahren Sie sie sorgfältig auf; vertauschen
  Sie keine Teile mit anderen Schlüsseln.
- Geheime ML-DSA-Schlüssel sind 2,5–4,9 KiB groß.
- Löschen Sie Speicher beim Drop; bevorzugen Sie Hardware-Keystores für
  langlebige Schlüssel.

### Seitenkanäle {#side-channels}

- Alle drei Schemata sind in reinem Verum mit zeitkonstanter Disziplin
  implementiert; Gitter- und Hash-Baum-Operationen vermeiden Verzweigungen
  anhand geheimer Bits.
- Polynommultiplikation (der Hot Path) verwendet zahlentheoretische
  Transformationen (NTT), die von Natur aus zeitkonstant sind.
- Keine Tabellen, die durch geheime Bits indiziert werden.

### Hybrid mit klassischer Kryptografie — empfohlen {#hybrid-with-classical-recommended}

Keines der PQ-Schemata hat die Jahrzehnte kryptanalytischer Überprüfung
hinter sich wie RSA / ECC. Der Konsens der Community (NIST, IETF, Chrome,
Cloudflare, …) besteht darin, auf absehbare Zeit **Hybride** einzusetzen.
Selbst wenn ein Bruch von ML-KEM entdeckt wird, hält der klassische
X25519-Zweig den Handshake sicher.

Setzen Sie `X25519` + `ml_kem` + `hkdf_sha256` immer dann zusammen, wenn ein
Protokoll einen hybriden Schlüsselaustausch erfordert (`core.net.tls` handelt
derzeit klassisches `X25519` und `Secp256r1` aus).

### Signatur-Replay {#signature-replay}

ML-DSA bietet *Nichtabstreitbarkeit* (Non-Repudiation) darüber, wer eine
Nachricht signiert hat, aber KEINEN Replay-Schutz. Nehmen Sie immer eine
eindeutige Kennung (Nonce, Zeitstempel, Sequenznummer) in die signierte
Nachricht auf, wenn Replay ein Risiko darstellt.

---

## Leistungsmerkmale {#performance-characteristics}

Alle drei Verfahren laufen über reine Verum-Implementierungen von NTT, SHA-2
und SHA-3/SHAKE ohne externe C-Bibliotheken. ML-KEM-Operationen liegen im
nativen Code im Sub-Millisekundenbereich (mehrfach langsamer als X25519-ECDH);
das Signieren mit ML-DSA weist aufgrund der Rejection-Sampling-Schleife eine
variable Latenz auf; die `f`-Varianten von SLH-DSA optimieren die Signierlatenz
auf Kosten größerer Signaturen, während die `s`-Varianten die Signaturgröße
minimieren.

## Testvektoren {#test-vectors}

Veröffentlichte NIST-ACVP-Known-Answer-Vektoren decken ML-KEM, ML-DSA und
SLH-DSA ab:

- [NIST ACVP Post-Quantum-Kryptografie](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Konformitätstestverzeichnisse liegen unter `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` und `core-tests/security/pq/sphincs_plus`
(bestehen im Interpreter; die native AOT-Parität wird separat nachverfolgt).

---

## Dateistruktur {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 Parametersätze |
| `core/security/pq/mod.vr`          | Öffentliche Re-Exporte |

## Verwandte Module {#related-modules}

- [`core.security.ecc.x25519`](/de/docs/stdlib/security/ecc) — Kombination
  mit ML-KEM für PQ-hybriden KEX.
- [`core.security.kdf.hkdf`](/de/docs/stdlib/security/kdf) — Kombinieren
  hybrider gemeinsamer Geheimnisse über HKDF.
- [`core.net.tls`](/de/docs/stdlib/net/tls/) — TLS-1.3-Transport (handelt derzeit `X25519` und `Secp256r1` aus).

## Referenzen {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS-Hybrid-Design
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, „Post-quantum cryptography“ (2017), *Nature*

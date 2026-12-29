---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 und Argon2id"
description: "Schlüsselableitungsfunktionen — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) und speicherhartes Argon2id (RFC 9106)."
status: partial
status_detail: "HKDF und PBKDF2 liegen in Ring 1.5 (Byte-Primitive) und bestehen im Interpreter (core-tests/security/kdf/{hkdf, pbkdf2}); Argon2id liegt in Ring 5 (Domain), und core-tests/security/kdf/argon2 bleibt im Konformitätsinventar unverifiziert."
locale: "de"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/de/docs/stdlib/security/kdf"
---

# `core.security.kdf` — Schlüsselableitungsfunktionen {#core-security-kdf-key-derivation-functions}

**Ring 1.5 (`hkdf`, `pbkdf2`) / Ring 5 (`argon2`) — Schlüsselableitungs- und Passwortstreckungsfunktionen in reinem Verum**

| Submodul | Standard | Ring | Eingabeentropie | Typischer Einsatz |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | IKM mit hoher Entropie (ECDH, CSPRNG, HSM) | TLS-1.3-/QUIC-Key-Schedules, domänengetrennte Unterschlüssel |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | Passwörter mit geringer Entropie | FIPS-140-Passwortstreckung, SCRAM-SHA-256, Legacy-KDFs |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | Passwörter mit geringer Entropie | Modernes speicherhartes Passwort-Hashing und Schlüsselableitung |

## Schnellstart {#quick-start}

Leiten Sie unabhängige, domänengetrennte 32-Byte-Schlüssel aus gemeinsamem Input Keying Material mit `hkdf_sha256` ab:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Unabhängiger Domänentrennungskontext erzeugt einen eigenen Schlüssel
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## Was ist eine KDF und warum brauchen wir eine? {#what-is-a-kdf-and-why-do-we-need-one}

Eine **Key Derivation Function** (KDF, Schlüsselableitungsfunktion) macht aus
einem Geheimnis viele Geheimnisse. Sie haben ein „Wurzel“-Geheimnis —
vielleicht das Ergebnis eines Diffie-Hellman-Austauschs, ein Master-Passwort
oder ein aus einem HSM geladenes Geheimnis — und benötigen daraus:

- einen AEAD-Verschlüsselungsschlüssel,
- einen separaten MAC-Schlüssel,
- einen IV / eine Nonce,
- anwendungsspezifische Unterschlüssel (einen pro Sitzung, einen pro
  Mandant, …),

alle kryptografisch unabhängig. Sie können das Wurzelgeheimnis nicht einfach
aufteilen: Was, wenn es 128 Bit hat, Sie aber drei 256-Bit-Schlüssel
brauchen? Was, wenn Sie kryptografische Unabhängigkeit zwischen den
Unterschlüsseln benötigen, damit das Bekanntwerden eines Schlüssels die
anderen nicht kompromittiert?

Eine KDF löst genau das. Geben Sie ihr:

1. etwas **Input Keying Material** (IKM) — Ihr Wurzelgeheimnis,
2. ein optionales **Salt** — eine nicht geheime Bytefolge zur
   Diversifizierung,
3. eine pro Ausgabe eindeutige **Info**-Zeichenfolge — ein
   Domänentrennungs-Tag,
4. die **gewünschte Ausgabelänge**.

Sie liefert kryptografisch starke, unabhängig wirkende Ausgabebytes zurück.
Unterschiedliche `info`-Werte ergeben unabhängige Schlüssel aus demselben
IKM; es gibt (nach aktuellem Stand der Kryptografie) keine Möglichkeit, aus
der Ausgabe das IKM zurückzugewinnen oder eine Ausgabe aus einer anderen
vorherzusagen.

## HKDF — die Standardantwort {#hkdf-the-standard-answer}

Es gibt mehrere KDFs in freier Wildbahn (PBKDF2, Argon2, scrypt, KDF1, KDF2,
X9.63). Für die meisten modernen Protokolle lautet die richtige Antwort
**HKDF**, definiert in [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Standardisiert.
- Auf Basis von HMAC konstruiert, sodass seine Sicherheit auf die Sicherheit
  des zugrundeliegenden Hashs reduziert wird.
- Unterstützt beliebige Ausgabelängen.
- Verwendet von der TLS-1.3-Key-Schedule, QUIC-Schlüsselableitung, Signal
  Protocol, moderner OAuth-Token-Ableitung, WireGuard, Noise Framework, …

**PBKDF2 / Argon2 / scrypt sind eine andere Kategorie** — es sind
*passwortbasierte* KDFs, die absichtlich langsam ausgelegt sind. Verwenden
Sie sie für Passwörter, nicht für die Ableitung von Sitzungsschlüsseln.
HKDF ist für Fälle gedacht, in denen Sie bereits ein IKM mit hoher Entropie
haben (gemeinsames DH-Geheimnis, Zufallsbytes).

## Zweistufig: Extract, dann Expand {#two-stage-extract-then-expand}

HKDF arbeitet in zwei Stufen:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ Ausgabebytes
  salt ───▶│  HMAC-basiert│        │  HMAC-basiert│
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                   Länge  │
```

**Extract** komprimiert potenziell schwache Eingaben (IKM + Salt) in einen
gleichverteilten *pseudozufälligen Schlüssel* (PRK) fester Größe.

**Expand** nimmt den PRK und einen Kontext (`info`) und erzeugt über eine
Kette von HMACs die angeforderte Anzahl an Ausgabebytes.

Sie können beide in einem Aufruf kombinieren
(`hkdf_sha256(salt, ikm, info, len, out)`) oder getrennt verwenden, wenn
Sie den PRK für mehrere verschiedene `info`-Kontexte wiederverwenden
möchten.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256-Variante
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384-Variante
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512-Variante
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — liefert PRK fester Größe {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` wird gemäß RFC 5869 §2.2 als mit Nullen gefüllte Bytefolge in
  Hash-Ausgabelänge behandelt (32/48/64 Bytes aus 0x00). Das ist sicher,
  aber ungesalzenes HKDF ist etwas schwächer als gesalzenes; übergeben Sie
  nach Möglichkeit immer ein Salt.

### Expand — beliebige Ausgabelänge bis 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // muss ≥ 32 Byte (HashLen) sein
    info: &[Byte],    // Domänentrennungskontext (darf leer sein)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Kombiniert — Extract + Expand in einem Aufruf {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — identische Form, anderer Hash
```

### Fehler {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — Sie haben mehr als 255 × HashLen Bytes angefordert.
  Lösung: Verwenden Sie einen breiteren Hash (SHA-512: 16320 B) oder zwei
  PRKs mit unterschiedlichen `info`-Werten.
- `InvalidPrk` — der an `expand` übergebene PRK ist kürzer als HashLen.
  Tritt nur auf, wenn Sie `extract` umgangen haben.

### Konstanten {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Schnellstart — Sitzungsschlüssel aus einem gemeinsamen Geheimnis ableiten {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Schritt 1. Diffie-Hellman liefert ein gemeinsames 32-Byte-Geheimnis (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Schritt 2. Mit HKDF getrennte Schlüssel für Verschlüsselung +
    //            Authentifizierung + ein Nonce-Salt ableiten, jeweils mit
    //            eigenem `info`-String zur Domänentrennung.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt: beliebiges nicht geheimes Material; Sitzungs-ID, Handshake-Transkript,
    // Protokollkennung — alles geeignet. Hier verwenden wir ein festes Label.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Die drei `info`-Strings (`"aead key"`, `"mac key"`, `"nonce iv"`) sorgen
für **Domänentrennung** — selbst wenn alle drei Schlüssel aus demselben
gemeinsamen Geheimnis abgeleitet werden, stellt die HMAC-Kette in `expand`
sicher, dass sie kryptografisch unabhängig sind.

## Extract + PRK für mehrere Expands wiederverwenden {#extract-reuse-prk-for-several-expands}

Wenn Sie mehrere Schlüssel aus demselben IKM benötigen, ohne `extract`
erneut auszuführen:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Einmal extrahieren.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Mehrfach mit unterschiedlichem info expandieren.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

Genau nach diesem Muster leitet TLS 1.3 seine gesamte Key-Schedule aus
einem einzigen, im Handshake abgeleiteten PRK ab.

## Algorithmus — für Profis {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Wenn `salt` leer ist, werden `HashLen` Null-Bytes als Salt verwendet. Die
Ausgabe ist `HashLen` Bytes lang.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i ist ein einzelnes Byte
OKM  = T(1) || T(2) || ... || T(N), gekürzt auf L Bytes
```

`i` ist ein 1-Byte-Zähler beginnend bei 1; `N ≤ 255` begrenzt die Ausgabe
auf `255 × HashLen` Bytes.

Die Ketteneigenschaft (`T(i)` hängt von `T(i-1)` ab) verleiht HKDF seine
Widerstandsfähigkeit gegen eine Schwächung durch parallele Angriffe.

### Warum nicht einfach `HMAC(PRK, info)`? {#why-not-just-hmac-prk-info}

Weil das eine feste 32-Byte-Ausgabe liefert, keine beliebige Länge.
HKDF-Expand bettet HMAC in eine Counter-Modus-Konstruktion ein, mit der
Sie jede Länge bis zu `255 × HashLen` anfordern können.

### Warum verkettetes `T(i)` statt `HMAC(PRK, info || i)`? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Die Kette wehrt eine Klasse von Angriffen ab, bei denen der Angreifer eine
frühe Ausgabe erlangt und versucht, damit eine spätere Ausgabe
vorherzusagen. Durch die Verkettung erfordert die Berechnung von `T(3)`
zuerst die Berechnung von `T(1)` und `T(2)`; es gibt keine Abkürzung.

## Welche Variante soll ich verwenden? {#which-variant-should-i-use}

| Protokoll, das Sie implementieren | Verwenden |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (erbt von der ausgehandelten TLS-1.3-Chiffre) | je nachdem, was TLS gewählt hat |
| Noise Framework | HKDF-SHA-256 (Standard) oder -SHA-512 (hohe Sicherheit) |
| Signal Protocol | HKDF-SHA-256 |
| Eigenes Protokoll, 128-Bit-Sicherheitsziel | HKDF-SHA-256 |
| Eigenes Protokoll, 256-Bit-Sicherheitsziel oder PQ-bereit | HKDF-SHA-512 |

Für ein neues Design ist **HKDF-SHA-256 fast immer richtig**. HKDF-SHA-512
verdoppelt das Ausgabebudget und bietet eine größere Sicherheitsmarge gegen
künftige Angriffe, kostet aber rund 2× Durchsatz.

## TLS 1.3 `HKDF-Expand-Label` {#tls-1-3-hkdf-expand-label}

TLS 1.3 definiert auf Basis von HKDF-Expand eine Schicht mit einer
spezifischen `info`-Kodierung:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Diese `HkdfLabel`-Struktur wird zum `info`-Parameter. Das Präfix `"tls13 "`
gibt TLS 1.3 seine eigene Domänentrennung gegenüber anderen Protokollen,
die dasselbe HKDF nutzen.

Verums Stdlib stellt HKDF auf Ebene der Primitive bereit; der TLS-1.3-Wrapper
`HKDF-Expand-Label` (`hkdf_expand_label`) liegt in
`core.net.tls13.keyschedule.hkdf_label`, da seine Kodierung
TLS-spezifisch ist. Die entsprechende Schlüsselableitung von QUIC (RFC 9001)
verwendet `HKDF-Expand-Label` aus TLS 1.3 unverändert weiter.

## Leistung {#performance}

Die Kosten von HKDF-Expand werden von den HMAC-Aufrufen in seiner Kette
dominiert: ein HMAC pro `HashLen` Ausgabebytes. Mit der reinen
Verum-HMAC-Referenz:

| Ausgabegröße | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Testvektoren — RFC 5869 §A {#test-vectors-rfc-5869-a}

Stichprobe:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## Sicherheitsüberlegungen {#security-considerations}

- **Wiederverwendung von Salt ist in Ordnung** — im Gegensatz zu Nonces
  können (und sollten typischerweise) HKDF-Salts pro Bereitstellung stabil
  sein. Das gängige Muster ist eine Protokollkennung wie `"tls13 key"`
  oder `"my-app-v1 session"`.

- **PRK-Wiederverwendung über Domänen hinweg ist zulässig, sofern sich
  `info` unterscheidet.** HKDF ist speziell dafür ausgelegt, einmal zu
  extrahieren und vielfach zu expandieren.

- **IKM sollte ≥ `HashLen` × 8 Bit Entropie besitzen**, um die volle
  Sicherheit des zugrundeliegenden Hashs zu erreichen.

- **Das Kürzen der Ausgabe ist sicher** — anders als bei einem MAC-Tag kann
  die HKDF-Ausgabe in jeder Länge bis zum Maximum ohne Sicherheitsverlust
  verwendet werden (die Ausgabebytes sind kryptografisch unabhängig).

- **HKDF ist KEIN Passwort-Hash.** Wenn Ihr IKM ein Benutzerpasswort ist
  (geringe Entropie, 10–30 Bit), verwenden Sie stattdessen PBKDF2 / Argon2 /
  scrypt. HKDF setzt voraus, dass das IKM bereits eine hohe Entropie
  aufweist.

## Häufige Fehler {#common-mistakes}

1. **Überall leeres `info` verwenden.** Verschiedene Anwendungsfälle für
   Schlüssel, die aus demselben IKM abgeleitet wurden, MÜSSEN
   unterschiedliche `info`-Werte haben. Andernfalls leiten Sie für
   verschiedene Zwecke denselben Schlüssel ab, was die Domänentrennung
   bricht.

2. **HKDF zum Hashen von Passwörtern verwenden.** HKDF ist nicht darauf
   ausgelegt, langsam zu sein. Passwort-Hashing erfordert eine
   speicherharte Funktion mit einstellbaren Kosten (Argon2id, scrypt).

3. **Mehr als 255 × HashLen Bytes anfordern.** Dies ist eine harte Grenze
   der Konstruktion — bedingt durch den 1-Byte-Zähler in Expand. Wenn Sie
   mehr benötigen, verwenden Sie SHA-512 (max. 16 KiB) oder extrahieren Sie
   zweimal mit unterschiedlichen Salts.

4. **Den PRK als IKM an ein zweites Extract übergeben.** Dafür ist HKDF
   nicht gedacht. Stattdessen: einmal extrahieren, vielfach expandieren.

## `pbkdf2` — passwortbasierte KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Ring 1.5) implementiert iterationsbasierte
Schlüsselstreckung für Passwörter mit geringer Entropie sowie für FIPS-140-/
SCRAM-Interoperabilität über alle drei SHA-2-HMAC-Breiten hinweg.

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| Einschränkung | Wert | Fehler bei Verstoß |
|---|---|---|
| `out_len` | `1..=1_048_576` (1 MiB Obergrenze) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` verwendet intern `PreparedHmacSha256`, sodass die inneren
und äußeren HMAC-Pads des Passworts einmal pro Ableitung statt einmal pro
Iteration absorbiert werden.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B empfiehlt >= 600.000 Iterationen für HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Für Passwortspeicherung im PHC-Format mit erzwungener minimaler
Iterationsuntergrenze (`MIN_PBKDF2_ITERATIONS = 100_000`) und Verifizierung in
konstanter Zeit siehe
[`core.security.password_hash`](/de/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — Argon2id speicherharte KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Ring 5) implementiert RFC 9106 Argon2id (Version
`0x13`) in reinem Verum auf Basis von RFC 7693 BLAKE2b, längenvariablem `H'`,
BlaMka-`G`/`P`-Kompression und hybrider datenunabhängiger sowie
datenabhängiger Blockindizierung. Es stellt beides bereit:

- **`Argon2idHasher`** — Passwort-Hashing mit OWASP-Untergrenzen, das
  `PasswordHasher` implementiert (ebenfalls aus `core.security.password_hash`
  re-exportiert) und standardkonforme PHC-Strings
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`) erzeugt und
  verifiziert.
- **`derive_raw`** — direkte RFC-9106-Schlüsselableitung mit optionalen
  Eingaben für `secret` (Pepper) und `associated_data`.

### Konstanten und benannte Profile {#constants-and-named-profiles}

| Konstante / Profil | Wert | Hinweise |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Festgeschriebene RFC-9106-Version |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Standard-Salt beim Passwort-Hashing ist 16 Bytes (`derive_raw` akzeptiert `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Standard-Tag des Hashers ist 32 Bytes (`derive_raw` akzeptiert `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Erzwungen durch `validate_params` und `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Erzwungen durch `validate_params` und `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Erzwungen zusammen mit `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP-Standard für sensible Daten (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Interaktives Anmeldeprofil |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Hochsicherheits-Schutz für Offline-Schlüssel |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Vom Aufrufer angegeben | Direkt oder über `Argon2idProfile.custom(m, t, p)` konstruiert |

### API-Oberfläche {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### Kurzbeispiele — PHC-Passwort-Hashing und rohe Schlüsselableitung {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP-Sensitive-Standardwerte: 19 MiB, 2 Iterationen, 1 Lane, 16-Byte-CSPRNG-Salt, 32-Byte-Tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` erzwingt die Spezifikationsgrenzen nach RFC 9106 §3
(`m >= 8 * p`, `t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`,
`4 <= tag_len <= 64`), sodass RFC-9106-Testvektoren und eigene KDF-Aufrufer
direkt funktionieren; für die Speicherung von Benutzerpasswörtern bevorzugen
Sie stets `Argon2idHasher`, der sowohl bei `hash` als auch bei `verify` die
höheren OWASP-Untergrenzen für Speicher und Iterationen durchsetzt.

## Dateilayout {#file-layout}

| Datei | Rolle |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | Reines Verum-Argon2id + BLAKE2b (RFC 9106, Ring 5) |

## Verwandte Module {#related-modules}

- [`core.mac.hmac`](/de/docs/stdlib/mac) — zugrundeliegende PRF für HKDF und PBKDF2.
- [`core.hash.crypto`](/de/docs/stdlib/hash) — zugrundeliegende SHA-2-Hashes.
- [`core.security.password_hash`](/de/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher`-Protokoll und Wrapper für das modulare PHC-Format.
- [`core.net.tls`](/de/docs/stdlib/net/tls/) — nutzt HKDF für die TLS-1.3-Key-Schedule.

## Referenzen {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — Leitlinien zur Iterationsanzahl bei Passwortverifizierern
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — Sicherheitsbeweis für HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`.

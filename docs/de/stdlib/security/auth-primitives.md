---
title: "Auth-Primitive"
description: "JWT, COSE, TOTP/HOTP, Passwort-Hashing, Token-Generierung, Merkle-Bäume"
locale: "de"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/de/docs/stdlib/security/auth-primitives"
---

# Auth-Primitive in `core.security` {#core-security-auth-primitives}

High-Level-Primitive für Authentifizierung und Autorisierung, die auf der
Low-Level-Kryptografie aufbauen. Jeder Webdienst, jede mobile App und jeder
2FA-Ablauf greift auf eines davon zurück.

## Auf einen Blick {#at-a-glance}

| Modul | Format | Typischer Einsatz |
| ------ | ------ | ----------- |
| `jwt` | JSON-basiert | API-Bearer-Tokens, OAuth/OIDC |
| `cose` | CBOR-basiert | WebAuthn-Passkeys, CWT, mDoc |
| `otp` | Ziffernfolge | 2FA-/E-Mail-Bestätigungscodes |
| `password_hash` | PHC-String | Passwortspeicherung für Benutzerkonten |
| `token` | Text/Bytes | Sitzungs-IDs, CSRF-Tokens, API-Schlüssel |
| `hpke` | Binär-Envelope | ECH, MLS, Privacy Pass |
| `merkle` | Hash-Baum | Transparenz-Logs, Sigstore, TUF |

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Signieren {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verifizieren {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Unterstützte Algorithmen {#supported-algorithms}

| ID | Art | Schlüssel |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Sicherheitsarchitektur {#security-posture}

- **`"alg":"none"`** wird bedingungslos abgelehnt (CVE-2015-2951-Umgehung
  kann nicht wieder aktiviert werden).
- **Algorithmusverwechslung** wird durch den typisierten `JwtKey`-Summentyp
  verhindert — ein HMAC-Geheimnis kann nicht übergeben werden, wenn ein
  asymmetrischer Schlüssel erwartet wird.
- **`allowed_algorithms`** ist bei der Verifizierung verpflichtend — ein
  Wildcard-Ansatz „akzeptiere, was auch immer das Token behauptet“ wird
  nicht unterstützt.
- **Signaturvergleich** über `constant_time_eq`.
- **Claim-Durchsetzung** — `exp` / `nbf` mit konfigurierbarem Zeitversatz,
  optionale Gleichheitsprüfung für `iss` / `aud`.

## `cose` — CBOR Object Signing (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Der CBOR-basierte Signatur-Envelope hinter WebAuthn-Passkeys, CWT
(CBOR Web Token, RFC 8392), mobilen Führerscheinen nach mDoc
(ISO 18013-5) und OAuth-DPoP-gebundenen Tokens.

### Sign1 (einzelner Unterzeichner) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Auf der Gegenseite verifizieren.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC für einen Empfänger) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Wire-Layout {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Geschützte Header ({1: alg, [4: kid]}) werden über
`cbor.encode_canonical` serialisiert, sodass Prüfer und Unterzeichner
unabhängig von der Einfügereihenfolge der CBOR-Map-Schlüssel byteidentische
Eingaben sehen.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Generieren + Verifizieren {#generate-verify}

```verum
// Geteiltes Geheimnis mit 32 Byte.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Klassisches 30-s-Intervall, 6-stelliger Code, SHA-256 (gegenüber SHA-1 empfohlen).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verifizierung mit ±1 Intervall Toleranz für Zeitversatz.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Die Verifizierung verwendet `constant_time_eq` — die Laufzeit bei falschem
Code ist von der Laufzeit bei richtigem Code ununterscheidbar.

### Registrierungs-QR-Code {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password verarbeiten diese URI
direkt per QR-Code-Scan.

### Gleichverteilung der Ziffern {#digit-uniformity}

`generate_numeric(digits)` verwendet Rejection-Sampling über einer
gleichverteilten 32-Bit-Ziehung, um Modulo-Bias zu vermeiden — jede Ziffer
an jeder Position ist gleich wahrscheinlich, selbst bei Alphabeten, deren
Größe keine Zehnerpotenz ist.

## `password_hash` — modulares PHC-Format {#passwordhash-phc-modular-format}

Das Protokoll `PasswordHasher` stellt `hash` und `verify` bereit. Wählen Sie
die Implementierung explizit. Ein PHC-String speichert Algorithmuskennung,
Parameter, Salt und Tag.

### Argon2id-Unterstützung {#argon2id-support}

**Verum kann Argon2id-Hashes weder erzeugen noch verifizieren.** Die
Bibliothek stellt `Argon2idHasher` bereit und validiert dessen Konfiguration.
Die Ableitungsfunktion gibt bei gültigen Eingaben
`PasswordHashError.UnsupportedBackend` zurück. Das Erstellen eines Hashers
oder die Validierung eines Profils sagt daher nichts über die Verfügbarkeit
des Ableitungsalgorithmus aus. Behandeln Sie den Fehler als nicht verfügbare
Operation. Eine Passwortabweichung würde `Result.Ok(false)` zurückgeben.

`Argon2idHasher.from_profile` validiert die folgenden Parameter.

| Profil | Speicher (KiB) | Iterationen | Parallelität |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Ein `Custom`-Profil erwartet `memory_kib`, `iterations` und `parallelism`.
Der Validator akzeptiert 12.288 bis 4.194.304 KiB Speicher, 2 bis
2.147.483.647 Iterationen und 1 bis 64 Lanes. Der Speicher muss zudem
mindestens acht KiB pro Lane betragen. Werte außerhalb des Bereichs führen
zu `PasswordHashError.WeakParameters`. Ein fehlerhafter PHC-String kann
bereits beim Parsen fehlschlagen, bevor die Ableitung startet.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Grenze | Untergrenze | Aktion bei Unterschreitung |
| ----- | ----- | ------------ |
| Iterationen | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| Salt-Bytes | 8 | `WeakParameters` |
| Ausgabe-Bytes | 16 | `WeakParameters` |
| Iterations-Obergrenze | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

Die explizite Wahl von `Pbkdf2Sha256Hasher` verwendet die
PBKDF2-Implementierung. Eine Argon2id-Operation wechselt bei einem Fehler
niemals den Algorithmus.

Jede Konfiguration unterhalb der Untergrenze wird beim Hashen abgelehnt —
kein stillschweigender Fallback. Der PHC-String trägt alle Parameter mit
sich, sodass die Verifizierung kein Seitenkanalwissen darüber benötigt, wie
der Hasher konfiguriert war.

## `token` — Sitzungs-, CSRF- und OTP-Tokens {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP-Standard — URL-sicheres Base64, 256 Bit Entropie.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Hex ist in Logs besser lesbar.
let api_key = token.generate_hex(16);

// Verifizierungsprüfung in Laufzeit unabhängig von führenden Byte-Übereinstimmungen.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Alle Konstruktoren laufen über `fill_secure` (CSPRNG); kein Fallback auf
schwache PRNGs. `MIN_TOKEN_BYTES = 16` hebt versehentliche Anfragen nach
zu kurzen Tokens auf mindestens 128 Bit Entropie an.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementierung eines einzigen Profils — genau die gängige HPKE-Suite, die
jede Bereitstellung unterstützt:

| Rolle | ID | Wert |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Modus | 0 | Base |

Verwendet von ECH (Encrypted ClientHello, TLS 1.3), MLS-Messaging, Privacy
Pass und Oblivious DoH.

### Sender {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Empfänger {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Sequenznummern werden monoton erhöht; ein Überlauf ist gemäß RFC 9180 §5.2
fatal. Bei einem Fehlschlag von AEAD `open` wird niemals Klartext
freigegeben.

## `merkle` — Binärer Merkle-Baum (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Jedes Blatt bindet sich kryptografisch an seine ursprünglichen Bytes und
seine Position. Ein Prüfer nutzt die authentifizierte Wurzel und Baumgröße,
um einen Inklusionsbeweis zu prüfen.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Um einen Beweis zu übertragen, rufen Sie `proof.into_siblings()` auf. Das
Ergebnis enthält die 32-Byte-SHA-256-Geschwister-Hashes in der Reihenfolge
vom Blatt zur Wurzel. Rekonstruieren Sie den Beweis mit
`InclusionProof.from_siblings(siblings)` und verifizieren Sie ihn gegen die
authentifizierte Wurzel, Baumgröße, den Blattindex und die ursprünglichen
Blatt-Bytes. Ein zusätzliches oder fehlendes Geschwisterelement lässt die
Verifizierung fehlschlagen.

Für ein Append-Only-Log erzeugt
`core.security.transparency_log.consistency_proof` einen Pfad zwischen zwei
Präfixgrößen, einschließlich eines historischen Heads. `verify_consistency`
prüft diesen Pfad gegen beide übergebenen Baum-Heads. Es lehnt fehlerhafte
Hash-Längen, geänderte Wurzeln bei nichtleeren Präfixen sowie zusätzliche
Geschwisterelemente ab. Verifizieren Sie die Signatur jedes Heads gegen den
erwarteten Betreiberschlüssel, bevor Sie ihm vertrauen.
[RFC 9162, Merkle-Konsistenzbeweise](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Domänengetrenntes Hashing {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Die Präfix-Bytes `0x00` / `0x01` verhindern Second-Preimage-Kollisionen
zwischen Blättern und inneren Knoten (Halevi-Krawczyk 1997).

Für Rekor-v1-Einträge akzeptiert
`core.security.sigstore.entry_id.RekorEntryId.parse` einen
64-stelligen Hex-Blatt-Hash mit optionalem 16-stelligen Hex-Baum-ID-Präfix.
Seine Methode `decode_body` liefert die dekodierten Bytes zurück, wenn
deren Blatt-Hash übereinstimmt. Um Inklusion nachzuweisen, verifizieren Sie
den Audit-Pfad gegen einen authentifizierten Checkpoint.

### Behandlung ungerader Blattanzahlen {#odd-leaf-handling}

Wenn eine Ebene eine ungerade Anzahl von Einträgen hat, wird der letzte
Eintrag unverändert auf die nächste Ebene übernommen — das entspricht
RFC 6962 und vermeidet die Duplizierungs-Kollision der Bitcoin-Familie
(CVE-2012-2459), bei der zwei unterschiedliche Bäume auf dieselbe Wurzel
hashen konnten.

## Sigstore-Antworten {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` nimmt einen
Byte-Slice mit einer Fulcio-v2-Antwort entgegen. Es akzeptiert eine
eingebettete oder abgetrennte SCT-Variante und gibt jedes PEM-Zertifikat
als DER in der gelieferten Reihenfolge zurück. Die abgetrennte Variante
liefert außerdem die dekodierten `signedCertificateTimestamp`-Bytes in
`scts_raw`. Eingebettete Zeitstempel verbleiben im Zertifikat. Der Parser
prüft das 256-KiB-Limit, UTF-8, doppelte JSON-Schlüssel sowie das Label und
die Anzahl der PEM-Blöcke in jedem Array-Element. Ein `P256PublicKey`
liefert seine SEC-1-Kodierung über `into_bytes()`. Die Fulcio-Hilfsfunktionen
für öffentliche Schlüssel und Proof-of-Possession geben ein `Result` zurück,
sodass Aufrufer Fehler bei P-256-Schlüsseloperationen propagieren können.

`core.security.sigstore.rekor.parse_log_entry_response` nimmt eine Byte-Liste
mit einem einzelnen Rekor-v1-Eintrag entgegen. Es prüft die UUID gegen den
exakten dekodierten Rumpf und behält den ursprünglichen Base64-Rumpf sowie
den signierten Eintragszeitstempel bei. Es dekodiert `hashedrekord 0.0.1`,
`intoto 0.0.2` und `dsse 0.0.1`. Andere Arten und Versionen behalten ihr
ursprüngliches JSON in `EntryBody.Raw`. Der geparste Digest stellt seinen
Algorithmus und seine Hexadezimal-Zeichenfolge über `algorithm()` und
`hex()` bereit. `EntryBody` implementiert `PartialEq`. Seine
`Raw`-Variante vergleicht das erhaltene JSON strukturell.

`core.security.sigstore.rekor.verify_inclusion_proof` prüft die
Zugehörigkeit am Shard-lokalen Index des Beweises. Der Eintrag trägt
außerdem seinen signierten virtuellen Log-Index. Authentifizieren Sie den
Checkpoint und den SET, um das Ergebnis als signierten Log-Nachweis zu
verwenden.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
konstruiert einen Rekor-Checkpoint aus authentifizierten Shard-Metadaten.
Ein nicht ge-shardetes Log beginnt bei Null. Ein Beweis an Position 2 in
einem Shard ab 1000 muss zu einem signierten Eintrag bei Index 1002
gehören. Der Prüfer verlangt dasselbe Log, dieselbe Baumgröße und dieselbe
Wurzel, verifiziert den signierten Eintragszeitstempel und berechnet den
Merkle-Pfad neu. Ungültige Hashes und nicht darstellbare Indexbereiche
geben `None` zurück.

`IdentityMatcher.matches(subject)` prüft ein exaktes Subjekt, ein Glob-Muster
oder eine Domain. Ein `?` in einem Glob steht für genau einen
Unicode-Skalarwert. Eine Domain passt zum Host einer HTTP- oder
HTTPS-Subjekt-URI oder zur Domain eines E-Mail-Subjekts.
URL-Benutzerinformationen, Pfade, Query-Strings und Fragmente liefern nicht
den Host. Fulcios aktuelle OIDC-Issuer-Erweiterung kodiert genau einen
DER-`UTF8String`. Trägt ein Zertifikat zusätzlich die Legacy-Issuer-Erweiterung,
müssen deren Texte übereinstimmen.

Erstellen Sie die Eingaben für den Prüfer mit
`ExpectedIdentity.new(issuer, matcher)` und
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Ein `RekorClientConfig.new(base_url, public_key, log_id_hex)` übernimmt den
P-256-Schlüssel und den Log-Bezeichner aus den vertrauenswürdigen Metadaten
des Aufrufers und prüft die 32-Byte-Kodierung des Bezeichners. Log-ID und
SET verwenden exakt die aufgezeichneten Bytes.

Ein geparstes `X509Certificate` stellt die ursprünglichen Bytes über
unveränderliche Slices bereit. `der_bytes()` gibt das gesamte Zertifikat
zurück, `tbs_der_bytes()` gibt das vollständige DER-kodierte
TBSCertificate zurück, das der Aussteller signiert hat, und
`signature_bytes()` gibt die Signatur-Oktette nach der Anzahl ungenutzter
Bits im BIT STRING zurück. Jeder Slice leiht sich sein Zertifikat aus.
Prüfer können die ursprünglichen Bytes vergleichen oder hashen, ohne das
Zertifikat neu zu kodieren.

`validate_chain` nimmt zuerst das End-Entity-Zertifikat entgegen, gefolgt
von etwaigen Zwischenzertifikaten und optional dem Vertrauensanker. Ein
leerer Pfad oder ein Pfad, der nur den vertrauenswürdigen Anker enthält,
gibt `ChainError.EmptyChain` zurück. `TrustStore.contains` vergleicht den
kodierten Subject-Namen und den öffentlichen Schlüssel. Ein unbekannter
Aussteller, ein Blatt vor seinem Gültigkeitsfenster und ein abgelaufenes
Blatt erzeugen jeweils unterschiedliche Fehler.

DNS-Namensbeschränkungen verwenden die Felder `GeneralSubtrees` für
zulässige und ausgeschlossene Bereiche im Zertifikat. Der Abgleich erfolgt
ASCII-Groß-/Kleinschreibungs-unabhängig und beachtet Label-Grenzen. Ein
ausgeschlossener Teilbaum schließt auch seine Nachkommen aus.
Ed25519-Zertifikatssignaturen werden direkt über die reine Verum-Implementierung
nach RFC 8032 in `core.security.ecc.ed25519` verifiziert (Arithmetik im Stil von
ref10 über GF(2^255 − 19) mit strikten Prüfungen auf kanonische Kodierung und
Punkte kleiner Ordnung), ohne externe Bibliothek und ohne separates
Host-Intrinsic.

## Weiterführende Literatur {#further-reading}

- [`hash`](/de/docs/stdlib/hash) — zugrundeliegende SHA-/CRC-Primitive und
  nicht-kryptografische Fingerprint-Primitive.
- [`ecc`](/de/docs/stdlib/security/ecc) — Ed25519- / X25519- / P-256-Kurven,
  auf denen diese Primitive aufbauen.
- [encoding/cbor](/de/docs/stdlib/encoding) + [encoding/jcs](/de/docs/stdlib/encoding)
  — die Serialisierungsschichten, auf denen COSE + JCS-signiertes JSON
  laufen.

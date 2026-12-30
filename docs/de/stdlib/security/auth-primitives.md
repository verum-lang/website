---
sidebar_position: 15
title: "Auth-Primitive"
description: "JWT, COSE, TOTP/HOTP, Passwort-Hashing (Argon2id und PBKDF2), Token-Generierung, HPKE und Merkle-Bäume"
status: partial
status_detail: "Ring 5 (domain) und Ring 5.5 (Lieferketten-Verifizierer). Interpreter-Konformitätssuiten bestehen für core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} sowie x509-Submodule; die native AOT-Parität wird separat nachverfolgt."
locale: "de"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/de/docs/stdlib/security/auth-primitives"
---

# `core.security`-Auth-Primitive {#core-security-auth-primitives}

**Ring 5 (`domain`) — Hochstufige Authentifizierungs-, Signier-, Passwort-Hashing- und Commitment-Primitive**

Hochstufige Authentifizierungs- und Autorisierungsprimitive, die auf der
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

## Schnellstart {#quick-start}

Signieren und verifizieren Sie ein kompaktes HS256-JWT mit expliziter Algorithmen-Allowlist:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Signieren {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verifizieren {#verify}

`VerifyOptions` legt seine fünf Konfigurationsfelder öffentlich frei
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) und bietet daneben ergonomische Konstruktoren: Konstruieren Sie
es mit `VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
wobei Unix-Epochensekunden als `Int` übergeben werden — und verketten Sie
bei Bedarf `.with_iss(...)` und `.with_aud(...)`:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Verwenden Sie `decode_header_only(&token)`, wenn Sie `header.key_id()`
oder `header.algorithm()` inspizieren müssen, um einen Verifizierungsschlüssel
vor dem Aufruf von `verify_compact` auszuwählen (vertrauen Sie niemals einem
unverifizierten Header). Greifen Sie über `parsed.claims()` auf verifizierte
Claims zu. Tokens, die `MAX_JWT_TOKEN_BYTES` (64 KiB) überschreiten, werden
vor dem Parsen mit `JwtError.TokenTooLong` abgelehnt.

### Unterstützte Algorithmen {#supported-algorithms}

| ID | Art | Schlüssel |
| -- | --- | --------- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` deklariert außerdem JOSE-Varianten (`RS256`..`ES512`, `None`);
derzeit erkennt `parse_header` (das sowohl von `verify_compact` als auch von
`decode_header_only` verwendet wird) `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` und `"none"` (wobei `"none"` mit `JwtError.AlgNone` und nicht
erkannte `"RS256"`..`"ES512"`-Header mit `JwtError.AlgorithmMismatch`
abgelehnt werden), während `sign_compact` `None` und nicht implementierte
RSA-/ECDSA-Varianten mit `JwtError.WrongKeyKind` ablehnt.

### Sicherheitsprofil {#security-posture}

- **`"alg":"none"`** wird bedingungslos abgelehnt (`JwtError.AlgNone`).
- **Algorithmus-Verwechslung** wird durch das typisierte Enum `JwtKey`
  unterbunden — ein HMAC-Secret kann nicht dort übergeben werden, wo ein
  asymmetrischer Schlüssel erwartet wird.
- **`allowed_algorithms`** ist bei der Verifizierung verpflichtend — eine
  Wildcard-Akzeptanz von Algorithmen ist nicht erlaubt.
- **Signaturvergleich** erfolgt über `constant_time_eq`.
- **Claim-Prüfung** — `exp` / `nbf` mit konfigurierbarem `clock_skew_sec`
  gegenüber der Unix-Epoche `now_unix: Int` sowie optionale Gleichheitsprüfungen
  für `iss` / `aud`.

## `cose` — CBOR Object Signing (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Der CBOR-basierte Signier-Umschlag hinter WebAuthn-Passkeys, CWT
(CBOR Web Token, RFC 8392), mobilen Führerscheinen mDoc (ISO 18013-5)
und OAuth-DPoP-gebundenen Tokens. Die Felder von `CoseHeaders` sind privat;
konstruieren Sie Header über `CoseHeaders.new(alg)` und hängen Sie bei
Bedarf mit `.with_kid(kid_bytes)` eine Schlüssel-ID an.

### Sign1 (einzelner Unterzeichner) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC für einzelnen Empfänger) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Wire-Layout {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Geschützte Header (`{1: alg, [4: kid]}`) werden über
`core.encoding.cbor.encode_canonical` serialisiert, sodass Prüfer und
Unterzeichner unabhängig von der Einfügereihenfolge der CBOR-Map-Schlüssel
byteidentische Eingaben sehen.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Erzeugen + Verifizieren {#generate-verify}

`totp` und `totp_verify` nehmen Unix-Epochensekunden als `UInt64` entgegen
(nicht `Instant.now()`). `step_sec == 0` gibt `OtpError.InvalidStep` zurück,
und `totp_verify` lehnt negative Drift-Fenster sowie Fenster oberhalb von
`MAX_TOTP_WINDOW` (`100` Schritte) ab.

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-Byte-CSPRNG-Shared-Secret (auf >= MIN_SECRET_BYTES = 20 geklemmt)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30-Sekunden-Schritt, 6-stelliger Code, HMAC-SHA-256 (empfohlen gegenüber SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verifizierung mit ±1 Schritt Zeitdrift-Toleranz (Vergleich in konstanter Zeit)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Registrierungs-QR {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP und 1Password verarbeiten diese URI
direkt per QR-Scan. `OtpHash.Sha1` steht neben `OtpHash.Sha256` und
`OtpHash.Sha512` für die Kompatibilität mit älteren Authenticatoren bereit.

## `password_hash` — modulares PHC-Format {#passwordhash-phc-modular-format}

Das Protokoll `PasswordHasher` stellt
`hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` und
`verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`
bereit. Jeder PHC-String trägt seinen Algorithmus-Bezeichner, validierte
Parameter, das Salt und das Tag; bei der Verifizierung werden Tags in
konstanter Zeit verglichen.

### Argon2id-Unterstützung {#argon2id-support}

**Argon2id** (Version `0x13`) nach RFC 9106 in reinem Verum auf Basis von
RFC 7693 BLAKE2b ist in `core.security.kdf.argon2` implementiert und wird über
`core.security.password_hash` re-exportiert (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Für die rohe
Schlüsselableitung mit optionalem Secret (Pepper) und assoziierten Daten rufen
Sie `core.security.kdf.argon2.derive_raw` auf.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP-Sensitive-Standardwerte: 19.456 KiB, 2 Iterationen, 1 Lane, 16 B Salt, 32 B Tag
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` validiert die Profilparameter gegen
OWASP-Untergrenzen und erstellt einen Hasher mit einem 16-Byte-CSPRNG-Salt
und 32-Byte-Tag:

| Profil | Speicher (KiB) | Iterationen | Parallelität |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19.456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65.536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262.144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (oder
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) wird gegen
dieselben Grenzen validiert: `12_288..=4_194_304` KiB Speicher,
`2..=2_147_483_647` Iterationen, `1..=64` Lanes und
`memory_kib >= 8 * parallelism`. Werte außerhalb des Bereichs liefern
`PasswordHashError.WeakParameters`. Siehe
[`core.security.kdf`](/de/docs/stdlib/security/kdf) für `derive_raw` und
die vollständigen Parameterkonstanten.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Grenze | Limit | Verhalten außerhalb des Bereichs |
| ----- | ----- | -------------------------------- |
| Untergrenze Iterationen | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Obergrenze Iterationen | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (bei PHC-`verify` durchgesetzt; `pbkdf2_hmac_sha256` bildet eine Überschreitung der Obergrenze während `hash` auf `EncodingError` ab) |
| Salt-Bytes | `>= 8` (Standard `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Ausgabe-Bytes | `>= 16` (Standard `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` und `Pbkdf2Sha256Hasher` führen niemals stillschweigend
ein Downgrade oder einen Algorithmuswechsel durch: Ein PHC-String mit einem
anderen Algorithmus-Bezeichner liefert `PasswordHashError.UnsupportedBackend`,
wenn die Segmentanzahl übereinstimmt, oder `PasswordHashError.MalformedHash`,
wenn die `$`-Segmentanzahl abweicht (`6` Segmente für Argon2id gegenüber `5`
Segmenten für PBKDF2-SHA256).

## `token` — Sitzungs- / CSRF- / numerische Verifizierungs-Tokens {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP-Standard — URL-sicheres Base64, 256 Bit Entropie (32 Bytes)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Kleingeschriebenes Hex-Token (128 Bit Entropie = 16 Bytes)
let api_key = generate_hex(16);

// Gleichverteilter dezimaler Verifizierungscode (Rejection-Sampling zur Vermeidung von Modulo-Bias)
let email_code = generate_numeric(6);

// Vergleich in konstanter Zeit
let ok = compare_tokens(&incoming, &stored_in_db);
```

Alle Konstruktoren beziehen Zufallsbytes aus `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` klemmt kurze Byte-Längen-Anforderungen auf mindestens
128 Bit Entropie hoch. `generate_numeric(digits)` verwendet Rejection-Sampling
über eine gleichverteilte 32-Bit-Ziehung, sodass jede Dezimalziffer an jeder
Position ohne Modulo-Bias gleich wahrscheinlich ist.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Ein-Suite-Implementierung — das gängige HPKE-Profil, das jede Bereitstellung
unterstützt:

| Rolle | ID | Wert |
| ---- | -- | ---- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Modus | `0` | Base |

Verwendet von ECH (Encrypted ClientHello, TLS 1.3), MLS-Messaging, Privacy Pass
und Oblivious DoH.

### Sender {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Empfänger {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Sequenznummern steigen monoton; ein Überlauf ist gemäß RFC 9180 §5.2 fatal.
Bei einem Fehlschlag von AEAD-`open` wird niemals Klartext offengelegt.

## `merkle` — Binärer Merkle-Baum (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Jedes Blatt legt sich auf seine ursprünglichen Bytes und seine Position fest.
Ein Prüfer nutzt die authentifizierte Wurzel und Baumgröße, um einen
Inklusionsbeweis zu überprüfen.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Um einen Beweis zu übertragen, rufen Sie `proof.into_siblings()` auf. Das
Ergebnis enthält die 32-Byte-SHA-256-Geschwister-Hashes in Blatt-zu-Wurzel-Reihenfolge.
Rekonstruieren Sie den Beweis mit `InclusionProof.from_siblings(siblings)` und
verifizieren Sie ihn gegen die authentifizierte Wurzel, Baumgröße, den Blattindex
und die ursprünglichen Blattbytes. Ein zusätzlicher oder fehlender Geschwister-Hash
lässt die Verifizierung fehlschlagen.

Für ein Append-Only-Log erzeugt `core.security.transparency_log.consistency_proof`
einen Pfad zwischen zwei Präfixgrößen, einschließlich eines historischen Heads.
`verify_consistency` prüft diesen Pfad gegen beide übergebenen Baumköpfe. Es
lehnt fehlerhafte Hash-Längen, geänderte Wurzeln bei nicht-leeren Präfixen
sowie überzählige Geschwister ab. Verifizieren Sie die Signatur jedes Heads gegen
den erwarteten Betreiberschlüssel, bevor Sie ihm vertrauen.
[RFC 9162, Merkle-Konsistenzbeweise](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Domänensepariertes Hashing {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Die Präfix-Bytes `0x00` / `0x01` verhindern Second-Preimage-Kollisionen
zwischen Blättern und inneren Knoten (Halevi-Krawczyk 1997).

Für Rekor-v1-Einträge akzeptiert `core.security.sigstore.entry_id.RekorEntryId.parse`
einen 64-stelligen hexadezimalen Blatt-Hash mit einem optionalen 16-stelligen
hexadezimalen Baum-ID-Präfix. Seine Methode `decode_body` gibt die dekodierten
Bytes zurück, wenn deren Blatt-Hash übereinstimmt. Um Inklusion nachzuweisen,
verifizieren Sie den Audit-Pfad gegen einen authentifizierten Checkpoint.

### Behandlung ungerader Blattanzahl {#odd-leaf-handling}

Wenn eine Ebene eine ungerade Anzahl von Einträgen hat, wird der letzte
Eintrag unverändert auf die nächste Ebene befördert — dies entspricht RFC 6962
und vermeidet die Bitcoin-Familien-Duplikationskollision CVE-2012-2459, bei der
zwei verschiedene Bäume auf dieselbe Wurzel hashen konnten.

## Sigstore-Antworten {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` übernimmt ein
Byte-Slice mit einer Fulcio-v2-Antwort. Es akzeptiert eine eingebettete oder
abgetrennte SCT-Variante und gibt jedes PEM-Zertifikat als DER in der
übergebenen Reihenfolge zurück. Die abgetrennte Variante gibt zudem die
dekodierten `signedCertificateTimestamp`-Bytes in `scts_raw` zurück. Eingebettete
Zeitstempel verbleiben im Zertifikat. Der Parser prüft das 256-KiB-Limit,
UTF-8, doppelte JSON-Schlüssel sowie Label und Anzahl der PEM-Blöcke in jedem
Array-Element. Ein `P256PublicKey` liefert seine SEC-1-Kodierung über
`into_bytes()`. Fulcio-Hilfsfunktionen für öffentliche Schlüssel und
Proof-of-Possession geben ein `Result` zurück, sodass Aufrufer Fehler bei
P-256-Schlüsseloperationen propagieren können.

`core.security.sigstore.rekor.parse_log_entry_response` übernimmt eine
Byte-Liste mit einem einzelnen Rekor-v1-Eintrag. Es prüft die UUID gegen den
exakten dekodierten Rumpf und behält den ursprünglichen Base64-Rumpf sowie den
signierten Eintragszeitstempel bei. Es dekodiert `hashedrekord 0.0.1`,
`intoto 0.0.2` und `dsse 0.0.1`. Andere Arten und Versionen tragen ihr
ursprüngliches JSON in `EntryBody.Raw`. Der geparste Digest stellt seinen
Algorithmus und seinen hexadezimalen String über `algorithm()` und `hex()`
bereit. `EntryBody` implementiert `PartialEq`. Seine `Raw`-Variante vergleicht
das erhaltene JSON strukturell.

`core.security.sigstore.rekor.verify_inclusion_proof` prüft die Zugehörigkeit am
Shard-lokalen Index des Beweises. Der Eintrag trägt außerdem seinen signierten
virtuellen Log-Index. Authentifizieren Sie den Checkpoint und das SET, um das
Ergebnis als signierten Log-Nachweis zu verwenden.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
konstruiert einen Rekor-Checkpoint aus authentifizierten Shard-Metadaten. Ein
ungeshardetes Log beginnt bei null. Ein Beweis an Position 2 in einem Shard,
der bei 1000 beginnt, muss zu einem signierten Eintrag bei Index 1002 gehören.
Der Prüfer verlangt dasselbe Log, dieselbe Baumgröße und Wurzel, verifiziert den
signierten Eintragszeitstempel und berechnet den Merkle-Pfad neu. Ungültige
Hashes und nicht darstellbare Indexbereiche liefern `None`.

`IdentityMatcher.matches(subject)` prüft ein exaktes Subject, einen Glob oder
eine Domäne. Ein `?` in einem Glob passt auf genau einen Unicode-Skalarwert. Eine
Domäne passt auf den Host einer HTTP- oder HTTPS-Subject-URI bzw. die Domäne
eines E-Mail-Subjects. URL-Benutzerinformationen, Pfade, Abfragen und Fragmente
liefern nicht den Host. Fulcios aktuelle OIDC-Issuer-Erweiterung kodiert einen
einzelnen DER-`UTF8String`. Trägt ein Zertifikat zusätzlich die ältere
Issuer-Erweiterung, müssen beide Texte übereinstimmen.

Erzeugen Sie die Eingaben für den Prüfer mit `ExpectedIdentity.new(issuer, matcher)`
und `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Eine `RekorClientConfig.new(base_url, public_key, log_id_hex)` übernimmt den
P-256-Schlüssel und die Log-Kennung aus den vertrauenswürdigen Metadaten des
Aufrufers und prüft die 32-Byte-Kodierung der Kennung. Log-ID und SET verwenden
exakt die aufgezeichneten Bytes.

Ein geparstes `X509Certificate` stellt die ursprünglichen Bytes über
unveränderliche Slices bereit. `der_bytes()` liefert das gesamte Zertifikat,
`tbs_der_bytes()` liefert das vollständige DER-kodierte `TBSCertificate`, das
der Aussteller signiert hat, und `signature_bytes()` liefert die Signatur-Oktette
nach der Unused-Bit-Anzahl des `BIT STRING`. Jeder Slice leiht sein Zertifikat
aus. Prüfer können die ursprünglichen Bytes vergleichen oder hashen, ohne das
Zertifikat neu zu kodieren.

`validate_chain` nimmt zuerst das End-Entity-Zertifikat entgegen, gefolgt von
etwaigen Zwischenzertifikaten und optional dem Vertrauensanker. Ein leerer Pfad
oder ein Pfad, der nur den vertrauenswürdigen Anker enthält, gibt
`ChainError.EmptyChain` zurück. `TrustStore.contains` vergleicht den kodierten
Subject-Namen und den öffentlichen Schlüssel. Ein unbekannter Aussteller, ein
Blatt vor seinem Gültigkeitsfenster und ein abgelaufenes Blatt erzeugen
unterschiedliche Fehler.

DNS-Namensbeschränkungen verwenden die Felder für erlaubte und ausgeschlossene
`GeneralSubtrees` im Zertifikat. Der Abgleich ist ASCII-groß-/kleinschreibungsunabhängig
und beachtet Label-Grenzen. Ein ausgeschlossener Teilbaum schließt auch seine
Nachkommen aus. Ed25519-Zertifikatssignaturen werden direkt über die
RFC-8032-Implementierung in reinem Verum in `core.security.ecc.ed25519`
verifiziert (ref10-artige `GF(2^255 − 19)`-Arithmetik mit strikten Prüfungen
auf kanonische Kodierung und kleine Untergruppenordnung), ohne externe
Bibliothek oder separates Host-Intrinsic.

## Weiterführende Literatur {#further-reading}

- [`hash`](/de/docs/stdlib/hash) — zugrundeliegende SHA- / CRC- /
  nicht-kryptografische Fingerprint-Primitive.
- [`ecc`](/de/docs/stdlib/security/ecc) — Ed25519- / X25519- / P-256-Kurven,
  auf denen diese Primitive aufbauen.
- [encoding/cbor](/de/docs/stdlib/encoding) + [encoding/jcs](/de/docs/stdlib/encoding)
  — die Serialisierungsschichten, über denen COSE + JCS-signiertes JSON laufen.

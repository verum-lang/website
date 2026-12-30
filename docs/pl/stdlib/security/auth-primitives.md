---
sidebar_position: 15
title: "Prymitywy uwierzytelniania"
description: "JWT, COSE, TOTP/HOTP, haszowanie haseł (Argon2id i PBKDF2), generowanie tokenów, HPKE oraz drzewa Merkle"
status: partial
status_detail: "Pierścień 5 (domain) oraz Pierścień 5.5 (weryfikatory łańcucha dostaw). Zestawy testów zgodności w interpreterze przechodzą dla core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} oraz podmodułów x509; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/pl/docs/stdlib/security/auth-primitives"
---

# Prymitywy uwierzytelniania `core.security` {#core-security-auth-primitives}

**Pierścień 5 (`domain`) — wysokopoziomowe prymitywy uwierzytelniania, podpisywania, haszowania haseł oraz zobowiązań kryptograficznych**

Wysokopoziomowe prymitywy uwierzytelniania i autoryzacji zbudowane na bazie
niskopoziomowej kryptografii. Sięga po nie każda usługa sieciowa, aplikacja mobilna
oraz proces uwierzytelniania dwuskładnikowego (2FA).

## W skrócie {#at-a-glance}

| Moduł | Format | Typowe zastosowanie |
| ------ | ------ | ----------- |
| `jwt` | Oparty na JSON | Tokeny bearer API, OAuth/OIDC |
| `cose` | Oparty na CBOR | Klucze passkey WebAuthn, CWT, mDoc |
| `otp` | Ciąg cyfr | Kody 2FA / weryfikacja e-mail |
| `password_hash` | Ciąg PHC | Przechowywanie haseł kont użytkowników |
| `token` | Tekst/bajty | Identyfikatory sesji, tokeny CSRF, klucze API |
| `hpke` | Koperta binarna | ECH, MLS, Privacy Pass |
| `merkle` | Drzewo skrótów | Dzienniki przejrzystości, Sigstore, TUF |

## Szybki start {#quick-start}

Podpisz i zweryfikuj kompaktowy token JWT HS256 z jawną listą dozwolonych algorytmów:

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

### Podpisywanie {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Weryfikacja {#verify}

`VerifyOptions` udostępnia swoje pięć pól konfiguracyjnych publicznie
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) obok ergonomicznych konstruktorów: zbuduj go za pomocą
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` — przekazując
sekundy epoki Uniksa jako `Int` — i wywołuj łańcuchowo `.with_iss(...)` oraz
`.with_aud(...)` według potrzeb:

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

Użyj `decode_header_only(&token)`, gdy musisz odczytać `header.key_id()`
lub `header.algorithm()`, aby wybrać klucz weryfikujący przed wywołaniem
`verify_compact` (nigdy nie ufaj niezweryfikowanemu nagłówkowi). Uzyskuj
dostęp do zweryfikowanych roszczeń poprzez `parsed.claims()`. Tokeny
przekraczające `MAX_JWT_TOKEN_BYTES` (64 KiB) są odrzucane z błędem
`JwtError.TokenTooLong` przed parsowaniem.

### Obsługiwane algorytmy {#supported-algorithms}

| ID | Rodzaj | Klucz |
| -- | ------ | ----- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` deklaruje również warianty JOSE (`RS256`..`ES512`, `None`);
obecnie `parse_header` (używana zarówno przez `verify_compact`, jak i
`decode_header_only`) rozpoznaje `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` oraz `"none"` (odrzucając `"none"` błędem `JwtError.AlgNone`,
a nierozpoznane nagłówki `"RS256"`..`"ES512"` błędem
`JwtError.AlgorithmMismatch`), podczas gdy `sign_compact` odrzuca `None` oraz
niezaimplementowane warianty RSA/ECDSA błędem `JwtError.WrongKeyKind`.

### Bezpieczeństwo {#security-posture}

- **`"alg":"none"`** odrzucane bezwarunkowo (`JwtError.AlgNone`).
- **Mylenie algorytmów** blokowane przez typowane wyliczenie `JwtKey` —
  sekret HMAC nie może zostać przekazany tam, gdzie oczekiwany jest klucz asymetryczny.
- **`allowed_algorithms`** jest obowiązkowe przy weryfikacji — akceptacja
  dowolnego algorytmu za pomocą symbolu wieloznacznego jest zabroniona.
- **Porównywanie podpisów** poprzez `constant_time_eq`.
- **Egzekwowanie roszczeń** — `exp` / `nbf` z konfigurowalnym
  `clock_skew_sec` względem epoki Uniksa `now_unix: Int`, wraz z opcjonalnym
  sprawdzaniem równości `iss` / `aud`.

## `cose` — podpisywanie obiektów CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Oparta na CBOR koperta podpisująca stojąca za kluczami passkey WebAuthn,
CWT (CBOR Web Token, RFC 8392), mobilnymi prawami jazdy mDoc (ISO 18013-5)
oraz tokenami powiązanymi z OAuth DPoP. Pola `CoseHeaders` są prywatne;
konstruuj nagłówki przez `CoseHeaders.new(alg)` i dołączaj opcjonalny
identyfikator klucza za pomocą `.with_kid(kid_bytes)`.

### Sign1 (pojedynczy podpisujący) {#sign1-single-signer}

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

### Mac0 (MAC dla pojedynczego odbiorcy) {#mac0-single-recipient-mac}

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

### Układ przewodowy {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Chronione nagłówki (`{1: alg, [4: kid]}`) są serializowane przez
`core.encoding.cbor.encode_canonical`, dzięki czemu weryfikator i podpisujący
otrzymują identyczne co do bajtu dane wejściowe niezależnie od kolejności
wstawiania kluczy mapy CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Generowanie + weryfikacja {#generate-verify}

`totp` oraz `totp_verify` przyjmują sekundy epoki Uniksa jako `UInt64` (a nie
`Instant.now()`). `step_sec == 0` zwraca `OtpError.InvalidStep`, a
`totp_verify` odrzuca ujemne okna dryftu oraz okna powyżej `MAX_TOTP_WINDOW`
(`100` kroków).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32-bajtowy sekret współdzielony z CSPRNG (przycinany do >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Krok 30-sekundowy, 6-cyfrowy kod, HMAC-SHA-256 (zalecane zamiast SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Weryfikacja z tolerancją dryftu zegara ±1 krok (porównanie stałoczasowe)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### Kod QR do rejestracji {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP oraz 1Password bezpośrednio obsługują
ten URI po zeskanowaniu kodu QR. `OtpHash.Sha1` jest dostępne w celu
zachowania kompatybilności ze starszymi aplikacjami uwierzytelniającymi,
obok `OtpHash.Sha256` oraz `OtpHash.Sha512`.

## `password_hash` — format modularny PHC {#passwordhash-phc-modular-format}

Protokół `PasswordHasher` udostępnia `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
oraz `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Każdy ciąg PHC zawiera identyfikator algorytmu, zweryfikowane parametry,
sól oraz znacznik, a weryfikacja porównuje znaczniki w czasie stałym.

### Wsparcie dla Argon2id {#argon2id-support}

Czysta implementacja RFC 9106 **Argon2id** w Verum (wersja `0x13`) oparta na
BLAKE2b z RFC 7693 znajduje się w `core.security.kdf.argon2` i jest
reeksportowana przez `core.security.password_hash` (`Argon2idHasher`,
`Argon2idProfile`, `Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Do surowego
wyprowadzania kluczy z opcjonalnym sekretem (pepper) i danymi skojarzonymi
wywołuj `core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Domyślne ustawienia OWASP Sensitive: 19 456 KiB, 2 iteracje, 1 wątek, 16 B soli, 32 B znacznika
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` waliduje parametry profilu względem
minimów OWASP i konstruuje funkcję skrótu z 16-bajtową solą CSPRNG oraz
32-bajtowym znacznikiem:

| Profil | Pamięć (KiB) | Iteracje | Równoległość |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19 456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65 536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262 144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (lub
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) jest walidowane
według tych samych granic: `12_288..=4_194_304` KiB pamięci,
`2..=2_147_483_647` iteracji, `1..=64` ścieżek równoległych oraz
`memory_kib >= 8 * parallelism`. Wartości spoza zakresu zwracają
`PasswordHashError.WeakParameters`. Zobacz
[`core.security.kdf`](/pl/docs/stdlib/security/kdf), aby zapoznać się z
`derive_raw` oraz pełnymi stałymi parametrów.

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

| Granica | Limit | Działanie poza zakresem |
| ----- | ----- | -------------------- |
| Dolny limit iteracji | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Górny limit iteracji | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (egzekwowane podczas `verify` dla PHC; `pbkdf2_hmac_sha256` mapuje przekroczenie górnego limitu podczas `hash` na `EncodingError`) |
| Bajty soli | `>= 8` (domyślnie `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Bajty wyjścia | `>= 16` (domyślnie `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` oraz `Pbkdf2Sha256Hasher` nigdy po cichu nie obniżają wymagań
ani nie przełączają algorytmów: ciąg PHC z innym identyfikatorem algorytmu
zwraca `PasswordHashError.UnsupportedBackend`, gdy liczba segmentów się
zgadza, lub `PasswordHashError.MalformedHash`, gdy liczba segmentów `$`
się różni (`6` segmentów dla Argon2id wobec `5` segmentów dla PBKDF2-SHA256).

## `token` — tokeny sesyjne / CSRF / numeryczne tokeny weryfikacyjne {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Domyślne ustawienie OWASP — Base64 bezpieczne dla URL, 256 bitów entropii (32 bajty)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token szesnastkowy małymi literami (128 bitów entropii = 16 bajtów)
let api_key = generate_hex(16);

// Równomierny kod dziesiętny (próbkowanie z odrzuceniem eliminuje błąd modulo)
let email_code = generate_numeric(6);

// Porównanie stałoczasowe
let ok = compare_tokens(&incoming, &stored_in_db);
```

Wszystkie konstruktory korzystają z `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` podnosi zbyt krótkie żądania długości bajtowej co najmniej
do 128 bitów entropii. `generate_numeric(digits)` używa próbkowania z odrzuceniem
na równomiernym losowaniu 32-bitowym, dzięki czemu każda cyfra dziesiętna na
każdej pozycji jest jednakowo prawdopodobna bez błędu modulo.

## `hpke` — hybrydowe szyfrowanie kluczem publicznym (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implementacja pojedynczego zestawu — wspólnego profilu HPKE obsługiwanego przez
każde wdrożenie:

| Rola | ID | Wartość |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Tryb | `0` | Base |

Używane przez ECH (Encrypted ClientHello, TLS 1.3), komunikację MLS,
Privacy Pass oraz Oblivious DoH.

### Nadawca {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Odbiorca {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Numery sekwencyjne rosną monotonicznie; ich zawinięcie jest błędem krytycznym
zgodnie z RFC 9180 §5.2. Tekst jawny nigdy nie jest ujawniany przy niepowodzeniu
otwarcia AEAD.

## `merkle` — binarne drzewo Merkle (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Każdy liść zobowiązuje się do swoich pierwotnych bajtów i pozycji. Weryfikator
używa uwierzytelnionego korzenia oraz rozmiaru drzewa do sprawdzenia dowodu
przynależności.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Aby przesłać dowód, wywołaj `proof.into_siblings()`. Wynik zawiera 32-bajtowe
skróty SHA-256 węzłów bliźniaczych w kolejności od liścia do korzenia. Odtwórz
dowód za pomocą `InclusionProof.from_siblings(siblings)` i zweryfikuj go względem
uwierzytelnionego korzenia, rozmiaru drzewa, indeksu liścia i oryginalnych bajtów
liścia. Nadmiarowy lub brakujący węzeł bliźniaczy powoduje porażkę weryfikacji.

Dla dziennika typu append-only `core.security.transparency_log.consistency_proof`
tworzy ścieżkę między dwoma rozmiarami prefiksu, w tym historyczną głową drzewa.
`verify_consistency` sprawdza tę ścieżkę względem obu dostarczonych głów drzewa.
Odrzuca zniekształcone długości skrótów, zmienione korzenie dla niepustych prefiksów
oraz nadmiarowe węzły bliźniacze. Przed zaufaniem każdej głowie zweryfikuj jej
podpis względem oczekiwanego klucza operatora. [RFC 9162, Dowody spójności Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Haszowanie z separacją domen {#domain-separated-hashing}

```text
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Bajty prefiksu 0x00 / 0x01 zapobiegają kolizjom drugiego przeciwobrazu pomiędzy
liśćmi a węzłami wewnętrznymi (Halevi-Krawczyk 1997).

Dla wpisów Rekor v1 `core.security.sigstore.entry_id.RekorEntryId.parse`
przyjmuje 64-znakowy szesnastkowy skrót liścia z opcjonalnym 16-znakowym
szesnastkowym prefiksem ID drzewa. Metoda `decode_body` zwraca zdekodowane
bajty, gdy zgadza się ich skrót liścia. Aby dowieść przynależności, zweryfikuj
ścieżkę audytu względem uwierzytelnionego punktu kontrolnego.

### Obsługa nieparzystej liczby liści {#odd-leaf-handling}

Gdy poziom ma nieparzystą liczbę wpisów, ostatni wpis jest promowany bez zmian
na kolejny poziom — zgodnie z RFC 6962 i z uniknięciem kolizji duplikacji z
rodziny Bitcoin (CVE-2012-2459), w której dwa różne drzewa mogłyby dawać ten
sam skrót korzenia.

## Odpowiedzi Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` przyjmuje wycinek
bajtów zawierający odpowiedź Fulcio v2. Akceptuje jeden wariant z osadzonym lub
odłączonym SCT i zwraca każdy certyfikat PEM w postaci DER w dostarczonej
kolejności. Wariant odłączony zwraca również zdekodowane bajty
`signedCertificateTimestamp` w `scts_raw`. Osadzone znaczniki czasu pozostają
w certyfikacie. Parser sprawdza limit 256 KiB, UTF-8, duplikaty kluczy JSON
oraz etykietę i liczbę bloków PEM w każdym elemencie tablicy. `P256PublicKey`
dostarcza swoje kodowanie SEC 1 poprzez `into_bytes()`. Pomocniki klucza
publicznego Fulcio i dowodu posiadania zwracają `Result`, dzięki czemu
wywołujący mogą propagować błąd operacji na kluczu P-256.

`core.security.sigstore.rekor.parse_log_entry_response` przyjmuje listę bajtów
zawierającą pojedynczy wpis Rekor v1. Sprawdza UUID względem dokładnie
zdekodowanego ciała oraz zachowuje oryginalne ciało Base64 i podpisany znacznik
czasu wpisu (SET). Dekoduje `hashedrekord` 0.0.1, `intoto` 0.0.2 i `dsse` 0.0.1.
Pozostałe rodzaje i wersje przenoszą oryginalny JSON w `EntryBody.Raw`.
Sparsowany skrót udostępnia swój algorytm oraz napis szesnastkowy poprzez
`algorithm()` i `hex()`. `EntryBody` implementuje `PartialEq`. Wariant `Raw`
porównuje zachowany JSON strukturalnie.

`core.security.sigstore.rekor.verify_inclusion_proof` sprawdza przynależność
pod lokalnym dla sharda indeksem dowodu. Wpis niesie także swój podpisany
wirtualny indeks dziennika. Uwierzytelnij punkt kontrolny oraz SET, aby użyć
wyniku jako podpisanego dowodu dziennika.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
konstruuje punkt kontrolny Rekor z uwierzytelnionych metadanych sharda.
Nieshardowany dziennik zaczyna się od zera. Dowód na pozycji 2 w shardzie
zaczynającym się od 1000 musi towarzyszyć podpisanemu wpisowi pod indeksem 1002.
Weryfikator wymaga tego samego dziennika, rozmiaru drzewa i korzenia, weryfikuje
podpisany znacznik czasu wpisu i przelicza ścieżkę Merkle. Nieprawidłowe skróty
oraz niereprezentowalne zakresy indeksów zwracają `None`.

`IdentityMatcher.matches(subject)` testuje dokładny podmiot, wzorzec glob lub
domenę. Znak `?` we wzorcu glob dopasowuje jeden skalar Unicode. Domena
dopasowuje hosta URI podmiotu HTTP lub HTTPS albo domenę podmiotu e-mail.
Informacje o użytkowniku w URL, ścieżki, zapytania i fragmenty nie dostarczają
hosta. Bieżące rozszerzenie wystawcy OIDC w Fulcio koduje jeden DER UTF8String.
Gdy certyfikat zawiera także starsze rozszerzenie wystawcy, ich tekst musi
się zgadzać.

Twórz dane wejściowe weryfikatora za pomocą `ExpectedIdentity.new(issuer, matcher)`
oraz `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` pobiera klucz P-256
oraz identyfikator dziennika z zaufanych metadanych wywołującego i sprawdza
32-bajtowe kodowanie identyfikatora. ID dziennika i SET używają dokładnie
zapisanych bajtów.

Sparsowany `X509Certificate` udostępnia oryginalne bajty poprzez niemutowalne
wycinki. `der_bytes()` zwraca cały certyfikat, `tbs_der_bytes()` zwraca kompletny
zakodowany w DER `TBSCertificate` podpisany przez wystawcę, a `signature_bytes()`
zwraca oktety podpisu po liczbie nieużywanych bitów `BIT STRING`. Każdy wycinek
pożycza ze swojego certyfikatu. Weryfikatory mogą porównywać lub haszować
oryginalne bajty bez ponownego kodowania certyfikatu.

`validate_chain` przyjmuje najpierw certyfikat podmiotu końcowego, następnie
dowolne certyfikaty pośrednie i opcjonalnie kotwicę zaufania. Pusta ścieżka lub
ścieżka zawierająca wyłącznie zaufaną kotwicę zwraca `ChainError.EmptyChain`.
`TrustStore.contains` porównuje zakodowaną nazwę podmiotu i klucz publiczny.
Nieznany wystawca, liść przed okresem ważności oraz wygasły liść zwracają
odrębne błędy.

Ograniczenia nazw DNS korzystają z dozwolonych i wykluczonych pól
`GeneralSubtrees` w certyfikacie. Dopasowywanie jest niewrażliwe na wielkość
liter ASCII i respektuje granice etykiet. Wykluczone poddrzewo wyklucza również
swoich potomków. Podpisy certyfikatów Ed25519 są weryfikowane bezpośrednio
poprzez czystą implementację RFC 8032 w Verum w `core.security.ecc.ed25519`
(arytmetyka w ciele GF(2^255 − 19) w stylu ref10 ze ścisłym sprawdzaniem
kodowania kanonicznego i małego rzędu), bez wymagania jakiejkolwiek zewnętrznej
biblioteki ani osobnej funkcji wewnętrznej hosta.

## Dalsza lektura {#further-reading}

- [`hash`](/pl/docs/stdlib/hash) — bazowe prymitywy SHA / CRC /
  niekryptograficznych odcisków palców.
- [`ecc`](/pl/docs/stdlib/security/ecc) — krzywe Ed25519 / X25519 / P-256,
  na których opierają się te prymitywy.
- [encoding/cbor](/pl/docs/stdlib/encoding) + [encoding/jcs](/pl/docs/stdlib/encoding)
  — warstwy serializacji, nad którymi działają COSE + JSON podpisany za pomocą JCS.

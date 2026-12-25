---
title: "Prymitywy uwierzytelniania"
description: "JWT, COSE, TOTP/HOTP, haszowanie haseł, generowanie tokenów, drzewa Merkle"
locale: "pl"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/pl/docs/stdlib/security/auth-primitives"
---

# Prymitywy uwierzytelniania `core.security` {#core-security-auth-primitives}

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Podpisywanie {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Weryfikacja {#verify}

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

### Obsługiwane algorytmy {#supported-algorithms}

| ID | Rodzaj | Klucz |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Profil bezpieczeństwa {#security-posture}

- **`"alg":"none"`** jest odrzucane bezwarunkowo (obejście CVE-2015-2951 nie może
  zostać ponownie włączone).
- **Zamiana algorytmów (algorithm confusion)** jest blokowana przez typowane
  wyliczenie `JwtKey` — sekret HMAC nie może przejść tam, gdzie oczekiwany jest
  klucz asymetryczny.
- **`allowed_algorithms`** jest obowiązkowe podczas weryfikacji — podejście z
  symbolem wieloznacznym „akceptuj cokolwiek deklaruje token” nie jest wspierane.
- **Porównanie podpisu** poprzez `constant_time_eq`.
- **Egzekwowanie oświadczeń (claims)** — `exp` / `nbf` z konfigurowalną tolerancją
  przesunięcia zegara, opcjonalne sprawdzenie równości `iss` / `aud`.

## `cose` — Podpisywanie obiektów CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

Koperta podpisująca oparta na CBOR, stojąca za kluczami passkey WebAuthn, CWT
(CBOR Web Token, RFC 8392), mobilnymi prawami jazdy mDoc (ISO 18013-5) oraz
tokenami OAuth powiązanymi z DPoP.

### Sign1 (pojedynczy podpisujący) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Weryfikacja po stronie odbiorcy.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC dla pojedynczego odbiorcy) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Układ sieciowy {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Nagłówki chronione ({1: alg, [4: kid]}) są serializowane za pomocą
`cbor.encode_canonical`, dzięki czemu weryfikator i podpisujący widzą identyczne
co do bajtu dane wejściowe, niezależnie od kolejności wstawiania kluczy mapy CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Generowanie + weryfikacja {#generate-verify}

```verum
// 32-bajtowy wspólny sekret.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Klasyczny krok 30-sekundowy, 6-cyfrowy kod, SHA-256 (zalecany zamiast SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Weryfikacja z tolerancją dryfu zegara ±1 krok.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

Weryfikacja używa `constant_time_eq` — czas wykonania dla błędnego kodu jest
nieodróżnialny od czasu wykonania dla prawidłowego kodu.

### Kod QR rejestracji {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password obsługują ten identyfikator
URI bezpośrednio poprzez skanowanie kodu QR.

### Jednorodność cyfr {#digit-uniformity}

`generate_numeric(digits)` wykorzystuje losowanie przez odrzucanie (rejection sampling)
na 32-bitowym losowaniu jednostajnym w celu wyeliminowania błędu modulo — każda cyfra
na każdej pozycji jest jednakowo prawdopodobna, nawet dla alfabetów niebędących
potęgami liczby 10.

## `password_hash` — format modularny PHC {#passwordhash-phc-modular-format}

Protokół `PasswordHasher` udostępnia metody `hash` oraz `verify`. Wybierz
implementację jawnie. Ciąg PHC przechowuje identyfikator algorytmu, parametry,
sól oraz znacznik.

### Obsługa Argon2id {#argon2id-support}

**Verum nie potrafi tworzyć ani weryfikować skrótów Argon2id.** Biblioteka
udostępnia `Argon2idHasher` i waliduje jego konfigurację. Funkcja wyprowadzania
zwraca `PasswordHashError.UnsupportedBackend` dla poprawnych danych wejściowych.
Skonstruowanie hashera ani zwalidowanie profilu nie oznacza zatem dostępności
algorytmu wyprowadzania. Traktuj ten błąd jako niedostępną operację. Niezgodność
hasła zwróciłaby `Result.Ok(false)`.

`Argon2idHasher.from_profile` waliduje następujące parametry.

| Profil | Pamięć (KiB) | Iteracje | Równoległość |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Profil `Custom` przyjmuje `memory_kib`, `iterations` oraz `parallelism`.
Walidator akceptuje od 12 288 do 4 194 304 KiB pamięci, od 2 do 2 147 483 647
iteracji oraz od 1 do 64 linii równoległości (lanes). Pamięć musi wynosić co
najmniej osiem KiB na linię. Wartości spoza zakresu powodują błąd
`PasswordHashError.WeakParameters`. Zniekształcony ciąg PHC może zawieść podczas
parsowania przed uruchomieniem wyprowadzania.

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

| Granica | Próg minimalny / maksymalny | Akcja poza zakresem |
| ----- | ----- | ------------ |
| Iteracje | `MIN_PBKDF2_ITERATIONS` = 100 000 | `WeakParameters` |
| Bajty soli | 8 | `WeakParameters` |
| Bajty wyjścia | 16 | `WeakParameters` |
| Górny limit iteracji | `MAX_PBKDF2_ITERATIONS` = 10 000 000 | `WeakParameters` |

Jawny wybór `Pbkdf2Sha256Hasher` używa implementacji PBKDF2.
Operacja Argon2id nigdy nie przełącza algorytmów w razie błędu.

Każda konfiguracja poniżej progu jest odrzucana w momencie haszowania — bez
cichego przejścia na słabsze parametry. Ciąg PHC niesie każdy parametr, dzięki
czemu weryfikacja nie potrzebuje bocznej wiedzy o tym, jak skonfigurowano hasher.

## `token` — tokeny sesyjne / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Domyślny OWASP — URL-safe base64, 256 bitów entropii.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Zapis szesnastkowy jest bardziej przyjazny w logach.
let api_key = token.generate_hex(16);

// Sprawdzenie weryfikacyjne w czasie niezależnym od dopasowania początkowych bajtów.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Wszystkie konstruktory korzystają z `fill_secure` (CSPRNG); bez zastępowania
słabym PRNG. `MIN_TOKEN_BYTES = 16` podciąga w górę każde przypadkowe żądanie
krótkiego tokenu do poziomu co najmniej 128 bitów entropii.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementacja jednego zestawu — wspólny profil HPKE obsługiwany przez każde
wdrożenie:

| Rola | ID | Wartość |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Tryb | 0 | Base |

Używany przez ECH (Encrypted ClientHello, TLS 1.3), komunikatory MLS,
Privacy Pass oraz Oblivious DoH.

### Nadawca {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Odbiorca {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

Numery sekwencyjne rosną monotonicznie; zawinięcie licznika jest błędem krytycznym
zgodnie z RFC 9180 §5.2. Tekst jawny nigdy nie jest ujawniany przy niepowodzeniu
otwarcia AEAD.

## `merkle` — Binarne drzewo Merkle (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Każdy liść zobowiązuje się do swoich oryginalnych bajtów i pozycji. Weryfikator
używa uwierzytelnionego korzenia oraz rozmiaru drzewa do sprawdzenia dowodu
przynależności (inclusion proof).

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Aby przesłać dowód, wywołaj `proof.into_siblings()`. Wynik zawiera 32-bajtowe
skróty SHA-256 węzłów braterskich w kolejności od liścia do korzenia. Zrekonstruuj
dowód za pomocą `InclusionProof.from_siblings(siblings)` i zweryfikuj go względem
uwierzytelnionego korzenia, rozmiaru drzewa, indeksu liścia oraz oryginalnych
bajtów liścia. Nadmiarowy lub brakujący węzeł braterski powoduje niepowodzenie
weryfikacji.

Dla dziennika tylko do dopisywania `core.security.transparency_log.consistency_proof`
generuje ścieżkę między dwoma rozmiarami prefiksów, w tym historyczną głową
(head). `verify_consistency` sprawdza tę ścieżkę względem obu dostarczonych
głów drzewa. Odrzuca zniekształcone długości skrótów, zmienione korzenie dla
niepustych prefiksów oraz nadmiarowe węzły braterskie. Zweryfikuj podpis każdej
głowy względem oczekiwanego klucza operatora, zanim jej zaufasz.
[RFC 9162, dowody spójności Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Haszowanie z separacją domen {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

Bajty prefiksu 0x00 / 0x01 zapobiegają kolizjom drugiego przeciwobrazu między
liśćmi a węzłami wewnętrznymi (Halevi-Krawczyk 1997).

Dla wpisów Rekor v1 metoda `core.security.sigstore.entry_id.RekorEntryId.parse`
przyjmuje 64-znakowy szesnastkowy skrót liścia z opcjonalnym 16-znakowym
szesnastkowym prefiksem ID drzewa. Jej metoda `decode_body` zwraca zdekodowane
bajty, gdy ich skrót liścia się zgadza. Aby potwierdzić przynależność, zweryfikuj
ścieżkę audytu względem uwierzytelnionego punktu kontrolnego (checkpoint).

### Obsługa nieparzystej liczby liści {#odd-leaf-handling}

Gdy poziom ma nieparzystą liczbę wpisów, ostatni wpis jest promowany bez zmian
na następny poziom — jest to zgodne z RFC 6962 i pozwala uniknąć kolizji
duplikacji z rodziny Bitcoin (CVE-2012-2459), w której dwa różne drzewa mogły
dać ten sam skrót korzenia.

## Odpowiedzi Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` przyjmuje wycinek
bajtów zawierający odpowiedź Fulcio v2. Akceptuje jeden wariant z osadzonym lub
odłączonym SCT i zwraca każdy certyfikat PEM jako DER w dostarczonej kolejności.
Wariant odłączony zwraca również zdekodowane bajty `signedCertificateTimestamp` w
`scts_raw`. Osadzone znaczniki czasu pozostają w certyfikacie. Parser sprawdza
limit 256 KiB, UTF-8, zduplikowane klucze JSON oraz etykietę i liczbę bloków PEM w
każdym elemencie tablicy. `P256PublicKey` udostępnia swoje kodowanie SEC 1 poprzez
`into_bytes()`. Pomocnicze funkcje klucza publicznego Fulcio oraz dowodu posiadania
zwracają `Result`, dzięki czemu wywołujący mogą propagować błąd operacji na
kluczu P-256.

`core.security.sigstore.rekor.parse_log_entry_response` przyjmuje listę bajtów
zawierającą pojedynczy wpis Rekor v1. Sprawdza UUID względem dokładnie
zdekodowanego ciała oraz zachowuje oryginalne ciało Base64 i podpisany znacznik
czasu wpisu (SET). Dekoduje `hashedrekord` 0.0.1, `intoto` 0.0.2 oraz `dsse` 0.0.1.
Pozostałe rodzaje i wersje przenoszą swój oryginalny JSON w `EntryBody.Raw`.
Sparsowany skrót udostępnia swój algorytm oraz ciąg szesnastkowy poprzez
`algorithm()` i `hex()`. `EntryBody` implementuje `PartialEq`. Jego wariant `Raw`
porównuje zachowany JSON strukturalnie.

`core.security.sigstore.rekor.verify_inclusion_proof` sprawdza przynależność pod
lokalnym indeksem shardu zawartym w dowodzie. Wpis przechowuje również swój
podpisany wirtualny indeks dziennika. Uwierzytelnij punkt kontrolny oraz SET, aby
użyć wyniku jako podpisanego dowodu dziennika.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
konstruuje punkt kontrolny Rekor z uwierzytelnionych metadanych shardu.
Nieshardowany dziennik zaczyna się od zera. Dowód na pozycji 2 w shardzie
zaczynającym się od 1000 musi towarzyszyć podpisanemu wpisowi pod indeksem 1002.
Weryfikator wymaga tego samego dziennika, rozmiaru drzewa oraz korzenia,
weryfikuje podpisany znacznik czasu wpisu i przelicza ścieżkę Merkle.
Nieprawidłowe skróty i niereprezentowalne zakresy indeksów zwracają `None`.

`IdentityMatcher.matches(subject)` testuje dokładny podmiot, wzorzec glob lub
domenę. Znak `?` we wzorcu glob dopasowuje jeden skalar Unicode. Domena dopasowuje
host z URI podmiotu HTTP lub HTTPS albo domenę z podmiotu e-mail. Informacje o
użytkowniku w URL, ścieżki, zapytania i fragmenty nie dostarczają hosta. Obecne
rozszerzenie wystawcy OIDC w Fulcio koduje jeden DER UTF8String. Gdy certyfikat
zawiera również starsze rozszerzenie wystawcy, ich tekst musi być zgodny.

Utwórz dane wejściowe weryfikatora za pomocą `ExpectedIdentity.new(issuer, matcher)`
oraz `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
`RekorClientConfig.new(base_url, public_key, log_id_hex)` przyjmuje klucz P-256
oraz identyfikator dziennika z zaufanych metadanych wywołującego i sprawdza
32-bajtowe kodowanie identyfikatora. ID dziennika oraz SET wykorzystują dokładnie
zapisane bajty.

Sparsowany `X509Certificate` udostępnia oryginalne bajty poprzez niezmienne
wycinki. `der_bytes()` zwraca cały certyfikat, `tbs_der_bytes()` zwraca kompletne
`TBSCertificate` zakodowane w DER, które podpisał wystawca, a `signature_bytes()`
zwraca oktety podpisu po liczbie nieużywanych bitów typu `BIT STRING`. Każdy
wycinek zapożycza swój certyfikat. Weryfikatory mogą porównywać lub haszować
oryginalne bajty bez ponownego kodowania certyfikatu.

`validate_chain` przyjmuje najpierw certyfikat końcowy (end-entity), następnie
wszystkie certyfikaty pośrednie i opcjonalnie kotwicę zaufania. Pusta ścieżka lub
ścieżka zawierająca wyłącznie zaufaną kotwicę zwraca `ChainError.EmptyChain`.
`TrustStore.contains` porównuje zakodowaną nazwę podmiotu i klucz publiczny.
Nieznany wystawca, liść przed okresem ważności oraz wygasły liść dają odrębne
błędy.

Ograniczenia nazw DNS wykorzystują dozwolone i wykluczone pola `GeneralSubtrees`
w certyfikacie. Dopasowanie nie rozróżnia wielkości liter ASCII i respektuje
granice etykiet. Wykluczone poddrzewo wyklucza również swoich potomków.
Podpisy certyfikatów Ed25519 są weryfikowane bezpośrednio przez implementację
RFC 8032 w czystym Verum w `core.security.ecc.ed25519` (arytmetyka w stylu ref10
nad GF(2^255 − 19) ze ścisłym sprawdzaniem kanonicznego kodowania i małego rzędu),
bez potrzeby jakiejkolwiek biblioteki zewnętrznej ani osobnej funkcji wbudowanej
hosta.

## Dalsza lektura {#further-reading}

- [`hash`](/pl/docs/stdlib/hash) — bazowe prymitywy SHA / CRC /
  niekryptograficznych odcisków palców.
- [`ecc`](/pl/docs/stdlib/security/ecc) — krzywe Ed25519 / X25519 / P-256,
  na których opierają się te prymitywy.
- [encoding/cbor](/pl/docs/stdlib/encoding) + [encoding/jcs](/pl/docs/stdlib/encoding)
  — warstwy serializacji, na których działają COSE oraz JSON podpisany przez JCS.

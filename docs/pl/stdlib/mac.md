---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "Kody uwierzytelniania wiadomości z kluczem — HMAC-SHA-{256, 384, 512, 1} oraz jednorazowy uwierzytelniacz Poly1305."
status: partial
status_detail: "Implementacje HMAC i Poly1305 w czystym Verum. Zestawy testów zgodności w interpreterze w core-tests/mac/hmac i core-tests/mac/poly1305 weryfikują RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), zgodność strumieniowania fragmentami, wstępne haszowanie długich kluczy oraz pozytywne/negatywne sprawdzenia stałoczasowej weryfikacji verify; parytet natywnego AOT wymaga osobnej walidacji."
locale: "pl"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/pl/docs/stdlib/mac"
---

# `core.mac` — kody uwierzytelniania wiadomości (z kluczem) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — kody uwierzytelniania wiadomości z kluczem w czystym Verum**

**Kod uwierzytelniania wiadomości (MAC)** oblicza znacznik o stałym rozmiarze
na podstawie tajnego współdzielonego klucza i wiadomości, dowodząc zarówno
**autentyczności** (utworzony przez posiadacza klucza), jak i **integralności**
(niezmodyfikowany podczas przesyłania).

| Prymityw | Sekret? | Publiczny weryfikator? | Typowe zastosowanie |
|---|---|---|---|
| Funkcja skrótu (`core.hash.crypto`) | Brak | Każdy | Tożsamość treści, zobowiązania |
| MAC (`core.mac`) | Współdzielony klucz | Tylko posiadacze klucza | Ciasteczka, tokeny API, HKDF/PBKDF2, znaczniki AEAD |
| Podpis (`core.security.ecc`, `core.security.sig`) | Prywatny klucz podpisujący | Każdy z kluczem publicznym | Certyfikaty, podpisywanie wydań, JWT RS/EdDSA |

W `core.mac` dostarczane są dwie rodziny MAC:

- **[HMAC](#hmac)** (`core.mac.hmac`) — ogólnego przeznaczenia skrót z kluczem
  oparty na SHA-256, SHA-384, SHA-512 i starszym SHA-1. Działa z dowolną
  długością klucza i nadaje się do wielokrotnego użycia między wiadomościami.
  Domyślnie wybieraj **HMAC-SHA-256**.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — szybki 16-bajtowy
  **jednorazowy** uwierzytelniacz stosowany wewnątrz `ChaCha20Poly1305`.
  Klucz Poly1305 nigdy nie może uwierzytelnić więcej niż jednej wiadomości.

## Wybór prymitywu MAC {#choosing-a-mac-primitive}

| Potrzeba | API | Rozmiar znacznika | Dyscyplina klucza |
|---|---|---|---|
| Uwierzytelnianie wiadomości ogólnego przeznaczenia (ciasteczka, webhooki, tokeny API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` bajty | Wielokrotnego użytku klucz współdzielony dowolnej długości (wybór domyślny) |
| Podpisywanie/weryfikacja o wysokiej częstotliwości pod jednym długowiecznym kluczem | `PreparedHmacSha256` | `32` bajty | Jednokrotnie wstępnie wchłania bloki dopełnienia inner/outer; traktuj wartość jako materiał tajny |
| MAC o szerokim wyjściu lub interoperacyjność z TLS 1.3 / JWT HS384 i HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` bajty | Wielokrotnego użytku klucz współdzielony; rozmiar bloku SHA-512 to `128` bajtów |
| Zgodność ze starszymi protokołami (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` bajtów | Wyłącznie do współpracy ze starszymi protokołami sieciowymi; dla nowych protokołów preferuj `hmac_sha256` |
| Niestandardowe AEAD lub gwarantowany jednorazowy uwierzytelniacz | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` bajtów | **Ściśle jednorazowy** 32-bajtowy klucz — ponowne użycie klucza łamie autentyczność |
| Poufność i integralność razem (szyfrowanie uwierzytelnione) | [`core.security.aead`](/pl/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` bajtów | Automatycznie zarządza unikalnym nonce dla każdej wiadomości oraz wyprowadzaniem znacznika |

---

## HMAC {#hmac}

`core.mac.hmac` implementuje [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
w czystym Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

Konstrukcja podwójnego haszowania jest odporna na ataki wydłużania długości,
które łamią naiwne schematy `H(key || message)` nad funkcjami skrótu Merkle–Damgård.

### Powierzchnia API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Typ / Funkcja | Rozmiar wyjścia | Metody / Sygnatura | Typowe zastosowanie |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | Domyślny MAC, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Wstępnie wchłonięte dopełnienia inner/outer do powtarzanych MAC i stałoczasowej weryfikacji pod jednym kluczem |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, wyprowadzanie kluczy o szerokim wyjściu |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Współpraca ze starszymi protokołami (RFC 4226 HOTP, RFC 6238 TOTP) |

Wszystkie metody `.verify(...)` oraz wolne funkcje `verify_hmac_*` delegują bezpośrednio do [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle), dzięki czemu wywołujący nigdy nie popadają w porównania `==` z wczesnym wyjściem.

### Ponowne użycie klucza z `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Gdy wiele wiadomości współdzieli ten sam klucz, `PreparedHmacSha256.new(key)`
wchłania kluczowe dopełnienia wewnętrzne i zewnętrzne jednokrotnie, a przy
każdym wywołaniu `mac(data)` rozwidla te stany, unikając powtarzanego dopełniania
klucza i kompresji początkowego bloku. Traktuj wartość `PreparedHmacSha256` jako
tajny materiał klucza. Natywne wykonanie AOT wywołań kryptograficznych
zwracających tablice wymaga osobnej walidacji zgodnie z
[natywnymi limitami przechowywania tablic](/pl/docs/architecture/codegen#storage-of-array-call-results).

### Szybki start — podpisywanie i weryfikacja ciasteczka {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Zawsze używaj constant_time_eq, nigdy `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Na produkcji wczytaj 32-bajtowy klucz z menedżera sekretów.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Strumieniowanie — duże wiadomości {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` i współpraca ze starszymi systemami {#hmacsha1-and-legacy-interop}

Chociaż odporność SHA-1 na kolizje w podpisach cyfrowych jest złamana,
RFC 6151 zauważa, że konstrukcja HMAC z kluczem nie załamuje się w ten sam
sposób. `HmacSha1` i `hmac_sha1` istnieją dla protokołów wymagających
HMAC-SHA-1 (w szczególności wartości domyślnych RFC 4226 HOTP i RFC 6238 TOTP).
Dla wszystkich nowych protokołów preferuj `hmac_sha256`.

### Referencyjne wektory testowe (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Dla `key = 0x0b` powtórzonego 20 razy i `data = b"Hi There"`:

| Algorytm | Oczekiwany znacznik (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Względy bezpieczeństwa {#security-considerations}

- **Stałoczasowa weryfikacja jest obowiązkowa.** Porównuj znaczniki za pomocą
  [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle),
  nigdy przez `==`.
- **Rozmiar klucza.** RFC 2104 zaleca klucze co najmniej tak długie jak
  wyjście funkcji skrótu `L`. Klucze dłuższe od rozmiaru bloku (`64` B dla
  SHA-1/SHA-256, `128` B dla SHA-384/SHA-512) są wstępnie haszowane do `L` bajtów.
- **Weryfikuj przed parsowaniem.** Uwierzytelniaj ramki przewodowe przed
  uruchomieniem złożonych parserów treści.
- **Rozdzielaj klucze domenowo.** Wyprowadzaj osobne klucze HMAC dla każdego
  protokołu przez HKDF zamiast ponownego używania jednego klucza między kontekstami.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implementuje [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5),
**jednorazowy** uwierzytelniacz Wegmana–Cartera w ciele GF(2^130 − 5)
wytwarzający 16-bajtowy znacznik z 32-bajtowego klucza.

:::caution{title="Niezmiennik klucza jednorazowego — nigdy nie używaj ponownie klucza Poly1305"}
Uwierzytelnienie dwóch różnych wiadomości pod tym samym 32-bajtowym kluczem
Poly1305 ujawnia tajny parametr `r` i umożliwia dowolne fałszowanie znaczników.
Kod aplikacji powinien niemal zawsze korzystać z
[`core.security.aead.chacha20_poly1305`](/pl/docs/stdlib/security/aead#chacha20-poly1305),
który wyprowadza świeży jednorazowy klucz z `ChaCha20(key, counter = 0, nonce)`
dla każdej wiadomości. Używaj `Poly1305` bezpośrednio tylko przy budowie
własnego AEAD lub protokołu zapewniającego gwarantowanie jednorazowy klucz.
:::

### Powierzchnia API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Strumieniowo
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Jednorazowo
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Szybki przykład {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Uwagi o algorytmie i implementacji {#algorithm-and-implementation-notes}

1. Podziel 32-bajtowy klucz jednorazowy na `r = key[0..16]` (młodsze 16 bajtów)
   oraz `s = key[16..32]` (starsze 16 bajtów).
2. `Poly1305.new` automatycznie przycina (clamp) `r` (zerując 4 najstarsze bity
   bajtów 3, 7, 11, 15 oraz 2 najmłodsze bity bajtów 4, 8, 12).
3. Każdy 16-bajtowy blok jest akumulowany w pięciu 26-bitowych członach `UInt32`
   z pośrednimi iloczynami `UInt64` i leniwym przenoszeniem modulo 2^130 − 5.
4. Końcowa redukcja stosuje bezrozgałęzieniowe maskowanie przeniesienia przed
   dodaniem `s` modulo 2^128 i serializacją little-endian.

`core.mac.poly1305` wykonuje się w całości w czystym Verum bez FFI w C ani
osobnych flag akceleracji sprzętowej.

### Referencyjny wektor testowy (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bajty 0..16, przycinane przed użyciem)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bajty 16..32, jednorazowe dopełnienie)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/mac/mod.vr` | Moduł parasolowy eksportujący `hmac` i `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` oraz funkcje jednorazowe |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` i `poly1305_mac` |

## Zobacz też {#see-also}

- [`core.hash`](/pl/docs/stdlib/hash) — bazowe skróty SHA-2 i starszy SHA-1
- [`core.security.kdf`](/pl/docs/stdlib/security/kdf) — HKDF i PBKDF2 zbudowane na HMAC
- [`core.security.aead`](/pl/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (zalecane opakowanie dla Poly1305)
- [`core.subtle`](/pl/docs/stdlib/subtle) — bezpieczne czasowo porównanie znaczników (`constant_time_eq`) i zerowanie
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)

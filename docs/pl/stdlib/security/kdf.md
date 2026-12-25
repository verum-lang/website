---
sidebar_position: 4
title: kdf — wyprowadzanie kluczy HKDF
description: HKDF (RFC 5869) nad SHA-256 / SHA-384 / SHA-512 — standardowa funkcja wyprowadzania kluczy dla TLS 1.3, QUIC i nowoczesnych protokołów.
locale: "pl"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "edf9fcc4cf6f7ff3"
slug: "/pl/docs/stdlib/security/kdf"
---

# `core.security.kdf` — wyprowadzanie kluczy HKDF {#core-security-kdf-hkdf-key-derivation}

## Czym jest KDF i dlaczego go potrzebujemy? {#what-is-a-kdf-and-why-do-we-need-one}

**Funkcja wyprowadzania kluczy** (Key Derivation Function, KDF) przekształca
jeden sekret w wiele sekretów. Masz „główny” sekret — być może wynik wymiany
Diffiego–Hellmana, hasło główne albo sekret wczytany z HSM — i potrzebujesz z
niego uzyskać:

- klucz szyfrowania AEAD,
- osobny klucz MAC,
- wektor IV / nonce,
- podklucze specyficzne dla aplikacji (po jednym na sesję, na dzierżawcę, …),

wszystkie kryptograficznie niezależne. Nie możesz po prostu podzielić głównego
sekretu: co jeśli ma 128 bitów, a potrzebujesz trzech kluczy 256-bitowych? Co
jeśli potrzebujesz kryptograficznej niezależności między podkluczami, tak aby
wyciek jednego nie naruszał pozostałych?

KDF rozwiązuje dokładnie ten problem. Podajesz mu:

1. pewien **wejściowy materiał kluczowy** (IKM) — twój główny sekret,
2. opcjonalną **sól** (salt) — nietajny ciąg służący do zróżnicowania,
3. ciąg **info** dla danego wyjścia — znacznik separacji domen,
4. **żądaną długość wyjścia**.

Zwraca kryptograficznie silne, pozornie niezależne bajty wyjściowe. Różne
wartości `info` dają niezależne klucze z tego samego IKM; przy obecnej
kryptografii nie ma sposobu, aby odzyskać IKM z wyjścia ani przewidzieć jedno
wyjście na podstawie drugiego.

## HKDF — standardowa odpowiedź {#hkdf-the-standard-answer}

W użyciu jest kilka KDF-ów (PBKDF2, Argon2, scrypt, KDF1, KDF2, X9.63). Dla
większości nowoczesnych protokołów właściwym wyborem jest **HKDF**,
zdefiniowany w [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869):

- Standaryzowany.
- Zbudowany w oparciu o HMAC, więc jego bezpieczeństwo sprowadza się do
  bezpieczeństwa bazowej funkcji skrótu.
- Obsługuje dowolną długość wyjścia.
- Używany w harmonogramie kluczy TLS 1.3, kluczowaniu QUIC, protokole Signal,
  nowoczesnym wyprowadzaniu tokenów OAuth, WireGuard, Noise framework, …

**PBKDF2 / Argon2 / scrypt to zupełnie inna klasa narzędzi** — to funkcje KDF
*oparte na haśle*, zaprojektowane tak, aby były wolne. Używaj ich do haseł, a
nie do wyprowadzania kluczy sesji. HKDF służy do sytuacji, gdy masz już IKM o
wysokiej entropii (wspólny sekret DH, losowe bajty).

## Dwa etapy: Extract, a potem Expand {#two-stage-extract-then-expand}

HKDF działa w dwóch etapach:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** kompresuje potencjalnie słabe wejście (IKM + salt) do równomiernie
rozłożonego *klucza pseudolosowego* (PRK) o stałym rozmiarze.

**Expand** przyjmuje PRK oraz kontekst (`info`) i wytwarza żądaną liczbę
bajtów wyjściowych poprzez łańcuch wywołań HMAC.

Możesz połączyć je w jednym wywołaniu (`hkdf_sha256(salt, ikm, info, len, out)`)
lub używać osobno, gdy chcesz ponownie wykorzystać PRK dla kilku różnych
kontekstów `info`.

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // Wariant SHA-256
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // Wariant SHA-384
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // Wariant SHA-512
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — zwraca PRK o stałym rozmiarze {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` jest traktowane zgodnie z RFC 5869 §2.2 jako ciąg wypełniony
  zerami o długości wyjścia funkcji skrótu (32/48/64 bajty 0x00). Jest to
  bezpieczne, ale HKDF bez soli jest nieco słabsze niż z solą; zawsze
  przekazuj sól, jeśli ją masz.

### Expand — dowolna długość wyjścia do 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // musi mieć ≥ 32 bajty (HashLen)
    info: &[Byte],    // kontekst separacji domen (może być pusty)
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### Połączone — Extract + Expand w jednym wywołaniu {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — identyczny kształt, inna funkcja skrótu
```

### Błędy {#errors}

```verum
public type HkdfError is
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
```

- `OutputTooLong` — zażądano więcej niż 255 × HashLen bajtów. Rozwiązanie: użyj
  szerszej funkcji skrótu (SHA-512: 16320 B) lub dwóch PRK z różnymi wartościami
  `info`.
- `InvalidPrk` — PRK przekazany do `expand` jest krótszy niż HashLen. Zdarza
  się tylko wtedy, gdy pominięto `extract`.

### Stałe {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## Szybki start — wyprowadzanie kluczy sesji ze wspólnego sekretu {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // Krok 1. Diffie-Hellman daje nam 32-bajtowy wspólny sekret (IKM).
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // Krok 2. Użyj HKDF do wyprowadzenia osobnych kluczy do szyfrowania +
    //         uwierzytelniania + soli nonce, z których każdy ma inny
    //         ciąg `info` dla separacji domen.
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Sól: cokolwiek nietajnego; identyfikator sesji, transkrypt uzgadniania,
    // identyfikator protokołu — wszystko się nadaje. Tutaj używamy stałej etykiety.
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

Trzy ciągi `info` (`"aead key"`, `"mac key"`, `"nonce iv"`) zapewniają
**separację domen** — mimo że wszystkie trzy klucze pochodzą z tego samego
wspólnego sekretu, łańcuch HMAC w `expand` gwarantuje, że są one
kryptograficznie niezależne.

## Extract + ponowne użycie PRK dla kilku wywołań Expand {#extract-reuse-prk-for-several-expands}

Gdy chcesz uzyskać kilka kluczy z tego samego IKM bez ponownego uruchamiania
`extract`:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // Extract raz.
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // Expand wielokrotnie z różnym info.
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

W ten właśnie sposób TLS 1.3 wyprowadza cały swój harmonogram kluczy z
pojedynczego PRK pochodzącego z uzgadniania.

## Algorytm — dla zaawansowanych {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

Jeśli `salt` jest puste, jako soli używa się `HashLen` bajtów zerowych.
Wynik ma długość `HashLen` bajtów.

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i jest pojedynczym bajtem
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i` to jednobajtowy licznik zaczynający się od 1; warunek `N ≤ 255`
ogranicza wyjście do `255 × HashLen` bajtów.

Własność łańcuchowa (`T(i)` zależy od `T(i-1)`) nadaje HKDF odporność na
osłabienie w atakach równoległych.

### Dlaczego nie po prostu HMAC(PRK, info)? {#why-not-just-hmac-prk-info}

Ponieważ daje to stałe 32-bajtowe wyjście, a nie wyjście o dowolnej
długości. HKDF-Expand opakowuje HMAC w konstrukcję trybu licznikowego, która
pozwala zażądać dowolnej długości do 255 × HashLen.

### Dlaczego łańcuchowe T(i) zamiast HMAC(PRK, info || i)? {#why-chained-t-i-instead-of-hmac-prk-info-i}

Łańcuchowanie udaremnia klasę ataków, w których atakujący zdobywa wcześniejsze
wyjście i próbuje go użyć do przewidzenia późniejszego wyjścia. Dzięki
łańcuchowi obliczenie T(3) wymaga wcześniejszego obliczenia T(1) i T(2);
nie ma skrótu.

## Którego wariantu powinienem użyć? {#which-variant-should-i-use}

| Protokół, który implementujesz | Użyj |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC (dziedziczy z wynegocjowanego szyfru TLS 1.3) | tego, co wybrał TLS |
| Noise framework | HKDF-SHA-256 (domyślnie) lub -SHA-512 (wysokie bezpieczeństwo) |
| Signal Protocol | HKDF-SHA-256 |
| Własny protokół, docelowe bezpieczeństwo 128-bitowe | HKDF-SHA-256 |
| Własny protokół, docelowe bezpieczeństwo 256-bitowe lub gotowość na PQ | HKDF-SHA-512 |

Dla nowego projektu **HKDF-SHA-256 jest niemal zawsze właściwym wyborem**.
HKDF-SHA-512 podwaja budżet długości wyjścia i zapewnia większy zapas
bezpieczeństwa przed przyszłymi atakami, ale kosztuje około 2× przepustowości.

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 definiuje warstwę nad HKDF-Expand ze specyficznym kodowaniem `info`:

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

Struktura `HkdfLabel` staje się parametrem `info`. Prefiks `"tls13 "`
zapewnia TLS 1.3 własną separację domen od innych protokołów używających
tego samego HKDF.

Biblioteka standardowa Verum udostępnia HKDF na poziomie prymitywu; opakowanie
`HKDF-Expand-Label` dla TLS 1.3 znajduje się w `core.net.tls`, ponieważ jego
kodowanie jest specyficzne dla TLS. Równoważne wyprowadzanie kluczy w QUIC
(RFC 9001) wykorzystuje `HKDF-Expand-Label` z TLS 1.3 bez zmian.

## Wydajność {#performance}

Koszt HKDF-Expand jest zdominowany przez wywołania HMAC w jego łańcuchu:
jeden HMAC na każde `HashLen` bajtów wyjścia. W referencyjnej implementacji
HMAC w czystym Verum:

| Rozmiar wyjścia | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## Wektory testowe — RFC 5869 §A {#test-vectors-rfc-5869-a}

Szybka weryfikacja:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

Weryfikacja VCS: `vcs/specs/L1-core/security/hmac_hkdf.vr` (kształt) oraz
uruchomienia oparte na RFC 5869 w `L1-core/security/run/`.

## Względy bezpieczeństwa {#security-considerations}

- **Ponowne użycie soli jest w porządku** — w przeciwieństwie do wartości
  nonce, sole HKDF mogą (i zazwyczaj powinny) być stałe dla danego wdrożenia.
  Typowym wzorcem jest identyfikator protokołu, taki jak `"tls13 key"` lub
  `"my-app-v1 session"`.

- **Ponowne użycie PRK w różnych domenach jest w porządku, jeśli `info` się
  różni.** HKDF został zaprojektowany specjalnie po to, aby można było wykonać
  extract raz i expand wielokrotnie.

- **IKM powinno mieć ≥ `HashLen` × 8 bitów entropii**, aby uzyskać pełne
  bezpieczeństwo bazowej funkcji skrótu.

- **Obcinanie wyjścia jest bezpieczne** — w przeciwieństwie do znacznika MAC,
  wyjście HKDF może być używane na dowolnej długości aż do maksimum bez
  naruszania bezpieczeństwa (bajty wyjściowe są kryptograficznie niezależne).

- **HKDF NIE jest funkcją skrótu dla haseł.** Jeśli twoim IKM jest hasło
  użytkownika (niska entropia, 10–30 bitów), użyj zamiast tego PBKDF2 /
  Argon2 / scrypt. HKDF zakłada, że IKM ma już wysoką entropię.

## Częste błędy {#common-mistakes}

1. **Używanie wszędzie pustego `info`.** Różne zastosowania kluczy
   wyprowadzanych z tego samego IKM MUSZĄ mieć różne wartości `info`. W
   przeciwnym razie wyprowadzasz ten sam klucz do różnych celów, co łamie
   separację domen.

2. **Używanie HKDF do haszowania haseł.** HKDF nie jest zaprojektowany tak,
   by był wolny. Haszowanie haseł wymaga funkcji twardej pamięciowo o
   regulowanym koszcie (Argon2id, scrypt).

3. **Żądanie więcej niż 255 × HashLen bajtów.** Jest to twardy limit
   konstrukcji — 1-bajtowy licznik w Expand. Jeśli potrzebujesz więcej, użyj
   SHA-512 (maks. 16 KiB) albo wywołaj extract dwukrotnie z różnymi solami.

4. **Przekazywanie PRK jako IKM do drugiego extract.** Nie tak działa
   HKDF. Zamiast tego wykonaj extract raz i expand wielokrotnie.

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## Powiązane moduły {#related-modules}

- [`core.mac.hmac`](/pl/docs/stdlib/mac) — bazowa funkcja PRF.
- [`core.hash.crypto`](/pl/docs/stdlib/hash) — funkcje skrótu używane jako
  kluczowanie w HMAC.
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) — korzysta z HKDF w
  harmonogramie kluczy TLS 1.3.

## `pbkdf2` — KDF oparty na haśle (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF służy do rozszerzania materiału kluczowego dla sekretów o już wysokiej
entropii (np. wspólnych sekretów uzyskanych z DH). PBKDF2 to funkcja
rozszerzająca oparta na iteracjach dla **wejść o niskiej entropii** — haseł.

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // wartość bazowa NIST SP 800-63B 2024
    32,             // bajty wyjściowe
)?;
```

Długość wyjścia ograniczona do 1 MiB. Wejście z zerową liczbą iteracji jest
odrzucane. Trzy szerokości PRF odpowiadające istniejącej rodzinie HMAC —
wybierz szerokość dopasowaną do docelowej długości klucza.

Wyższy poziom **protokołu haszowania haseł** z modularnymi ciągami formatu
PHC, minimalną liczbą iteracji oraz weryfikacją w czasie stałym znajduje się w
[`password_hash`](/pl/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

## Bibliografia {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — wyprowadzanie materiału kluczowego
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver)
  — wytyczne dotyczące liczby iteracji weryfikatora hasła (rewizja 2024 zaleca ≥ 600 tys. dla SHA-256).
- Krawczyk, „Cryptographic Extraction and Key Derivation” (2010) — dowód bezpieczeństwa HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` w TLS 1.3.

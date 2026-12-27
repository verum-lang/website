---
sidebar_position: 4
title: "kdf — HKDF, PBKDF2 i Argon2id"
description: "Funkcje wyprowadzania kluczy — HKDF (RFC 5869), PBKDF2-HMAC (RFC 8018) oraz twardy pamięciowo Argon2id (RFC 9106)."
status: unverified
status_detail: "HKDF i PBKDF2 znajdują się w Pierścieniu 1.5 (prymitywy bajtowe); Argon2id znajduje się w Pierścieniu 5 (domena). Wszystkie trzy są implementacjami w czystym Verum, których zestawy testów w core-tests/security/kdf/* pozostają niezweryfikowane w inwentarzu zgodności."
locale: "pl"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "9bff9fbec4a55575"
slug: "/pl/docs/stdlib/security/kdf"
---

# `core.security.kdf` — funkcje wyprowadzania kluczy {#core-security-kdf-key-derivation-functions}

**Pierścień 1.5 (`hkdf`, `pbkdf2`) / Pierścień 5 (`argon2`) — Funkcje wyprowadzania kluczy i rozciągania haseł w czystym Verum**

| Podmoduł | Standard | Pierścień | Entropia wejścia | Typowe zastosowanie |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Pierścień 1.5 | IKM o wysokiej entropii (ECDH, CSPRNG, HSM) | Harmonogramy kluczy TLS 1.3 / QUIC, podklucze z separacją domen |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Pierścień 1.5 | Hasła o niskiej entropii | Rozciąganie haseł FIPS 140, SCRAM-SHA-256, starsze KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Pierścień 5 | Hasła o niskiej entropii | Nowoczesne twarde pamięciowo haszowanie haseł i wyprowadzanie kluczy |

## Szybki start {#quick-start}

Wyprowadź niezależne 32-bajtowe klucze z separacją domen ze wspólnego wejściowego materiału kluczowego za pomocą `hkdf_sha256`:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // Niezależny kontekst separacji domen daje odmienny klucz
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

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
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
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
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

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

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```text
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
`HKDF-Expand-Label` dla TLS 1.3 (`hkdf_expand_label`) znajduje się w
`core.net.tls13.keyschedule.hkdf_label`, ponieważ jego kodowanie jest
specyficzne dla TLS. Równoważne wyprowadzanie kluczy w QUIC (RFC 9001)
wykorzystuje `HKDF-Expand-Label` z TLS 1.3 bez zmian.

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

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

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

## `pbkdf2` — KDF oparty na haśle (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2` (Pierścień 1.5) implementuje oparte na iteracjach
rozciąganie kluczy dla haseł o niskiej entropii oraz zapewnienia zgodności
z FIPS 140 / SCRAM dla wszystkich trzech szerokości HMAC SHA-2.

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

| Ograniczenie | Wartość | Błąd przy naruszeniu |
|---|---|---|
| `out_len` | `1..=1_048_576` (limit 1 MiB) | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS` (`10_000_000_u32`) | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` używa wewnętrznie `PreparedHmacSha256`, dzięki czemu
wewnętrzne i zewnętrzne dopełnienia HMAC hasła są absorbowane raz na wyprowadzenie,
a nie w każdej iteracji.

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B zaleca >= 600 000 iteracji dla HMAC-SHA-256
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

Dla składowania haseł w formacie PHC z wymuszonym minimalnym progiem iteracji
(`MIN_PBKDF2_ITERATIONS = 100_000`) i weryfikacją w czasie stałym zobacz
[`core.security.password_hash`](/pl/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format).

---

## `argon2` — Argon2id twardy pamięciowo KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2` (Pierścień 5) implementuje w czystym Verum
RFC 9106 Argon2id (wersja `0x13`) oparty na RFC 7693 BLAKE2b, funkcji `H'`
o zmiennej długości, kompresji BlaMka `G`/`P` oraz hybrydowym indeksowaniu
bloków niezależnym i zależnym od danych. Udostępnia zarówno:

- **`Argon2idHasher`** — haszowanie haseł z progami OWASP implementujące
  `PasswordHasher` (re-eksportowane również z `core.security.password_hash`),
  wytwarzające i weryfikujące standardowe ciągi PHC
  (`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`).
- **`derive_raw`** — bezpośrednie wyprowadzanie kluczy według RFC 9106
  obsługujące opcjonalne wejścia `secret` (pepper) oraz `associated_data`.

### Stałe i nazwane profile {#constants-and-named-profiles}

| Stała / Profil | Wartość | Uwagi |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | Zamrożona wersja RFC 9106 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | Domyślna sól dla skrótu hasła ma 16 bajtów (`derive_raw` akceptuje `8..=256`) |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | Domyślny znacznik haszera ma 32 bajty (`derive_raw` akceptuje `4..=64`) |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | Wymuszane przez `validate_params` i `Argon2idHasher` |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | Wymuszane przez `validate_params` i `Argon2idHasher` |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | Wymuszane łącznie z `memory_kib >= 8 * parallelism` |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | Domyślny profil OWASP dla danych wrażliwych (`Argon2idHasher.owasp_sensitive()`) |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | Profil logowania interaktywnego |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | Ochrona kluczy offline o wysokim bezpieczeństwie |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | Podane przez operatora | Tworzone bezpośrednio lub przez `Argon2idProfile.custom(m, t, p)` |

### Powierzchnia API {#api-surface}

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

### Szybkie przykłady — haszowanie haseł PHC i surowe wyprowadzanie kluczy {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Wartości domyślne OWASP Sensitive: 19 MiB, 2 iteracje, 1 ścieżka, 16-bajtowa sól CSPRNG, 32-bajtowy znacznik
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

`derive_raw` wymusza granice specyfikacji RFC 9106 §3 (`m >= 8 * p`,
`t >= 1`, `1 <= p <= 64`, `8 <= salt.len() <= 256`, `4 <= tag_len <= 64`),
dzięki czemu wektory testowe RFC 9106 i niestandardowi wywołujący KDF działają
bezpośrednio; do przechowywania haseł użytkowników zawsze wybieraj
`Argon2idHasher`, który wymusza wyższe progi pamięci i iteracji OWASP
zarówno w `hash`, jak i w `verify`.

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Pierścień 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Pierścień 1.5) |
| `core/security/kdf/argon2.vr` | Argon2id + BLAKE2b w czystym Verum (RFC 9106, Pierścień 5) |

## Powiązane moduły {#related-modules}

- [`core.mac.hmac`](/pl/docs/stdlib/mac) — bazowa funkcja PRF dla HKDF i PBKDF2.
- [`core.hash.crypto`](/pl/docs/stdlib/hash) — bazowe funkcje skrótu SHA-2.
- [`core.security.password_hash`](/pl/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — protokół `PasswordHasher` oraz opakowania modularnego formatu PHC.
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) — korzysta z HKDF w harmonogramie kluczy TLS 1.3.

## Bibliografia {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — wyprowadzanie materiału kluczowego
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — wytyczne dotyczące liczby iteracji weryfikatora hasła
- Krawczyk, „Cryptographic Extraction and Key Derivation” (2010) — dowód bezpieczeństwa HKDF.
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — `HKDF-Expand-Label` w TLS 1.3.

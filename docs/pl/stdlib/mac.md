---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: "Uwierzytelnianie komunikatów z kluczem (MAC) — rodzina HMAC-SHA-2 oraz jednorazowy uwierzytelniacz Poly1305."
status: unverified
locale: "pl"
canonicalId: "stdlib/mac"
canonicalSha256: "1757ccaef6154c97"
slug: "/pl/docs/stdlib/mac"
---

# `core.mac` — kody uwierzytelniania wiadomości (z kluczem) {#core-mac-message-authentication-codes-keyed}

## Czym jest MAC i do czego służy? {#what-is-a-mac-and-why-do-we-need-one}

**Kod uwierzytelniania wiadomości** (ang. *Message Authentication Code*, MAC) to znacznik (tag) o stałym rozmiarze
obliczany na podstawie:

- **wiadomości** (dowolnych bajtów) oraz
- **tajnego klucza** (współdzielonego między nadawcą a odbiorcą).

Znacznik potwierdza dwie własności każdemu posiadaczowi tego samego klucza:

1. **Autentyczność** — wiadomość rzeczywiście pochodzi od kogoś, kto dysponuje kluczem.
2. **Integralność** — wiadomość nie została zmieniona podczas przesyłania.

Bez MAC atakujący zdolny modyfikować bajty w sieci może
podrabiać wiadomości lub w nie ingerować. TLS, QUIC, ciasteczka HTTP, tokeny API,
aktualizacje oprogramowania — wszystkie opierają się pod spodem na MAC.

### MAC a funkcja skrótu a podpis cyfrowy {#mac-vs-hash-vs-signature}

Początkujący często je mylą. Różnica jest zasadnicza:

| Schemat | Tajny klucz? | Publiczny weryfikator? | Zastosowanie |
|---|---|---|---|
| Funkcja skrótu (SHA-256) | Brak klucza | Każdy może obliczyć | Sumy kontrolne, tożsamość plików |
| MAC (HMAC) | Współdzielony sekret | Tylko posiadacze klucza | Integralność rekordów TLS, ciasteczka |
| Podpis cyfrowy (Ed25519) | Klucz prywatny (podpisujący), klucz publiczny (weryfikujący) | Każdy z kluczem publicznym | Podpisy certyfikatów, podpisywanie oprogramowania |

Użyj MAC, gdy **obie** strony współdzielą sekret. Użyj podpisu cyfrowego, gdy
**wyłącznie podpisujący** powinien móc wytwarzać znaczniki.

### Dwa algorytmy MAC w bibliotece standardowej {#two-macs-ship-here}

Biblioteka standardowa Verum dostarcza dwa rozwiązania, z których każde najlepiej sprawdza się w innym zadaniu:

- **[HMAC](#hmac)** — funkcja skrótu z kluczem ogólnego przeznaczenia. Zbudowana na bazie
  SHA-2. Działa z dowolnym rozmiarem klucza i dowolnym rozmiarem wiadomości. Używana przez
  TLS 1.3 HKDF, JWT HS256/384/512, podpisywanie ciasteczek i w zasadzie wszędzie indziej.
- **[Poly1305](#poly1305)** — **jednorazowy** uwierzytelniacz.
  Niezwykle szybki, lecz klucz może zostać użyty **dokładnie jeden raz**. W połączeniu
  z szyfrem strumieniowym (ChaCha20) tworzy pełne szyfrowanie uwierzytelnione (AEAD). Używany
  wewnątrz `chacha20_poly1305`.

Jeśli nie masz pewności, który wybrać: użyj **HMAC-SHA-256**. W 95% przypadków
to właściwa odpowiedź.

---

## HMAC {#hmac}

### Ponowne użycie klucza dla wielu wiadomości {#reuse-a-key-across-messages}

Zamontuj `core.mac.hmac.PreparedHmacSha256`, gdy kilka wiadomości korzysta z tego samego
klucza. `PreparedHmacSha256.new(key)` jednorazowo wchłania wewnętrzne i zewnętrzne wypełnienie (inner/outer pad) z kluczem.
Każde wywołanie `mac(data)` pożycza ten stan i zwraca świeży 32-bajtowy znacznik.
Traktuj przygotowany stan jak tajny materiał kluczowy. PBKDF2-HMAC-SHA-256 wykorzystuje
tę operację w kolejnych rundach.

Test known-answer dla VBC sprawdza znaczniki dla różnych wiadomości pod jednym kluczem,
klucz dłuższy niż blok SHA-256 oraz wieloblokowy wynik PBKDF2.
Wykonanie natywne wymaga osobnej walidacji obsługi tablic.
[Program known-answer Verum](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [Przechowywanie wyników wywołań tablicowych w kodzie natywnym](/pl/docs/architecture/codegen#storage-of-array-call-results).

### Czym jest HMAC? {#what-is-hmac}

HMAC, zdefiniowany w [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104),
to konstrukcja przekształcająca dowolną funkcję skrótu (SHA-256, SHA-384,
SHA-512, ...) w MAC. Jest to standard przemysłowy de facto do
uwierzytelniania wiadomości za pomocą współdzielonego klucza.

Algorytm (intuicyjnie):

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

gdzie `H` to bazowa funkcja skrótu. Podwójne haszowanie z różnym
wypełnieniem XOR udaremnia ataki rozszerzania długości (length-extension attacks), które
złamałyby naiwną konstrukcję `H(key || message)`.

### API {#api}

Moduł `core.mac` w Verum dostarcza trzy strumieniowe typy HMAC (po jednym
dla każdego wariantu SHA-2) oraz trzy funkcje pomocnicze jednorazowego wywołania (one-shot):

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### Strumieniowe — dla dużych wiadomości {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize zwraca [Byte; 48]
// HmacSha512 — finalize zwraca [Byte; 64]
```

#### Jednorazowe — wygoda dla małych wiadomości {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### Szybki start — podpisywanie ciasteczka {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// wczytywane z sekretów, NIE zakodowane na stałe
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list`; `vec` nie należy do słownictwa Verum
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ constant_time_eq, NIE `==`. Zobacz sekcję „Bezpieczeństwo” poniżej.
    constant_time_eq(&expected, tag)
}
```

### Strumieniowe — dla dużych wiadomości {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### Który wariant HMAC wybrać? {#which-hmac-variant}

| Implementujesz... | Użyj |
|---|---|
| Uzgadnianie TLS 1.3 AES-128-GCM-SHA256 | HMAC-SHA-256 |
| Uzgadnianie TLS 1.3 AES-256-GCM-SHA384 | HMAC-SHA-384 |
| JWT z HS256 | HMAC-SHA-256 |
| JWT z HS384 / HS512 | HMAC-SHA-384 / -SHA-512 |
| Ogólny token API | HMAC-SHA-256 (najkrótszy znacznik nadal wystarczający) |
| Własny protokół, zapas na przyszłość | HMAC-SHA-512 (długoterminowy margines bezpieczeństwa) |

### Algorytm — dla zaawansowanych {#algorithm-for-professionals}

RFC 2104 §2. Dla danego rozmiaru bloku `B` (zależnego od funkcji skrótu: 64 dla SHA-256,
128 dla SHA-384/512) oraz rozmiaru wyjścia `L`:

```
1. Jeśli len(key) > B:      key' = H(key)            # wstępnie zahaszuj klucz
   w p.p. len(key) < B:     key' = key || 0x00...0   # dopełnij zerami do B
   w przeciwnym razie:      key' = key

2. ipad = 0x36...0x36 (B bajtów)
   opad = 0x5C...0x5C (B bajtów)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

`HmacSha256.new` w Verum wstępnie oblicza `(key' XOR ipad)` oraz
wstępnie zasila wewnętrzny stan skrótu w czasie konstrukcji, dzięki czemu wywołania `update`
karmią bezpośrednio wewnętrzną kompresję — zero dodatkowej pracy
na bajt w porównaniu ze zwykłym SHA-256.

### Wektory testowe — RFC 4231 {#test-vectors-rfc-4231}

Wszystkie trzy warianty przechodzą każdy wektor z
[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231). Szybkie sprawdzenie:

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### Kwestie bezpieczeństwa {#security-considerations}

- **Obowiązkowe porównanie w czasie stałym.** Porównywanie znaczników za pomocą `==`
  otwiera kanał boczny czasu wykonania — atakujący może odgadnąć znacznik
  bajt po bajcie, mierząc czas odpowiedzi. Zawsze używaj
  [`constant_time_eq`](/pl/docs/stdlib/subtle).

- **Długość klucza.** RFC 2104 zaleca klucze o długości ≥ L (rozmiar wyjścia) bajtów.
  Krótsze klucze działają, ale zmniejszają margines odporności na atak siłowy (brute-force). Klucze dłuższe niż
  B (rozmiar bloku) są wstępnie haszowane do L bajtów.

- **HMAC a `hash(key || msg)`.** To drugie rozwiązanie jest złamane dla
  funkcji skrótu Merkle'a-Damgårda (SHA-2) z powodu ataku rozszerzania długości.
  Nigdy nie implementuj MAC własnoręcznie. Użyj HMAC.

- **Stały czas wykonania bazowej funkcji skrótu.** Wszystkie trzy warianty SHA-2 działają
  natywnie w czasie stałym (bez rozgałęzień zależnych od bajtów wejściowych). HMAC
  dziedziczy tę własność.

- **Zwinność algorytmiczna (algorithm agility).** Protokoły warstw wyższych (TLS 1.3, JWT itd.)
  negocjują wariant HMAC w czasie wykonania. Twój kod powinien akceptować
  ten wariant, który odpowiada wynegocjowanemu zestawowi szyfrów (cipher-suite).

### Typowe błędy {#common-mistakes}

1. **Używanie HMAC na niezaufanych danych bez uprzedniej weryfikacji.** Jeśli
   parser ładunku ulegnie awarii na zniekształconym wejściu, weryfikacja znacznika nigdy
   się nie wykona. Zawsze zachowuj kolejność: parsuj długość → zweryfikuj znacznik → parsuj ciało.

2. **Ponowne użycie klucza w różnych protokołach.** Klucze HMAC powinny być
   *odseparowane domenowo*: jeden klucz na protokół, wyprowadzany w razie potrzeby przez HKDF
   z klucza głównego.

3. **Obcinanie znacznika.** Niektóre protokoły obcinają HMAC-SHA-256 do
   16 bajtów („HMAC-SHA-256-128”). Osłabia to poziom bezpieczeństwa
   ze 128 bitów do 64 bitów (granica urodzinowa). Nie obcinaj znacznika, chyba że
   specyfikacja wyraźnie tego wymaga (TLS 1.3 dla JWT JWS jest w porządku; Twój
   doraźny protokół już nie).

---

## Poly1305 {#poly1305}

### Czym jest Poly1305? {#what-is-poly1305}

Poly1305, zdefiniowany w [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439),
to **jednorazowy uwierzytelniacz Wegmana-Cartera**. Wytwarza 16-bajtowy
znacznik z 32-bajtowego klucza i wiadomości dowolnej długości oraz jest:

- **Bardzo szybki** — ~10× szybszy niż HMAC-SHA-256 w implementacji programowej.
- **Jednorazowy** — klucz może zostać użyty **dokładnie jeden raz**. Zawsze. Ponowne użycie
  klucza pozwala atakującemu odzyskać go z dwóch znaczników.

Ograniczenie „jednorazowości” brzmi groźnie, ale łatwo je spełnić: połącz
Poly1305 z szyfrem strumieniowym, który wyprowadza świeży klucz z pary
(klucz, nonce) dla każdej wiadomości. Dokładnie tak działa
AEAD ChaCha20-Poly1305 — klucz Poly1305 to pierwsze 32
bajty z `ChaCha20(key, counter=0, nonce)`.

### Kiedy używać Poly1305 bezpośrednio {#when-to-use-poly1305-directly}

W praktyce niemal nigdy. Użyj zamiast niego [`chacha20_poly1305`
AEAD](/pl/docs/stdlib/security/aead) — automatycznie zarządza wyprowadzaniem
klucza na wiadomość i łączy uwierzytelnianie z szyfrowaniem.

Typ `Poly1305` jest udostępniany publicznie, ponieważ:

- Możesz implementować **niestandardowy AEAD**, który wykorzystuje Poly1305
  w inny sposób (np. jako warstwę wewnętrzną zagnieżdżonego schematu uwierzytelniania
  lub modyfikację do badań naukowych).
- Możesz integrować protokół (np. pola `mac1` / `mac2` w Wireguard),
  który używa Poly1305 bezpośrednio z kluczem efemerycznym.

Jeśli żaden z tych przypadków nie zachodzi: sięgnij po `chacha20_poly1305` lub HMAC.

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Strumieniowy
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// Jednorazowy
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### Szybki przykład {#quick-example}

```verum
// ⚠ NIE używaj tego samego klucza dwukrotnie z Poly1305!
// Prawdziwe użycie: wyprowadź `poly_key` przez ChaCha20(master_key, counter=0, nonce).
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... odbiorca ponownie oblicza ten sam znacznik i porównuje przez constant_time_eq ...
```

### Algorytm — dla zaawansowanych {#algorithm-for-professionals-1}

RFC 8439 §2.5. Działania w ciele pierwszym GF(2^130 − 5):

```
1. Podziel 32-bajtowy klucz na r (dolne 16 B) oraz s (górne 16 B).
2. Przytnij (clamp) r: wyzeruj 4 górne bity bajtów 3,7,11,15 i 2 dolne bity bajtów 4,8,12.
3. Akumulator a = 0.
4. Dla każdego 16-bajtowego bloku m wejścia (ostatni blok dopełniony zerami z
   końcowym bajtem 0x01 umieszczonym po ostatnim bajcie danych):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serializuj little-endian)
```

Składnik `2^128` w kroku 4 to niejawny bit „1” dopisywany do każdego
pełnego bloku; krótkie bloki końcowe mają ten bit umieszczony jawnie wewnątrz
dopełnionego bloku.

Implementacja referencyjna w Verum przechowuje `a` jako pięć 26-bitowych członów (limbs) w `UInt32`, wykonuje
mnożenie ze szkolną leniwą redukcją w wartościach pośrednich `UInt64`
i propaguje przeniesienie raz na blok. Końcowa
redukcja stosuje warunkowe odejmowanie w czasie stałym za pomocą maski przeniesienia
(bez rozgałęzień zależnych od sekretu).

`@cfg(feature = "crypto-accel")` zastępuje wewnętrzne mnożenie wektorowymi
wariantami AVX2 / NEON z leniwą redukcją — typowa
przepustowość wynosi 2–4 GiB/s wobec ~100 MiB/s w wersji referencyjnej.

### Uzasadnienie przycinania (clamping) {#clamping-rationale}

Przycinanie `r` (maskowanie wybranych bitów na 0) sprawia, że Poly1305 jest
teorioinformacyjnie bezpieczny przy jednorazowym użyciu. Przycięcie zapewnia, że
rozkład `r * (a + m + 2^128) mod p` dla jednostajnie
losowego przyciętego `r` jest niemal jednostajny — obowiązuje standardowe ograniczenie dla
uniwersalnej funkcji skrótu Wegmana-Cartera.

Pominięcie lub zmiana przycinania **niszczy dowód bezpieczeństwa**.
`Poly1305.new` wykonuje przycinanie automatycznie — nie omijaj go.

### Kwestie bezpieczeństwa {#security-considerations-1}

- **Klucz jednorazowy, bez wyjątków.** Ponowne użycie tej samej pary `(r, s)` dla
  dwóch różnych wiadomości pozwala atakującemu odzyskać `r` i fałszować
  dowolne znaczniki. Konstrukcja AEAD istnieje właśnie po to, by
  temu zapobiegać, wyprowadzając świeży klucz dla każdego nonce.

- **Długość znacznika wynosi 16 bajtów.** Nie obcinaj. 128-bitowy znacznik to
  standardowe wyjście Poly1305; krótsze znaczniki obniżają bezpieczeństwo poniżej
  akceptowalnego progu.

- **Weryfikacja w czasie stałym.** Ta sama zasada co w HMAC — porównuj znaczniki
  za pomocą [`constant_time_eq`](/pl/docs/stdlib/subtle), a nie `==`.

- **Poly1305 nie jest funkcją skrótu.** Klucz `(r, s)` jest integralną częścią
  bezpieczeństwa; Poly1305 bez klucza nie ma sensu.

### Wektory testowe — RFC 8439 {#test-vectors-rfc-8439}

Szybkie sprawdzenie (RFC 8439 §2.5.2):

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = już zawarte w teście; pełny 32-bajtowy klucz:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## Powiązane moduły {#related-modules}

- [`core.hash.crypto`](/pl/docs/stdlib/hash) — prymityw SHA-2,
  na którym opiera się HMAC.
- [`core.security.kdf.hkdf`](/pl/docs/stdlib/security/kdf) — używa HMAC
  jako bazowej funkcji pseudolosowej (PRF).
- [`core.security.aead`](/pl/docs/stdlib/security/aead) — AEAD
  ChaCha20-Poly1305, czyli sposób, w jaki Poly1305 jest faktycznie używany w
  TLS / QUIC.
- [`core.subtle.constant_time`](/pl/docs/stdlib/subtle) —
  porównywanie znaczników w czasie stałym (obowiązkowe).

## Literatura {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, „Keying Hash Functions for Message
  Authentication” (1996) — dowód bezpieczeństwa HMAC.
- Bernstein, „The Poly1305-AES message-authentication code” (2005).

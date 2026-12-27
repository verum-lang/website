---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Prymitywy szyfru blokowego (AES) i szyfru strumieniowego (ChaCha20). Używane wewnętrznie przez konstrukcje AEAD; rzadko stosowane bezpośrednio.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementacje AES-128/256 oraz ChaCha20 w czystym Verum. Zestawy testów zgodności pozostają niezweryfikowane w inwentarzu; jednobłokowe wektory AES FIPS 197 przechodzą w interpreterze i AOT, a ChaCha20 przechodzi w interpreterze."
locale: "pl"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/pl/docs/stdlib/security/cipher"
---

# `core.security.cipher` — szyfry symetryczne {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — szyfr blokowy AES-128/256 i szyfr strumieniowy ChaCha20 w czystym Verum**

## Szybki start {#quick-start}

Zaszyfruj i odszyfruj pojedynczy 16-bajtowy blok przy użyciu wektora testowego NIST FIPS 197 Załącznik B (dla danych aplikacji preferuj [`core.security.aead`](/pl/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Klucz i blok tekstu jawnego z NIST FIPS 197 Załącznik B
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // Szyfrogram z FIPS 197 Załącznik B zaczyna się od 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Dwa szyfry, oba używane przez AEAD {#two-ciphers-both-used-through-aead}

Verum dostarcza dwa szyfry symetryczne, każdy z innej *rodziny*:

- **AES** — *szyfr blokowy*. Szyfruje lub deszyfruje jeden blok stałego
  rozmiaru (16 bajtów) naraz. Szyfry blokowe stają się użytecznymi schematami
  szyfrowania dopiero po opakowaniu w *tryb* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — *szyfr strumieniowy*. Wytwarza strumień klucza, który łączysz
  operacją XOR z tekstem jawnym. Naturalnie szyfruje dane o dowolnej długości;
  bez bloków, bez dopełniania (paddingu).

W produkcyjnym kodzie Verum niemal nigdy nie będziesz używać ich bezpośrednio —
skorzystasz z warstwy [`aead`](/pl/docs/stdlib/security/aead), która łączy
każdy szyfr z funkcją uwierzytelniającą i tworzy kompletne API `seal`/`open`,
jakiego potrzebują TLS 1.3 i QUIC.

Ten moduł istnieje z trzech powodów:

1. Konstrukcje AEAD potrzebują czystego, izolowanego i poddającego się audytowi
   rdzenia szyfru. Oddzielenie szyfru od uwierzytelniania czyni ścieżkę audytu
   bardziej przejrzystą.
2. Niektóre protokoły w uzasadniony sposób używają surowych szyfrów — np.
   **ochrona nagłówków** w QUIC wykorzystuje jednobłokowy AES (bez trybu) do
   maskowania numerów pakietów. Opiera się ona bezpośrednio na `aes.vr`,
   omijając warstwę AEAD.
3. Rzadko aplikacja potrzebuje niestandardowego szyfrowania XOR strumieniem
   klucza (np. własne protokoły strumieniowe).

Jeśli chcesz szyfrować dane aplikacji, **pomiń tę stronę i użyj
[`aead`](/pl/docs/stdlib/security/aead).**

## Który szyfr pod spodem? {#which-cipher-underneath}

Wybór ujawnia się głównie w warstwie AEAD:

| AEAD | Szyfr bazowy | Zachowanie stałoczasowe w oprogramowaniu |
|---|---|---|
| AES-128-GCM | AES-128 | Referencja w czystym Verum oparta na tablicach (zob. [Kanały boczne](#side-channels)) |
| AES-256-GCM | AES-256 | Referencja w czystym Verum oparta na tablicach (klucz 256-bitowy) |
| ChaCha20-Poly1305 | ChaCha20 | Naturalnie stałoczasowy w czystym oprogramowaniu (tylko ARX, bez odwołań do tablic) |

Wskazówki wyboru:

- Wybierz **ChaCha20-Poly1305**, gdy potrzebujesz przewidywalnego zachowania
  stałoczasowego w czystym oprogramowaniu lub wdrażasz kod na zróżnicowanym
  sprzęcie.
- Użyj **AES-128-GCM** lub **AES-256-GCM**, gdy zgodność protokołu wymaga
  AES-GCM (np. zestawy szyfrów TLS 1.3 / QUIC) lub gdy wymagany jest zapas
  bezpieczeństwa klucza 256-bitowego.

---

## AES — `core.security.cipher.aes` {#aes}

### Czym jest AES? {#what-is-aes}

AES (Advanced Encryption Standard) to najszerzej wdrożony szyfr symetryczny na
świecie. NIST FIPS 197, 2001. Rozmiar bloku 128 bitów, rozmiary klucza
128/192/256 bitów. Verum obsługuje 128 i 256 — AES-192 jest celowo pominięty,
ponieważ żaden nowoczesny protokół go nie negocjuje.

Sam AES nie jest schematem szyfrowania — to permutacja pseudolosowa (PRP).
Podajesz 16-bajtowy blok + klucz, a otrzymujesz przekształcony 16-bajtowy
blok. Aby zaszyfrować dłuższe dane, łączysz go z **trybem pracy** — CTR/GCM dla
AEAD, CBC dla zgodności wstecznej, jednobłokowy ECB wyłącznie do rzadkich,
wyspecjalizowanych zastosowań (ochrona nagłówków QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Stałe
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — liczba rund
    AES128_NK,                   // 4  — długość klucza w słowach u32
    AES128_RK_WORDS,             // 44 — łączna liczba słów u32 kluczy rund

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Typowane klucze i stan kluczy rund
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operacje
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Pojęcia — klucze rund, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES przetwarza każdy 16-bajtowy blok w następujących krokach:

1. **Początkowe dodanie klucza** (XOR bloku z kluczem rundy 0).
2. Pewna liczba **pełnych rund** (9 dla AES-128, 13 dla AES-256), z których
   każda składa się z:
   - **SubBytes** — podstawienie każdego bajtu przez stały 256-elementowy S-box.
   - **ShiftRows** — cykliczne przesunięcie pozycji bajtów w macierzy stanu.
   - **MixColumns** — mnożenie każdej kolumny przez stały wielomian w
     GF(2^8). Rozprasza każdy bajt na całą kolumnę.
   - **AddRoundKey** — XOR z kolejnym kluczem rundy.
3. **Runda końcowa** identyczna z pełną rundą, ale bez MixColumns.

Sekwencja kluczy rund (44 `UInt32` dla AES-128, 60 dla AES-256) jest
rozwijana raz z klucza szyfru poprzez `RoundKeys128.expand` lub
`RoundKeys256.expand`. Ich przechowywanie pozwala operacjom blokowym pomijać
ponowne wyprowadzanie dla każdego bloku.

### Szybki przykład — zaszyfruj jeden blok {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — kanoniczny wektor testowy AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Deszyfrowanie pojedynczego bloku (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` i `aes256_decrypt_block` implementują szyfr odwrotny
zgodnie z FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`), przechodząc przez ten **sam** rozwinięty harmonogram
`RoundKeys128` / `RoundKeys256` w odwrotnej kolejności rund, dzięki czemu
wywołujący nie potrzebują osobnego harmonogramu kluczy deszyfrowania.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Nowoczesne tryby AEAD, takie jak AES-GCM, są oparte na trybie licznika i
wywołują wyłącznie `aes128_encrypt_block` / `aes256_encrypt_block` zarówno
do szyfrowania, jak i deszyfrowania. Odwrotne funkcje blokowe istnieją dla
wywołujących współpracujących z protokołami trybu blokowego; do danych
aplikacji zawsze preferuj [`core.security.aead`](/pl/docs/stdlib/security/aead).

### Dlaczego brak AES-192? {#why-no-aes-192}

AES-192 oferuje bezpieczeństwo pomiędzy AES-128 a AES-256 kosztem
niewygodnego rozmiaru klucza (24 bajty), rzadko spotykanego w protokołach.
TLS 1.3 nie negocjuje AES-192 i QUIC również go nie negocjuje. Wyłączenie go
utrzymuje mniejszą powierzchnię audytu.

### Szczegóły algorytmu — dla zaawansowanych {#algorithm-deep-dive-for-professionals}

#### Rozwijanie klucza (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Dla AES-128 (Nk = 4, Nr = 10, łącznie `Nk × (Nr+1) = 44` słowa u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Dla AES-256 (Nk = 8, Nr = 14, łącznie `4 * 15 = 60` słów) pętla wykonuje
również `if i mod Nk == 4: temp = SubWord(temp)`, aby zachować zgodność ze
specyfikacją — ten dodatkowy krok `SubWord` co 4 słowa kompensuje dłuższy
harmonogram kluczy.

Funkcje `RoundKeys128.expand` i `RoundKeys256.expand` w Verum są
bezpośrednim przełożeniem tego algorytmu.

#### Funkcja rundy (FIPS 197 §5.1 i §5.3) {#round-function-fips-197-5-1-5-3}

Runda w przód odczytuje 16 bajtów stanu przez 256-bajtowy przedni S-box
(`SBOX`), bezpośrednio odwzorowuje indeksy kolumn `ShiftRows`, stosuje
`MixColumns` i wykonuje XOR z kluczem rundy.

**MixColumns** mnoży każdą kolumnę przez `{03}x^3 + {01}x^2 + {01}x + {02}`
w GF(2^8). Funkcja pomocnicza `xtime` realizuje mnożenie przez `{02}`
(przesunięcie w lewo z wielomianem redukcyjnym `{1b}`); `xtime(x) ^ x` daje
`{03}x`. Runda odwrotna używa `INV_SBOX` i składa wywołania `xtime`, aby
uzyskać mnożniki w GF(2^8): `{09}`, `{0b}`, `{0d}`, `{0e}` dla
`InvMixColumns`.

#### Arytmetyka ciała skończonego {#field-arithmetic}

Elementy GF(2^8) są reprezentowane jako `Byte` (8-bitowe bez znaku).
Wielomian redukcyjny dla AES to `x^8 + x^4 + x^3 + x + 1` (= `0x11b` jako
wartość 9-bitowa). `xtime` przesuwa w lewo o 1, maskuje do 8 bitów, sprawdza
najwyższy bit (`b & 0x80`) i warunkowo wykonuje XOR z `0x1B`, gdy jest on
ustawiony.

### Kanały boczne {#side-channels}

`core/security/cipher/aes.vr` dostarcza referencyjną implementację w czystym
Verum wykorzystującą 256-bajtowe tablice przeglądowe (`SBOX` i `INV_SBOX`)
oraz zależne od danych rozgałęzienie w `xtime`. **Odwołania do 256-bajtowej
tablicy S-box są podatne na ataki czasowe pamięci podręcznej na współdzielonym
sprzęcie** — atakujący umieszczony na tym samym fizycznym procesorze może
obserwować dostępy do linii pamięci podręcznej i statystycznie odzyskać bajty
klucza. Podstawianie sprzętowych instrukcji AES-NI / ARMv8 Crypto Extension
nie jest częścią modułu referencyjnego w czystym Verum.

Gdy na współdzielonym lub niezaufanym sprzęcie bez sprzętowych instrukcji AES
wymagane jest stałoczasowe wykonanie programowe, wybierz **ChaCha20** (poprzez
[`core.security.aead.chacha20_poly1305`](/pl/docs/stdlib/security/aead#chacha20-poly1305)),
który używa wyłącznie stałoczasowych operacji ARX.

### Wektory testowe — FIPS 197 Appendix C {#test-vectors-fips-197-appendix-c}

Wektory testowe szyfrowania i deszyfrowania pojedynczego bloku AES-128
(FIPS 197 Appendix C.1) oraz AES-256 (Appendix C.3) odpowiadają
opublikowanym wynikom FIPS 197 zarówno podczas wykonania w interpreterze,
jak i w kodzie AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Czym jest ChaCha20? {#what-is-chacha20}

ChaCha20 to szyfr strumieniowy autorstwa Daniela J. Bernsteina,
ustandaryzowany w [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439).
Najważniejsze cechy:

- 256-bitowy klucz, 96-bitowy nonce (wariant IETF), 32-bitowy licznik.
- Wytwarza 64-bajtowy blok strumienia klucza dla pary (klucz, licznik, nonce).
- Szyfrowanie = tekst jawny XOR strumień klucza. Deszyfrowanie jest identyczne.
- **Naturalnie stałoczasowy w oprogramowaniu.** Brak tablic, brak rozgałęzień
  zależnych od danych. Wyłącznie ADD / XOR / ROT na 32-bitowych słowach.

Preferowany wybór dla:

- Platform bez sprzętowego wsparcia AES (urządzenia mobilne, systemy
  wbudowane, starsze procesory).
- Sytuacji, w których liczy się przewidywalne stałoczasowe wykonanie
  programowe.
- Zestawu szyfrów `TLS_CHACHA20_POLY1305_SHA256` w TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Szybki przykład — surowy strumień klucza {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Szybki przykład — szyfrowanie i deszyfrowanie wiadomości {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 zgodnie z RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Deszyfrowanie jest identyczne — XOR jest swoją własną odwrotnością
    xor_stream(key, nonce, ct.as_slice())
}
```

### Początkowa wartość licznika {#counter-starting-value}

- Licznik **0** jest zarezerwowany do wyprowadzania jednorazowego klucza
  Poly1305 w AEAD ChaCha20-Poly1305.
- Od licznika **1** zaczyna się szyfrowanie treści.

Jeśli używasz surowego ChaCha20 poza AEAD, zacznij od `counter = 0`, gdy
potrzebujesz pełnego strumienia klucza; zacznij od `counter = 1`, jeśli
stosujesz konwencje RFC 8439 dla zachowania interoperacyjności.

### Algorytm — dla zaawansowanych {#algorithm-for-professionals}

#### Macierz stanu (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 operuje na macierzy 4×4 wartości `UInt32`:

```
row 0:  c   c   c   c       stałe "expand 32-byte k" w little-endian
row 1:  k0  k1  k2  k3      słowa klucza 0..4
row 2:  k4  k5  k6  k7      słowa klucza 4..8
row 3:  n0  n1  n2  n3      n0 = licznik, n1..n3 = nonce
```

#### Ćwierćrunda (Quarter-round) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Jedna podwójna runda stosuje operację quarter-round do:

- Czterech czwórek kolumnowych: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Czterech czwórek przekątnych: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Łącznie 20 rund (= 10 kolumnowych + 10 przekątnych). Po rundach dodaj z
powrotem stan początkowy (dodawanie 32-bitowe z zawijaniem) i zserializuj
w porządku little-endian → 64 bajty.

#### Ewolucja licznika i nonce {#counter-and-nonce-evolution}

Dla każdego bloku wartość `counter` rośnie o 1 (z zawijaniem; wywołujący
tacy jak TLS i QUIC wymuszają limit maksymalnie 2^32 × 64 bajtów tekstu
jawnego na jeden nonce, aby licznik nigdy nie zawinął się dla tej samej pary
klucz/nonce). Wartość nonce pozostaje stała dla całej wiadomości.

### Profil kanałów bocznych ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 jest natywnie stałoczasowy w oprogramowaniu — bez odwołań do
tablic i bez rozgałęzień zależnych od sekretów. `core/security/cipher/chacha20.vr`
implementuje rundy wyłącznie przy użyciu 32-bitowego dodawania z zawijaniem,
operacji XOR oraz rotacji bitowej, zachowując stałoczasowe wykonanie w czystym
Verum bez specjalnego sprzętu.

### Wektory testowe — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bajty, rosnąco)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/cipher/aes.vr` | Rdzeń szyfrowania i deszyfrowania blokowego AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Blok ChaCha20 + strumień XOR |

## Powiązane moduły {#related-modules}

- [`core.security.aead.aes_gcm`](/pl/docs/stdlib/security/aead#aes-gcm)
  — AES w trybie GCM, z uwierzytelnianiem.
- [`core.security.aead.chacha20_poly1305`](/pl/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 w parze z Poly1305.
- [`core.mac.poly1305`](/pl/docs/stdlib/mac#poly1305)
  — jednorazowy kod uwierzytelniający łączony z ChaCha20 w AEAD.

## Bibliografia {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — specyfikacja ChaCha20
- Bernstein, [„ChaCha, a variant of Salsa20”](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — książka o projekcie AES.

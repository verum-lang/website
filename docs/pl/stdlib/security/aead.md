---
sidebar_position: 6
title: "aead — szyfry AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Szyfrowanie uwierzytelnione z danymi stowarzyszonymi (AEAD). AES-128/256-GCM oraz ChaCha20-Poly1305. Warstwa AEAD używana przez TLS 1.3 i QUIC."
status: unverified
status_detail: "Ring 1.5 (prymityw bajtowy). Implementacje AES-GCM i ChaCha20-Poly1305 w czystym Verum. Zestawy testów pozostają niezweryfikowane w inwentarzu zgodności; testy ze znanymi odpowiedziami przechodzą w interpreterze, natomiast natywne AOT współdzieli ograniczenia obniżania pól spakowanych tablic bajtów."
locale: "pl"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/pl/docs/stdlib/security/aead"
---

# `core.security.aead` — szyfrowanie uwierzytelnione {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — Uwierzytelnione szyfrowanie z danymi stowarzyszonymi w czystym Verum**

## Szybki start {#quick-start}

Zaszyfruj i uwierzytelnij wiadomość za pomocą `chacha20_poly1305_seal` / `chacha20_poly1305_open`, a następnie sprawdź, czy manipulacja danymi stowarzyszonymi (AAD) powoduje błąd uwierzytelniania:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Manipulacja AAD kończy się czystym błędem uwierzytelniania
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Czym jest AEAD i dlaczego ma znaczenie? {#what-is-aead-and-why-does-it-matter}

**AEAD** to skrót od **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (szyfrowanie uwierzytelnione z danymi stowarzyszonymi).
Jest to współczesny, *obowiązkowy* sposób szyfrowania danych, które mogą zostać
zmodyfikowane podczas przesyłania.

Schemat AEAD wykonuje trzy rzeczy w jednym wywołaniu:

1. **Szyfruje** tekst jawny → szyfrogram (za pomocą wspólnego klucza + unikalnego
   numeru jednorazowego nonce).
2. **Uwierzytelnia** szyfrogram — generuje krótki znacznik (tag, 16 bajtów),
   który sprawdza odbiorca.
3. **Uwierzytelnia dane stowarzyszone (AAD)** — dodatkowe bajty, które *nie* są
   szyfrowane, ale *są* objęte znacznikiem (nagłówki pakietów, metadane routingu, …).

Jeśli szyfrogram lub dane AAD zostały zmodyfikowane podczas przesyłania,
odszyfrowanie kończy się czystym błędem `TagMismatch` — tekst jawny nigdy nie
zostaje ujawniony. Zapobiega to całym klasom ataków:

- **Odwracanie bitów (bit-flipping)** w szyfrogramie (klasyczny atak na tryb CTR).
- **Ataki wyroczni dopełnienia (padding-oracle)** (klasyczny atak na tryb CBC).
- Ogólne **ataki z wybranym szyfrogramem (chosen-ciphertext)**.

TLS 1.3 (RFC 8446) wymaga AEAD. QUIC (RFC 9001) wymaga AEAD.
Stare zestawy szyfrów CBC typu „encrypt-then-MAC” z TLS 1.2 są wycofane, ponieważ
stanowią prowizoryczne rozszerzenie AEAD, w którym wiele implementacji popełniało
subtelne błędy w weryfikacji MAC.

Jeśli szyfrujesz dane, które będą przechowywane lub przesyłane: użyj AEAD.
Nie surowego AES + surowego HMAC. Nie CBC + HMAC-then-encrypt.
Zawsze AEAD.

## Dwa szyfry AEAD, jeden kształt API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 API AEAD (ten sam kształt dla obu)               │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // szyfrogram || znacznik│
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Czysty Verum      │              │  Czysty Verum (ARX)      │
   │  Domyślny TLS/QUIC │              │  Oprogramowanie stałoczas│
   └────────────────────┘              └──────────────────────────┘
```

Oba szyfry AEAD udostępniają ten sam kontrakt `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, zwracając
`Result<(), GcmError>` dla AES-GCM oraz `Result<(), AeadError>` dla
ChaCha20-Poly1305.

## Którego szyfru AEAD użyć? {#which-aead-should-i-use}

| Scenariusz | Zalecenie |
|---|---|
| Serwer z AES-NI, szyfrowanie masowe | AES-128-GCM lub AES-256-GCM |
| Klient mobilny, wrażliwy na baterię | ChaCha20-Poly1305 |
| System wbudowany bez akceleracji AES | ChaCha20-Poly1305 |
| Potrzebujesz długoterminowego bezpieczeństwa (50+ lat) | AES-256-GCM |
| Przechowujesz dane w spoczynku (at rest) | dowolny — powszechny jest AES-256-GCM |
| Współpraca z TLS 1.3 | negocjowany podczas uzgadniania (handshake) |
| Współpraca z QUIC | dziedziczy negocjację TLS 1.3 |

W razie wątpliwości **kieruj się zaleceniami specyfikacji protokołu**. W przypadku
nowych projektów bez ograniczeń protokołowych: **AES-128-GCM na hostach z AES-NI,
ChaCha20-Poly1305 na hostach bez nich** — co w praktyce dokładnie negocjuje TLS 1.3.

## Trzy żelazne zasady — przeczytaj dwa razy {#the-three-hard-rules-read-twice}

1. **Nigdy nie używaj ponownie tego samego nonce z tym samym kluczem.** Ani razu.
   Ponowne użycie nonce łamie zarówno AES-GCM, jak i ChaCha20-Poly1305 *katastrofalnie*
   — atakujący może odzyskać klucz uwierzytelniania i fałszować dowolne wiadomości.
   Biblioteka standardowa dostarcza AES-GCM oraz ChaCha20-Poly1305; schematy odporne
   na nadużycie nonce, takie jak AES-GCM-SIV i XChaCha20-Poly1305 z rozszerzonym nonce,
   nie są obecnie dostarczane. Dla każdego dostępnego szyfru wartości nonce muszą być
   **unikalne dla każdej pary (klucz, wiadomość)**.

2. **Nigdy nie obcinaj znacznika (tag).** Pełny 16-bajtowy znacznik stanowi gwarancję
   uwierzytelnienia. Obcięcie go do 8 lub 12 bajtów drastycznie osłabia granicę
   odporności na fałszerstwo.

3. **Nigdy nie ujawniaj częściowego tekstu jawnego z nieudanego odszyfrowania.**
   Biblioteka już to wymusza: `decrypt` weryfikuje znacznik *przed* ujawnieniem
   jakiegokolwiek tekstu jawnego. Jeśli wywołujesz prymitywy niższego poziomu
   bezpośrednio, musisz zachować ten niezmiennik.

To nie są specyficzne dziwactwa Verum — to uniwersalne zasady AEAD.
Każde bezpieczne wdrożenie AEAD ich przestrzega.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Czym jest AES-GCM? {#what-is-aes-gcm}

AES-GCM łączy AES w **trybie licznikowym (Counter mode)** (dla poufności) z
**GHASH** (wielomianową funkcją skrótu MAC nad ciałem GF(2^128)). Zdefiniowany w
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Standaryzowany w TLS od wersji 1.2 i obowiązkowy w TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — identyczny kształt; klucz to &AesKey256 (32 bajty)
```

### 12-bajtowy wektor IV — konwencja TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Nasze API akceptuje **wyłącznie** 12-bajtowe wektory IV. NIST SP 800-38D zezwala
również na wektory IV o dowolnej długości poprzez wewnętrzne wyprowadzenie
`GHASH(IV || 0^s || len(IV))`, jednak:

- 12-bajtowe wektory IV wykorzystują bezpośrednią konstrukcję
  `J_0 = IV || 0x00000001` (szybszą i prostszą).
- Każdy nowoczesny protokół (TLS 1.3, QUIC, materiał źródłowy GCM-SIV,
  IPsec ESP) standaryzuje długość na 12 bajtach.
- Niestandardowe długości IV są pułapką sprzyjającą błędom: awaryjne wyprowadzenie
  GHASH kosztuje dodatkowy blok AES-ECB i zaciemnia model unikalności nonce.

Udostępniając wyłącznie ścieżkę 12-bajtową, utrudniamy przypadkowe napisanie kodu
ponownie używającego nonce.

### Szybki przykład {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Zapieczętowanie (Seal)
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … wyślij ct + tag (oraz aad) przez sieć …

    // Otwarcie (Open)
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 bajty, z Twojego magazynu kluczy
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// identyczne API encrypt/decrypt jak dla Aes128Gcm
```

### Algorytm — dla profesjonalistów {#algorithm-for-professionals}

#### Przygotowanie {#setup}

```
H    = E_K(0^128)                    # "podklucz skrótu" — klucz GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # licznik początkowy (przypadek 96-bitowego IV)
```

#### Szyfrowanie {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # tryb licznikowy od J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # znacznik uwierzytelnienia
```

- `GCTR_K(counter, plain)` wykonuje XOR tekstu jawnego z `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` to wielomianowa funkcja skrótu w GF(2^128) z kluczem H;
  wielomian redukcyjny `x^128 + x^7 + x^2 + x + 1`.

#### Odszyfrowanie {#decrypt}

Zweryfikuj znacznik *jako pierwszy*:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Porównanie znaczników wykorzystuje
[`constant_time_eq`](/pl/docs/stdlib/subtle) — jest to niezbędne, aby
zapobiec atakom czasowym (timing attacks), które w przeciwnym razie pozwoliłyby
atakującemu na podrobienie znaczników bajt po bajcie.

### Szczegóły wewnętrzne i implementacja GHASH {#ghash-internals-and-implementation}

GHASH jest uniwersalną funkcją skrótu Wegmana-Cartera w GF(2^128). Dla każdego
16-bajtowego bloku wykonuje XOR z akumulatorem, a następnie mnoży akumulator przez
`H` w GF(2^128). Wielomian redukcyjny jest reprezentowany z odwróconą kolejnością
bitów jako `0xE1` w starszym bajcie bloku 16-bajtowego — zobacz
`core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` jest implementacją w **czystym Verum**, bez
wstawek C FFI ani osobnych flag akceleracji sprzętowej. Ponieważ bazowy szyfr
blokowy AES w czystym Verum korzysta z tablic przeglądowych S-box, należy
preferować `ChaCha20Poly1305` wszędzie tam, gdzie na współdzielonym sprzęcie
wymagane jest stałoczasowe wykonanie czysto programowe.

Do pojedynczego ramkowania sieciowego (`ciphertext || tag`) moduł udostępnia
także funkcje `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` oraz
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Czym jest? {#what-is-it}

Konstrukcja AEAD zdefiniowana w RFC 8439, łącząca szyfr ChaCha20 z kodem Poly1305.
Piękno tego projektu polega na następujących własnościach:

- **Poly1305 jest jednorazowym kodem MAC** — jednak konstrukcja wyprowadza świeży
  klucz Poly1305 dla każdej wiadomości z `ChaCha20(key, counter=0, nonce)`.
- Każda unikalna para (klucz, nonce) otrzymuje swój własny, niezależny klucz
  Poly1305. Dyscyplina klucza jednorazowego jest automatyczna — nie musisz o niej
  myśleć.
- Dane są szyfrowane za pomocą `ChaCha20(key, counter=1..N, nonce)`.
- Wszystko opiera się wyłącznie na operacjach dodawania (ADD), XOR oraz mnożenia
  liczb całkowitych w prymitywach bazowych. **Z natury stałoczasowy w oprogramowaniu.**

To czyni go domyślnym wyborem AEAD dla urządzeń mobilnych i systemów wbudowanych.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Aliasing typu nonce: `ChaChaNonce` z `cipher/chacha20.vr` to również
`[Byte; 12]`, więc można go używać zamiennie z typem `[Byte; 12]` parametrów AEAD.

### Szybki przykład {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Algorytm — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Wyprowadź jednorazowy klucz Poly1305 z pierwszego bloku ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Zaszyfruj tekst jawny, zaczynając od counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Zbuduj dane wejściowe MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Oblicz znacznik.
tag = Poly1305(poly_key, mac_data)
```

Weryfikacja: ponownie oblicz `tag` z odebranego szyfrogramu+AAD, porównaj ze
znacznikiem przesłanym w sieci za pomocą `constant_time_eq`, a następnie — i tylko
wtedy — odszyfruj przy użyciu `ChaCha20_XOR`.

### Uwagi implementacyjne {#implementation-notes}

`core.security.aead.chacha20_poly1305` działa w całości w czystym Verum
na bazie `core.security.cipher.chacha20` oraz `core.mac.poly1305`, bez odwołań
do tablic przeglądowych ani osobnych flag akceleracji sprzętowej.
Do pojedynczego ramkowania `ciphertext || tag` należy użyć funkcji
`chacha20_poly1305_seal` i `chacha20_poly1305_open`.

### Wektory testowe — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Zagadnienia bezpieczeństwa — wspólne dla obu szyfrów AEAD {#security-considerations-shared-by-both-aeads}

### Unikalność nonce — zasada nr 1 {#nonce-uniqueness-the-1-rule}

Zarówno AES-GCM, jak i ChaCha20-Poly1305 **ulegają katastrofalnemu złamaniu**, jeśli
para (klucz, nonce) zaszyfruje dwie różne wiadomości:

- Atakujący wykonuje operację XOR na obu szyfrogramach i otrzymuje XOR obu
  tekstów jawnych — klasyczne złamanie szyfru strumieniowego.
- Co gorsza, atakujący może odzyskać klucz uwierzytelniania i sfałszować dowolne
  wiadomości dla tej pary (klucz, nonce).

Strategie zapewniające unikalność:

1. **Nonce oparte na liczniku** — utrzymuj 64-bitowy licznik dla każdego klucza,
   serializuj go do młodszych 8 bajtów 12-bajtowego nonce. Najczęstsza
   konstrukcja w TLS / QUIC.
2. **Losowe 96-bitowe nonce** — ~2^48 wartości nonce przed kolizją z granicy
   paradoksu urodzin. Akceptowalne dla kilku miliardów wiadomości na klucz.
3. **XOR z numerem sekwencyjnym** — TLS 1.3 w rzeczywistości wykonuje XOR
   swojego numeru sekwencyjnego rekordu ze stałym dla klucza statycznym IV.
   Jest to podejście deterministyczne, a jednocześnie gwarantuje unikalność,
   dopóki numer sekwencyjny nie ulegnie przepełnieniu.

API Verum **nie** wymusza unikalności nonce — to odpowiedzialność wywołującego.
Jeśli masz wątpliwości, sprawdź, jak robi to Twój docelowy protokół.

### Limity długości wiadomości {#message-length-limits}

- **AES-GCM**: maks. `2^36 - 32 = ~64 GiB` na wiadomość. Limit wynika z
  32-bitowego licznika + 128-bitowego rozmiaru bloku. Zrotuj klucze przed
  zbliżeniem się do tego limitu.
- **ChaCha20-Poly1305**: maks. `2^38 - 64 = 274_877_906_880` bajtów (~256 GiB) na wiadomość (`(2^32 - 1) × 64`, ponieważ licznik `0` wyprowadza jednorazowy klucz Poly1305).

W praktyce TLS 1.3 rotuje klucze *znacznie* poniżej tych limitów
(co 2^24 ≈ 16 mln rekordów).

### Fałszowanie znaczników {#tag-forgery}

Oba szyfry AEAD mają 128-bitowe znaczniki. Fałszerstwo wymaga średnio 2^128 prób —
jest to obliczeniowo niewykonalne. Nie obcinaj znaczników.

### Semantyka danych stowarzyszonych (AAD) {#authenticated-associated-data-aad-semantics}

- Dane AAD są uwierzytelniane, ale **nie są szyfrowane**. Podróżują w postaci
  jawnej.
- Typowe zastosowanie: nagłówki protokołów (typ rekordu TLS, numer pakietu QUIC,
  metadane routingu).
- AAD + tekst jawny są powiązane kryptograficznie. Modyfikacja któregokolwiek z
  nich bez klucza → `TagMismatch`.

NIE umieszczaj sekretów w AAD. To tekst jawny.

### Kiedy ChaCha20-Poly1305 jest nieco bezpieczniejszy {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 ma jedną przewagę architektoniczną nad AES-GCM: NIE potrzebuje
stałoczasowej implementacji AES (co jest trudne do osiągnięcia w oprogramowaniu).
Na platformach bez AES-NI referencyjny AES staje się ścieżką podatną na ataki
czasowe pamięci podręcznej (cache-timing); ChaCha20 jest z natury odporny na
analizę czasową.

Z tego powodu AWS zaleca ChaCha20-Poly1305 do szyfrowania po stronie klienta na
urządzeniach mobilnych, a Google zdecydowanie preferowało go dla QUIC w systemie
Android.

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | AEAD ChaCha20-Poly1305 |

## Powiązane moduły {#related-modules}

- [`core.security.cipher.aes`](/pl/docs/stdlib/security/cipher#aes) — bazowy szyfr blokowy.
- [`core.security.cipher.chacha20`](/pl/docs/stdlib/security/cipher#chacha20) — bazowy szyfr strumieniowy.
- [`core.mac.poly1305`](/pl/docs/stdlib/mac#poly1305) — jednorazowy MAC wewnątrz ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/pl/docs/stdlib/subtle) — stałoczasowa weryfikacja znacznika.
- [`core.security.kdf.hkdf`](/pl/docs/stdlib/security/kdf) — typowo używany do wyprowadzania klucza AEAD ze wspólnego sekretu.

## Odnośniki {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — AEAD ChaCha20-Poly1305
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — interfejs AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — zestaw szyfrów TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — użycie AEAD w TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — ochrona pakietów QUIC
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)

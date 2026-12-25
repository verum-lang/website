---
sidebar_position: 7
title: ecc — kryptografia krzywych eliptycznych
description: Podpisy Ed25519, wymiana kluczy X25519 ECDH, NIST P-256, ECVRF (RFC 9381) oraz podpisy progowe oparte na parowaniach BLS12-381.
locale: "pl"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "d441de8fc6f84b75"
slug: "/pl/docs/stdlib/security/ecc"
---

# `core.security.ecc` — kryptografia krzywych eliptycznych {#core-security-ecc-elliptic-curve-cryptography}

:::info{title="Implementacje krzywych w czystym Verum"}

Moduł `core.security.ecc` dostarcza implementacje w czystym Verum dla **Ed25519**
(RFC 8032), **X25519** (RFC 7748), **NIST P-256** (FIPS 186-4), **ECVRF**
(RFC 9381) oraz **BLS12-381** (podpisy, parowania i agregacja progowa zgodnie z
IETF draft-05) bez wstawek C/C++ i bez niezarejestrowanych operacji
wewnętrznych. Dekompresja punktów BLS12-381, optymalne parowanie Ate,
wieloparowanie i dwuliniowość w czystym Verum wykonują się natywnie na
Poziomie 1 AOT bez libc poza udokumentowanym ABI systemu operacyjnego.

:::

Moduł deklaruje pięć interfejsów krzywych.

| Prymityw | Krzywa | Zastosowanie |
|---|---|---|
| **`ed25519`** | Edwards25519 | Domyślny nowoczesny schemat podpisu — SSH, Signal, WireGuard, nowoczesne certyfikaty TLS 1.3, JWT EdDSA. Mały (32 B pk / 64 B sig), szybki, deterministyczny. |
| **`x25519`** | Curve25519 (Montgomery'ego) | Domyślny prymityw ECDH — wymiana kluczy TLS 1.3 / QUIC, przepływy triple-DH w stylu X3DH. Łączy się z `pq.ml_kem` dla hybrydy postkwantowej `X25519MLKEM768`. |
| **`p256`** | NIST P-256 (secp256r1) | Wdrożenia z walidacją FIPS, JWS ES256, zestawy szyfrów TLS ECDSA. |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | Weryfikowalna funkcja pseudolosowa (Verifiable Random Function) — wybór lidera, sortycja, loteria, NSEC5. Ponownie wykorzystuje parę kluczy Ed25519. |
| **`bls12_381`** | BLS12-381 (przyjazna parowaniom) | Podpisy progowe + wielopodpisy + podpisy zagregowane, zaplecze parowań ZK (Halo2 / KZG10). Stosowana w Eth2 PoS, Drand, Filecoin, Zcash Sapling, kompaktowych certyfikatach Algorand, Chia. |

Poniższe omówienie X25519 historycznie stanowiło główną część tej strony;
sekcje VRF i BLS12-381 na końcu dokumentują nowsze prymitywy.

---

## Czym jest ECDH i dlaczego go potrzebujemy? {#what-is-ecdh-and-why-do-we-need-it}

Dwie strony chcą uzgodnić wspólny sekret bez przesyłania go kiedykolwiek
przez sieć. Klasyczne rozwiązanie: [wymiana kluczy Diffiego–Hellmana](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange).

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

Atakujący obserwujący sieć widzi `A` i `B`, lecz aby wyznaczyć `S`, musi
obliczyć `a` z `g^a` (**problem logarytmu dyskretnego**, uważany za trudny).

Konstrukcja Diffiego–Hellmana działa w dowolnej grupie, w której logarytm
dyskretny jest trudny. **Elliptic-Curve Diffie-Hellman** (ECDH) wykorzystuje
grupę punktów na krzywej eliptycznej zamiast liczb całkowitych modulo liczba
pierwsza — mniejsze klucze przy tym samym poziomie bezpieczeństwa (32 bajty
zamiast ~400 bajtów).

### Dlaczego Curve25519? {#why-curve25519}

Daniel J. Bernstein zaprojektował Curve25519 w 2005 roku z kilkoma
znakomitymi wyborami, które czynią ją dziś najszerzej wdrażaną krzywą ECC:

1. **Równanie:** `y^2 = x^3 + 486662 x^2 + x` nad ciałem pierwszym
   `2^255 - 19` (stąd „25519”).
2. **Postać Montgomery'ego + drabinka Montgomery'ego** — dominująca struktura
   algorytmu działa naturalnie w czasie stałym, bez rozgałęzień. Nie wymaga
   szczególnych zabiegów, by unikać czasowych kanałów bocznych.
3. **Wszystkie skalary są poprawne** — nie trzeba sprawdzać, czy losowy
   32-bajtowy skalar mieści się w prawidłowym zakresie. Wystarczy przyciąć bity
   (clamping) i użyć.
4. **Brak ataków na podgrupę rzędu pierwszego** — punkty małej podgrupy to
   dokładnie „punkty niskiego rzędu”, które odwzorowują się na całkowicie
   zerowy wspólny sekret, co RFC 8446 / RFC 7748 zalecają odrzucać (nasza
   biblioteka robi to automatycznie).
5. **Szybka programowo.** ~50–100× szybsza niż P-256 lub P-384 bez
   akceleracji sprzętowej. Świetna dla urządzeń mobilnych i wbudowanych.

Wdrożenia: domyślna w TLS 1.3 (RFC 8446), QUIC (RFC 9001), SSH, Signal,
WireGuard, WhatsApp, OpenSSH, Tor, Apple iMessage, Google Fi — w zasadzie
każdy nowoczesny protokół bezpieczeństwa.

### Kontekst postkwantowy {#post-quantum-context}

Klasyczne ECDH ulega algorytmowi Shora na komputerze kwantowym. Dzisiejszym
rozwiązaniem hybrydowym PQ w TLS 1.3 / QUIC jest **łączona** wymiana kluczy
`X25519MLKEM768` (Chrome 131+, Cloudflare ~36% ruchu HTTPS, Apple iMessage):
uruchamia się X25519 ORAZ ML-KEM-768 równocześnie, a następnie oba wspólne
sekrety przepuszcza razem przez KDF. Wymiana jest bezpieczna, jeśli KTÓRYKOLWIEK
z nich jest bezpieczny — podwójne zabezpieczenie zarówno przed klasycznym
złamaniem ML-KEM, jak i kwantowym złamaniem ECDH.

Konstrukcja hybrydowa wymaga zarówno mnożenia skalarnego X25519, jak i
enkapsulacji klucza ML-KEM. Verum deklaruje oba interfejsy osobno.
[Dokumentacja ML-KEM](/pl/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // Typy
    X25519SecretKey,        // [Byte; 32] — skalar po clamping
    X25519PublicKey,        // [Byte; 32] — współrzędna u
    X25519SharedSecret,     // [Byte; 32] — wynik DH
    X25519Error,
    // Rozmiary
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — punkt bazowy RFC 7748 (u=9)
    // Operacje
    X25519,                 // typ przestrzeni nazw
};

public type X25519Error is
    | AllZeroOutput         // partner wysłał punkt niskiego rzędu (atak!)
    | BackendNotReady;      // brak wewnętrznego backendu (błąd budowania)

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

Wszystkie trzy 32-bajtowe typy są semantycznymi aliasami typu `[Byte; 32]`,
które wyraźnie rozróżniają klucze tajne, klucze publiczne i wspólne sekrety
w sygnaturach API.

## Szybki start — pełna wymiana ECDH {#quick-start-full-ecdh-exchange}

### Konfiguracja obu stron {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alicja (lokalnie)
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob (lokalnie)
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- Wymiana w sieci: Alicja wysyła alice_pk do Boba, Bob wysyła bob_pk do Alicji ---

// Alicja oblicza wspólny sekret
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob oblicza wspólny sekret
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### Użycie wspólnego sekretu — zawsze przez HKDF {#using-the-shared-secret-always-via-hkdf}

Surowy wspólny sekret **nie** jest bezpieczny do bezpośredniego użycia jako
klucz AEAD. Zawsze przepuszczaj go przez HKDF, aby uzyskać równomiernie
rozłożone klucze sesji:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, _> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... podobnie wyprowadź mac_key, nonce_iv ...
    Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

Jest to podstawowa postać łańcucha TLS 1.3 „early secret” → „handshake
secret” → „master secret”.

### Deterministyczne wektory testowe {#deterministic-test-vectors}

Aby uzyskać powtarzalne testy, przekaż bezpośrednio przycięty skalar:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes stosuje clamping automatycznie
```

Jest to skalar `alice` z RFC 7748 §6.1; połącz go ze skalarem Boba z tego
samego RFC, aby przeprowadzić deterministyczne testy w obie strony.

---

## Szczegóły algorytmu — dla zaawansowanych {#algorithm-details-for-professionals}

### Przycinanie skalara (clamping) (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 wymaga, aby skalary spełniały warunki:

```
scalar[0]  &= 248     // wyzeruj 3 najniższe bity
scalar[31] &= 127     // wyzeruj najwyższy bit
scalar[31] |=  64     // ustaw drugi najwyższy bit
```

Efekty:

1. Najwyższy bit jest stały → liczba iteracji drabinki Montgomery'ego jest
   stała niezależnie od tajnego skalara. Kluczowe dla czasu stałego.
2. Wyzerowanie 3 najniższych bitów gwarantuje, że skalar jest wielokrotnością
   kofaktora (8) → usuwa wszelki udział składowej skrętu (twist) małego
   rzędu.
3. Ustawienie bitu 254 gwarantuje skalary ≥ 2^254 → uniemożliwia klasę ataków
   na słabe skalary.

Nasze funkcje `secret_key_from_bytes` i `generate_secret_key` wykonują to
przycinanie automatycznie. Wywołujący nigdy nie widzą nieprzyciętego skalara.

### Drabinka Montgomery'ego (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

Mnożenie skalarne `k * P` na krzywej Montgomery'ego wykorzystuje **drabinkę
Montgomery'ego**:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

W praktyce implementacje stosują **warunkową zamianę** (`cswap`), aby ujednolicić
obie gałęzie w jedną ścieżkę kodu o stałym czasie wykonania. To właśnie dzięki
temu Curve25519 słynie z łatwości bezpiecznej implementacji.

API X25519 deleguje mnożenie skalarne Curve25519 do
`verum.x25519.scalar_mult`, które jest zarejestrowane w rejestrze operacji
wewnętrznych VBC i obsługuje zarówno wyprowadzanie klucza publicznego, jak i
ECDH.

### Punkt bazowy {#base-point}

Punkt bazowy RFC 7748 to `u = 9`. Obliczenie `public_key(sk)` uruchamia
drabinkę na punkcie bazowym:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # w reprezentacji Montgomery'ego
```

`BASE_POINT` jest udostępniany publicznie jako `[Byte; 32]` (reprezentacja
little-endian liczby 9) dla każdego, kto potrzebuje wykonać `sk * G` jawnie —
np. do wsadowej weryfikacji wielu kluczy publicznych.

### Odrzucanie całkowicie zerowego wyniku {#all-zero-output-rejection}

Gdy partner wysyła „punkt niskiego rzędu” (jeden z 12 punktów małego rzędu na
Curve25519), wspólny sekret `sk * peer_pk` jest **punktem całkowicie zerowym**.
Może się to zdarzyć:

- **Przypadkowo** — błędne implementacje generujące śmieciowe klucze.
- **Złośliwie** — w niektórych scenariuszach ataków na uzgadnianie TLS
  `całkowicie zerowy wspólny sekret` pozwala atakującemu wymusić znaną wartość
  kluczy sesji.

Zarówno RFC 8446 §7.4.2, jak i RFC 7748 §6.1 nakazują odrzucanie całkowicie
zerowych wspólnych sekretów. Funkcja `diffie_hellman` w Verum robi to
automatycznie i zwraca `Err(X25519Error.AllZeroOutput)`. Wywołujący powinni
traktować ten błąd jako krytyczne niepowodzenie uzgadniania.

### Rozmiary i konwersje {#sizes-and-conversions}

Wszystkie trzy typy mają postać `[Byte; 32]` w sieci:

- **Klucz tajny**: przycięty skalar, bajty little-endian. Nigdy nie ujawniaj.
- **Klucz publiczny**: współrzędna u (Montgomery-X) z `sk * G`. Bezpieczny do
  wysłania w postaci jawnej.
- **Wspólny sekret**: współrzędna u z `sk * peer_pk`. Przed użyciem przepuść
  przez HKDF.

### Własność kontrybutywności — dlaczego `AllZeroOutput` ma znaczenie {#contributory-property-why-allzerooutput-matters}

RFC 7748 określa, że `X25519(k, u)` **jest** współrzędną u wartości `k * u`.
NIE określa jednak, czy wynik należy odrzucać dla „zdegenerowanych” wartości u.
RFC nazywa ten wybór „kontrybutywnym” (contributory) kontra „niekontrybutywnym”
(non-contributory):

- **Kontrybutywny** (tak robią TLS 1.3 / QUIC): odrzuć wynik całkowicie
  zerowy. Wymaga, aby obie strony wniosły nietrywialny wkład do sekretu.
- **Niekontrybutywny** (tak robi Signal): zaakceptuj wynik całkowicie zerowy
  i wyprowadzaj z niego dalsze klucze. Pozwala to uczestnikowi jednostronnie
  zdecydować o wspólnym sekrecie.

Domyślnie wybieramy tryb kontrybutywny, ponieważ tego wymaga TLS 1.3. Jeśli
potrzebujesz trybu niekontrybutywnego (Signal, niektóre warianty X3DH),
przechwyć `AllZeroOutput` i kontynuuj.

---

## Względy bezpieczeństwa {#security-considerations}

`X25519.generate_secret_key()` wypełnia tablicę stałego rozmiaru z systemu
operacyjnego. Oba konstruktory klucza tajnego X25519 zerują trzy najniższe
bity pierwszego bajtu, zerują najwyższy bit ostatniego bajtu i ustawiają jego
drugi najwyższy bit. `X25519.diffie_hellman` sprawdza wszystkie 32 bajty po
mnożeniu skalarnym i zwraca `X25519Error.AllZeroOutput` dla wyniku
całkowicie zerowego.

### O co musisz zadbać {#what-you-must-handle}

- **Przechowywanie klucza tajnego.** Przycięte 32-bajtowe skalary są tak samo
  wrażliwe jak klucze długoterminowe. Przechowuj je w bezpiecznym magazynie
  kluczy; zeruj pamięć przy zwalnianiu (zob. [`util`](/pl/docs/stdlib/subtle)
  dla `zeroise`).
- **Dalszy KDF.** Nigdy nie używaj surowego `X25519SharedSecret` jako klucza
  AEAD. Przepuść go przez HKDF z solą i kontekstem `info` specyficznym dla
  protokołu (zob. [`kdf`](/pl/docs/stdlib/security/kdf)).
- **Zapobieganie powtórzeniom (replay).** Samo ECDH nie chroni przed
  atakami powtórzeniowymi. Połącz je z wartością nonce lub numerem sekwencyjnym.
- **Uwierzytelnianie.** Efemeryczno-efemeryczne ECDH zapewnia doskonałe
  utajnienie z wyprzedzeniem (perfect forward secrecy), ALE nie uwierzytelnianie.
  Połącz je z podpisami (Ed25519 lub ML-DSA), jeśli musisz mieć pewność, z
  kim rozmawiasz.

### Atak punktem niskiego rzędu w szczegółach {#low-order-point-attack-in-detail}

Jeśli partner wyśle:

- Punkt neutralny (`u = 0`),
- Współrzędną `y` punktu skrętu rzędu 2, 4 lub 8, lub
- Jedną z 9 konkretnych współrzędnych u „małego rzędu” wymienionych w
  [Curve25519](https://cr.yp.to/ecdh.html),

wówczas `sk * peer_pk` zawsze równa się punktowi neutralnemu, niezależnie od
twojego klucza tajnego. Oznacza to, że wspólny sekret jest identyczny dla
każdego uczestnika — atakujący wie, jaki on jest.

Nasze `diffie_hellman` oblicza wynik, porównuje go ze wzorcem samych zer i
zwraca `AllZeroOutput`, dzięki czemu uzgadnianie kończy się bezpiecznie
błędem.

### Nieuwierzytelnione DH — brakująca połowa {#unauthenticated-dh-the-missing-half}

X25519 zapewnia **poufność** (atakujący nie może poznać wspólnego sekretu),
ale NIE **uwierzytelnianie** (atakujący mógłby podszyć się pod partnera w
ataku man-in-the-middle). Rzeczywiste protokoły łączą ECDH z:

- **Kluczami efemerycznymi podpisanymi certyfikatem** (TLS 1.3 z
  `CertificateVerify`).
- **Współdzielonymi wcześniej kluczami tożsamości** (Signal, Noise).
- **Weryfikacją TOFU / odcisku palca** (SSH known-hosts).

Sam prymityw `X25519` jest jedną warstwą większego stosu uwierzytelniania.
Nie używaj go samodzielnie, chyba że obie strony mają już uwierzytelniony
kanał.

---

## Wektory testowe — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

Wartości te pochodzą z RFC 7748 i podają oczekiwane wyniki mnożenia
skalarnego. Dostępną operację przycinania skalara (clamping) można przetestować
oddzielnie.

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/ecc/ed25519.vr`   | Podpisy Ed25519 w czystym Verum (RFC 8032) |
| `core/security/ecc/p256.vr`      | NIST P-256 ECDH i ECDSA w czystym Verum (FIPS 186-4) |
| `core/security/ecc/x25519.vr`    | ECDH Curve25519 / X25519 na drabince Montgomery'ego (RFC 7748) |
| `core/security/ecc/vrf.vr`       | ECVRF-EDWARDS25519-SHA512-TAI w czystym Verum zgodnie z RFC 9381 |
| `core/security/ecc/bls12_381.vr` | Operacje grupowe BLS12-381, optymalne parowanie Ate, podpisy IETF i progowe w czystym Verum |

## Powiązane moduły {#related-modules}

- [`core.security.pq.ml_kem`](/pl/docs/stdlib/security/pq) — połącz z X25519
  dla hybrydy PQ `X25519MLKEM768`.
- [`core.security.kdf.hkdf`](/pl/docs/stdlib/security/kdf) — zawsze
  przetwarzaj dalej wspólny sekret przez HKDF.
- [`core.subtle`](/pl/docs/stdlib/subtle) — `zeroise` do czyszczenia pamięci
  skalara; `constant_time_eq`, jeśli porównujesz klucze publiczne.
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) — używa X25519 w `key_share`
  uzgadniania TLS 1.3.

## Bibliografia {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — `key_share` w TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [Projekt fiat-crypto](https://github.com/mit-plv/fiat-crypto) — badania nad syntezą zweryfikowanej arytmetyki ciał
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — zalecenia dla kryptografii opartej na logarytmie dyskretnym

---

## ECVRF — weryfikowalna funkcja losowa (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF to „weryfikowalna” funkcja pseudolosowa: posiadacz klucza tajnego tworzy
unikalny wynik dla dowolnego wejścia wraz z *dowodem* poprawności; każdy
posiadający klucz publiczny może ten dowód sprawdzić. Wynik jest
niepodrabialny i pseudolosowy nawet względem klucza publicznego.

### Gdzie używa się VRF {#where-vrfs-are-used}

* **Sprawiedliwy wybór lidera** — wnioskodawca bloku wybierany przez VRF na
  podstawie ziarna rundy. Przywództwo jest weryfikowalne, ale nieprzewidywalne
  z wyprzedzeniem.
* **Sortycja** w komitetach ważonych stawką (Algorand, drand).
* **Ochrona przed enumeracją w DNS** — NSEC5 używa VRF do ukrywania zbioru
  istniejących rekordów strefy.
* **Loterie / dystrybucja VRF-NFT** — dowodliwie sprawiedliwa losowość
  on-chain.

### Zestaw szyfrów {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — grupa Edwards25519 +
funkcja skrótu SHA-512 + hash-to-curve try-and-increment. Jest to standardowy
zestaw szyfrów ECVRF udostępniany przez `core.security.ecc.vrf`.

### Rozmiary w sieci {#wire-sizes}

| Obiekt | Rozmiar |
|--------|---------|
| Klucz tajny (= ziarno Ed25519) | 32 B |
| Klucz publiczny | 32 B |
| Dowód π (Γ‖c‖s = 32+16+32) | 80 B |
| Wynik β (SHA-512 kanonicznego kodowania Γ) | 64 B |

### Ponowne użycie klucza z Ed25519 {#key-reuse-with-ed25519}

32-bajtowy `sk` **jest** ziarnem Ed25519 bit do bitu; 32-bajtowy `pk`
**jest** kluczem publicznym Ed25519 bit do bitu. Separacja domen pochodzi ze
znacznika zestawu ECVRF (`0x03`) dodawanego jako prefiks w każdym
wewnętrznym skrócie, więc pojedynczy klucz konta obsługuje oba protokoły bez
ryzyka fałszerstwa międzyprotokołowego (RFC 9381 §3 zatwierdza to podwójne
użycie).

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// Prove — deterministyczne; to samo (sk, alpha) → to samo (proof, β).
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — pseudolosowy)

// Verify — odrzucenie w trybie ścisłym (s ≥ L, Γ poza krzywą, pk niskiego rzędu)
// zwracane jest jako typowany VrfError.
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// Losowanie liczby z [0, modulus) — bez obciążenia dzięki odrzucaniu.
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### Determinizm {#determinism}

Podobnie jak podpisywanie Ed25519, dowodzenie ECVRF (`prove`) jest **w pełni
deterministyczne**. Brak świeżej losowości w momencie dowodzenia.
Deterministyczny nonce wyprowadzany jest z `sk` i `alpha` przez SHA-512
(RFC 9381 §5.4.2.2).

### Bibliografia {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* Historia szkicu IRTF CFRG — `draft-irtf-cfrg-vrf-15` (przekształcony w RFC 9381 bez errat).

---

## BLS12-381 — podpisy progowe oparte na parowaniach {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 to przyjazna parowaniom krzywa eliptyczna przyjęta przez
nowoczesne protokoły wymagające krótkich podpisów oraz kompozycji progowej i
agregowanej: Eth2 PoS, Drand, Filecoin, Zcash Sapling/Orchard, kompaktowe
certyfikaty Algorand, Chia.

### Podsumowanie krzywej {#curve-summary}

* Ciało pierwsze 𝔽_p gdzie p ≈ 2³⁸¹ (~128-bitowe bezpieczeństwo klasyczne).
* G1: podgrupa rzędu pierwszego w E(𝔽_p) o rzędzie r ≈ 2²⁵⁵.
  Punkt skompresowany: **48 B**.
* G2: podgrupa rzędu pierwszego w E'(𝔽_p²) o tym samym rzędzie r.
  Punkt skompresowany: **96 B**.
* GT: pierwiastki r-tego stopnia z jedności w 𝔽_p¹². Cel parowania. **576 B** (12 × 48 B).
* Parowanie e: G1 × G2 → GT (optymalne parowanie Ate, ~64-bitowa pętla Millera).

### Dwa zestawy szyfrów {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // klucz publiczny G1 (48 B), podpis G2 (96 B) — domyślne w Eth2 / Drand
    | MinSig;   // klucz publiczny G2 (96 B), podpis G1 (48 B) — Filecoin StorageMarket
```

Szkic IETF utrwala oba zestawy. `MinPk` jest kanoniczny dla BFT walidatorów
z podpisami progowymi i wielopodpisami (używa go każdy nowoczesny łańcuch ze
zbiorem walidatorów). `MinSig` jest kanoniczny tam, gdzie dominują
pojedyncze podpisy.

Mieszanie zestawów w jednym agregacie zgłasza błąd `BlsError.AggregateMismatch`
w czasie wykonania — kluczowa reguła zapobiegająca większości błędów
produkcyjnych w BLS.

### Powierzchnia API {#api-surface}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// Generowanie klucza.
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// Podpis + weryfikacja.
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// Wielopodpis (wszyscy podpisują to samo m). Najpierw wymagany PoP.
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// Aggregate-verify (każdy podpisujący ma własną wiadomość).
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### Podpisy progowe (Shamir t-z-n) {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// Połącz ≥ t udziałów w pełny podpis pod grupowym kluczem publicznym.
// Interpolacja Lagrange'a w 𝔽_r po różnych identyfikatorach udziałów.
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` i `G2Point.hash_to_curve(msg, dst)`
implementują RFC 9380 §8.8.{1,2}: SSWU + XMD:SHA-256. Znaczniki DST są
utrwalone przez `BlsCipherSuite.dst()` zgodnie z §4.2.3 szkicu IETF.

### Implementacja w czystym Verum {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` jest kompletną implementacją w **100% w
czystym Verum**, bez FFI, bez wstawek C/C++ i bez niezarejestrowanych operacji
wewnętrznych:

- **Arytmetyka ciał i wieży rozszerzeń**: arytmetyka Montgomery'ego CIOS na 32-bitowych członach nad `UInt64` (12 członów dla `F_p`, 8 członów dla `F_r`) oraz pełna wieża rozszerzeń `F_{p^2} -> F_{p^6} -> F_{p^12}`.
- **Prawa grupowe i sprawdzenia podgrup**: kompletne rzutowe wzory dodawania `E_1` / `E_2`, szybkie sprawdzenia przynależności do podgrup `G1` / `G2` oraz hash-to-curve SSWU RFC 9380 z odwzorowaniami 11-izogenii / 3-izogenii i czyszczeniem kofaktora.
- **Parowania i podpisy**: optymalne parowanie Ate (`pairing`) i wieloparowanie (`multi_pairing`) z optymalnym potęgowaniem końcowym, podpisywanie/weryfikacja BLS według IETF draft-05, dowody posiadania (`prove_possession` / `verify_possession`), agregacja podpisów i kluczy publicznych oraz progowa rekonstrukcja Shamira `t`-z-`n` (`threshold_combine`).
- **Natywne wykonanie na Poziomie 1 AOT**: dekompresja punktów (`G1Point.from_compressed` / `G2Point.from_compressed`), optymalne parowanie Ate, wieloparowanie oraz dwuliniowość wykonują się natywnie na Poziomie 1 AOT oraz na Poziomie 0, bez libc poza udokumentowanym ABI systemu operacyjnego.

### Bibliografia {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — podpisy BLS IETF
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — utrwalenie parametrów BLS12-381
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — haszowanie na krzywe eliptyczne
* Bowe, „[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)” (2017)
* Boneh, Drijvers, Neven, „[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)” (2018) — technika przeciw atakom rogue-key

---
sidebar_position: 8
title: "pq — kryptografia postkwantowa (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — postkwantowe mechanizmy KEM i podpisy cyfrowe."
status: partial
status_detail: "Pierścień 5 (domena). Implementacje NIST FIPS 203 ML-KEM, FIPS 204 ML-DSA oraz FIPS 205 SLH-DSA w czystym języku Verum; core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} przechodzą w interpreterze, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/pl/docs/stdlib/security/pq"
---

# `core.security.pq` — kryptografia postkwantowa {#core-security-pq-post-quantum-cryptography}

**Pierścień 5 (`domain`) — Postkwantowe kapsułkowanie kluczy i podpisy NIST w czystym języku Verum**

:::info{title="Implementacja w czystym języku Verum"}

Wszystkie trzy postkwantowe standardy NIST — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
oraz **SLH-DSA / SPHINCS+** (FIPS 205, wszystkie 12 zestawów parametrów SHA-2 i SHAKE) — są
zaimplementowane bezpośrednio w czystym języku Verum wewnątrz `core/security/pq/` w oparciu o moduły
SHA-2, SHA-3, SHAKE i CSPRNG języka Verum, bez żadnych warstw pośrednich C/C++ i bez
niezarejestrowanych intrynseków czasu wykonania.

:::


## Szybki start {#quick-start}

Wykonaj deterministyczne generowanie kluczy FIPS 203 ML-KEM-768, kapsułkowanie i dekapsułkowanie w pełnym cyklu w czystym języku Verum:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Dlaczego kryptografia postkwantowa już teraz? {#why-post-quantum-now}

Klasyczna kryptografia klucza publicznego (RSA, ECDH, ECDSA) opiera swoje bezpieczeństwo na
trudności faktoryzacji liczb całkowitych oraz logarytmu dyskretnego.
**Algorytm Shora**, uruchomiony na dostatecznie dużym komputerze
kwantowym, rozwiązuje oba problemy w czasie wielomianowym. Taki komputer kwantowy
jeszcze dziś nie istnieje, jednak:

- „Zbieraj teraz, odszyfruj później" — przeciwnik zapisujący dzisiejsze uzgodnienia
  TLS może je odszyfrować, gdy pojawi się komputer kwantowy.
  Dane o długim okresie wymaganego zachowania poufności (dokumentacja medyczna, tajemnice
  państwowe) są zagrożone już *dzisiaj*.
- NIST sfinalizował trzy standardy PQ w sierpniu 2024 roku. Przeglądarki i
  główne sieci CDN wdrożyły je już produkcyjnie:
  - Chrome 131+ (domyślnie X25519MLKEM768).
  - Cloudflare (szerokie wdrożenie w ruchu HTTPS).
  - Apple iMessage (wdrożenie PQ3).

Verum dostarcza wszystkie trzy standardy PQ sfinalizowane przez NIST w sierpniu 2024 roku:

| Standard | Przeznaczenie | Rola |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, dawniej Kyber) | Mechanizm kapsułkowania klucza (KEM) | Zamiennik klasycznego ECDH / tryb hybrydowy |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, dawniej Dilithium) | Podpis cyfrowy | Zamiennik klasycznego RSA / ECDSA |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, dawniej SPHINCS+) | Podpis cyfrowy | Zabezpieczenie przed złamaniem struktury algebraicznej ML-DSA — bezpieczeństwo opiera się wyłącznie na odporności funkcji skrótu na kolizje |

## Kiedy potrzebujesz kryptografii PQ? {#when-do-i-need-pq-crypto}

Już teraz dla protokołów wymagających ochrony przed atakiem „zbieraj teraz, odszyfruj później”:
złóż **hybrydową** wymianę kluczy `X25519 + ML-KEM-768`, używając
`core.security.ecc.x25519`, `core.security.pq.ml_kem` oraz
`core.security.kdf.hkdf` (uwaga: `core.net.tls` / `core.net.tls13`
obecnie negocjuje klasyczne `X25519` i `Secp256r1` i nie podpina jeszcze
`X25519MLKEM768` do uzgodnień TLS 1.3).

Tryb hybrydowy oznacza: jednoczesne uruchomienie X25519 ORAZ ML-KEM-768 i połączenie
obu wspólnych sekretów poprzez HKDF. Rozwiązanie pozostaje bezpieczne tak długo, jak długo
utrzymuje się KTÓRYKOLWIEK ze schematów — podwójna ochrona zarówno przed:

- klasycznym złamaniem ML-KEM (schemat PQ jest nowszy i krócej badany), jak i
- kwantowym złamaniem X25519 (zagrożenie długoterminowe).

W przypadku podpisów na certyfikatach i aktualizacjach oprogramowania: ekosystem
jest nadal w trakcie transformacji. ML-DSA ma zatwierdzenie FIPS, lecz bardzo mało łańcuchów
X.509 korzysta z niego obecnie (barierą wdrożeniową jest kompresja i rozmiar certyfikatów).
Używaj go do wewnętrznego uwierzytelniania między usługami, gdy kontrolujesz oba końce;
w przypadku publicznej infrastruktury PKI wstrzymaj się, aż ekosystem urzędów certyfikacji nadrobi zaległości.

## Architektura: czysty Verum {#architecture-pure-verum}

Wszystkie trzy moduły postkwantowe są zaimplementowane bezpośrednio w czystym języku Verum bez
warstw pośrednich C/C++ i bez zewnętrznych zależności FFI:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 z arytmetyką wielomianową NTT opartą na `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) oraz `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 z arytmetyką NTT, próbkowaniem z odrzucaniem (rejection sampling), podpisywaniem z losowym zabezpieczeniem (hedged) lub deterministycznym oraz podpisywaniem i weryfikacją z kontekstem.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA we wszystkich 12 zestawach parametrów (SHA-2 i SHAKE, `s`/`f`) z użyciem ściśle iteracyjnej konstrukcji treehash bez rekurencji.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Czym jest ML-KEM? {#what-is-ml-kem}

**Mechanizm kapsułkowania klucza** (KEM, *Key Encapsulation Mechanism*) to dwukomunikatowy wariant
szyfrowania klucza publicznego:

```
        Alicja                         Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   używa pk_A,  │
                                  │   tworzy       │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  używa sk_A, │
   │ odzyskuje ss │
   └──────────────┘
```

`ss` to wspólny sekret (32 bajty dla ML-KEM). Po jednej rundzie wymiany
kluczy publicznych (PK) i jednej rundzie szyfrogramów (CT) obie strony posiadają `ss`. W przeciwieństwie do ECDH jest
to mechanizm asymetryczny — dekapsulacji może dokonać wyłącznie posiadacz `sk_A`.

### Zestawy parametrów {#parameter-sets}

FIPS 203 §8 definiuje trzy zestawy parametrów:

| Wariant | Kategoria NIST | Bezpieczeństwo | PK | SK | CT | Zastosowanie |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Kategoria 1 | ~128-bitowe | 800 B | 1632 B | 768 B | Ograniczenia rozmiaru |
| ML-KEM-768 | Kategoria 3 | ~192-bitowe | 1184 B | 2400 B | 1088 B | **Zalecana wartość domyślna** (TLS) |
| ML-KEM-1024 | Kategoria 5 | ~256-bitowe | 1568 B | 3168 B | 1568 B | Wysoki margines bezpieczeństwa |

Hybryda `X25519MLKEM768` w TLS 1.3 / QUIC wykorzystuje wariant środkowy,
ponieważ równoważy margines bezpieczeństwa z narzutem przepustowości podczas uzgadniania połączenia.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Stałe długości
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Operacje
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // length = variant.public_key_len()
    public secret_key: List<Byte>,    // length = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // length = variant.ciphertext_len()
    public shared_secret: List<Byte>, // length = 32 zawsze
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Deterministyczne wewnętrzne punkty wejścia FIPS 203 (do testów znanych odpowiedzi):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Metody pomocnicze na wariancie:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // zawsze 32
}
```

### Błędy {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // rzadkie — tylko dla zniekształconych danych wejściowych
```

Uwaga: w poprawnych wdrożeniach **dekapsulacja nigdy nie zawodzi dla
faktycznie niepoprawnego szyfrogramu**. ML-KEM jest bezpieczny w modelu IND-CCA2 dzięki
transformacji Fujisakiego-Okamoto; szyfrogram atakującego daje
deterministyczny wspólny sekret „niejawnego odrzucenia", którego użyje partner komunikacji,
co prowadzi do błędu uwierzytelnienia na dalszym etapie zamiast
obserwowalnego błędu. Chroni to przed wyroczniami wybranego szyfrogramu (chosen-ciphertext oracles).

### Szybki start — pełna runda PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alicja generuje parę kluczy.
    let alice = ml_kem_keygen(v)?;

    // 2. Alicja publikuje alice.public_key; Bob go pobiera.
    // … sieć …

    // 3. Bob wykonuje kapsułkowanie względem klucza publicznego Alicji.
    //    Otrzymuje: szyfrogram do wysłania oraz wspólny sekret do zachowania.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … wyślij bob_enc.ciphertext do Alicji …

    // 4. Alicja wykonuje dekapsulację swoim kluczem tajnym.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### Hybrydowa wymiana kluczy PQ z X25519 {#pq-hybrid-kex-with-x25519}

Kanoniczny wzorzec TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Klient ogłasza ZARÓWNO udział klasyczny, jak i udział PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// Pole `key_share` klienta wysyłane w sieci = ecdh_pk || pq_kp.public_key

// Serwer odbiera, wykonuje kapsułkowanie i odsyła oba udziały:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Połączenie: „hybrydowy" wspólny sekret to ecdh_ss || pq_ss, następnie przetworzony przez HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Aplikacje wymagające hybrydowego postkwantowego uzgadniania kluczy mogą
podłączyć tę kompozycję bezpośrednio na bazie `X25519`, `ml_kem` oraz
`hkdf_sha256` (wbudowane uzgodnienia TLS 1.3 w `core.net.tls` obecnie
negocjują `X25519` oraz `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Czym jest ML-DSA? {#what-is-ml-dsa}

Schemat podpisu cyfrowego. Alicja podpisuje wiadomość swoim kluczem
tajnym; każdy posiadający jej klucz publiczny może zweryfikować podpis. W przeciwieństwie do
ECDH/ML-KEM (wspólny sekret między dwiema stronami), podpisy zapewniają
*publiczną weryfikowalność*.

### Zestawy parametrów {#parameter-sets-1}

FIPS 204 §3.6:

| Wariant | Kategoria NIST | Bezpieczeństwo | PK | SK | Podpis | Zastosowanie |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Kategoria 2 | ~128-bitowe | 1312 B | 2560 B | 2420 B | Ograniczenia rozmiaru |
| ML-DSA-65 | Kategoria 3 | ~192-bitowe | 1952 B | 4032 B | 3309 B | **Zalecana wartość domyślna** |
| ML-DSA-87 | Kategoria 5 | ~256-bitowe | 2592 B | 4896 B | 4627 B | Wysoki margines bezpieczeństwa |

Podpisy są znacznie większe niż klasyczne (podpis ECDSA P-256 = 64
bajty). Łańcuchy certyfikatów zaczynają stanowić zauważalny koszt pasma — jest to
dziś główna bariera adopcji w publicznej infrastrukturze PKI.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Stałe
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Operacje
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Zauważ, że `ml_dsa_verify` zwraca `Result<Bool, PqError>`:

- `Result.Ok(true)` — podpis poprawny.
- `Result.Ok(false)` — podpis niepoprawny (w tym niewłaściwa długość podpisu lub kontekst dłuższy niż 255 bajtów).
- `Result.Err(PqError.InvalidKeyLength { ... })` — niewłaściwa długość klucza publicznego.

### Szybki przykład {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Podpisujący
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Weryfikujący (osobna strona, posiada już kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Podpisywanie z losowym zabezpieczeniem (hedged signing) {#hedged-signing}

FIPS 204 §6 definiuje zarówno podpisy **deterministyczne**, jak i **z losowym
zabezpieczeniem (hedged)**. Funkcja `ml_dsa_sign` w Verum stosuje podpisywanie hedged:
każdy podpis pobiera świeżą losowość z generatora CSPRNG środowiska uruchomieniowego
i łączy ją ze skrótem wiadomości. Chroni to przed atakami przez wstrzykiwanie
błędów (fault-injection) na podpisy deterministyczne, zachowując przy tym
własności bezpieczeństwa obu trybów.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Czym jest SPHINCS+ {#what-is-sphincs}

*Bezstanowy schemat podpisu cyfrowego oparty na funkcjach skrótu*. Bezpieczeństwo opiera się
na **odporności na kolizje oraz odporności na znalezienie drugiego przeciwobrazu**
użytej funkcji skrótu — i na niczym więcej. Brak struktury algebraicznej,
brak założeń kratowych, brak problemów z teorii liczb.

Czyni to SPHINCS+ najbardziej konserwatywną dostępną opcją PQ:
znane algorytmy kwantowe (algorytm Grovera i wariant Brassarda) ograniczają
atak do ogólnego nakładu pracy rzędu O(2^(n/2)), co stanowi tę samą
dolną granicę, z którą mierzy się każdy prymityw oparty na funkcjach skrótu. Jeśli kryptoanaliza
kratowa rozwinie się szybciej, niż oczekiwano, i ML-DSA upadnie, SPHINCS+ jest
planem awaryjnym, który nie dzieli tego samego trybu awarii.

### Kompromisy względem ML-DSA {#trade-offs-vs-ml-dsa}

| Własność | SPHINCS+ | ML-DSA |
|---|---|---|
| Klucz publiczny | 32–64 B | 1,3–2,6 KB |
| Klucz tajny | 64–128 B | 2,5–4,9 KB |
| Podpis | 7,8–49,9 KB | 2,4–4,6 KB |
| Przepustowość podpisywania | wolna (~3–100 ms) | szybka (~0,5–2 ms) |
| Przepustowość weryfikacji | szybka (~30–200 µs) | szybka (~50–200 µs) |
| Założenie bezpieczeństwa | wyłącznie odporność funkcji skrótu na kolizje | kraty (M-LWE / M-SIS) |

Większość wdrożeń produkcyjnych używa ML-DSA jako podpisu głównego
oraz SPHINCS+ jako zabezpieczenia — na przykład hybrydowych certyfikatów X.509
podpisanych krzyżowo obydwoma schematami. Aplikacja może
ufać ich koniunkcji; atakujący musiałby złamać oba schematy.

### Dwanaście zestawów parametrów {#twelve-parameter-sets}

Dwanaście ustandaryzowanych zestawów parametrów (FIPS 205 §10.1 Tabela 2):

* **Rodzina funkcji skrótu** — SHA-2 lub SHAKE.
* **Poziom bezpieczeństwa** — 128 / 192 / 256 bitów PQ.
* **Wariant** — `s` (mały podpis, wolniejsze podpisywanie) lub `f` (szybkie podpisywanie, większy podpis).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Akcesory rozmiarów dla poszczególnych wariantów są analogiczne do ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 lub 5
    public fn is_fast(&self) -> Bool;          // true dla wariantów `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Podpisywanie z losowym zabezpieczeniem (domyślnie) {#hedged-signing-default}

`slh_dsa_sign` działa w trybie hedged zgodnie z FIPS 205 Alg. 19/22: świeża `n`-bajtowa
losowość (`opt_rand`) jest pobierana z `core.random.secure.secure_random_bytes(n)`
i przekazywana bezpośrednio do `PRF_msg(SK.prf, opt_rand, M')`. Jeśli CSPRNG
zwróci mniej niż `n` bajtów, funkcja przełącza się na `PK.seed` (tryb
deterministyczny) — podpis pozostaje poprawny, a jedyną stratą jest odporność na
wstrzykiwanie błędów. Eksportowane są również punkty wejścia dla podpisywania
deterministycznego (`slh_dsa_sign_deterministic`) oraz z kontekstem
(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`).

### Kiedy wybrać który wariant {#when-to-choose-which-variant}

| Scenariusz | Zalecany wariant |
|---|---|
| Bardzo mały budżet na klucz publiczny on-chain; jednokrotne podpisanie | `SlhDsaSha2_128s` |
| Szybkie podpisywanie dla strumieniowania logów o wysokiej przepustowości | `SlhDsaSha2_128f` |
| Najwyższy 256-bitowy próg PQ; podpisz raz, weryfikuj wielokrotnie | `SlhDsaSha2_256s` |
| Stos kryptograficzny oparty w całości na SHAKE | odpowiedni `SlhDsaShake_*` |

---

## Aspekty bezpieczeństwa {#security-considerations}

### Niejawne odrzucanie w ML-KEM {#implicit-rejection-in-ml-kem}

Funkcja `decapsulate` w ML-KEM **nigdy** nie zwraca czystego błędu „niepoprawny
szyfrogram" dla poprawnie sformatowanego wejścia o właściwej długości.
Atakujący, który prześle śmieciowy szyfrogram, otrzymuje z powrotem
deterministyczny wspólny sekret — konkretnie `Hash(sk, ct)` — którego
nie potrafi przewidzieć bez znajomości sk.

Jest to kluczowa własność transformacji Fujisakiego-Okamoto: dalsze
użycie „błędnego" wspólnego sekretu prowadzi do błędów uwierzytelnienia
z dala od samej dekapsulacji, nie dostarczając atakującemu żadnych informacji
do odczytania.

Twój protokół musi kontynuować użycie zwróconego wspólnego sekretu i
pozwolić, by normalne uwierzytelnienie AEAD zakończyło się niepowodzeniem. **Nie** wyróżniaj
szyfrogramu „wyglądającego na błędny" przez wcześniejsze odrzucenie — powoduje to wyciek
informacji.

### Przechowywanie kluczy {#key-storage}

- Klucze tajne ML-KEM mają rozmiar 1,6–3,2 KiB — nie są pojedynczą zwartą wartością, jak
  32-bajtowy skalar ECDH. Przechowuj je ostrożnie; nie zamieniaj fragmentów
  z innymi kluczami.
- Klucze tajne ML-DSA mają rozmiar 2,5–4,9 KiB.
- Zeruj pamięć przy zwalnianiu (drop); dla kluczy długoterminowych preferuj sprzętowe magazyny kluczy.

### Kanały boczne {#side-channels}

- Wszystkie trzy schematy są zaimplementowane w czystym Verum z zachowaniem dyscypliny
  czasu stałego; operacje kratowe i operacje na drzewach skrótów unikają skoków warunkowych zależnych od tajnych bitów.
- Mnożenie wielomianów (gorąca ścieżka) wykorzystuje przekształcenia
  liczbowo-teoretyczne (NTT), które z natury działają w czasie stałym.
- Zero tablic indeksowanych tajnymi bitami.

### Zalecana hybryda z kryptografią klasyczną {#hybrid-with-classical-recommended}

Żaden z tych schematów PQ nie przeszedł jeszcze wieloletniej analizy kryptoanalitycznej,
jakiej poddano RSA / ECC. Konsensus społeczności (NIST, IETF, Chrome,
Cloudflare, …) zakłada wdrażanie **hybryd** w przewidywalnej przyszłości.
Nawet jeśli odkryte zostanie złamanie ML-KEM, klasyczna noga X25519
utrzyma bezpieczeństwo uzgodnienia kluczy.

Złóż `X25519` + `ml_kem` + `hkdf_sha256`, zawsze gdy protokół wymaga
hybrydowej wymiany kluczy (`core.net.tls` obecnie negocjuje klasyczne
`X25519` oraz `Secp256r1`).

### Powtórzenie podpisu (replay) {#signature-replay}

ML-DSA zapewnia *niezaprzeczalność* tego, kto podpisał wiadomość, ale NIE
chroni przed atakami powtórzenia (replay). Zawsze dołączaj unikalny identyfikator (nonce,
znacznik czasu, numer sekwencyjny) do podpisywanej wiadomości, jeśli powtórzenie stanowi
zagrożenie.

---

## Charakterystyka wydajności {#performance-characteristics}

Wszystkie trzy schematy wykonują się za pośrednictwem implementacji NTT, SHA-2 oraz
SHA-3/SHAKE w czystym Verum bez zewnętrznych bibliotek C. Operacje ML-KEM
w kodzie natywnym trwają poniżej milisekundy (kilkukrotnie wolniej niż X25519 ECDH);
podpisywanie ML-DSA ma zmienne opóźnienie ze względu na pętlę próbkowania z odrzucaniem;
warianty `f` algorytmu SLH-DSA optymalizują czas podpisywania kosztem większych podpisów,
podczas gdy warianty `s` minimalizują rozmiar podpisu.

## Wektory testowe {#test-vectors}

Opublikowane wektory znanych odpowiedzi (KAT) NIST ACVP pokrywają ML-KEM, ML-DSA
oraz SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Katalogi testów zgodności znajdują się w `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` oraz `core-tests/security/pq/sphincs_plus`
(przechodzą w interpreterze; parytet natywnego AOT jest śledzony osobno).

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 zestawów parametrów |
| `core/security/pq/mod.vr`          | Re-eksporty publiczne |

## Powiązane moduły {#related-modules}

- [`core.security.ecc.x25519`](/pl/docs/stdlib/security/ecc) — połącz
  z ML-KEM dla hybrydowej wymiany kluczy PQ KEX.
- [`core.security.kdf.hkdf`](/pl/docs/stdlib/security/kdf) — łącz
  hybrydowe wspólne sekrety za pomocą HKDF.
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) — transport TLS 1.3 (obecnie negocjuje `X25519` oraz `Secp256r1`).

## Bibliografia {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — projekt trybu hybrydowego w TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, „Post-quantum cryptography" (2017), *Nature*

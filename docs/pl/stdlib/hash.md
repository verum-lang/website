---
sidebar_position: 6
title: "hash — skróty pogrupowane według gwarancji"
description: "checksum / fast / crypto / legacy. Te cztery kategorie nie są wymienne, a wiersz mount mówi wprost, na której z nich polegasz."
status: unverified
locale: "pl"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/pl/docs/stdlib/hash"
---

# `core.hash` — funkcje skrótu pogrupowane według gwarancji {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Funkcję skrótu wybiera się według potrzebnej własności, a cztery
poniższe własności **nie** są wymienne. Moduł ten jest podzielony według
gwarancji — nie według rodziny algorytmów ani epoki — dzięki czemu wiersz `mount`
w miejscu wywołania od razu mówi, na czym polega wywołujący, a błędny wybór
jest widoczny podczas przeglądu kodu bez otwierania pliku.

| moduł | gwarancja | używaj do | nigdy nie używaj do |
|---|---|---|---|
| `core.hash.checksum` | wykrywa PRZYPADKOWE uszkodzenia | integralności w przesyle/przechowywaniu wobec szumu | wszystkiego, czego dotyka atakujący |
| `core.hash.fast` | szybki, dobrze rozłożony, NIEkryptograficzny | tablic mieszających, szkiców (sketches), shardingu, kluczy cache | adresowania treścią, deduplikacji, podpisów |
| `core.hash.crypto` | odporny na kolizje i przeciwobrazy | zobowiązań (commitments), podpisów, harmonogramów kluczy, adresowania treścią | — |
| `core.hash.legacy` | kryptograficzny z założenia, ZŁAMANY w praktyce | wyłącznie tam, gdzie protokół przewodowy wymaga tych bajtów | żadnej własności bezpieczeństwa |

Uwierzytelnianie z kluczem nie jest funkcją skrótu — zobacz [`core.mac`](/pl/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Sumy kontrolne wykrywają przekłamania bitów, urwane zapisy i uszkodzone sektory.
Nie zapewniają żadnej własności bezpieczeństwa: znalezienie drugiego wejścia o tym
samym CRC jest ćwiczeniem z algebry liniowej, a nie atakiem. Używaj wtedy, gdy
przeciwnikiem jest szum.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Szybkie, bezkluczowe, niekryptograficzne. Właściwy wybór domyślny dla tablic
mieszających, szkiców liczności, shardingu i kluczy cache.

**Jedyne zagrożenie:** są bezkluczowe i ich budowa wewnętrzna jest jawna, więc
atakujący dobierający dane wejściowe może wyliczyć kolizje i zdegradować
tablicę mieszającą do listy — atak typu denial of service na złożoność
algorytmiczną. Gdy dane wejściowe przekraczają granicę zaufania, użyj funkcji
skrótu z kluczem z [`core.mac.hmac`](/pl/docs/stdlib/mac) lub zasiej szkic z
[`core.random.secure`](/pl/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Nic tutaj nie jest wolnym wyborem. Odporność SHA-1 na kolizje jest martwa
(SHAttered, 2017; kolizje o wybranym prefiksie od 2020). Odporność na przeciwobrazy
wciąż się utrzymuje, dlatego RFC 6455 może nadal go używać: klucz akceptacji WebSocket
jest echem uzgadniania połączenia (handshake), które nie wywodzi ze skrótu żadnej
własności bezpieczeństwa. Nigdy nie używaj SHA-1 do podpisów, certyfikatów,
zobowiązań ani deduplikacji.

## `core.hash.crypto` — skróty odporne na kolizje {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Walidacja SHA-256 jest specyficzna dla backendu"}

Na macOS arm64 zwykłe wywołanie `Sha256.digest` w interpreterze kończy się
pomyślnie i zgadza się co do każdego oczekiwanego bajtu skrótu dla danych wejściowych
znanej odpowiedzi (known-answer) obejmujących blok. Sprawdza to aktualizacje,
kompresję, dopełnienie oraz finalizację w
[implementacji `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr),
w tym wywnioskowaną konwersję długości `UInt64.to_be_bytes()`.

Wynik ten nie dowodzi pełnej zgodności algorytmu, innych implementacji skrótu
ani natywnego wykonania obliczania skrótu. Natywni konsumenci tablic zachowują
[limity przechowywania i przepływu sterowania](/pl/docs/architecture/codegen#storage-of-array-call-results).
Skoncentrowane testy konwersji LLVM/JIT nie walidują kompletnego programu AOT
obliczającego skrót. Każdy algorytm i backend wymaga własnej walidacji.

:::

Trzy rodziny funkcji skrótu są dostarczane jako pierwszoklasowe prymitywy:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Domyślny wybór
  w TLS 1.3, ekosystemach podpisów oraz standardowych skrótach przewodowych.
* **SHA-3 & SHAKE** (`sha3`) — gąbka Keccak-f[1600] z FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Używana w
  schematach postkwantowych (ML-KEM, ML-DSA, SLH-DSA) i zadaniach XOF.
* **BLAKE3** (`blake3`) — nowoczesny szybki skrót z trzema trybami
  (bezkluczowy / z kluczem / KDF z wiązaniem kontekstu) oraz trybem XOF o rozszerzalnym
  wyjściu. Domyślny wybór do adresowania treścią, nowoczesnych zobowiązań
  Merklego i szybkiego przetwarzania strumieniowego.

| Wariant | Rozmiar bloku / szybkości | Rozmiar wyjścia | Typowe użycie |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | domyślny HKDF w TLS 1.3, większość podpisów, sumy kontrolne, identyfikatory wpisów Rekor v1 |
| SHA-384 | 128 B | 48 B | zestaw szyfrów `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | wewnętrzny skrót Ed25519, HKDF-SHA512, warianty o szerokim wyjściu |
| SHA3-256 | 136 B (szybkość) | 32 B | skrót gąbkowy FIPS 202, postkwantowe harmonogramy kluczy |
| SHA3-512 | 72 B (szybkość) | 64 B | szeroki skrót gąbkowy FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (szybkość) | dowolny (XOF) | ekspansja macierzy i ziaren ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B (domyślnie) / dowolny (XOF) | adresowanie treścią, IPFS CIDv1, zobowiązania Merklego, szybkie strumieniowanie |

Wszystkie trzy rodziny — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE
(`sha3`) oraz BLAKE3 (`blake3`) — są zaimplementowane w czystym języku Verum z użyciem
bezgałęziowej arytmetyki całkowitoliczbowej o stałym czasie wykonania, bez zewnętrznych
zależności w C i bez odrębnego kierowania do kryptograficznych intrynsyków hosta.

## Interfejs API {#api-surface}

### Typ + konstruktory {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Stan strumieniowy
let mut s: Sha256 = Sha256.new();

// Jednorazowo
let digest: [Byte; 32] = Sha256.digest(data);
```

### Operacje strumieniowe {#streaming-operations}

Użyj `update`, aby podawać bajty, oraz `finalize`, aby skonsumować stan strumieniowy.
W przypadku SHA-256 metoda `fork()` kopiuje słowa łańcuchowe, licznik bajtów i częściowy blok.
Gdy kilka komunikatów dzieli ten sam prefiks, wchłoń go raz i wywołaj `fork` przed dopisaniem
każdego sufiksu. Finalizacja jednej gałęzi pozostawia pozostałe dostępne.
Program znanej odpowiedzi sprawdza oba skróty po rozwidleniu wewnątrz bloku.
[Test rozwidlenia SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Stałe rozmiarów {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (odziedziczone po SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Niskopoziomowy prymityw kompresji (SHA-512) {#low-level-compression-primitive-sha-512}

Udostępniony dla SHA-384, SHA-512/256 oraz każdego innego schematu opartego na SHA-512,
który współdzieli funkcję kompresji:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Podstawowe użycie {#basic-usage}

### Jednorazowe obliczanie skrótu {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Przetwarzanie strumieniowe (dla dużych danych wejściowych) {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### SHA-512 dla szerszych wyników {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Załóżmy, że potrzebujesz klucza 512-bitowego do wyprowadzenia dwóch podkluczy 256-bitowych.
    Sha512.digest(&concat(password, salt))
}
```

## Szczegóły algorytmów {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Przetwarza bloki 512-bitowe (64-bajtowe).
- 64 rundy na blok.
- Osiem 32-bitowych rejestrów roboczych (H[0..8]).
- Serializacja big-endian dla końcowego skrótu.
- Początkowe wartości H — pierwsze 32 bity części ułamkowych pierwiastków
  kwadratowych pierwszych 8 liczb pierwszych (2..19).
- Stałe rundowe K[0..64] — pierwsze 32 bity części ułamkowych
  pierwiastków sześciennych pierwszych 64 liczb pierwszych.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Przetwarza bloki 1024-bitowe (128-bajtowe).
- 80 rund na blok.
- Osiem 64-bitowych rejestrów roboczych.
- 128-bitowe pole długości w dopełnieniu (propagacja przeniesienia między
  `length_hi` + `length_lo` w stanie strumienia).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Kompresja identyczna jak w SHA-512, różniąca się jedynie:

- Początkowymi wartościami H (FIPS §5.3.4, wziętymi z części ułamkowych
  pierwiastków kwadratowych liczb pierwszych 23..53).
- Obcięciem końcowego wyniku do H[0..6] (384 bity = 48 bajtów).

Moduł `sha384.vr` jest zatem cienką nakładką strumieniową, która
bezpośrednio wykorzystuje ponownie `sha512.compress_block`.

## Wektory testowe {#test-vectors}

Poniższe tabele podają standardowe oczekiwane wyniki do sprawdzania
implementacji. Nie dowodzą one, że każdy wariant i backend przeszedł
kompletny przebieg zgodności FIPS lub NIST CAVP.

| Wejście | Wynik SHA-256 (hex) |
|---|---|
| `""` (puste) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Wejście | Wynik SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Wejście | Wynik SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Weryfikacja VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (kształt) oraz
przebiegi sterowane CAVP w `L1-core/security/run/` (zgodność co do bajtu).

---

## SHA-3 i SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementuje gąbkę Keccak-f[1600] w czystym języku Verum dla
skrótów o stałej długości (`Sha3_256`, `Sha3_512`) oraz funkcji o rozszerzalnym wyjściu
(`Shake128`, `Shake256`). Każdy obiekt haszujący obsługuje strumieniowe `update` / `update_byte`
oraz współdzielenie prefiksu przez `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Jednorazowe skróty o stałej długości
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Strumieniowy SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Rozszerzalne wyjście (XOF) przez SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Stałe szybkości i wyjścia: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32),
`SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168) oraz
`SHAKE256_RATE` (136). Wywołanie `update` lub `update_byte` na instancji `Shake128`
lub `Shake256` po wyciśnięciu danych (`squeeze`) wywołuje panikę.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) to
nowoczesna, szybka funkcja skrótu. Trzy tryby z jednego prymitywu,
równoleglona kompresja o strukturze drzewiastej oraz opcjonalny tryb XOF
dla wyjścia o dowolnej długości.

### Kiedy wybrać BLAKE3 zamiast SHA-2 {#when-to-choose-blake3-over-sha-2}

| Własność | BLAKE3 | SHA-2 |
|---|---|---|
| Przepustowość (współczesne x86 + AVX-512) | 2–4 GiB/s/rdzeń | 0.5–1.5 GiB/s/rdzeń (z SHA-NI) |
| Przepustowość (ARM NEON) | 1–2 GiB/s/rdzeń | ~1 GiB/s/rdzeń |
| Struktura drzewiasta (równoległa) | ✓ | ✗ |
| Tryb skrótu z kluczem (zastępuje HMAC) | ✓ | wymaga nakładki HMAC |
| KDF z wiązaniem kontekstu | ✓ (`derive_key`) | wymaga nakładki HKDF |
| Rozszerzalne wyjście (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| Identyfikator zestawu szyfrów TLS 1.3 | ✗ | ✓ |

Używaj BLAKE3 do adresowania treścią, nowoczesnych zobowiązań Merklego
oraz szybkiego przetwarzania strumieniowego. Używaj SHA-2 tam, gdzie wymagają
tego standardy FIPS / NIST / TLS 1.3.

### Interfejs API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Jednorazowy skrót bezkluczowy.
let h: [Byte; 32] = blake3(b"hello world");

// Skrót z kluczem (tryb MAC) — zastępuje HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF z wiązaniem kontekstu — niezależne podklucze dla każdej etykiety użycia.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Strumieniowo.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — wyjście o dowolnej długości.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Trzy tryby — separacja domen {#three-modes-domain-separation}

Te trzy tryby współdzielą jedną funkcję kompresji i różnią się wyłącznie
**bajtem flag** domieszanym do wektora inicjalizującego (IV):

| Tryb | Konstruktor | Flaga domeny | Przypadek użycia |
|---|---|---|---|
| skrót bezkluczowy | `Blake3.new()` | (brak) | adresowanie treścią, ogólny skrót |
| skrót z kluczem | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; zastępuje HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; zastępuje HKDF w schematach przypiętych do BLAKE3 |

Separacja bajtem flag gwarantuje, że
`blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` dla dowolnego
wejścia — użycie niewłaściwego trybu dla danego klucza jest wykrywalne
strukturalnie.

### Struktura drzewiasta {#tree-structure}

Wejście jest dzielone na 1024-bajtowe **porcje** (chunks). Każda porcja
przetwarza 16 × 64-bajtowych bloków za pomocą funkcji kompresji i wytwarza
32-bajtową wartość łańcuchową porcji (chunk-CV). Sąsiednie chunk-CV łączą się
parami przez wywołanie **kompresji rodzica** w parent-CV; drzewo jest zrównoważone
w kanonicznym układzie w stylu Bao. `finalize` przechodzi wzdłuż prawej krawędzi,
wytwarzając 32-bajtowy skrót główny (albo w trybie XOF nieskończenie długi strumień).

Drzewa są *równoleglalne*: niezależne porcje kompresują się równolegle,
a przebieg łączenia jest zwijaniem logarytmicznym.

### Implementacja {#backend-dispatch}

`core.hash.crypto.blake3` wykorzystuje jedną implementację w czystym języku Verum
(`compress`) do kompresji bloków, łańcuchowania porcji, łączenia rodziców oraz
ekstrakcji wyjścia XOF. Nie przekierowuje wywołań do intrynsyków `verum.crypto.blake3_*`
ani do zewnętrznych bibliotek C/SIMD.

Całe drzewo BLAKE3 i siedmiorundowa funkcja kompresji wykonują się
sekwencyjnie w arytmetyce `UInt32` o stałym czasie wykonania, więc identyczny kod
w czystym języku Verum działa zarówno w interpreterze VBC, jak i w natywnym backendzie AOT.

### Stałe {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Czas stały / kanały boczne {#constant-time-side-channels}

Kompresja BLAKE3 jest z konstrukcji wolna od rozgałęzień i dostępów do pamięci
zależnych od tajnych danych (mieszanie wyłącznie arytmetyczne na `UInt32`).
Implementacja respektuje tę własność; w miejscu *porównania wyniku* zestaw ją z
`core.subtle.constant_time_eq`, gdy używasz BLAKE3 jako MAC (`keyed_hash`).

### Literatura {#reference}

* Specyfikacja BLAKE3, „BLAKE3: one function, fast everywhere”,
  O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09.
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informacyjny).

## Wydajność {#performance}

SHA-2, SHA-3/SHAKE oraz BLAKE3 wykonują się poprzez swoje implementacje w czystym
języku Verum bez zewnętrznych bibliotek C ani sprzętowych bibliotek kryptograficznych.
Reprezentatywna przepustowość referencyjna w czystym języku Verum:

| Platforma | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

Używaj strumieniowego `update` dla danych wejściowych, które nie mieszczą się
wygodnie w pamięci; jednorazowa funkcja pomocnicza `digest` nie alokuje żadnych
dodatkowych buforów poza wycinkiem wejściowym.

## Uwagi o kanałach bocznych {#side-channel-notes}

- **Bezpieczeństwo czasowe.** Implementacja referencyjna jest pozbawiona rozgałęzień
  zależnych od bajtów wejściowych: pętla rund ma stałą liczbę iteracji,
  a żadna tabela przeglądowa nie jest indeksowana tajnymi danymi (wszystkie operacje
  bitowe oraz odczyty `H[]` / `K[]` pod stałymi indeksami).

- **Rozszerzanie długości.** SHA-256 i SHA-512 są funkcjami skrótu typu
  Merkle–Damgård, a tym samym są podatne na ataki rozszerzania długości
  (length-extension), jeśli zostaną użyte bezpośrednio jako MAC z kluczem
  (`hash(key || message)`). NIE jest to wada samej funkcji skrótu — to błąd
  protokołu. Do uwierzytelniania zawsze używaj [`core.mac.hmac`](/pl/docs/stdlib/mac),
  który został zaprojektowany z myślą o odporności na rozszerzanie długości.

- **Odporność na kolizje.** SHA-256 nadal pozostaje kryptograficznie
  odporny na kolizje; publiczne ataki na przeciwobraz i drugi przeciwobraz
  pozostają poza zasięgiem. SHA-1 jest wycofany z użycia w podpisach, ale
  pozostaje dostępny w `core.hash.legacy.sha1` na potrzeby protokołów,
  które go wymagają (Git SHA-1, starsze HMAC-SHA1 w TOTP itp.).

## Powiązania z innymi modułami {#relation-to-other-modules}

- [`core.mac.hmac`](/pl/docs/stdlib/mac) używa SHA-2
  jako swojej funkcji kompresji.
- [`core.security.kdf.hkdf`](/pl/docs/stdlib/security/kdf) buduje na
  HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/pl/docs/stdlib/net/tls/) używa SHA-256/SHA-384 w
  harmonogramie kluczy TLS 1.3 oraz skrócie transkryptu.

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — niekryptograficzna suma kontrolna |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — niekryptograficzna suma kontrolna |
| `core/hash/fast/fnv.vr` | FNV-1 i FNV-1a (32-bitowy i 64-bitowy) — szybki skrót niekryptograficzny |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32-bitowy i 128-bitowy) — szybki skrót niekryptograficzny |
| `core/hash/fast/xxhash.vr` | XXH64 — szybki skrót niekryptograficzny |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, współdzieli `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, udostępnia `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (skrót bezkluczowy, MAC z kluczem, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (wyłącznie dla starszej zgodności przewodowej) |

Parasole modułów znajdują się w `core/hash/mod.vr` oraz `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.

## `crc32` — niekryptograficzna suma kontrolna {#crc32-non-cryptographic-checksum}

Spakowana obok rodziny SHA-2, ponieważ jest to skrót zorientowany bajtowo,
lecz **nie jest to kryptograficzna funkcja skrótu** — przeciwnicy mogą
trywialnie odtworzyć dowolną docelową sumę kontrolną. Użyj SHA-256 lub HMAC,
gdy kontrola integralności musi być odporna na manipulacje.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// jednorazowo
let digest: UInt32 = crc32(b"hello world");

// strumieniowo
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Standardowy wielomian IEEE 802.3 / RFC 1952 (gzip) `0xEDB88320` z odwróconym
wejściem, odwróconym wyjściem, wstępnym XOR `0xFFFFFFFF` oraz końcowym
XOR `0xFFFFFFFF`. Zgodny z `crc32` w zlib, narzędziem CLI `crc32`, pythonowym
`binascii.crc32` oraz rustowym `crc32fast.hash`.

## `crc32c` — wielomian Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Odwrócony wielomian `0x82F63B78` (Castagnoli). Lepsze własności wykrywania
błędów niż CRC-32/IEEE dla ładunków 27..127-bitowych (Koopman i Chakravarty 2004).
Używany przez SCTP (RFC 4960 §6.8), sumę kontrolną danych iSCSI (RFC 7143 §10.4.3),
systemy plików ext4/btrfs/f2fs/XFS oraz sumy kontrolne obiektów Google Cloud Storage.
Instrukcje sprzętowe CRC32C w SSE4.2 / ARMv8 mogą przyspieszyć obliczenia ok. 10×
za kolejnym intrynsykiem.

## `xxhash` — szybki niekryptograficzny skrót XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 autorstwa Yanna Colleta. Mistrz szybkości wśród funkcji niekryptograficznych:
~3 GB/s w czystym języku Verum (4-ścieżkowy równoległy akumulator dla wejść ≥ 32 bajtów;
seed + PRIME64_5 dla mniejszych wejść; końcowa 3-rundowa lawina).
Wyjście strumieniowe zawsze równa się jednorazowemu — ścieżka `update` /
`finalize` buforuje ogony identycznie.

Używany przy integralności plików blob w Facebook RocksDB, sumach kontrolnych
treści w formacie ramek LZ4, haszowaniu kolumn analitycznych w ClickHouse,
drzewach rax w Redisie oraz Ceph. **Nie** jest kryptograficzny — złośliwie
dobrane dane wejściowe trywialnie kolidują.

## `murmur3` — MurmurHash3 (32-bitowy + 128-bitowy) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011. Zgodny przewodowo z `Murmur3Partitioner` w Cassandrze,
`Hashing.murmur3_*` w Guavie, partycjonowaniem w Apache Spark, Apache Commons Codec
oraz rustowym `fastmurmur3`. Dwa warianty — 32-bitowy dla tablic mieszających oraz
128-bitowy (wariant x64), gdy kolizje urodzinowe w dużej skali mają znaczenie.

To samo zastrzeżenie „niekryptograficzny” co w XXH64 — wyłącznie klucze partycji,
odciski filtrów Blooma i odciski deduplikacji. Przeciwko niezaufanym partnerom
używaj SHA-256 lub HMAC.

## `fnv` — FNV-1 i FNV-1a (32-bitowy + 64-bitowy) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Niekryptograficzne funkcje skrótu Fowler–Noll–Vo bez żadnych tablic przeglądowych
i o minimalnym narzucie startowym, dopasowane do krótkich kluczy i zwartych celów
kompilacji. Preferuj `fnv1a_*` (najpierw XOR, potem mnożenie) ponad `fnv1_*`, chyba że
format przewodowy wymaga wprost FNV-1.

## Literatura {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — informacyjny SHA-2
- [Wektory testowe NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)

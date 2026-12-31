---
sidebar_position: 6
title: "hash — skróty pogrupowane według gwarancji"
description: "checksum / fast / crypto / legacy. Te cztery kategorie nie są wymienne, a wiersz mount mówi wprost, na której z nich polegasz."
status: partial
status_detail: "Implementacje w czystym Verum w podmodułach checksum, fast, crypto i legacy są pokryte w interpreterze w core-tests/hash/{checksum,fast,legacy,crypto} za pomocą wektorów znanych odpowiedzi dla IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE oraz BLAKE3; parytet natywnego AOT u odbiorców tablic o stałym rozmiarze pozostaje śledzony."
locale: "pl"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/pl/docs/stdlib/hash"
---

# `core.hash` — funkcje skrótu pogrupowane według gwarancji {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — skróty bajtowe w czystym Verum bez zależności od platformy ani wywołań systemowych**

Funkcję skrótu wybiera się według potrzebnej własności, a cztery
poniższe własności **nie** są wymienne. `core.hash` jest podzielony według
gwarancji — nie według rodziny algorytmów ani epoki — dzięki czemu wiersz
`mount` w miejscu wywołania wskazuje, na czym polega wywołujący, a niebezpieczne
zastąpienie jest widoczne podczas przeglądu kodu bez otwierania implementacji.

## Wybór rodziny funkcji skrótu {#choosing-a-hash-family}

| Podmoduł | Gwarancja | Używaj do | Nigdy nie używaj do |
|---|---|---|---|
| `core.hash.checksum` | Wykrywa przypadkowe uszkodzenia | Integralności w przesyle i składowaniu wobec szumu | Czegokolwiek, czego dotyka atakujący |
| `core.hash.fast` | Szybki, dobrze rozłożony, niekryptograficzny | Tablic mieszających, szkiców, shardingu, kluczy pamięci podręcznej | Adresowania treścią, deduplikacji, podpisów |
| `core.hash.crypto` | Odporny na kolizje i przeciwobrazy | Zobowiązań, podpisów, harmonogramów kluczy, adresowania treścią | — |
| `core.hash.legacy` | Kryptograficzny z założenia, złamany w praktyce | Wyłącznie tam, gdzie protokół przewodowy wymaga dokładnie tego skrótu | Jakiejkolwiek własności bezpieczeństwa |
| [`core.mac`](/pl/docs/stdlib/mac) | Uwierzytelnianie wiadomości z kluczem | Weryfikacji autentyczności i integralności za pomocą tajnego klucza (HMAC, Poly1305, SipHash) | Adresowania treścią bez klucza lub sum kontrolnych |

## Szybki start {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`, `crc32c` {#core-hash-checksum-crc32-crc32c}

Sumy kontrolne wykrywają przekłamania bitów, urwane zapisy i uszkodzenia nośnika.
Nie zapewniają żadnej własności bezpieczeństwa: obliczenie drugiego wejścia o tym
samym CRC to prosta algebra liniowa. Używaj wyłącznie wtedy, gdy modelem zagrożenia
jest przypadkowy szum.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Standardowy odbity wielomian `0xEDB88320` (`POLY`) z początkowym XOR
`0xFFFFFFFF` oraz końcowym XOR `0xFFFFFFFF`, zgodny z zlib, gzip i PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Jednorazowo
let digest: UInt32 = crc32(b"hello world");

// Strumieniowo z niedestrukcyjnym podglądem i kontynuacją
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Kontynuacja od wcześniej sfinalizowanego skrótu
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Element | Sygnatura | Uwagi |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Odbity wielomian IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Inicjalizuje stan sprzed XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Ustawia surowy stan wewnętrzny (sprzed końcowego XOR) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Wchłania bajty do bieżącego CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | Zwraca sfinalizowaną wartość po XOR bez konsumowania akumulatora |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Zwraca końcowy 32-bitowy skrót (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | Jednorazowe CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Wznawia od wcześniej sfinalizowanej wartości CRC-32 |

### `crc32c` — wielomian Castagnoliego {#crc32c-castagnoli-polynomial}

Odbity wielomian `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Zapewnia
silniejszą detekcję błędów w odległości Hamminga niż IEEE CRC-32 dla
krótkich ramek; używany przez SCTP (RFC 4960 §6.8), iSCSI (RFC 7143),
ext4/btrfs/XFS oraz sumy kontrolne obiektów w chmurze.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Element | Sygnatura | Uwagi |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Odbity wielomian Castagnoliego |
| `Crc32c.new` | `fn() -> Crc32c` | Inicjalizuje stan sprzed XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Ustawia surowy stan wewnętrzny (sprzed końcowego XOR) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Wchłania bajty |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Niedestrukcyjny podgląd bieżącej sfinalizowanej sumy kontrolnej |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalizacja bez konsumowania |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalizacja konsumująca |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | Jednorazowe CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Wznawia od wcześniej sfinalizowanej wartości CRC-32C |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Szybkie, bezkluczowe, niekryptograficzne skróty do tablic mieszających,
szkiców liczności, shardingu oraz kluczy pamięci podręcznej.

:::warning{title="Zagrożenie zalaniem kolizjami (hash-flooding)"}
Ponieważ te funkcje skrótu są bezkluczowe i publiczne, atakujący
kontrolujący klucze może wywoływać celowe kolizje i zdegradować
wyszukiwanie w tablicy mieszającej do czasu liniowego. Na niezaufanych
granicach użyj skrótu z kluczem z [`core.mac.hmac`](/pl/docs/stdlib/mac)
lub ziarna z [`core.random.secure`](/pl/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

64-bitowy skrót Yanna Colleta wykorzystujący 4-torowy akumulator dla wejść
o długości co najmniej 32 bajtów oraz 3-rundowy finalizator lawinowy. Ścieżka
strumieniowa i jednorazowa dają identyczne skróty.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-bitowy i 128-bitowy x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Zgodny na poziomie formatu z partycjonowaniem Cassandra `Murmur3Partitioner`,
Guava oraz Apache Spark.

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` przechowuje `high: UInt64` oraz `low: UInt64`, dostępne
poprzez `high(&self) -> UInt64` i `low(&self) -> UInt64`, oraz implementuje
`Clone`, `PartialEq`, `Eq` i `Debug`. `Crc32`, `Crc32c`, `Fnv1a32` oraz
`Fnv1a64` implementują `Default`, `Clone`, `PartialEq`, `Eq` i `Debug`;
`XxHash64` implementuje `Default` (ziarno `0`), `Clone` oraz `Debug`.

### `fnv` — FNV-1 i FNV-1a (32-bitowy i 64-bitowy) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Beztablicowe skróty Fowler–Noll–Vo o minimalnym stanie, odpowiednie do
krótkich kluczy. Preferuj FNV-1a (najpierw XOR, potem mnożenie) ponad FNV-1,
o ile format przewodowy nie nakazuje wyraźnie FNV-1.

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| Element | Sygnatura | Uwagi |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Stałe `UInt32` (`0x811C9DC5`, `0x01000193`) | Standardowa 32-bitowa podstawa i liczba pierwsza FNV |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Stałe `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Standardowa 64-bitowa podstawa i liczba pierwsza FNV |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | Jednorazowy 32-bitowy FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | Jednorazowy 64-bitowy FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Strumieniowe funkcje mieszające FNV-1a |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Złamana kryptograficznie pod względem odporności na kolizje"}
Odporność SHA-1 na kolizje jest złamana w praktyce (włącznie z kolizjami
o wybranym prefiksie). Nigdy nie używaj `core.hash.legacy.sha1` do podpisów
cyfrowych, certyfikatów, zobowiązań ani deduplikacji adresowanej treścią.
Używaj jej wyłącznie tam, gdzie zewnętrzny protokół przewodowy wymaga bajtów
SHA-1 (np. uzgadnianie WebSocket `Sec-WebSocket-Accept` z RFC 6455 lub
współpraca ze starszym formatem obiektów Git).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Element | Sygnatura | Uwagi |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160-bitowy rozmiar skrótu |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512-bitowy rozmiar bloku |
| `Sha1.new` | `fn() -> Sha1` | Tworzy świeży stan strumieniowy (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Klonuje stan w trakcie strumieniowania do współdzielenia prefiksu |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Wchłania bajty wejściowe |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Konsumuje stan i zwraca 20-bajtowy skrót |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | Jednorazowy SHA-1 |

## `core.hash.crypto` — skróty odporne na kolizje {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Zakres weryfikacji backendu"}
W interpreterze VBC testy `core-tests/hash/{checksum,fast,legacy,crypto}`
weryfikują CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 oraz BLAKE3 (bezkluczowy,
wieloporcjowe drzewo, MAC z kluczem, KDF i XOF) względem wektorów referencyjnych.

Nie ustanawia to pełnej certyfikacji CAVP ani parytetu natywnego AOT u każdego
odbiorcy; natywni odbiorcy tablic o stałym rozmiarze zachowują
[ograniczenia składowania i przepływu sterowania](/pl/docs/architecture/codegen#storage-of-array-call-results).
Waliduj każdy docelowy algorytm i backend osobno.
:::

Trzy rodziny skrótów odpornych na kolizje są dostarczane w czystym Verum
z użyciem bezrozgałęzieniowej arytmetyki całkowitoliczbowej bez zewnętrznych
zależności od C:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Domyślny wybór
  dla TLS 1.3, podpisów oraz standardowych skrótów przewodowych.
- **SHA-3 i SHAKE** (`sha3`) — gąbka Keccak-f[1600] według FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Stosowane w schematach
  postkwantowych (ML-KEM, ML-DSA, SLH-DSA) oraz zadaniach XOF.
- **BLAKE3** (`blake3`) — szybki skrót o strukturze drzewiastej z trybami
  bezkluczowym, MAC z kluczem, KDF wiążącym kontekst oraz XOF.

| Algorytm | Blok / szybkość (rate) | Wyjście | Typowe zastosowanie |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Domyślny HKDF w TLS 1.3, podpisy, identyfikatory wpisów Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Wewnętrzny skrót Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (rate) | 32 B | Skrót gąbkowy FIPS 202, postkwantowe harmonogramy kluczy |
| SHA3-512 | 72 B (rate) | 64 B | Szeroki skrót gąbkowy FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (rate) | Dowolne (XOF) | Ekspansja macierzy i ziaren ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / dowolne (XOF) | Adresowanie treścią, zobowiązania Merkle'a, szybkie strumieniowanie |

### Powierzchnia API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Stan strumieniowy
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork kopiuje słowa łańcucha, licznik bajtów i częściowy blok do współdzielenia prefiksu
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Jednorazowo
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Moduł | Stałe | Metody strumieniowe | Jednorazowe / pomocniki |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, wolna funkcja `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, wolna funkcja `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, wolna funkcja `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` wykorzystuje wewnętrzne funkcje pomocnicze `compress_words_buf`
oraz `compress_words_slice` z modułu `core.hash.crypto.sha512`
z wartościami początkowymi według FIPS 180-4 §5.3.4 i przycina wyjście do 48 bajtów.

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### Standardowe wektory testowe SHA-2 {#standard-sha-2-test-vectors}

Referencyjne oczekiwane wyniki FIPS 180-4 do samosprawdzania (nie stanowi to
twierdzenia o pełnej certyfikacji CAVP na każdym backendzie):

| Wejście | Wyjście SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Wejście | Wyjście SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Wejście | Wyjście SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 i SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` implementuje gąbkę Keccak-f[1600] w czystym Verum
dla skrótów o stałej długości (`Sha3_256`, `Sha3_512`) oraz funkcji o
rozszerzalnym wyjściu (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Jednorazowe skróty o stałej długości (tablica lub List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Strumieniowe SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Rozszerzalne wyjście (XOF) przez SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// Jednorazowe XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Typ / Funkcja | API | Uwagi |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Szybkość `SHA3_256_RATE` (136 B), wyjście `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Ta sama powierzchnia z wyjściem `[Byte; 64]` | Szybkość `SHA3_512_RATE` (72 B), wyjście `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Szybkości `SHAKE128_RATE` (168 B) i `SHAKE256_RATE` (136 B) |
| Wolne skróty | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Opakowania poziomu modułu nad `.digest` i `.xof` |

Wywołanie `update` lub `update_byte` na instancji `Shake128` lub `Shake256`
po rozpoczęciu wyciskania (squeeze) wywołuje panikę.

---

## BLAKE3 {#blake3}

BLAKE3 udostępnia jeden 7-rundowy prymityw kompresji o strukturze drzewiastej,
obsługujący trzy tryby z separacją domen (bezkluczowy skrót, MAC z kluczem oraz
KDF wiążący kontekst) wraz z wyjściem XOF o dowolnej długości.

### Wybór między BLAKE3 a SHA-2 {#choosing-blake3-vs-sha-2}

| Własność | BLAKE3 | SHA-2 |
|---|---|---|
| Kompresja o strukturze drzewiastej | Tak | Nie |
| Natywny tryb MAC ze skrótem z kluczem | Tak (`blake3_keyed`) | Wymaga opakowania HMAC |
| Natywny KDF wiążący kontekst | Tak (`blake3_derive_key`) | Wymaga opakowania HKDF |
| Rozszerzalne wyjście (XOF) | Tak (`finalize_xof`) | Nie |
| Zestawy szyfrów FIPS 180-4 / TLS 1.3 | Nie | Tak |

### Powierzchnia API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Jednorazowy skrót bezkluczowy
let h: [Byte; 32] = blake3(b"hello world");

// Skrót z kluczem (tryb MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF wiążący kontekst
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Strumieniowo
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — wyjście o dowolnej długości do wycinka lub świeżo zaalokowanej List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Tryb | Konstruktor | Separacja domen | Przypadek użycia |
|---|---|---|---|
| Skrót bezkluczowy | `Blake3.new()` | Domyślny IV | Adresowanie treścią, drzewa Merkle'a, ogólny skrót |
| MAC z kluczem | `Blake3.new_keyed(key: &[Byte; 32])` | Flaga `KEYED_HASH` | Uwierzytelnione znaczniki |
| Wyprowadzanie klucza | `Blake3.new_derive_key(context: &Text)` | Flagi `DERIVE_KEY_*` | Niezależne podklucze dla każdego ciągu kontekstu |

Stałe: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Niskopoziomowa funkcja kompresji jest również udostępniana jako
`compress_reference`.

### Implementacja {#backend-dispatch}

`core.hash.crypto.blake3` uruchamia jedną sekwencyjną implementację w czystym
Verum nad 1024-bajtowymi porcjami i zrównoważonymi scaleniami rodziców przy
użyciu stałoczasowej arytmetyki `UInt32`. Identyczny kod w czystym Verum
wykonuje się zarówno w interpreterze VBC, jak i w natywnym backendzie AOT
bez zewnętrznych zależności od bibliotek C ani SIMD.

### Uwagi o kanałach bocznych {#side-channel-notes}

- **Weryfikacja znacznika MAC:** używając `blake3_keyed` jako MAC, zawsze
  porównuj znaczniki za pomocą
  [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle),
  nigdy przez `==`.
- **Wydłużanie długości (length extension):** SHA-256 i SHA-512 są skrótami
  Merkle–Damgård i są podatne na ataki wydłużania długości przy błędnym
  użyciu jako `hash(key || msg)`. Do uwierzytelniania SHA-2 z kluczem zawsze
  używaj [`core.mac.hmac`](/pl/docs/stdlib/mac). (SHA-3, SHAKE oraz BLAKE3
  są odporne na wydłużanie długości z samej konstrukcji.)

## Status i układ plików {#status-file-layout}

| Plik | Status | Rola |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — suma kontrolna CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — suma kontrolna CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 i FNV-1a (32-bitowy i 64-bitowy, jednorazowy i strumieniowy) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-bitowy i 128-bitowy x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — szybki niekryptograficzny skrót XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, współdzieli `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, udostępnia `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (bezkluczowy, z kluczem, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (wyłącznie dla zgodności ze starszymi protokołami przewodowymi) |

## Zobacz też {#see-also}

- [`core.mac`](/pl/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} z kluczem oraz Poly1305
- [`core.subtle`](/pl/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` i ulotne zerowanie
- [`core.security.kdf`](/pl/docs/stdlib/security/kdf) — wyprowadzanie kluczy HKDF, PBKDF2 i Argon2id
- [`core.random`](/pl/docs/stdlib/random) — generatory CSPRNG i PRNG z ziarnem
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) oraz [specyfikacja BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)

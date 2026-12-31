---
sidebar_position: 6
title: "hash — garantilere göre gruplanmış özetler"
description: "checksum / fast / crypto / legacy. Bu dördü birbirinin yerine geçmez ve mount satırı hangisine güvendiğinizi belirtir."
status: partial
status_detail: "checksum, fast, crypto ve legacy alt modülleri genelindeki saf Verum uygulamaları, IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE ve BLAKE3 bilinen-yanıt vektörleriyle core-tests/hash/{checksum,fast,legacy,crypto} genelinde yorumlayıcı altında kapsanır; sabit dizi tüketicileri genelindeki yerel AOT denkliği izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/tr/docs/stdlib/hash"
---

# `core.hash` — sağladıkları garantiye göre gruplanmış özet işlevleri {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Halka 1.5 (`byte-primitive`) — Platform veya sistem çağrısı bağımlılığı olmayan saf Verum bayt özetleri**

Bir özet (hash) işlevi gereksinim duyduğunuz özelliğe göre seçilir ve
aşağıdaki dört özellik **birbirinin yerine geçmez**. `core.hash`, algoritma
ailesine veya dönemine göre değil, garantiye göre bölünmüştür; böylece
bir çağrı noktasındaki `mount` satırı çağıranın neye güvendiğini belirtir ve
güvensiz bir ikame dosya açılmadan kod incelemesinde görünür hale gelir.

## Bir özet ailesi seçme {#choosing-a-hash-family}

| Alt modül | Garanti | Kullanım alanı | Asla kullanılmaması gereken yer |
|---|---|---|---|
| `core.hash.checksum` | Kazara bozulmayı algılar | Gürültüye karşı aktarım ve depolama bütünlüğü | Bir saldırganın dokunduğu her yer |
| `core.hash.fast` | Hızlı, iyi dağılımlı, kriptografik olmayan | Özet tabloları, taslaklar (sketches), bölümleme, önbellek anahtarları | İçerik adresleme, tekilleştirme (dedup), imzalar |
| `core.hash.crypto` | Çakışma ve ön-görüntü dirençli | Taahhütler, imzalar, anahtar çizelgeleri, içerik adresleme | — |
| `core.hash.legacy` | Tasarımı gereği kriptografik, pratikte kırılmış | Yalnızca bir aktarım protokolü tam özeti zorunlu kıldığında | Herhangi bir güvenlik özelliği |
| [`core.mac`](/tr/docs/stdlib/mac) | Anahtarlı ileti kimlik doğrulaması | Gizli bir anahtarla özgünlük ve bütünlük doğrulama (HMAC, Poly1305, SipHash) | Anahtarsız içerik adresleme veya sağlama toplamları |

## Hızlı başlangıç {#quick-start}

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

Sağlama toplamları bit çevrilmelerini, kesilmiş yazmaları ve ortam
bozulmalarını algılar. Hiçbir güvenlik özelliği sağlamazlar: aynı CRC'ye
sahip ikinci bir girdi hesaplamak basit bir doğrusal cebirdir. Yalnızca
tehdit modeli kazara gürültü olduğunda kullanın.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

zlib, gzip ve PNG ile eşleşen, ön-XOR `0xFFFFFFFF` ve son-XOR `0xFFFFFFFF`
ile standart yansıtılmış polinom `0xEDB88320` (`POLY`).

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Tek seferlik
let digest: UInt32 = crc32(b"hello world");

// Yıkıcı olmayan göz atma ve sürdürme ile akışlı
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Önceden sonlandırılmış bir özetten devam et
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Öğe | İmza | Notlar |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 yansıtılmış polinom |
| `Crc32.new` | `fn() -> Crc32` | Ön-XOR durumunu `0xFFFFFFFF` olarak başlatır |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Ham dahili durumu tohumlar (son-XOR öncesi) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Çalışan CRC içine baytları emer |
| `Crc32.peek` | `fn(&self) -> UInt32` | Biriktiriciyi tüketmeden sonlandırılmış XOR'lanmış değeri döndürür |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Son 32 bitlik özeti döndürür (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | Tek seferlik CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Önceden sonlandırılmış bir CRC-32 değerinden devam eder |

### `crc32c` — Castagnoli polinomu {#crc32c-castagnoli-polynomial}

Yansıtılmış polinom `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Kısa çerçevelerde
IEEE CRC-32'den daha güçlü Hamming mesafesi hata algılaması sunar; SCTP
(RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS ve bulut nesne sağlama
toplamları tarafından kullanılır.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Öğe | İmza | Notlar |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli yansıtılmış polinomu |
| `Crc32c.new` | `fn() -> Crc32c` | Ön-XOR durumunu başlatır (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Ham dahili durumu tohumlar (son-XOR öncesi) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Baytları emer |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Çalışan sonlandırılmış sağlama toplamına yıkıcı olmayan göz atma |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Tüketmeyen sonlandırma |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Tüketen sonlandırma |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | Tek seferlik CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Önceden sonlandırılmış bir CRC-32C değerinden devam eder |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Özet tabloları, kardinalite taslakları, bölümleme ve önbellek anahtarları için
hızlı, anahtarsız, kriptografik olmayan özetler.

:::warning{title="Özet taşması (hash-flooding) tehlikesi"}
Bu özetler anahtarsız ve genel olduğu için, anahtarları denetleyen bir
saldırgan kasıtlı çakışmalar tetikleyip özet tablosu aramalarını doğrusal
zamana düşürebilir. Güvenilmeyen sınırlar boyunca [`core.mac.hmac`](/tr/docs/stdlib/mac)
ile özeti anahtarlayın veya [`core.random.secure`](/tr/docs/stdlib/random)
üzerinden tohumlayın.
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Yann Collet'in en az 32 baytlık girdiler için 4 şeritli biriktirici ve 3 turlu
çığ sonlandırıcısı kullanan 64 bitlik özeti. Akışlı ve tek seferlik yollar
özdeş özetler üretir.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32 bit ve 128 bit x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Cassandra `Murmur3Partitioner`, Guava ve Apache Spark bölümlemesi ile kablo
uyumludur.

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

`Murmur3Hash128`, `high(&self) -> UInt64` ve `low(&self) -> UInt64`
aracılığıyla erişilebilen `high: UInt64` ve `low: UInt64` alanlarını saklar
ve `Clone`, `PartialEq`, `Eq` ile `Debug` uygular. `Crc32`, `Crc32c`,
`Fnv1a32` ve `Fnv1a64`; `Default`, `Clone`, `PartialEq`, `Eq` ve `Debug`
uygular; `XxHash64` ise `Default` (`0` tohumu), `Clone` ve `Debug` uygular.

### `fnv` — FNV-1 ve FNV-1a (32 bit ve 64 bit) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Kısa anahtarlar için uygun, minimal durumlu, tablosuz Fowler–Noll–Vo özetleri.
Bir kablo biçimi özellikle FNV-1'i zorunlu kılmadıkça FNV-1 yerine FNV-1a
(önce XOR, sonra çarpma) tercih edin.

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

| Öğe | İmza | Notlar |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | `UInt32` sabitleri (`0x811C9DC5`, `0x01000193`) | Standart 32 bit FNV tabanı ve asal sayısı |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | `UInt64` sabitleri (`0xCBF29CE484222325`, `0x100000001B3`) | Standart 64 bit FNV tabanı ve asal sayısı |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | Tek seferlik 32 bit FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | Tek seferlik 64 bit FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Akışlı FNV-1a özetleyiciler |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Çakışma direnci açısından kriptografik olarak kırılmıştır"}
SHA-1 çakışma direnci pratikte kırılmıştır (seçilmiş ön ek çakışmaları
dahil). Sayısal imzalar, sertifikalar, taahhütler veya içerik adreslemeli
tekilleştirme için `core.hash.legacy.sha1` **asla kullanmayın**. Yalnızca
harici bir kablo protokolü SHA-1 baytlarını zorunlu kıldığında kullanın
(RFC 6455 WebSocket `Sec-WebSocket-Accept` el sıkışması veya eski Git nesne
uyumluluğu gibi).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Öğe | İmza | Notlar |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160 bit özet boyutu |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512 bit blok boyutu |
| `Sha1.new` | `fn() -> Sha1` | Yeni bir akış durumu oluşturur (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Ön ek paylaşımı için akış ortası durumu klonlar |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Girdi baytlarını emer |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Durumu tüketir ve 20 baytlık özeti döndürür |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | Tek seferlik SHA-1 |

## `core.hash.crypto` — çakışma dirençli özetler {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Arka uç doğrulama kapsamı"}
VBC yorumlayıcısı altında `core-tests/hash/{checksum,fast,legacy,crypto}`
paketleri CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256, SHA-384,
SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256 ve BLAKE3'ü (anahtarsız,
çok parçalı ağaç, anahtarlı MAC, KDF ve XOF) referans vektörlere karşı
doğrular.

Bu, her tüketici genelinde tam CAVP sertifikasyonu veya yerel AOT denkliği
tesis etmez; yerel sabit dizi tüketicileri
[depolama ve denetim akışı sınırlarını](/tr/docs/architecture/codegen#storage-of-array-call-results)
korur. Her hedef algoritmayı ve arka ucu ayrı ayrı doğrulayın.
:::

Harici C bağımlılığı olmaksızın dalsız tam sayı aritmetiği kullanan üç
çakışma dirençli özet ailesi saf Verum içinde sunulur:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. TLS 1.3,
  imzalar ve standart kablo özetleri için varsayılan.
- **SHA-3 ve SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] süngeri
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Kuantum sonrası şemalar
  (ML-KEM, ML-DSA, SLH-DSA) ve XOF iş yükleri tarafından kullanılır.
- **BLAKE3** (`blake3`) — anahtarsız, anahtarlı MAC, bağlam bağlayıcı KDF ve
  XOF kiplerine sahip hızlı ağaç yapılı özet.

| Algoritma | Blok / oran | Çıktı | Tipik kullanım |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF varsayılanı, imzalar, Rekor girdi kimlikleri |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 dahili özeti, HKDF-SHA512 |
| SHA3-256 | 136 B (oran) | 32 B | FIPS 202 sünger özeti, kuantum sonrası anahtar çizelgeleri |
| SHA3-512 | 72 B (oran) | 64 B | FIPS 202 geniş sünger özeti |
| SHAKE128 / SHAKE256 | 168 B / 136 B (oran) | Keyfi (XOF) | ML-KEM / ML-DSA matris ve tohum genişletmesi |
| BLAKE3 | 64 B | 32 B / keyfi (XOF) | İçerik adresleme, Merkle taahhütleri, hızlı akış |

### SHA-2 API yüzeyi {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Akışlı durum
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork, ön ek paylaşımı için zincirleme sözcükleri, bayt sayısını ve kısmi bloğu kopyalar
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Tek seferlik
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Modül | Sabitler | Akışlı yöntemler | Tek seferlik / yardımcılar |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, serbest `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, serbest `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, serbest `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384`, `core.hash.crypto.sha512` modülünün dahili `compress_words_buf` ve
`compress_words_slice` yardımcılarını FIPS 180-4 §5.3.4 başlangıç
değerleriyle yeniden kullanır ve çıktıyı 48 bayta kırpar.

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

### Standart SHA-2 test vektörleri {#standard-sha-2-test-vectors}

Öz-denetim için referans FIPS 180-4 beklenen çıktıları (her arka uç genelinde
tam CAVP sertifikasyonu iddiası değildir):

| Girdi | SHA-256 çıktısı (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Girdi | SHA-384 çıktısı (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Girdi | SHA-512 çıktısı (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 ve SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3`, sabit uzunluklu özetler (`Sha3_256`, `Sha3_512`) ve
genişletilebilir çıktılı işlevler (`Shake128`, `Shake256`) için Keccak-f[1600]
süngerini saf Verum içinde uygular.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Tek seferlik sabit uzunluklu özetler (dizi veya List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Akışlı SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// SHAKE256 üzerinden genişletilebilir çıktı (XOF)
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// Tek seferlik XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Tür / İşlev | API | Notlar |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Oran `SHA3_256_RATE` (136 B), çıktı `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | `[Byte; 64]` çıktılı aynı yüzey | Oran `SHA3_512_RATE` (72 B), çıktı `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Oranlar `SHAKE128_RATE` (168 B) ve `SHAKE256_RATE` (136 B) |
| Serbest kısayollar | `sha3_256`, `sha3_512`, `shake128`, `shake256` | `.digest` ve `.xof` üzerinde modül düzeyi sarmalayıcılar |

Sıkma (squeeze) başladıktan sonra bir `Shake128` veya `Shake256` örneği
üzerinde `update` veya `update_byte` çağırmak panikler.

---

## BLAKE3 {#blake3}

BLAKE3, üç alan ayrımlı kipi (anahtarsız özet, anahtarlı MAC ve bağlam
bağlayıcı KDF) ve keyfi uzunlukta XOF çıktısını destekleyen tek bir 7 turlu
ağaç yapılı sıkıştırma ilkelini sağlar.

### BLAKE3 ve SHA-2 seçimi {#choosing-blake3-vs-sha-2}

| Özellik | BLAKE3 | SHA-2 |
|---|---|---|
| Ağaç yapılı sıkıştırma | Evet | Hayır |
| Yerleşik anahtarlı özet MAC kipi | Evet (`blake3_keyed`) | HMAC sarmalayıcı gerektirir |
| Yerleşik bağlam bağlayıcı KDF | Evet (`blake3_derive_key`) | HKDF sarmalayıcı gerektirir |
| Genişletilebilir çıktı (XOF) | Evet (`finalize_xof`) | Hayır |
| FIPS 180-4 / TLS 1.3 şifre paketleri | Hayır | Evet |

### API yüzeyi {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Tek seferlik anahtarsız özet
let h: [Byte; 32] = blake3(b"hello world");

// Anahtarlı özet (MAC kipi)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// Bağlam bağlayıcı KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Akışlı
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — bir dilime veya yeni ayrılmış bir List<Byte> içine keyfi uzunlukta çıktı
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Kip | Yapıcı | Alan ayrımı | Kullanım durumu |
|---|---|---|---|
| Anahtarsız özet | `Blake3.new()` | Varsayılan IV | İçerik adresleme, Merkle ağaçları, genel özet |
| Anahtarlı MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` bayrağı | Kimlik doğrulamalı etiketler |
| Anahtar türetme | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` bayrakları | Bağlam dizgesi başına bağımsız alt anahtarlar |

Sabitler: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Düşük düzeyli sıkıştırma işlevi `compress_reference` olarak
da sunulur.

### Gerçekleme {#backend-dispatch}

`core.hash.crypto.blake3`, sabit zamanlı `UInt32` aritmetiği kullanarak 1024
baytlık parçalar ve dengeli üst birleştirmeler üzerinde tek bir ardışık saf
Verum uygulaması çalıştırır. Harici C veya SIMD kütüphane bağımlılıkları
olmadan hem VBC yorumlayıcısı hem de yerel AOT arka ucu altında özdeş saf
Verum kodu yürütülür.

### Yan kanal notları {#side-channel-notes}

- **MAC etiketi doğrulama:** `blake3_keyed` işlevini MAC olarak kullanırken
  etiketleri her zaman [`core.subtle.constant_time.constant_time_eq`](/tr/docs/stdlib/subtle)
  ile karşılaştırın, asla `==` kullanmayın.
- **Uzunluk uzatma:** SHA-256 ve SHA-512 Merkle–Damgård özetleridir ve
  `hash(key || msg)` şeklinde yanlış kullanıldıklarında uzunluk uzatma
  saldırılarına karşı savunmasızdır. Anahtarlı SHA-2 kimlik doğrulaması için
  her zaman [`core.mac.hmac`](/tr/docs/stdlib/mac) kullanın. (SHA-3, SHAKE ve
  BLAKE3 yapıları gereği uzunluk uzatmaya karşı bağışıktır.)

## Durum ve dosya düzeni {#status-file-layout}

| Dosya | Durum | Görev |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 sağlama toplamı |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli sağlama toplamı (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 ve FNV-1a (32 bit ve 64 bit, tek seferlik ve akışlı) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32 bit ve 128 bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 hızlı kriptografik olmayan özet |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, `sha512.compress_block` paylaşır) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, `compress_block` sunar) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (anahtarsız, anahtarlı, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (yalnızca eski kablo uyumluluğu) |

## Ayrıca bkz. {#see-also}

- [`core.mac`](/tr/docs/stdlib/mac) — anahtarlı HMAC-SHA-{1, 256, 384, 512} ve Poly1305
- [`core.subtle`](/tr/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` ve uçucu sıfırlama
- [`core.security.kdf`](/tr/docs/stdlib/security/kdf) — HKDF, PBKDF2 ve Argon2id anahtar türetme
- [`core.random`](/tr/docs/stdlib/random) — CSPRNG ve tohumlanmış PRNG üreteçleri
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) ve [BLAKE3 belirtimi](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)

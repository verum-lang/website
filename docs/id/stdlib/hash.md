---
sidebar_position: 6
title: "hash — digest, dikelompokkan berdasarkan jaminan"
description: "checksum / fast / crypto / legacy. Keempatnya tidak dapat dipertukarkan, dan baris mount menyatakan jaminan mana yang Anda andalkan."
status: partial
status_detail: "Implementasi murni-Verum di submodul checksum, fast, crypto, dan legacy tercakup di bawah interpreter di core-tests/hash/{checksum,fast,legacy,crypto} dengan vektor known-answer untuk IEEE CRC-32, RFC 3720 CRC-32C, FNV, MurmurHash3, XXH64, FIPS 180-4 SHA-1/SHA-2, FIPS 202 SHA-3/SHAKE, dan BLAKE3; paritas AOT native di seluruh konsumen array tetap masih dalam pelacakan."
locale: "id"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/id/docs/stdlib/hash"
---

# `core.hash` — fungsi hash, dikelompokkan berdasarkan jaminan yang diberikan {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5 (`byte-primitive`) — Digest byte murni-Verum tanpa dependensi platform atau syscall**

Fungsi hash dipilih berdasarkan properti yang Anda butuhkan, dan keempat
properti di bawah ini **tidak** dapat dipertukarkan. `core.hash` dipisahkan
berdasarkan jaminan — bukan berdasarkan keluarga algoritma atau era — sehingga
baris `mount` di lokasi pemanggilan sudah menyatakan apa yang diandalkan
pemanggil, dan substitusi yang tidak aman terlihat dalam peninjauan kode tanpa
harus membuka implementasinya.

## Memilih keluarga hash {#choosing-a-hash-family}

| Submodul | Jaminan | Gunakan untuk | Jangan pernah gunakan untuk |
|---|---|---|---|
| `core.hash.checksum` | Mendeteksi kerusakan tak disengaja | Integritas jaringan dan penyimpanan terhadap derau | Apa pun yang disentuh oleh penyerang |
| `core.hash.fast` | Cepat, terdistribusi merata, non-kriptografis | Tabel hash, sketsa, sharding, kunci cache | Pengalamatan konten, deduplikasi, tanda tangan |
| `core.hash.crypto` | Tahan tabrakan dan tahan prapeta | Komitmen, tanda tangan, jadwal kunci, pengalamatan konten | — |
| `core.hash.legacy` | Kriptografis secara desain, rusak dalam praktik | Hanya jika protokol kawat mewajibkan digest persis tersebut | Properti keamanan apa pun |
| [`core.mac`](/id/docs/stdlib/mac) | Autentikasi pesan berkunci | Memverifikasi keaslian dan integritas dengan kunci rahasia (HMAC, Poly1305, SipHash) | Pengalamatan konten tanpa kunci atau checksum |

## Mulai cepat {#quick-start}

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

Checksum mendeteksi pembalikan bit, penulisan terpotong, dan kerusakan media.
Checksum tidak memberikan properti keamanan: menghitung masukan kedua dengan
CRC yang sama merupakan aljabar linear biasa. Gunakan hanya apabila model
ancamannya adalah derau tak disengaja.

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

Polinomial terefleksi standar `0xEDB88320` (`POLY`) dengan pra-XOR `0xFFFFFFFF`
dan XOR akhir `0xFFFFFFFF`, cocok dengan zlib, gzip, dan PNG.

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// Sekali panggil
let digest: UInt32 = crc32(b"hello world");

// Streaming dengan peek non-destruktif dan kelanjutan
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// Lanjutkan dari digest yang telah difinalisasi sebelumnya
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| Item | Tanda tangan | Catatan |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | Polinomial terefleksi IEEE 802.3 |
| `Crc32.new` | `fn() -> Crc32` | Menginisialisasi status pra-XOR `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | Memberi benih status internal mentah (pra-XOR akhir) |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | Menyerap byte ke dalam CRC yang sedang berjalan |
| `Crc32.peek` | `fn(&self) -> UInt32` | Mengembalikan nilai ter-XOR yang difinalisasi tanpa mengonsumsi akumulator |
| `Crc32.finalize` | `fn(&self) -> UInt32` | Mengembalikan digest 32-bit akhir (`state ^ 0xFFFFFFFF`) |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | CRC-32 sekali panggil |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | Melanjutkan dari nilai CRC-32 yang telah difinalisasi sebelumnya |

### `crc32c` — Polinomial Castagnoli {#crc32c-castagnoli-polynomial}

Polinomial terefleksi `0x82F63B78_u32` (`CRC32C_POLYNOMIAL`). Memberikan deteksi
galat jarak-Hamming yang lebih kuat daripada CRC-32 IEEE pada frame pendek;
digunakan oleh SCTP (RFC 4960 §6.8), iSCSI (RFC 7143), ext4/btrfs/XFS, serta
checksum objek cloud.

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| Item | Tanda tangan | Catatan |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Polinomial terefleksi Castagnoli |
| `Crc32c.new` | `fn() -> Crc32c` | Menginisialisasi status pra-XOR (`Default`, `Clone`, `PartialEq`, `Eq`, `Debug`) |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | Memberi benih status internal mentah (pra-XOR akhir) |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | Menyerap byte |
| `Crc32c.peek` | `fn(&self) -> UInt32` | Intipan non-destruktif terhadap checksum terfinalisasi yang sedang berjalan |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | Finalisasi non-konsumtif |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | Finalisasi konsumtif |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | CRC-32C sekali panggil |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | Melanjutkan dari nilai CRC-32C yang telah difinalisasi sebelumnya |

## `core.hash.fast` — `fnv`, `murmur3`, `xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

Hash yang cepat, tanpa kunci, dan non-kriptografis untuk tabel hash, sketsa
kardinalitas, sharding, serta kunci cache.

:::warning{title="Bahaya hash-flooding"}
Karena hash ini tidak berkunci dan bersifat publik, penyerang yang mengendalikan
kunci dapat memicu tabrakan secara sengaja dan menurunkan pencarian tabel hash
menjadi waktu linear. Di seluruh batas tidak tepercaya, beri kunci hash dengan
[`core.mac.hmac`](/id/docs/stdlib/mac) atau beri benih dari
[`core.random.secure`](/id/docs/stdlib/random).
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Hash 64-bit milik Yann Collet yang menggunakan akumulator 4-jalur untuk masukan
minimal 32 byte dan finalisator longsoran (avalanche) 3-ronde. Jalur streaming
dan sekali-panggil menghasilkan digest yang identik.

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3 (32-bit dan 128-bit x64) {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Kompatibel secara kawat dengan `Murmur3Partitioner` Cassandra, Guava, dan
partisi Apache Spark.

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

`Murmur3Hash128` menyimpan `high: UInt64` dan `low: UInt64`, yang dapat diakses
melalui `high(&self) -> UInt64` dan `low(&self) -> UInt64`, serta
mengimplementasikan `Clone`, `PartialEq`, `Eq`, dan `Debug`. `Crc32`, `Crc32c`,
`Fnv1a32`, dan `Fnv1a64` mengimplementasikan `Default`, `Clone`, `PartialEq`,
`Eq`, dan `Debug`; `XxHash64` mengimplementasikan `Default` (benih `0`),
`Clone`, dan `Debug`.

### `fnv` — FNV-1 dan FNV-1a (32-bit dan 64-bit) {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

Hash Fowler–Noll–Vo bebas-tabel dengan status minimal, cocok untuk kunci
pendek. Utamakan FNV-1a (XOR-lalu-kali) daripada FNV-1 kecuali format kawat
secara khusus mewajibkan FNV-1.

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

| Item | Tanda tangan | Catatan |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | Konstanta `UInt32` (`0x811C9DC5`, `0x01000193`) | Basis dan prima FNV 32-bit standar |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | Konstanta `UInt64` (`0xCBF29CE484222325`, `0x100000001B3`) | Basis dan prima FNV 64-bit standar |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | FNV-1 / FNV-1a 32-bit sekali panggil |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | FNV-1 / FNV-1a 64-bit sekali panggil |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | Penghash streaming FNV-1a |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="Rusak secara kriptografis untuk ketahanan tabrakan"}
Ketahanan tabrakan SHA-1 telah rusak dalam praktik (termasuk tabrakan
awalan-terpilih). Jangan pernah menggunakan `core.hash.legacy.sha1` untuk tanda
tangan digital, sertifikat, komitmen, atau deduplikasi beralamat konten. Gunakan
hanya jika protokol kawat eksternal mewajibkan byte SHA-1 (seperti jabat tangan
`Sec-WebSocket-Accept` WebSocket RFC 6455 atau interoperabilitas objek Git
lama).
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| Item | Tanda tangan | Catatan |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | Ukuran digest 160-bit |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | Ukuran blok 512-bit |
| `Sha1.new` | `fn() -> Sha1` | Membuat status streaming baru (`Default`) |
| `Sha1.fork` | `fn(&self) -> Sha1` | Mengkloning status di tengah aliran untuk berbagi prefiks |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | Menyerap byte masukan |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | Mengonsumsi status dan mengembalikan digest 20-byte |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | SHA-1 sekali panggil |

## `core.hash.crypto` — digest tahan-tabrakan {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Cakupan verifikasi backend"}
Di bawah interpreter VBC, `core-tests/hash/{checksum,fast,legacy,crypto}`
memverifikasi CRC-32, CRC-32C, FNV, MurmurHash3, XXH64, SHA-1, SHA-256,
SHA-384, SHA-512, SHA3-256, SHA3-512, SHAKE128, SHAKE256, dan BLAKE3 (tanpa
kunci, pohon multi-chunk, MAC berkunci, KDF, dan XOF) terhadap vektor referensi.

Hal ini tidak menetapkan sertifikasi CAVP penuh atau paritas AOT native di
setiap konsumen; konsumen array tetap native mempertahankan
[batasan penyimpanan dan alur kendali](/id/docs/architecture/codegen#storage-of-array-call-results).
Validasi setiap algoritma target dan backend secara terpisah.
:::

Tiga keluarga hash tahan-tabrakan tersedia dalam Verum murni menggunakan
aritmetika bilangan bulat bebas-percabangan tanpa dependensi C eksternal:

- **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Bawaan untuk TLS
  1.3, tanda tangan, dan digest kawat standar.
- **SHA-3 dan SHAKE** (`sha3`) — Spons Keccak-f[1600] FIPS PUB 202
  (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Digunakan oleh skema
  pascakuantum (ML-KEM, ML-DSA, SLH-DSA) dan beban kerja XOF.
- **BLAKE3** (`blake3`) — hash berstruktur pohon yang cepat dengan mode tanpa
  kunci, MAC berkunci, KDF pengikat-konteks, dan XOF.

| Algoritma | Blok / laju | Keluaran | Penggunaan umum |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Bawaan HKDF TLS 1.3, tanda tangan, ID entri Rekor |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash internal Ed25519, HKDF-SHA512 |
| SHA3-256 | 136 B (laju) | 32 B | Digest spons FIPS 202, jadwal kunci pascakuantum |
| SHA3-512 | 72 B (laju) | 64 B | Digest spons lebar FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (laju) | Sebarang (XOF) | Ekspansi matriks dan benih ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B / sebarang (XOF) | Pengalamatan konten, komitmen Merkle, streaming cepat |

### Permukaan API SHA-2 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// Status streaming
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork menyalin kata berantai, hitungan byte, dan blok parsial untuk berbagi prefiks
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// Sekali panggil
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| Modul | Konstanta | Metode streaming | Sekali panggil / pembantu |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, `digest(&[Byte])` bebas |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, `digest(&[Byte])` bebas |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()` (`Default`), `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, `digest(&[Byte])` bebas, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` menggunakan ulang pembantu internal `compress_words_buf` dan
`compress_words_slice` milik `core.hash.crypto.sha512` dengan nilai awal
FIPS 180-4 §5.3.4 dan memotong keluarannya menjadi 48 byte.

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

### Vektor uji SHA-2 standar {#standard-sha-2-test-vectors}

Keluaran FIPS 180-4 referensi yang diharapkan untuk pemeriksaan mandiri (bukan
klaim sertifikasi CAVP penuh di setiap backend):

| Masukan | Keluaran SHA-256 (hex) |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Masukan | Keluaran SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Masukan | Keluaran SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 dan SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` mengimplementasikan spons Keccak-f[1600] dalam Verum
murni untuk digest panjang-tetap (`Sha3_256`, `Sha3_512`) dan fungsi
keluaran-dapat-diperpanjang (`Shake128`, `Shake256`).

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// Digest panjang-tetap sekali panggil (array atau List<Byte>)
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Streaming SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// Keluaran dapat diperpanjang (XOF) melalui SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// XOF sekali panggil
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| Tipe / Fungsi | API | Catatan |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | Laju `SHA3_256_RATE` (136 B), keluaran `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | Permukaan yang sama dengan keluaran `[Byte; 64]` | Laju `SHA3_512_RATE` (72 B), keluaran `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | Laju `SHAKE128_RATE` (168 B) dan `SHAKE256_RATE` (136 B) |
| Singkatan bebas | `sha3_256`, `sha3_512`, `shake128`, `shake256` | Pembungkus tingkat modul atas `.digest` dan `.xof` |

Memanggil `update` atau `update_byte` pada instans `Shake128` atau `Shake256`
setelah pemerasan (squeezing) dimulai akan memicu panic.

---

## BLAKE3 {#blake3}

BLAKE3 menyediakan satu primitif kompresi berstruktur-pohon 7-ronde yang
mendukung tiga mode berpemisah domain (digest tanpa kunci, MAC berkunci, dan KDF
pengikat-konteks) ditambah keluaran XOF panjang-sebarang.

### Memilih BLAKE3 vs SHA-2 {#choosing-blake3-vs-sha-2}

| Properti | BLAKE3 | SHA-2 |
|---|---|---|
| Kompresi berstruktur pohon | Ya | Tidak |
| Mode MAC berkunci-hash native | Ya (`blake3_keyed`) | Memerlukan pembungkus HMAC |
| KDF pengikat-konteks native | Ya (`blake3_derive_key`) | Memerlukan pembungkus HKDF |
| Keluaran dapat diperpanjang (XOF) | Ya (`finalize_xof`) | Tidak |
| Suite sandi FIPS 180-4 / TLS 1.3 | Tidak | Ya |

### Permukaan API {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash tanpa kunci sekali panggil
let h: [Byte; 32] = blake3(b"hello world");

// Berkunci-hash (mode MAC)
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF pengikat-konteks
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// Streaming
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — keluaran panjang-sebarang ke dalam slice atau List<Byte> yang baru dialokasikan
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| Mode | Konstruktor | Pemisahan domain | Kasus penggunaan |
|---|---|---|---|
| Digest tanpa kunci | `Blake3.new()` | IV bawaan | Pengalamatan konten, pohon Merkle, digest umum |
| MAC berkunci | `Blake3.new_keyed(key: &[Byte; 32])` | Flag `KEYED_HASH` | Tag terautentikasi |
| Penurunan kunci | `Blake3.new_derive_key(context: &Text)` | Flag `DERIVE_KEY_*` | Subkunci independen per string konteks |

Konstanta: `BLOCK_SIZE = 64`, `CHUNK_SIZE = 1024`, `OUTPUT_SIZE = 32`,
`KEY_LEN = 32`. Fungsi kompresi tingkat rendah juga diekspos sebagai
`compress_reference`.

### Implementasi {#backend-dispatch}

`core.hash.crypto.blake3` menjalankan satu implementasi murni-Verum sekuensial
atas chunk 1024-byte dan penggabungan induk berimbang menggunakan aritmetika
`UInt32` waktu-konstan. Kode murni-Verum yang identik dieksekusi di bawah
interpreter VBC maupun backend AOT native tanpa dependensi C eksternal atau
pustaka SIMD.

### Catatan saluran samping {#side-channel-notes}

- **Verifikasi tag MAC:** Saat menggunakan `blake3_keyed` sebagai MAC, selalu
  bandingkan tag dengan
  [`core.subtle.constant_time.constant_time_eq`](/id/docs/stdlib/subtle),
  jangan pernah `==`.
- **Ekstensi panjang:** SHA-256 dan SHA-512 adalah hash Merkle–Damgård dan
  rentan terhadap serangan ekstensi panjang apabila disalahgunakan sebagai
  `hash(key || msg)`. Selalu gunakan [`core.mac.hmac`](/id/docs/stdlib/mac)
  untuk autentikasi SHA-2 berkunci. (SHA-3, SHAKE, dan BLAKE3 kebal terhadap
  ekstensi panjang secara konstruksi.)

## Status dan tata letak berkas {#status-file-layout}

| Berkas | Status | Peran |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — checksum CRC-32 / IEEE 802.3 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — checksum CRC-32C / Castagnoli (RFC 3720) |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 dan FNV-1a (32-bit dan 64-bit, sekali panggil dan streaming) |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3 (32-bit dan 128-bit x64) |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — hash non-kriptografis cepat XXH64 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384 (FIPS 180-4, berbagi `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512 (FIPS 180-4, mengekspos `compress_block`) |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256, SHA3-512, SHAKE128, SHAKE256 (Keccak-f[1600] FIPS 202) |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3 (tanpa kunci, berkunci, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1 (kompatibilitas kawat lama saja) |

## Lihat juga {#see-also}

- [`core.mac`](/id/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} berkunci dan Poly1305
- [`core.subtle`](/id/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` dan penghapusan nol volatil
- [`core.security.kdf`](/id/docs/stdlib/security/kdf) — penurunan kunci HKDF, PBKDF2, dan Argon2id
- [`core.random`](/id/docs/stdlib/random) — generator CSPRNG dan PRNG berbenih
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4), [FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202), dan [spesifikasi BLAKE3](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)

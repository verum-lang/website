---
sidebar_position: 6
title: "hash — digest, dikelompokkan berdasarkan jaminan"
description: "checksum / fast / crypto / legacy. Keempatnya tidak dapat dipertukarkan, dan baris mount menyatakan jaminan mana yang Anda andalkan."
status: unverified
locale: "id"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/id/docs/stdlib/hash"
---

# `core.hash` — fungsi hash, dikelompokkan berdasarkan jaminan yang diberikan {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

Fungsi hash dipilih berdasarkan properti yang Anda butuhkan, dan keempat properti di bawah ini **tidak** dapat dipertukarkan. Modul ini dipisahkan berdasarkan jaminan — bukan berdasarkan keluarga algoritme, bukan berdasarkan era — sehingga baris `mount` di lokasi pemanggilan sudah menyatakan apa yang diandalkan pemanggil, dan pilihan yang salah terlihat saat peninjauan tanpa perlu membuka berkasnya.

| modul | jaminan | gunakan untuk | jangan pernah gunakan untuk |
|---|---|---|---|
| `core.hash.checksum` | mendeteksi kerusakan TAK DISENGAJA | integritas kawat/penyimpanan terhadap derau | apa pun yang disentuh penyerang |
| `core.hash.fast` | cepat, terdistribusi baik, NON-kriptografis | tabel hash, sketsa, sharding, kunci cache | pengalamatan konten, dedup, tanda tangan |
| `core.hash.crypto` | tahan tabrakan dan prapeta | komitmen, tanda tangan, jadwal kunci, pengalamatan konten | — |
| `core.hash.legacy` | kriptografis secara desain, RUSAK dalam praktik | hanya jika protokol kawat mewajibkan byte-nya | properti keamanan apa pun |

Autentikasi berkunci bukanlah hash — lihat [`core.mac`](/id/docs/stdlib/mac).

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

Checksum mendeteksi pembalikan bit, penulisan terpotong, dan sektor rusak. Mereka sama sekali tidak memberikan properti keamanan: menghasilkan input kedua dengan CRC yang sama adalah latihan aljabar linear, bukan serangan. Gunakan ketika lawannya adalah derau.

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

Cepat, tanpa kunci, non-kriptografis. Bawaan yang tepat untuk tabel hash, sketsa kardinalitas, sharding, dan kunci cache.

**Satu-satunya bahaya:** fungsi-fungsi ini tidak berkunci dan bagian internalnya bersifat publik, sehingga penyerang yang memilih input dapat menghitung tabrakan dan menurunkan tabel hash menjadi daftar — penolakan layanan kompleksitas algoritmik. Ketika input melintasi batas kepercayaan, beri kunci hash dengan [`core.mac.hmac`](/id/docs/stdlib/mac), atau beri benih sketsa dari [`core.random.secure`](/id/docs/stdlib/random).

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

Tidak ada pilihan bebas di sini. Ketahanan tabrakan SHA-1 sudah mati (SHAttered, 2017; tabrakan awalan-terpilih sejak 2020). Ketahanan prapeta masih bertahan, yang menjadi alasan RFC 6455 dapat terus menggunakannya: kunci-terima WebSocket adalah gema jabat tangan yang tidak menurunkan properti keamanan apa pun dari digest tersebut. Jangan pernah menggunakan SHA-1 untuk tanda tangan, sertifikat, komitmen, atau deduplikasi.

## `core.hash.crypto` — digest tahan-tabrakan {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="Validasi SHA-256 bergantung pada backend"}

Pada macOS arm64, pemanggilan `Sha256.digest` interpreter biasa selesai dan mencocokkan setiap byte digest yang diharapkan untuk input jawaban-diketahui yang melintasi satu blok. Hal ini menguji pembaruan, kompresi, pengisian, dan finalisasi dalam [implementasi `Sha256`](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr), termasuk konversi panjang `UInt64.to_be_bytes()` yang disimpulkan.

Hasil ini tidak menetapkan kesesuaian algoritme penuh, implementasi hash lainnya, atau eksekusi digest native. Konsumen array native tetap mempertahankan [batas penyimpanan dan alur kontrol](/id/docs/architecture/codegen#storage-of-array-call-results). Pemeriksaan konversi LLVM/JIT yang terfokus tidak memvalidasi program digest AOT yang lengkap. Setiap algoritme dan backend memerlukan validasinya sendiri.

:::

Tiga keluarga hash hadir sebagai primitif kelas satu:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4. Bawaan TLS 1.3, ekosistem tanda tangan, dan digest kawat standar.
* **SHA-3 & SHAKE** (`sha3`) — spons Keccak-f[1600] FIPS PUB 202 (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`). Digunakan oleh skema pasca-kuantum (ML-KEM, ML-DSA, SLH-DSA) dan beban kerja XOF.
* **BLAKE3** (`blake3`) — hash cepat modern dengan tiga mode (tanpa kunci / berkunci / KDF pengikat-konteks) dan mode XOF keluaran yang dapat diperpanjang. Bawaan untuk pengalamatan konten, komitmen Merkle modern, dan streaming cepat.

| Varian | Ukuran blok / laju | Ukuran keluaran | Penggunaan umum |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | Bawaan HKDF TLS 1.3, sebagian besar tanda tangan, checksum, ID entri Rekor v1 |
| SHA-384 | 128 B | 48 B | Suite `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Hash internal Ed25519, HKDF-SHA512, varian keluaran-lebar |
| SHA3-256 | 136 B (laju) | 32 B | Digest spons FIPS 202, jadwal kunci pasca-kuantum |
| SHA3-512 | 72 B (laju) | 64 B | Digest spons lebar FIPS 202 |
| SHAKE128 / SHAKE256 | 168 B / 136 B (laju) | sembarang (XOF) | Ekspansi matriks dan benih ML-KEM / ML-DSA |
| BLAKE3 | 64 B | 32 B (bawaan) / sembarang (XOF) | Pengalamatan konten, IPFS CIDv1, komitmen Merkle, streaming cepat |

Ketiga keluarga — SHA-2 (`sha256`, `sha384`, `sha512`), SHA-3 / SHAKE (`sha3`), dan BLAKE3 (`blake3`) — diimplementasikan dalam Verum murni menggunakan aritmetika bilangan bulat waktu-konstan tanpa cabang, tanpa dependensi C eksternal dan tanpa pengiriman intrinsik-kripto host terpisah.

## Permukaan API {#api-surface}

### Tipe + konstruktor {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// Status streaming
let mut s: Sha256 = Sha256.new();

// Sekali jalan
let digest: [Byte; 32] = Sha256.digest(data);
```

### Operasi streaming {#streaming-operations}

Gunakan `update` untuk memasukkan byte dan `finalize` untuk mengonsumsi status streaming. Untuk SHA-256, `fork()` menyalin kata berantai, jumlah byte, dan blok parsial. Ketika beberapa pesan berbagi awalan, serap awalan itu sekali lalu panggil `fork` sebelum menambahkan setiap akhiran. Menjalankan finalisasi pada satu cabang membiarkan cabang lainnya tetap tersedia. Program jawaban-diketahui memeriksa kedua digest setelah melakukan fork di dalam sebuah blok. [Pengujian fork SHA-256](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr).

### Konstanta ukuran {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128 (diwarisi dari SHA-512)
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### Primitif kompresi tingkat rendah (SHA-512) {#low-level-compression-primitive-sha-512}

Diekspos untuk SHA-384, SHA-512/256, dan skema berbasis SHA-512 lainnya yang berbagi fungsi kompresi:

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## Penggunaan dasar {#basic-usage}

### Hash sekali jalan {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### Streaming (untuk input besar) {#streaming-for-large-inputs}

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

### SHA-512 untuk keluaran yang lebih lebar {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // Misalkan Anda menginginkan kunci 512-bit untuk menurunkan dua sub-kunci 256-bit.
    Sha512.digest(&concat(password, salt))
}
```

## Detail algoritme {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- Memproses blok 512-bit (64-byte).
- 64 putaran per blok.
- Delapan register kerja 32-bit (H[0..8]).
- Serialisasi big-endian untuk digest akhir.
- Nilai H awal — 32 bit pertama dari bagian pecahan akar kuadrat 8 bilangan prima pertama (2..19).
- Konstanta putaran K[0..64] — 32 bit pertama dari bagian pecahan akar pangkat tiga 64 bilangan prima pertama.

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- Memproses blok 1024-bit (128-byte).
- 80 putaran per blok.
- Delapan register kerja 64-bit.
- Bidang panjang 128-bit pada pengisian (perambatan bawaan melintasi `length_hi` + `length_lo` dalam status aliran).

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

Kompresi yang identik dengan SHA-512, hanya berbeda pada:

- Nilai H awal (FIPS §5.3.4, diambil dari bagian pecahan akar kuadrat bilangan prima 23..53).
- Keluaran akhir dipotong hingga H[0..6] (384 bit = 48 byte).

Oleh karena itu modul `sha384.vr` adalah pembungkus streaming tipis yang langsung menggunakan kembali `sha512.compress_block`.

## Vektor uji {#test-vectors}

Tabel di bawah memberikan keluaran standar yang diharapkan untuk memeriksa suatu implementasi. Tabel ini tidak menetapkan bahwa setiap varian dan backend telah lulus rangkaian kesesuaian FIPS atau NIST CAVP secara lengkap.

| Input | Keluaran SHA-256 (hex) |
|---|---|
| `""` (kosong) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| Input | Keluaran SHA-384 (hex) |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| Input | Keluaran SHA-512 (hex) |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

Pelepasan VCS: `vcs/specs/L1-core/security/sha2_kat.vr` (bentuk) dan eksekusi berbasis CAVP di bawah `L1-core/security/run/` (tepat per byte).

---

## SHA-3 dan SHAKE (FIPS PUB 202) {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` mengimplementasikan spons Keccak-f[1600] dalam Verum murni untuk digest panjang-tetap (`Sha3_256`, `Sha3_512`) dan fungsi keluaran yang dapat diperpanjang (`Shake128`, `Shake256`). Setiap hasher mendukung streaming `update` / `update_byte` serta berbagi awalan melalui `fork()`.

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// Digest panjang-tetap sekali jalan
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// Streaming SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// Keluaran yang dapat diperpanjang (XOF) melalui SHAKE256
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

Konstanta laju dan keluaran: `SHA3_256_RATE` (136), `SHA3_256_OUTPUT_SIZE` (32), `SHA3_512_RATE` (72), `SHA3_512_OUTPUT_SIZE` (64), `SHAKE128_RATE` (168), dan `SHAKE256_RATE` (136). Memanggil `update` atau `update_byte` pada instans `Shake128` atau `Shake256` setelah melakukan squeeze akan memicu panik.

---

## BLAKE3 {#blake3}

BLAKE3 (O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020) adalah hash cepat modern. Tiga mode dari satu primitif, kompresi berstruktur pohon yang dapat diparalelkan, serta XOF opsional untuk panjang keluaran sembarang.

### Kapan memilih BLAKE3 dibandingkan SHA-2 {#when-to-choose-blake3-over-sha-2}

| Properti | BLAKE3 | SHA-2 |
|---|---|---|
| Throughput (x86 modern + AVX-512) | 2–4 GiB/d/inti | 0,5–1,5 GiB/d/inti (dengan SHA-NI) |
| Throughput (ARM NEON) | 1–2 GiB/d/inti | ~1 GiB/d/inti |
| Berstruktur pohon (paralel) | ✓ | ✗ |
| Mode hash berkunci (menggantikan HMAC) | ✓ | memerlukan pembungkus HMAC |
| KDF pengikat-konteks | ✓ (`derive_key`) | memerlukan pembungkus HKDF |
| Keluaran dapat diperpanjang (XOF) | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| ID ciphersuite TLS 1.3 | ✗ | ✓ |

Gunakan BLAKE3 untuk pengalamatan konten, komitmen Merkle modern, dan streaming cepat. Gunakan SHA-2 apabila FIPS / NIST / TLS 1.3 mewajibkannya.

### Permukaan API {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// Hash tanpa kunci sekali jalan.
let h: [Byte; 32] = blake3(b"hello world");

// Hash berkunci (mode MAC) — menggantikan HMAC-BLAKE2.
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// KDF pengikat-konteks — sub-kunci independen per tag penggunaan.
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// Streaming.
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — keluaran dengan panjang sembarang.
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### Tiga mode — pemisahan domain {#three-modes-domain-separation}

Ketiga mode berbagi satu fungsi kompresi dan hanya berbeda pada **byte flag** yang dicampurkan ke dalam IV:

| Mode | Konstruktor | Flag domain | Kasus penggunaan |
|---|---|---|---|
| hash tanpa kunci | `Blake3.new()` | (tidak ada) | pengalamatan konten, digest generik |
| hash berkunci | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; menggantikan HMAC-BLAKE2 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; menggantikan HKDF untuk skema yang disematkan ke BLAKE3 |

Pemisahan byte-flag menjamin bahwa `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` untuk input apa pun — penggunaan mode yang salah untuk kunci tertentu dapat dideteksi secara struktural.

### Struktur pohon {#tree-structure}

Input dipecah menjadi **potongan** (*chunk*) 1024-byte. Setiap potongan memproses 16 × blok 64-byte melalui fungsi kompresi dan menghasilkan chunk-CV (nilai berantai) 32-byte. Chunk-CV yang berdekatan digabungkan berpasangan melalui panggilan **kompresi induk** menjadi parent-CV; pohon diseimbangkan dengan tata letak kanonik bergaya Bao. `finalize` menelusuri tepi kanan untuk menghasilkan digest akar 32-byte (atau, dalam mode XOF, aliran dengan panjang tak terbatas).

Pohon bersifat *dapat diparalelkan*: potongan-potongan independen dikompresi secara paralel, dan tahap penggabungan adalah lipatan logaritmik.

### Implementasi {#backend-dispatch}

`core.hash.crypto.blake3` menggunakan satu implementasi Verum murni (`compress`) untuk kompresi blok, perantaian potongan, penggabungan induk, dan ekstraksi keluaran XOF. Modul ini tidak melakukan pengiriman ke intrinsik `verum.crypto.blake3_*` maupun pustaka C/SIMD eksternal.

Seluruh pohon BLAKE3 dan fungsi kompresi tujuh-putaran dieksekusi secara sekuensial dalam aritmetika `UInt32` waktu-konstan, sehingga kode Verum murni yang identik berjalan baik di bawah interpreter VBC maupun backend AOT native.

### Konstanta {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### Waktu-konstan / saluran samping {#constant-time-side-channels}

Kompresi BLAKE3 secara konstruksi bebas dari percabangan dan akses memori yang bergantung pada data rahasia (semua pencampuran berbasis aritmetika pada `UInt32`). Implementasi ini menghormati properti tersebut; pasangkan lokasi *perbandingan keluaran* dengan `core.subtle.constant_time_eq` saat menggunakan BLAKE3 sebagai MAC (`keyed_hash`).

### Referensi {#reference}

* Spesifikasi BLAKE3, "BLAKE3: one function, fast everywhere", O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01 (informasional).

## Kinerja {#performance}

SHA-2, SHA-3/SHAKE, dan BLAKE3 dieksekusi melalui implementasi Verum murninya tanpa pustaka C atau kripto-perangkat-keras eksternal. Throughput referensi Verum murni yang representatif:

| Platform | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4,5 GHz) | ~300 MB/d | ~200 MB/d |
| ARM Neoverse N1 | ~200 MB/d | ~150 MB/d |

Gunakan `update` streaming untuk input yang tidak muat dengan nyaman di memori; kemudahan `digest` sekali jalan mengalokasikan nol buffer tambahan di luar irisan input.

## Catatan saluran samping {#side-channel-notes}

- **Keamanan pewaktuan.** Implementasi referensi bebas cabang terhadap byte input: loop putaran memiliki jumlah iterasi yang tetap, dan tidak ada pencarian tabel yang diindeks oleh data rahasia (semua operasi bit dan akses `H[]` / `K[]` berindeks tetap).

- **Perluasan panjang (*length-extension*).** SHA-256 dan SHA-512 adalah hash Merkle-Damgård dan karenanya rentan terhadap serangan perluasan panjang jika digunakan langsung sebagai MAC berkunci (`hash(key || message)`). Ini BUKAN cacat dari hash tersebut — melainkan kesalahan protokol. Untuk autentikasi, selalu gunakan [`core.mac.hmac`](/id/docs/stdlib/mac) yang dirancang untuk menahan perluasan panjang.

- **Ketahanan tabrakan.** SHA-256 masih tahan tabrakan secara kriptografis; serangan prapeta dan prapeta-kedua publik tetap di luar jangkauan. SHA-1 sudah tidak direkomendasikan untuk tanda tangan tetapi tetap tersedia di `core.hash.legacy.sha1` untuk protokol yang mewajibkannya (Git SHA-1, HMAC-SHA1 warisan pada TOTP, dll.).

## Hubungan dengan modul lain {#relation-to-other-modules}

- [`core.mac.hmac`](/id/docs/stdlib/mac) menggunakan SHA-2 sebagai fungsi kompresinya.
- [`core.security.kdf.hkdf`](/id/docs/stdlib/security/kdf) dibangun di atas HMAC-SHA-{256, 384, 512}.
- [`core.net.tls`](/id/docs/stdlib/net/tls/) menggunakan SHA-256/SHA-384 dalam jadwal kunci TLS 1.3 dan hash transkrip.

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — checksum non-kriptografis |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — checksum non-kriptografis |
| `core/hash/fast/fnv.vr` | FNV-1 dan FNV-1a (32-bit dan 64-bit) — hash cepat non-kriptografis |
| `core/hash/fast/murmur3.vr` | MurmurHash3 (32-bit dan 128-bit) — hash cepat non-kriptografis |
| `core/hash/fast/xxhash.vr` | XXH64 — hash cepat non-kriptografis |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4, berbagi `sha512.compress_block`) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4, mengekspos `compress_block`) |
| `core/hash/crypto/sha3.vr` | SHA3-256, SHA3-512, SHAKE128, SHAKE256 (Keccak-f[1600] FIPS 202) |
| `core/hash/crypto/blake3.vr` | BLAKE3 (digest tanpa kunci, MAC berkunci, KDF, XOF) |
| `core/hash/legacy/sha1.vr` | SHA-1 (khusus kompatibilitas kawat warisan) |

Payung modul berada di `core/hash/mod.vr` dan `core/hash/{checksum,fast,crypto,legacy}/mod.vr`.


## `crc32` — checksum non-kriptografis {#crc32-non-cryptographic-checksum}

Dikemas bersama keluarga SHA-2 karena merupakan digest berorientasi-byte, namun **ini bukan hash kriptografis** — penyerang dapat dengan mudah mereproduksi checksum target mana pun. Gunakan SHA-256 atau HMAC apabila pemeriksaan integritas harus tahan terhadap manipulasi.

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// sekali jalan
let digest: UInt32 = crc32(b"hello world");

// streaming
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

Polinomial standar IEEE 802.3 / RFC 1952 (gzip) `0xEDB88320` dengan input terpantul, keluaran terpantul, pra-XOR `0xFFFFFFFF`, dan XOR akhir `0xFFFFFFFF`. Cocok dengan `crc32` zlib, CLI `crc32`, `binascii.crc32` Python, dan `crc32fast.hash` Rust.

## `crc32c` — polinomial Castagnoli {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

Polinomial terpantul `0x82F63B78` (Castagnoli). Properti deteksi kesalahan yang lebih baik daripada CRC-32/IEEE pada payload 27..127-bit (Koopman & Chakravarty 2004). Digunakan oleh SCTP (RFC 4960 §6.8), digest data iSCSI (RFC 7143 §10.4.3), sistem berkas ext4/btrfs/f2fs/XFS, serta checksum objek Google Cloud Storage. Instruksi perangkat keras SSE4.2 / ARMv8 CRC32C dapat mempercepat ~10× di balik intrinsik lanjutan.

## `xxhash` — hash non-kripto cepat XXH64 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

XXH64 karya Yann Collet. Juara kecepatan non-kripto: ~3 GB/d dalam Verum murni (akumulator paralel 4-jalur untuk input ≥ 32 byte; `seed + PRIME64_5` untuk input lebih kecil; avalanche 3-putaran akhir). Keluaran streaming selalu sama dengan sekali jalan — jalur `update` / `finalize` menyangga bagian ekor secara identik.

Digunakan oleh integritas berkas-blob RocksDB Facebook, checksum konten format-bingkai LZ4, hashing kolom analitik ClickHouse, rax Redis, dan Ceph. **Bukan** kriptografis — input adversarial mudah bertabrakan.

## `murmur3` — MurmurHash3 (32-bit + 128-bit) {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Karya Austin Appleby 2011. Kompatibel kawat dengan Murmur3Partitioner Cassandra, `Hashing.murmur3_*` Guava, pemartisian Apache Spark, Apache Commons Codec, dan `fastmurmur3` Rust. Dua varian — 32-bit untuk tabel hash, 128-bit (varian x64) ketika tabrakan ulang tahun pada skala besar menjadi penting.

Peringatan "bukan kriptografis" yang sama dengan XXH64 — hanya untuk kunci partisi, sidik jari BloomFilter, dan sidik jari dedup. Gunakan SHA-256 atau HMAC terhadap rekan yang tidak tepercaya.

## `fnv` — FNV-1 dan FNV-1a (32-bit + 64-bit) {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Hash non-kriptografis Fowler–Noll–Vo tanpa tabel pencarian dan overhead pengaktifan minimal, cocok untuk kunci pendek dan target ringkas. Utamakan `fnv1a_*` (XOR-lalu-kali) dibandingkan `fnv1_*` kecuali suatu format kawat secara khusus mensyaratkan FNV-1.

## Referensi {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — SHA-2 informasional
- [Vektor uji NIST CAVP](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)

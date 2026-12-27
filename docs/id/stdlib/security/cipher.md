---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Primitif penyandi blok (AES) dan penyandi aliran (ChaCha20). Digunakan secara internal oleh konstruksi AEAD; jarang digunakan secara langsung."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Implementasi AES-128/256 dan ChaCha20 murni-Verum. Rangkaian kesesuaian tetap berstatus unverified dalam inventaris; vektor FIPS 197 AES blok-tunggal lulus di interpreter dan AOT, dan ChaCha20 lulus di bawah interpreter."
locale: "id"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/id/docs/stdlib/security/cipher"
---

# `core.security.cipher` — penyandi simetris {#core-security-cipher-symmetric-ciphers}

**Ring 1.5 (`byte-primitive`) — Penyandi blok AES-128/256 dan penyandi aliran ChaCha20 murni-Verum**

## Mulai cepat {#quick-start}

Enkripsi dan dekripsi satu blok 16-byte menggunakan vektor uji NIST FIPS 197 Lampiran B (untuk data aplikasi, gunakan [`core.security.aead`](/id/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Kunci dan blok teks terang NIST FIPS 197 Lampiran B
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
    // Teks sandi FIPS 197 Lampiran B diawali dengan 0x39, 0x25, 0x84, 0x1d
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

## Dua penyandi, keduanya digunakan melalui AEAD {#two-ciphers-both-used-through-aead}

Verum menyertakan dua penyandi simetris, masing-masing dari *keluarga* yang berbeda:

- **AES** — sebuah *penyandi blok* (*block cipher*). Mengenkripsi atau mendekripsi
  satu blok berukuran tetap (16 byte) sekaligus. Penyandi blok hanya menjadi
  skema enkripsi yang berguna ketika dibungkus dalam suatu *mode* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — sebuah *penyandi aliran* (*stream cipher*). Menghasilkan *keystream*
  yang Anda XOR-kan dengan teks terang (*plaintext*). Secara alami mengenkripsi
  panjang berapa pun; tanpa blok, tanpa *padding*.

Dalam kode Verum produksi, Anda hampir tidak pernah menggunakan keduanya secara
langsung — Anda akan menggunakan lapisan [`aead`](/id/docs/stdlib/security/aead),
yang memasangkan setiap penyandi dengan autentikator dan menghasilkan API
seal/open lengkap yang dibutuhkan TLS 1.3 dan QUIC.

Modul ini ada karena:

1. Konstruksi AEAD memerlukan inti penyandi yang bersih, terisolasi, dan dapat
   diaudit. Memisahkan penyandi dari autentikasi membuat jejak audit lebih rapi.
2. Beberapa protokol secara sah menggunakan penyandi mentah — misalnya **perlindungan
   header** QUIC menggunakan AES blok tunggal (tanpa mode) untuk menyamarkan
   nomor paket. Itu dibangun langsung di atas `aes.vr`, melewati lapisan AEAD.
3. Dalam kasus jarang, aplikasi menginginkan penggunaan keystream-XOR khusus
   (misalnya protokol berbasis aliran kustom).

Jika Anda ingin mengenkripsi data aplikasi, **lewati halaman ini dan gunakan
[`aead`](/id/docs/stdlib/security/aead).**

## Penyandi mana di baliknya? {#which-cipher-underneath}

Pilihan tersebut terutama tampak di lapisan AEAD:

| AEAD | Penyandi dasar | Perilaku perangkat lunak *constant-time* |
|---|---|---|
| AES-128-GCM | AES-128 | Referensi pure-Verum berbasis tabel (lihat [Saluran samping](#side-channels)) |
| AES-256-GCM | AES-256 | Referensi pure-Verum berbasis tabel (kunci 256-bit) |
| ChaCha20-Poly1305 | ChaCha20 | Secara alami *constant-time* dalam perangkat lunak murni (hanya ARX, tanpa pencarian tabel) |

Panduan pemilihan:

- Pilih **ChaCha20-Poly1305** ketika Anda membutuhkan perilaku *constant-time*
  yang dapat diprediksi dalam perangkat lunak murni atau saat men-deploy di
  berbagai perangkat keras yang beragam.
- Gunakan **AES-128-GCM** atau **AES-256-GCM** ketika kompatibilitas protokol
  mensyaratkan AES-GCM (misalnya suite TLS 1.3 / QUIC) atau ketika margin
  kunci 256-bit diwajibkan.

---

## AES — `core.security.cipher.aes` {#aes}

### Apa itu AES? {#what-is-aes}

AES (Advanced Encryption Standard) adalah penyandi simetris yang paling banyak
digunakan di dunia. NIST FIPS 197, 2001. Ukuran blok 128 bit, ukuran kunci
128/192/256 bit. Verum mendukung 128 dan 256 — AES-192 sengaja dihilangkan
karena tidak ada protokol modern yang menegosiasikannya.

AES saja bukanlah skema enkripsi — ia adalah permutasi acak semu (PRP). Anda
memberinya blok 16-byte + kunci, ia mengembalikan blok 16-byte yang telah
ditransformasi. Untuk mengenkripsi data yang lebih panjang, Anda menggabungkannya
dengan **mode operasi** — CTR/GCM untuk AEAD, CBC untuk interoperabilitas lama,
ECB blok tunggal hanya untuk penggunaan khusus yang jarang (perlindungan header QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Fixed constants
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — number of rounds
    AES128_NK,                   // 4  — key length in u32 words
    AES128_RK_WORDS,             // 44 — total round-key u32 words

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Typed keys and round-key state
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Operations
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

### Konsep — kunci ronde, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES memproses setiap blok 16-byte melalui:

1. **Penambahan kunci awal** (XOR blok dengan kunci ronde 0).
2. Sejumlah **ronde penuh** (9 untuk AES-128, 13 untuk AES-256), masing-masing terdiri atas:
   - **SubBytes** — mensubstitusi setiap byte melalui S-box tetap berisi 256 entri.
   - **ShiftRows** — merotasi posisi byte dalam matriks status.
   - **MixColumns** — mengalikan setiap kolom dengan polinomial tetap di GF(2^8).
     Mendifusikan setiap byte ke seluruh kolom.
   - **AddRoundKey** — meng-XOR dengan kunci ronde berikutnya.
3. **Ronde akhir** yang identik dengan ronde penuh tetapi tanpa MixColumns.

Urutan kunci ronde (44 `UInt32` untuk AES-128, 60 untuk AES-256) diekspansi
sekali dari kunci penyandi melalui `RoundKeys128.expand` atau
`RoundKeys256.expand`. Menyimpannya memungkinkan operasi blok melewati
penurunan ulang pada setiap blok.

### Contoh cepat — mengenkripsi satu blok {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — vektor uji kanonis AES-128.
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

### Dekripsi blok tunggal (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` dan `aes256_decrypt_block` mengimplementasikan penyandi
invers FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` →
`InvMixColumns`) dengan menelusuri jadwal `RoundKeys128` / `RoundKeys256`
yang **sama** dalam urutan ronde terbalik, sehingga pemanggil tidak memerlukan
jadwal kunci dekripsi terpisah.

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

Mode AEAD modern seperti AES-GCM berbasis mode pencacah (*counter-mode*) dan
hanya memanggil `aes128_encrypt_block` / `aes256_encrypt_block` baik untuk
enkripsi maupun dekripsi. Fungsi blok invers ada untuk pemanggil yang
berinteroperasi dengan protokol mode blok; untuk data aplikasi, selalu pilih
[`core.security.aead`](/id/docs/stdlib/security/aead).

### Mengapa tidak ada AES-192? {#why-no-aes-192}

AES-192 menawarkan keamanan di antara AES-128 dan AES-256 dengan biaya ukuran
kunci yang canggung (24 byte) dan jarang digunakan protokol. TLS 1.3 tidak
menegosiasikan AES-192 dan QUIC juga tidak menegosiasikannya. Mengecualikannya
menjaga permukaan audit tetap lebih kecil.

### Pendalaman algoritma — untuk profesional {#algorithm-deep-dive-for-professionals}

#### Ekspansi kunci (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Untuk AES-128 (Nk = 4, Nr = 10, total `Nk × (Nr+1) = 44` kata u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Untuk AES-256 (Nk = 8, Nr = 14, total `4 * 15 = 60` kata), loop juga melakukan
`if i mod Nk == 4: temp = SubWord(temp)` agar sesuai dengan spesifikasi —
SubWord tambahan setiap 4 kata ini mengompensasi jadwal kunci yang lebih panjang.

`RoundKeys128.expand` dan `RoundKeys256.expand` milik Verum adalah terjemahan
langsungnya.

#### Fungsi ronde (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

Ronde maju membaca 16 byte status melalui S-box maju 256-byte (`SBOX`),
memetakan indeks kolom ShiftRows secara langsung, menerapkan MixColumns, dan
meng-XOR-kan kunci ronde.

**MixColumns** mengalikan setiap kolom dengan `{03}x^3 + {01}x^2 + {01}x + {02}`
di GF(2^8). Pembantu `xtime` mengimplementasikan perkalian dengan `{02}`
(geser kiri dengan polinomial reduksi `{1b}`); `xtime(x) ^ x` menghasilkan
`{03}x`. Ronde invers menggunakan `INV_SBOX` dan menyusun `xtime` untuk
membentuk pengali GF(2^8) `{09}`, `{0b}`, `{0d}`, `{0e}` bagi `InvMixColumns`.

#### Aritmetika medan {#field-arithmetic}

Elemen GF(2^8) direpresentasikan sebagai `Byte` (8-bit tak bertanda). Polinomial
reduksi untuk AES adalah `x^8 + x^4 + x^3 + x + 1` (= `0x11b` sebagai nilai
9-bit). `xtime` menggeser ke kiri sebanyak 1 bit, melakukan masking ke 8 bit,
menguji bit tertinggi (`b & 0x80`), dan meng-XOR-kan `0x1B` secara kondisional
jika bit tersebut bernilai 1.

### Saluran samping {#side-channels}

`core/security/cipher/aes.vr` menyertakan implementasi referensi pure-Verum
yang menggunakan tabel pencarian 256-byte (`SBOX` dan `INV_SBOX`) serta
percabangan yang bergantung pada data di `xtime`. **Pencarian tabel ke dalam
S-box 256-byte rentan terhadap *cache-timing* pada perangkat keras bersama** —
penyerang yang berada di CPU fisik yang sama dapat mengamati akses baris cache
dan memulihkan byte kunci secara statistik. Substitusi ekstensi AES-NI / ARMv8
Crypto bukan bagian dari modul referensi pure-Verum.

Ketika eksekusi perangkat lunak *constant-time* diperlukan pada perangkat keras
bersama atau tidak tepercaya tanpa instruksi AES perangkat keras, pilih
**ChaCha20** (melalui
[`core.security.aead.chacha20_poly1305`](/id/docs/stdlib/security/aead#chacha20-poly1305)),
yang hanya menggunakan operasi ARX *constant-time*.

### Vektor uji — FIPS 197 Lampiran C {#test-vectors-fips-197-appendix-c}

Vektor bolak-balik (*round-trip*) enkripsi/dekripsi blok tunggal AES-128
(FIPS 197 Appendix C.1) dan AES-256 (Appendix C.3) cocok dengan keluaran
FIPS 197 yang diterbitkan pada eksekusi interpreter maupun AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Apa itu ChaCha20? {#what-is-chacha20}

ChaCha20 adalah penyandi aliran karya Daniel J. Bernstein, yang distandarkan
dalam [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Fitur utama:

- Kunci 256-bit, nonce 96-bit (varian IETF), pencacah (*counter*) 32-bit.
- Menghasilkan blok keystream 64-byte per (key, counter, nonce).
- Enkripsi = teks terang XOR keystream. Dekripsi identik.
- **Secara alami *constant-time* dalam perangkat lunak.** Tanpa tabel, tanpa
  percabangan yang bergantung pada data. Hanya ADD / XOR / ROT pada kata 32-bit.

Pilihan utama untuk:

- Platform tanpa perangkat keras AES (seluler, terbenam/*embedded*, CPU lama).
- Situasi di mana eksekusi perangkat lunak *constant-time* yang dapat diprediksi penting.
- Cipher-suite `TLS_CHACHA20_POLY1305_SHA256` pada TLS 1.3.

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

### Contoh cepat — keystream mentah {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Contoh cepat — mengenkripsi dan mendekripsi pesan {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 sesuai RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Dekripsi identik — XOR adalah invers dirinya sendiri
    xor_stream(key, nonce, ct.as_slice())
}
```

### Nilai awal pencacah {#counter-starting-value}

- Pencacah **0** dicadangkan untuk menurunkan kunci Poly1305 sekali pakai pada
  AEAD ChaCha20-Poly1305.
- Pencacah **1** adalah tempat dimulainya enkripsi badan pesan.

Jika Anda menggunakan ChaCha20 mentah di luar AEAD, mulai di `counter = 0` jika
Anda membutuhkan keystream penuh; mulai di `counter = 1` jika Anda mengikuti
konvensi RFC 8439 untuk interoperabilitas.

### Algoritma — untuk profesional {#algorithm-for-professionals}

#### Matriks status (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 beroperasi pada matriks 4×4 dari `UInt32`:

```
row 0:  c   c   c   c       constants "expand 32-byte k" in little-endian
row 1:  k0  k1  k2  k3      key words 0..4
row 2:  k4  k5  k6  k7      key words 4..8
row 3:  n0  n1  n2  n3      n0 = counter, n1..n3 = nonce
```

#### Quarter-round {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Satu ronde ganda (*double-round*) menerapkan quarter-round pada:

- Empat kuartet kolom: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Empat kuartet diagonal: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Total 20 ronde (= 10 kolom + 10 diagonal). Setelah ronde selesai, tambahkan
kembali status awal (penjumlahan 32-bit *wrapping*) dan serialisasikan dalam
urutan little-endian → 64 byte.

#### Evolusi pencacah dan nonce {#counter-and-nonce-evolution}

Per blok, `counter` bertambah 1 (*wrapping*; pemanggil seperti TLS dan QUIC
menegakkan maksimum teks terang 2^32 × 64-byte per nonce sehingga pencacah
tidak pernah mengalami wrap pada pasangan kunci/nonce yang sama). Nonce tetap
konstan sepanjang pesan.

### Profil saluran samping ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 secara bawaan bersifat *constant-time* dalam perangkat lunak — tanpa
pencarian tabel, tanpa percabangan berdasarkan rahasia.
`core/security/cipher/chacha20.vr` mengimplementasikan ronde-ronde tersebut murni
dengan penjumlahan *wrapping* 32-bit, XOR, dan rotasi bit, sehingga menjaga
eksekusi *constant-time* dalam pure-Verum tanpa perangkat keras khusus.

### Vektor uji — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/security/cipher/aes.vr` | Inti enkripsi dan dekripsi blok AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Blok ChaCha20 + aliran XOR |

## Modul terkait {#related-modules}

- [`core.security.aead.aes_gcm`](/id/docs/stdlib/security/aead#aes-gcm)
  — AES dalam mode GCM, dengan autentikasi.
- [`core.security.aead.chacha20_poly1305`](/id/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 dipasangkan dengan Poly1305.
- [`core.mac.poly1305`](/id/docs/stdlib/mac#poly1305)
  — autentikator sekali pakai yang dipasangkan dengan ChaCha20 dalam AEAD.

## Referensi {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — Spesifikasi ChaCha20
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — buku desain AES.

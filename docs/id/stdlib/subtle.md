---
sidebar_position: 8
title: "subtle — operasi waktu-konstan, penghapusan nol"
description: Operasi yang didefinisikan oleh apa yang TIDAK BOLEH dilakukan mesin — membocorkan pewaktuan, atau menghapus pembersihan memori.
status: partial
locale: "id"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/id/docs/stdlib/subtle"
---

# `core.subtle` — operasi yang didefinisikan oleh apa yang TIDAK BOLEH terjadi {#core-subtle-operations-defined-by-what-must-not-happen}

Kode biasa ditentukan oleh nilai yang dihitungnya. Operasi
di sini ditentukan oleh apa yang **tidak** boleh terjadi saat menghitungnya —
itulah sebabnya penulisan ulang yang tampak jelas diam-diam merusaknya.

* `constant_time` — perbandingan dan pemilihan yang pewaktuannya tidak
  bergantung pada data rahasia. `==` pada dua string byte keluar pada perbedaan
  pertama, sehingga waktu berjalannya mengungkapkan panjang prefiks yang
  benar: cukup untuk memalsukan tag MAC byte demi byte.
* `zeroize` — penghapusan yang bertahan melewati optimasi. Kompilator dapat menghapus
  penyimpanan ke memori yang tidak pernah dibaca lagi, yang merupakan bentuk
  persis dari penghapusan kunci sebelum dibebaskan.

Keacakan berada di [`core.random`](/id/docs/stdlib/random), tempat pilihan
antara CSPRNG (`core.random.secure`) dan generator yang dapat direproduksi
(`core.random.deterministic`) dibuat secara eksplisit pada baris mount.

Dua primitif kecil yang dibutuhkan setiap program kriptografi berada di sini — menggunakan
alternatif naif (`==` biasa atau pembersihan biasa yang dihapus oleh eliminasi
penyimpanan-mati) lulus pengujian biasa namun membocorkan rahasia di produksi.

## Mengapa kedua ini? {#why-these-two}

| Kebutuhan | Alternatif naif yang gagal | Yang harus digunakan |
|---|---|---|
| Membandingkan irisan byte rahasia dengan yang diberikan pengguna | `==` | [`constant_time_eq`](#constant-time-equality) |
| Membersihkan byte rahasia atau `Text` dari memori sebelum drop | `= 0` / `memset` biasa | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Temanya: setiap alternatif tampak benar, berjalan dalam pengujian, tetapi membocorkan
rahasia di produksi saat menghadapi serangan praktis.

---

## Kesetaraan waktu-konstan {#constant-time-equality}

### Masalah {#the-problem}

Misalkan Anda memverifikasi tag HMAC yang dilampirkan pada suatu permintaan. Pemeriksaan
naif:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Pada CPU modern, `==` pada irisan byte melakukan hubung singkat (short-circuit) pada
ketidakcocokan pertama. Waktu yang dibutuhkan fungsi ini sebanding dengan
panjang prefiks yang cocok:

- 0 byte cocok → ~1 ns.
- 1 byte cocok → ~2 ns.
- 2 byte cocok → ~3 ns.
- ...

Penyerang yang mengukur waktu respons di banyak percobaan mempelajari
tag tersebut byte demi byte, dimulai dari byte pertama dan berlanjut seterusnya.
MAC 32-byte (keamanan 256 bit) runtuh dalam sekitar 32 × 256 = 8192
percobaan ke server jarak jauh — layak untuk dieksekusi.

Serangan ini bukan teoretis. [Pemulihan kunci penandatanganan Xbox
360](https://www.youtube.com/watch?v=9Jrht_UwA7o),
[serangan TLS lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
[serangan pewaktuan pada OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— semuanya menggunakan kelas saluran-samping pewaktuan yang sama ini.

### Perbaikan {#the-fix}

`constant_time_eq(a, b)` berjalan dalam jumlah waktu yang sama
terlepas dari di mana ketidakcocokan pertama berada. Implementasinya:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Properti utama:

1. **Tanpa hubung singkat.** Perulangan beriterasi sebanyak `a.len()` kali apa pun
   yang terjadi.
2. **Akumulasi XOR ke dalam `diff`.** `diff` bernilai `0` jika dan hanya jika setiap byte
   cocok. Membaca `diff == 0` di akhir adalah satu-satunya titik
   di mana hasilnya meninggalkan domain waktu-konstan.
3. **Pemeriksaan panjang TIDAK rahasia.** Penyerang sudah mengetahui
   panjang percobaannya (mereka mengirimkannya), sehingga kembali lebih awal pada
   ketidakcocokan panjang tidak membocorkan apa pun yang belum mereka ketahui.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Mengembalikan true jika dan hanya jika kedua irisan memiliki panjang yang sama DAN setiap byte
/// cocok. Waktu berjalan adalah O(n) terlepas dari isi masukan.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Perbandingan tiga arah (-1 / 0 / +1 seperti strcmp) — waktu-konstan.
/// Digunakan oleh perbandingan MPI dalam primitif kripto bilangan bulat besar.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

Atribut `@verify(constant_time)` adalah permintaan ke backend codegen
untuk **menolak** optimasi apa pun yang akan memperkenalkan kembali
percabangan atau akses memori yang bergantung pada data. Build produksi dengan
anotasi ini menegakkan batasan tersebut pada waktu kompilasi.

### Kapan digunakan — setiap kali Anda membandingkan rahasia {#when-to-use-every-time-you-compare-secrets}

Selalu gunakan `constant_time_eq` (jangan pernah `==`) ketika:

- Memverifikasi tag keluaran HMAC / Poly1305 / HKDF.
- Membandingkan tag AEAD dengan nilai yang dihitung (metode `decrypt` milik AEAD
  sendiri sudah melakukannya secara internal; jika Anda menulis kripto gabungan
  sendiri, Anda juga harus melakukannya).
- Memverifikasi "komponen bilangan bulat" tanda tangan ECDSA / Ed25519 / ML-DSA
  terhadap pola yang diharapkan.
- Memverifikasi kata sandi (walaupun *hashing kata sandi* seperti Argon2
  lebih tepat daripada HMAC untuk kata sandi).
- Memeriksa sidik jari sertifikat.
- Membandingkan rahasia kriptografi apa pun (kunci sesi, token pembawa, …).

### Kapan TIDAK digunakan {#when-not-to-use}

- Untuk **data non-rahasia** — jalur berkas, URL, nama header, pengenal
  protokol. `==` baik-baik saja dan lebih cepat.
- Untuk gumpalan buram **bervalidasi-prefiks-panjang** di mana panjangnya
  sendiri adalah rahasia — dalam hal itu isi masukan terlebih dahulu ke ukuran yang sama,
  lalu bandingkan.

### Contoh cepat — menandatangani kuki {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ BUKAN `expected == *tag`
}
```

### Contoh — memverifikasi tag AEAD (dilakukan untuk Anda) {#example-verifying-an-aead-tag-done-for-you}

API AEAD tingkat tinggi (`Aes128Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) sudah menggunakan `constant_time_eq`
secara internal. Anda hanya perlu memanggilnya jika Anda bekerja di bawah
lapisan AEAD.

### Algoritma — mengapa `diff == 0` aman {#algorithm-why-diff-0-is-safe}

Pemeriksaan `diff == 0` di akhir menghasilkan Bool dari bilangan bulat
32-bit. Pada sebagian besar arsitektur CPU, `CMP` + `SETE` mengompilasi ini menjadi
satu instruksi tanpa percabangan. Pada arsitektur di mana
kompilator mungkin menyisipkan lompatan bersyarat, atribut
`@verify(constant_time)` menyebabkan codegen menurunkannya menjadi
manipulasi bit (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
agar tetap bebas percabangan.

---

## Zeroise — membersihkan rahasia dari memori {#zeroise-clearing-secrets-from-memory}

### Masalah {#the-problem-1}

Ketika nilai pembawa rahasia (kunci privat, kunci sesi, kata sandi)
keluar dari cakupan, byte-byte tersebut tetap berada di memori hingga
sesuatu yang lain menimpanya. Memori yang di-page dapat mencapai disk melalui
swap; core dump dapat menangkapnya; penyerang pasca-kejadian (analisis forensik
perangkat yang disita) dapat memulihkannya.

`buf = [0; 32]` yang naif tidak membantu — kompilator pengoptimal yang pintar
melihat bahwa `buf` tidak pernah dibaca lagi dan menghapus pembersihan tersebut sepenuhnya
sebagai "eliminasi penyimpanan-mati" (dead store elimination). Hal ini telah menjebak kode kriptografi di
setiap bahasa — OpenSSL harus memperkenalkan `OPENSSL_cleanse`,
libsodium memiliki `sodium_memzero`, Rust memiliki crate `zeroize`.

### Perbaikan {#the-fix-1}

Fungsi `zeroise` yang:

1. Menuliskan nol ke memori.
2. Memiliki efek samping yang terlihat oleh kompilator sehingga mencegah DSE.
3. Idealnya menggunakan syscall khusus platform (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) bila tersedia.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` merutekan melalui intrinsik kompilator `secure_zero`,
yang diturunkan menjadi `memset` LLVM volatil (`llvm.memset.p0.i64(..., i1 true)`).
Karena penulisannya bersifat volatil, pass optimasi termasuk eliminasi
penyimpanan-mati dan `MemCpyOpt` mempertahankannya di seluruh `-O0` hingga `-O3` dan LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Menolkan irisan byte melalui memset volatil. Irisan kosong adalah no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Mengganti setiap byte dalam `text` dengan NUL sambil mempertahankan panjang byte-nya.
/// Penyimpanan yang dimiliki dihapus dengan penulisan volatil; penyimpanan berbasis literal atau berbagi
/// diganti dengan penyangga baru yang diisi nol.
public fn secure_zero_text(text: &mut Text);

/// Menolkan `n` byte pada `ptr` melalui memset volatil.
/// Keamanan: `ptr` harus bukan-null dan menunjuk ke wilayah yang dapat ditulis dan diakses
/// secara eksklusif sepanjang setidaknya `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Contoh cepat — menghapus penyangga kunci sementara {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

Invarian dan jebakan utama:

- **Tidak membebaskan penyimpanan.** `secure_zero` menimpa byte di tempat dan tidak
  mendealokasikan kontainer. Drop atau dealokasikan nilainya setelah penghapusan.
- **Hanya mencakup penyangga yang dipasok.** Salinan yang dibuat sebelum memanggil
  `secure_zero` atau `secure_zero_text` mempertahankan byte aslinya.
- **Penimpaan waktu-konstan.** Setiap byte dari irisan ditulis tanpa
  percabangan yang bergantung pada data.

### Praktik terbaik — pertahanan berlapis {#best-practices-defence-in-depth}

- **Rahasia berumur pendek.** Pertahankan kunci dalam cakupan sesingkat
  mungkin. Muat dari keystore tepat sebelum digunakan, hapus nol
  setelahnya.
- **Tanpa cetak-awakutu (debug-print).** Tolak pemformatan `Debug` untuk tipe rahasia. Atribut
  `@opaque_debug` di masa mendatang akan menegakkan ini secara statis.
- **Keystore perangkat keras.** Untuk kunci jangka panjang, tempat idealnya adalah
  tidak berada di memori proses sama sekali — modul keamanan perangkat keras (HSM),
  KMS platform, atau gumpalan tersegel TPM yang didekripsi hanya saat digunakan.
- **Hindari keanehan Drop-saat-panik.** Kepanikan saat drop dapat mencegah
  penghapusan nol berjalan. Pilih pola [`ScopeGuard`](/id/docs/stdlib/runtime)
  yang menghapus nol saat keluar dari cakupan apa pun yang terjadi.

---

## Hubungan dengan modul lain {#relationship-to-other-modules}

- [`mac/hmac`](/id/docs/stdlib/mac) — keluarga HMAC-SHA-2.
  Selalu verifikasi tag dengan `constant_time_eq`.
- [`aead`](/id/docs/stdlib/security/aead) — dekripsi AEAD sudah menggunakan
  `constant_time_eq` secara internal.
- [`random`](/id/docs/stdlib/random) — generator acak aman secara kriptografis dan
  deterministik (`core.random.secure` /
  `core.random.deterministic`).

---

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/subtle/mod.vr` | Modul payung yang mengekspor ulang `constant_time` dan `zeroize` |
| `core/subtle/constant_time.vr` | Kesetaraan aman-pewaktu (`constant_time_eq`) dan perbandingan tiga arah (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Penghapusan memori volatil (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Referensi {#references}

- [Makalah serangan pewaktuan Bernstein](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — serangan cache-timing kanonik pada AES
- [Prinsip desain `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate `subtle` Rust](https://docs.rs/subtle/) — primitif waktu-konstan serupa untuk ekosistem Rust

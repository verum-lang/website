---
sidebar_position: 8
title: "subtle — operasi waktu-konstan, penghapusan nol"
description: "Operasi yang didefinisikan oleh apa yang TIDAK BOLEH dilakukan mesin — membocorkan pewaktuan, atau menghapus pembersihan memori."
status: partial
status_detail: "core-tests/subtle/constant_time berstatus stable di bawah interpreter, sementara core-tests/subtle/zeroize dan core-tests/security/util/constant_time memiliki cakupan interpreter parsial (dengan pelestarian memset volatil disematkan pada tingkat codegen); core-tests/security/util/zeroize tetap berstatus unverified dan paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/id/docs/stdlib/subtle"
---

# `core.subtle` — operasi yang didefinisikan oleh apa yang TIDAK BOLEH terjadi {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — Perbandingan sadar saluran samping dan penghapusan memori volatil**

Kode biasa ditentukan oleh nilai yang dihitungnya. Primitif di dalam
`core.subtle` ditentukan oleh apa yang **tidak** boleh terjadi saat
menghitungnya — itulah sebabnya penulisan ulang naif lulus pengujian unit
sambil membocorkan rahasia di produksi.

- `core.subtle.constant_time` — kesetaraan irisan byte, kesetaraan `Text`
  UTF-8, dan perbandingan irisan byte tiga arah yang disusun dengan masking
  bit tanpa-percabangan alih-alih `==` yang melakukan hubung singkat.
- `core.subtle.zeroize` — penghapusan memori volatil (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) yang bertahan melewati eliminasi
  penyimpanan-mati di berbagai tingkat optimasi.

Keacakan berada di [`core.random`](/id/docs/stdlib/random), tempat pilihan
antara CSPRNG (`core.random.secure`) dan generator yang dapat direproduksi
(`core.random.deterministic`) bersifat eksplisit pada baris mount.

## Memilih primitif aman saluran samping {#choosing-a-subtle-primitive}

| Kebutuhan | Alternatif naif yang gagal | Gunakan sebagai gantinya |
|---|---|---|
| Membandingkan tag atau kunci rahasia terhadap byte tidak tepercaya | `==` (keluar pada byte berbeda pertama) | [`constant_time_eq`](#constant-time-equality) |
| Membandingkan string UTF-8 rahasia (digest hex, token pembawa, MAC base64) | `==` pada `Text` (hubung singkat pada byte berbeda pertama) | [`constant_time_eq_text`](#constant-time-equality) |
| Membandingkan array byte rahasia bilangan bulat besar atau panjang tetap | Perulangan `<` / `==` leksikografis | [`constant_time_compare`](#constant-time-equality) |
| Menghapus irisan byte atau buffer rahasia sebelum drop | Penugasan biasa atau `memset` non-volatil (dihapus oleh DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Menghapus buffer `Text` UTF-8 rahasia sebelum drop | Menugaskan ulang atau membiarkan `Text` di-drop tanpa penghapusan | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Memverifikasi tag autentikasi HMAC atau Poly1305 berkunci | Menghitung tag dan memeriksanya dengan `==` | [`core.mac`](/id/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` mendelegasikan ke `constant_time_eq`) |

## Mulai cepat {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Kesetaraan waktu-konstan {#constant-time-equality}

### Mengapa `==` biasa gagal {#why-ordinary-fails}

Membandingkan dua irisan byte dengan `==` melakukan hubung singkat pada
ketidakcocokan pertama. Waktu eksekusi berskala dengan panjang prefiks yang
cocok, memungkinkan penyerang yang mengirimkan probe berulang untuk memulihkan
tag MAC atau token rahasia satu byte demi satu byte.

### Implementasi bebas-percabangan tingkat sumber {#source-level-branchless-implementation}

`core.subtle.constant_time` menghindari percabangan yang bergantung pada
rahasia dan pencarian memori yang diindeks rahasia pada tingkat sumber Verum:

- `constant_time_eq(a, b)` memeriksa panjang publik terlebih dahulu, lalu berulang di setiap byte sambil mengakumulasikan `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` dan menguji `diff == 0` satu kali setelah perulangan.
- `constant_time_eq_text(a, b)` mendelegasikan secara langsung ke
  `constant_time_eq(a.as_bytes(), b.as_bytes())` pada irisan byte UTF-8 yang
  mendasarinya sehingga perbandingan string rahasia berbagi akumulator
  tanpa-percabangan yang sama.
- `constant_time_compare(a, b)` mengiterasi setiap byte dari irisan berpanjang sama dan menggunakan masker-nol bebas-percabangan `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);` sehingga perbedaan byte tak-nol pertama dikunci tanpa percabangan di dalam perulangan; hanya nilai kembalian publik akhir (`-1`, `0`, atau `1`) yang diklasifikasikan pada akhirnya.

### Permukaan API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Fungsi | Kembalian | Perilaku pada panjang tidak sama |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Langsung mengembalikan `false`; panjang diperlakukan sebagai publik |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Langsung mengembalikan `false`; panjang byte UTF-8 diperlakukan sebagai publik |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Langsung membandingkan panjang (`-1` jika `a.len() < b.len()`, `1` jika tidak) |

:::warning{title="Batas codegen saat ini untuk @verify(constant_time)"}
Ketiga fungsi membawa `@verify(constant_time)` di sumber untuk mendokumentasikan
maksudnya dan menggunakan algoritma masker-bit murni-Verum yang menghindari
percabangan bergantung-rahasia di tingkat sumber. **Verifikasi
kompilator/codegen otomatis atas penurunan mesin waktu-konstan belum
ditegakkan**: pass optimasi LLVM saat ini tidak digerbangi atau diaudit secara
otomatis oleh `@verify(constant_time)` untuk membuktikan bahwa tidak ada
instruksi target yang memperkenalkan cabang bergantung-rahasia. Apabila jaminan
pewaktuan tingkat perangkat keras bersifat kritis, periksa assembly target yang
dihasilkan untuk platform dan tingkat optimasi Anda.
:::

### Kapan digunakan {#when-to-use}

Selalu gunakan `constant_time_eq` (untuk irisan byte) atau
`constant_time_eq_text` (untuk nilai `Text` UTF-8) alih-alih `==` saat
membandingkan:

- Tag autentikasi berkunci HMAC, Poly1305, atau BLAKE3 (byte mentah, hex,
  atau base64).
- Hash kata sandi, token pembawa (bearer token), kunci API, dan pengenal sesi.
- Sidik jari sertifikat dan komponen byte tanda tangan.

Dekripsi AEAD tingkat tinggi (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) sudah memanggil `constant_time_eq` secara internal.
Jika panjangnya sendiri bersifat rahasia, beri padding pada kedua masukan hingga
panjang tetap yang sama sebelum membandingkan.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — membersihkan rahasia dari memori {#zeroise-clearing-secrets-from-memory}

### Mengapa pengosongan biasa gagal {#why-plain-zeroing-fails}

Menulis nol ke buffer sesaat sebelum keluar dari cakupan adalah penyimpanan
mati: pass optimasi (`DeadStoreElimination`, `MemCpyOpt`) dapat menghapus
penyimpanan non-volatil sepenuhnya, meninggalkan kunci atau teks terang di
memori proses, swap, atau crash dump.

### Permukaan API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` diarahkan melalui intrinsik VBC `secure_zero`, yang
diturunkan menjadi `memset` LLVM volatil
(`llvm.memset.p0.i64(..., i1 true)`). Karena penulisannya bersifat volatil,
pass optimasi di seluruh `-O0` hingga `-O3` dan LTO tetap mempertahankan
penimpaan tersebut.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Nolkan irisan byte melalui memset volatil. Irisan kosong tidak melakukan apa-apa.
public fn secure_zero(slice: &mut [Byte]);

/// Ganti setiap byte di `text` dengan NUL sambil mempertahankan panjang byte.
/// Penyimpanan milik sendiri dihapus dengan penulisan volatil; penyimpanan berbasis literal
/// atau bersama diganti dengan buffer baru berisi nol.
public fn secure_zero_text(text: &mut Text);

/// Nolkan `n` byte pada `ptr` melalui memset volatil.
/// Keamanan: `ptr` harus tidak null dan menunjuk ke wilayah yang dapat ditulis dan
/// diakses secara eksklusif minimal sepanjang `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Contoh cepat — menghapus material kunci efemeral {#quick-example-wiping-ephemeral-key-material}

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

### Invarian dan jebakan {#invariants-and-pitfalls}

- **Tidak membebaskan penyimpanan.** `secure_zero` menimpa byte di tempat tanpa membebaskan wadahnya. Drop atau bebaskan setelah menghapus.
- **Hanya mencakup buffer yang diberikan.** Salinan apa pun yang dikloning sebelumnya tetap menyimpan byte aslinya; hindari kloning tidak disengaja atas buffer rahasia.
- **Memerlukan akses eksklusif.** Penghapusan irisan menegakkan akses mutable eksklusif; `secure_zero_bytes` mensyaratkan pemanggil menjaga validitas dan eksklusivitas selama `n` byte.
- **Rahasia berumur pendek dan pembersihan saat galat.** Muat material kunci hanya untuk cakupan minimal yang diperlukan dan hapus di sepanjang jalur galat maupun pengembalian normal. Hindari mencetak buffer rahasia dalam log atau diagnostik.

## Tata letak berkas {#file-layout}

| Berkas | Peran |
|---|---|
| `core/subtle/mod.vr` | Modul payung yang mengekspor `constant_time` dan `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text`, dan `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text`, dan `secure_zero_bytes` |

## Lihat juga {#see-also}

- [`core.mac`](/id/docs/stdlib/mac) — pembuatan tag HMAC dan Poly1305 (pasangkan verifikasi dengan `constant_time_eq`)
- [`core.security.aead`](/id/docs/stdlib/security/aead) — enkripsi terautentikasi yang menggunakan `constant_time_eq` secara internal
- [`core.security.spiffe`](/id/docs/stdlib/security/spiffe) — kredensial identitas beban kerja yang dihapus dengan `secure_zero`
- [`core.random`](/id/docs/stdlib/random) — CSPRNG `core.random.secure` dan `core.random.deterministic`

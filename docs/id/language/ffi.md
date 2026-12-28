---
sidebar_position: 19
title: FFI
description: "Dokumentasi Verum: FFI."
locale: "id"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/id/docs/language/ffi"
---

# Antarmuka Fungsi Asing (FFI) {#foreign-function-interface}

Verum berkomunikasi dengan C. Setiap batas FFI menggunakan ABI C — bukan C++, bukan
`extern "Rust"` milik Rust, dan bukan *binding* tingkat tinggi yang menyembunyikan
*marshalling*. Ini adalah **kejujuran semantik** yang diterapkan pada interoperabilitas:
batas tersebut merupakan kontrak tingkat sistem, dan Verum menolak untuk berpura-pura
sebaliknya.

## Mulai cepat {#quick-start}

Definisikan rekaman `@repr(C)` yang kompatibel dengan ABI C (`CMetrics`) beserta bidang FFI
berlebar tetap (`Int64`, `Float64`) yang siap melintasi batas `extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Blok `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Mendeklarasikan fungsi C yang tersedia untuk Verum. Deklarasi ini tidak
menghasilkan kode — deklarasi ini mendeskripsikan tanda tangan (*signature*) simbol asing.

:::caution{title="Text bukan merupakan string C"}

Pemanggilan variadik memang berfungsi — `snprintf(buf, 32, fmt, 42)` mengembalikan 2 dan
menulis `42` pada kedua tingkat — tetapi argumen format di atas adalah
`const char *` milik C, dan `Text.as_ptr()` tidak memberikannya kepada Anda. `Text`
diawali panjang tanpa terminator, sehingga pemanggil akan membaca melewati akhir
hingga menemukan byte nol di suatu tempat di *heap*.

Kegagalan bergantung pada memori *heap* yang bersebelahan, sehingga mudah terlewat.
String dengan panjang identik dapat berperilaku berbeda bergantung pada byte apa pun
yang kebetulan mengikutinya di memori:

```
"%ld"      succeeds if followed by 0      "%d"       succeeds if followed by 0
"%ld-x"    succeeds if followed by 0      "abcde"    succeeds if followed by 0
"%ld-%ld"  reads past end into adjacent bytes
```

Bangun sendiri string C tersebut dengan byte `0` eksplisit, atau teruskan irisan byte (*byte slice*)
bersama panjangnya apabila fungsi yang dipanggil menerimanya.

:::

:::note{title="Lebar bit pada bagian variadik"}

Argumen pada bagian akhir variadik tidak memiliki tipe yang dideklarasikan, sehingga argumen tersebut dikirim dengan lebar
milik Verum sendiri: `Int` sebagai 64-bit, `Float` sebagai 64-bit. Itu cocok dengan apa yang dibaca oleh
`%ld`, `%lld`, `%f`, dan `%p`. Namun itu **tidak** cocok dengan `%d`, yang
membaca 32 bit — dan pemotongannya terjadi secara diam-diam:

```
%d   with 4294967338   prints 42
%ld  with 4294967338   prints 4294967338
```

Gunakan penentu 64-bit, atau persempit nilainya sendiri sebelum pemanggilan.

:::

## Konvensi pemanggilan {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Konvensi pemanggilan: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt`, dan `naked` (untuk interoperabilitas bahasa rakitan).

## Mengekspos Verum ke C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Sebuah `@extern("C") public fn` dipancarkan dengan tautan (*linkage*) C. Namanya harus
berupa pengenal (*identifier*) C yang valid.

## Kontrak batas {#boundary-contracts}

Setiap batas FFI harus mendeklarasikan kontrak batas — bukan hanya tipe,
melainkan juga jaminan:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Komponen kontrak:

- **`requires`** — prakondisi yang harus dijamin oleh pemanggil.
- **`ensures`** — pascakondisi yang dijanjikan oleh pustaka.
- **`memory_effects`** — apa yang dibaca, ditulis, dialokasikan, atau
  didealokasikan oleh pemanggilan. Opsi:
  - `Pure` — tanpa efek samping memori (pembacaan, penulisan, alokasi, atau dealokasi).
  - `Reads(path, ...)` — membaca dari wilayah memori yang diberikan (pengurai aktif menerima jalur yang dipisahkan koma; `grammar/verum.ebnf` mencantumkan bentuk dasar satu jalur).
  - `Writes(path, ...)` — menulis ke wilayah memori yang diberikan.
  - `Allocates` — mengalokasikan memori *heap* baru (pemanggil mengambil alih kepemilikan).
  - `Deallocates(path)` — membebaskan memori pada `path`.
  - Digabungkan dengan `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — Boolean. Menentukan apakah pemanggilan aman dijalankan
  secara konkuren tanpa sinkronisasi eksternal.
- **`errors_via`** — bagaimana kesalahan dilaporkan:
  - `None` — tidak dapat gagal (*infallible*).
  - `Errno` — `errno` lokal-utas (*thread-local*).
  - `ReturnCode(pattern)` — nilai kembalian sentinel. Pengurai aktif juga menerima ekspresi perbandingan seperti `ReturnCode(result < 0)` ("nilai kembalian negatif adalah kesalahan") bersama bentuk pola dari `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — pemanggilan mengembalikan nilai khusus; jika
    sama dengan `expr`, kesalahan telah disinyalkan. Akhiran opsional `with Errno`
    menyatakan `errno` membawa kode kesalahan:
    `ReturnValue(0) with Errno` (atau memeriksa `result.is_null()` untuk nilai kembalian pointer).
  - `Exception` — batas *unwind*/eksepsi asing dalam tata bahasa protokol
    kesalahan FFI (`extern "C++"` sendiri tidak didukung; bungkus pustaka C++
    dalam *shim* `extern "C"`).
- **`@ownership(...)`** — mendeklarasikan satu mode kepemilikan untuk
  batas tersebut:
  - `transfer_to = "caller"` — pemanggilan mengembalikan sumber daya yang dimiliki;
    pemanggil harus membebaskannya.
  - `transfer_from = "caller"` — pemanggilan mengambil kepemilikan atas sebuah
    argumen; pemanggil tidak boleh lagi menggunakannya.
  - `borrow` — tidak ada perubahan kepemilikan; pemanggil mempertahankan kepemilikan.
  - `shared` — kedua sisi menyimpan tampilan berpenghitung referensi (*reference-counted*).

Kontrak-kontrak ini menjadi kewajiban SMT di setiap titik pemanggilan.

## Pointer mentah {#raw-pointers}

```verum
*const T            // pointer mentah yang tidak dapat diubah
*mut T              // pointer mentah yang dapat diubah
*volatile T         // pembacaan volatile
*volatile mut T     // penulisan volatile
```

- Dereferensi bersifat `unsafe`.
- Pointer mentah dapat bernilai null — buat satu dengan `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` dan uji dengan `ptr.is_null()` (Verum tidak memiliki kata kunci `null`).
- Tanpa perlindungan CBGR (referensi generasional berbasis kapabilitas) — ini adalah alamat murni.
- **Parameter keluaran yang dapat diubah pada alias pointer**: mengambil
  `&mut handle as *mut Handle` pada variabel lokal atau parameter yang dapat diubah yang tipenya merupakan
  alias pointer mentah (seperti `type Handle is *mut Byte;` atau `PthreadT`)
  mengalamatkan slot tumpukan (*stack slot*) pengikatan tersebut alih-alih nilai pointer yang tersimpan. Fungsi C
  yang mengisi parameter keluaran (`*mut Handle`) menulis handle baru
  secara langsung kembali ke pengikatan pemanggil baik di Tingkat 0 maupun Tingkat 1 AOT, sementara
  pinjaman tak dapat diubah (`&ptr`) tetap memberlakukan akses baca-saja.

## Tata letak memori {#layout}

Tipe yang melintasi batas FFI harus memiliki tata letak memori yang stabil. Gunakan
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 berakhiran null
    padding: [UInt8; 4],
};
```

Field larik berukuran tetap sebaris (*inline*) `[T; N]` di dalam rekaman `@repr(C)` dan
rekaman yang dirujuk oleh `extern` membawa luas ABI C, penyelarasan (*alignment*), dan penyimpanan elemen yang tepat
di seluruh kompilasi sumber maupun format kabel VBC (bytecode Verum) terserialisasi,
termasuk larik rekaman dan larik bersarang. Resolusi tata letak berkembang
melalui alias tipe yang dideklarasikan (seperti `type CcBytes is [Byte; 20];`),
newtype berfield tunggal yang transparan (`type Handle is (*mut Byte);`), enum unit yang
membawa representasi bilangan bulat eksplisit (`@repr(UInt8)`, `@repr(Int32)`,
dan representasi bilangan bulat lebar-tetap lainnya), modul sebaris bersarang, dan
deklarasi fungsi tunggal `@ffi("...") extern fn` selain blok
`extern "C"` dan `ffi`.

Interpreter melakukan *marshalling* antara tata letak C yang dideklarasikan dan penyimpanan elemen Verum
yang aktif dalam dua arah; larik tetap sebaris diletakkan langsung di dalam
rekaman alih-alih diganti dengan pointer.

Validasi tata letak gagal secara aman (*fail-closed*) pada waktu kompilasi alih-alih diam-diam
membuat field berukuran pointer:

- Ukuran larik harus terselesaikan ke konstanta positif di dalam batas ukuran tata letak,
  dan penyarangan agregat serta ekspansi alias dibatasi kedalamannya (paling banyak
  8 tingkat).
- Field tipe non-C yang tidak didukung — `Tuple`, `Slice` tak berukuran, `Text`, tipe
  generik, jalur tipe yang belum terselesaikan, tipe jumlah tanpa `@repr(...)` bilangan bulat
  eksplisit, alias tipe siklik atau terlalu dalam, serta rekaman rekursif berdasarkan nilai —
  merupakan kesalahan waktu kompilasi.
- Larik tetap `[T; N]` (secara langsung maupun melalui alias tipe) tidak dapat diteruskan
  atau dikembalikan berdasarkan nilai dalam tanda tangan fungsi asing. Teruskan pointer atau
  referensi sebagai gantinya: `&[T; N]`, `&mut [T; N]`, `&unsafe [T; N]`,
  `*const [T; N]`, dan `*mut [T; N]` tetap merupakan parameter pointer yang valid.

Pada target ARM dan x86 64-bit, pemanggil AOT dapat meminjamkan rekaman `@repr(C)` datar
yang dibangun secara lokal dari field Boolean dan bilangan bulat ke fungsi asing bertanda tangan tetap.
Kompilator meletakkan setiap field pada offset C yang dideklarasikan.
Untuk parameter yang dapat diubah, kompilator menyalin kembali field-field tersebut setelah pemanggilan. Sebagai contoh,
`kevent` Darwin melaporkan empat byte yang tersedia untuk sebuah *pipe* yang berisi empat byte.
Filter bertandanya dan nilai pengguna berukuran pointer penuh mencapai pemanggil.

Backend AOT natif harus mampu mengidentifikasi alokasi rekaman dan
mencocokkan nama serta tipe field yang dideklarasikan. Penurunan (*lowering*) natif gagal secara aman —
alih-alih meneruskan header objek Verum mentah — pada pengembalian agregat berdasarkan nilai,
parameter agregat berdasarkan nilai yang memerlukan adaptasi field, pemanggilan agregat variadik
atau tidak langsung yang tidak diadaptasi, rekaman dengan penyimpanan yang tidak diketahui, serta tata letak dengan
larik sebaris atau rekaman bersarang yang memerlukan konversi.

`@repr(transparent)` untuk pembungkus newtype:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Interoperabilitas string {#string-interop}

String C adalah `*const Byte` (berakhiran null). Verum tidak memiliki
`from_c_str`: pointer bukanlah irisan (*slice*), jadi Anda menyediakan panjangnya dan
melakukan dekode secara eksplisit.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` mengembalikan `Result<Text, Utf8Error>` — validasi adalah
nilai yang Anda tangani, bukan sesuatu yang terjadi secara tersembunyi selama
konversi. `Text.from_utf8_lossy` menggantinya dengan karakter pengganti (*replacement character*)
sebagai gantinya. Urutan byte mentah tanpa akhiran null menggunakan `&unsafe [Byte]`.

## Callback {#callbacks}

Teruskan fungsi Verum bernama ke parameter bertipe fungsi pada deklarasi `extern "C"`. Kompilator natif menggunakan tipe parameter dan tipe hasil untuk menghasilkan titik masuk (*entry point*) C. Pembanding berikut menerima dua pointer ke byte yang aktif dan mengembalikan `Int32` negatif, nol, atau positif.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Sebuah callback dapat menerima pointer mentah dan nilai skalar yang didukung. Argumen dan nilai kembaliannya harus cocok dengan tanda tangan C yang dideklarasikan. Titik masuk natif memiliki masa hidup program. Pemanggil harus menjaga agar setiap data yang diakses melalui pointer tetap aktif untuk setiap pemanggilan. Keadaan yang tertangkap (*captured state*), konteks waktu eksekusi, fungsi asinkron, tanda tangan yang melempar kesalahan, dan agregat yang diteruskan berdasarkan nilai memerlukan antarmuka yang berbeda.

## Integrasi sistem build {#build-system-integration}

`Verum.toml` (huruf kecil `verum.toml` diterima sebagai *fallback* lawas):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

Atau gunakan skrip build untuk pengaturan yang kompleks. Lihat **[Sistem build](/id/docs/tooling/build-system)**.

## Yang tidak dilakukan Verum {#what-verum-does-not-do}

- **Tidak ada bindgen**: Verum tidak menghasilkan *binding* FFI secara otomatis dari header
  C. Mengikat pustaka C adalah tindakan penyusunan kontrak yang disengaja.
- **Tidak ada `extern "C++"`**: C++ dengan keragaman ABI-nya berada di luar cakupan. Bungkus
  C++ dalam *shim* C.
- **Tidak ada auto-marshalling**: `Text` tidak diam-diam berubah menjadi `char*`.
  Anda menulis konversinya sendiri.

## Contoh terapan — binding `libsodium` minimal {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// Penyangga byte FFI HARUS melintasi batas C sebagai array `[Byte; N]` yang dikemas
// (atau sub-irisan `&[Byte]` / `&mut [Byte]` yang didukung penyimpanan byte terkemas),
// jangan pernah `List<Byte>.as_mut_ptr()`, karena `List<Byte>` menyimpan slot
// NaN-boxed 8-byte alih-alih byte `uint8_t` yang bersebelahan.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Setiap blok `unsafe` dibatasi secara sempit, kontrak batas menetapkan
apa yang dibaca dan ditulis oleh pustaka, dan SMT menyelesaikan kewajiban `requires`
pada setiap titik pemanggilan. Lihat **[Cookbook → FFI](/id/docs/cookbook/ffi)** untuk
panduan lengkap termasuk penerjemahan kesalahan.

## Lihat juga {#see-also}

- **[Cookbook → FFI](/id/docs/cookbook/ffi)** — panduan menyeluruh
  dengan penerjemahan kesalahan melintasi batas.
- **[Bahasa → atribut](/id/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Pustaka Standar → sys](/id/docs/stdlib/sys)** — lapisan bootstrap kernel V-LLSI,
  yang menggunakan mekanisme FFI yang sama.
- **[Arsitektur → codegen](/id/docs/architecture/codegen)** — bagaimana
  backend LLVM memancarkan trampolin FFI.

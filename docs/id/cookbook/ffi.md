---
title: Memanggil pustaka C
description: 'Blok extern "C", kontrak batas, marshalling tipe.'
locale: "id"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/id/docs/cookbook/ffi"
---

# Memanggil pustaka C {#calling-into-a-c-library}

Verum berkomunikasi langsung dengan C. Tanpa bindgen, tanpa pembungkus yang dibuat secara otomatis — Anda menulis kontrak batas sekali, dan kompiler menegakkannya.

## Mulai cepat {#quick-start}

Definisikan rekaman `@repr(C)` yang kompatibel dengan C-ABI (`CPoint`) siap
melintasi batas `extern "C"` dan jalankan langsung di Verum:

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

fn dot_c(a: &CPoint, b: &CPoint) -> Float64 {
    a.x * b.x + a.y * b.y
}

fn main() {
    let p = CPoint { x: 3.0, y: 4.0 };
    let q = CPoint { x: 2.0, y: 5.0 };
    assert_eq(dot_c(&p, &q), 26.0);
    print(f"ffi ok: dot={dot_c(&p, &q)}");
}
```

### Batasnya {#the-boundary}

Diberikan sebuah pustaka C `libfoo.so` yang mengekspos:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Pembungkus Verum:

`src/foo_bindings.vr`:

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
    fn foo_shutdown();
}

ffi FooC {
    @extern("libfoo.so")
    fn compute(xs: &[Float]) -> Result<Float, Error>;

    requires       xs.len() > 0;
    memory_effects = Reads(xs) + Allocates;
    thread_safe    = true;
    errors_via     = ReturnCode(result < 0);
    @ownership(borrow)

    @extern("libfoo.so")
    fn init() -> Result<(), Error>;
    @extern("libfoo.so")
    fn shutdown();
}
```

Blok `ffi FooC { ... }` adalah pembungkus **bertipe**; blok `extern "C"` adalah pengikatan mentahnya. Setiap titik masuk menamai pustaka asalnya dengan `@extern`, dan klausa kontrak yang mengikuti sebuah fungsi menjadi milik fungsi tersebut: `requires` / `ensures`, `memory_effects`, `thread_safe`, `errors_via`, dan `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Klausa-klausa tersebut menempel pada fungsi di atasnya, sehingga blok yang dibuka dengan klausa tanpa fungsi tidak akan lolos penguraian. Nilainya diperiksa: `thread_safe = 42` ditolak sebagai "expected 'true' or 'false'", dan `memory_effects = Zzz` sebagai "expected memory effect". Gabungkan efek dengan `+`, bukan koma.

### Bentuk yang lebih sederhana untuk pustaka kecil {#simpler-form-for-small-libraries}

```verum
@ffi("libfoo.so")
extern "C" {
    fn foo_init() -> Int32;
    fn foo_shutdown();
    fn foo_compute(xs: *const Float, len: Int32, out: *mut Float) -> Int32;
}

public fn foo_init_safe() -> Result<(), Error> {
    let rc = unsafe { foo_init() };
    if rc == 0 { Result.Ok(()) }
    else { Result.Err(Error.new(f"foo_init failed: {rc}")) }
}

public fn foo_compute_safe(xs: &[Float]) -> Result<Float, Error> {
    let mut out = 0.0;
    let rc = unsafe {
        foo_compute(
            xs.as_ptr() as *const Float,
            xs.len() as Int32,
            &mut out as *mut Float,
        )
    };
    match rc {
        0 => Result.Ok(out),
        n => Result.Err(Error.new(f"foo_compute: {n}")),
    }
}
```

### Marshalling tipe {#type-marshalling}

| Tipe C | Padanan Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (atau `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (string C) | `*const Byte` + panjang eksplisit; konversi ke `Text` melalui `Text.from_utf8` |
| `const T *` (larik) | `*const T` + panjang terpisah |
| `T *` (parameter keluaran) | `*mut T` |
| `void *` | `*const Byte` atau tipe buram (*opaque*) |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (diskriminan eksplisit `= N` diurai dan dibuang; gunakan konstanta `Int32` untuk nilai enum C kustom) |

### String {#strings}

String C diakhiri dengan karakter null. Untuk meneruskannya:

Tidak ada helper `to_c_string` — pustaka standar membangun buffer secara manual, dan `core/sys/fs_watch.vr` adalah modelnya:

```verum
fn nul_terminate(t: &Text) -> List<Byte> {
    let mut out = List.with_capacity(t.len() + 1);
    for b in t.clone().into_bytes().iter() { out.push(*b); }
    out.push(0);
    out
}

let c_string = nul_terminate(&"hello");
unsafe { c_fn(c_string.as_ptr()); }
```

Untuk menerimanya:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Anda harus mengetahui panjangnya: C memberi Anda pointer, bukan irisan (slice).
    // Gunakan `strlen` jika pustaka tidak memberi tahu Anda, lalu dekode.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr bersifat pinjaman (borrowed); jika C memilikinya, jangan bebaskan.
}
```

### Struct — `@repr(C)` {#structs-repr-c}

```verum
@repr(C)
type CPoint is {
    x: Float64,
    y: Float64,
};

@ffi("libgeom.so")
extern "C" {
    fn distance(a: *const CPoint, b: *const CPoint) -> Float64;
}

let a = CPoint { x: 0.0, y: 0.0 };
let b = CPoint { x: 3.0, y: 4.0 };
let d = unsafe { distance(&a as *const CPoint, &b as *const CPoint) };     // 5.0
```

`@repr(C)` menjamin:
- Urutan field = urutan deklarasi.
- Padding sesuai dengan ABI C.
- Tidak ada bit tag untuk tipe `Copy`.

Untuk newtype transparan di atas tipe primitif, gunakan `@repr(transparent)`.

### Callback {#callbacks}

Di macOS, `bsearch` pada libSystem menerima komparator atas dua alamat elemen. Deklarasikan tipe callback pada fungsi asing tersebut dan teruskan nama komparator Verum. Muat setiap elemen menggunakan lebar yang dideklarasikan.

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

Kedua pemanggilan ini berada dalam fungsi yang sama agar penyimpanan kunci dan larik tetap hidup sepanjang setiap pencarian.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Pencarian pertama mengembalikan pointer ke elemen dengan nilai 41. Pencarian kedua mengembalikan pointer null karena 32 tidak ada. Komparator berjalan secara sinkron selama setiap pemanggilan.

### Penautan {#linking}

Nama pustaka pada `@ffi("libfoo.so")` dan `@extern("libfoo.so")` mengidentifikasi
pustaka asing pada lokasi deklarasi. `verum.toml` tidak memiliki tabel
`[ffi.<name>]` — teruskan jalur pencarian pustaka natif tambahan dan argumen
linker di bawah `[linker]` pada `verum.toml` (atau melalui lingkungan linker
platform saat menjalankan `verum build`).

### Handle buram (opaque) {#opaque-handles}

API C yang memberikan pointer `void *` buram (*opaque*) membungkus `*mut Byte`
di dalam newtype `@repr(transparent)`:

```verum
@repr(transparent)
type FooHandle is (*mut Byte);

@ffi("libfoo.so")
extern "C" {
    fn foo_new() -> FooHandle;
    fn foo_free(h: FooHandle);
    fn foo_use(h: FooHandle, x: Int) -> Int;
}

public type Foo is { h: FooHandle };

implement Foo {
    public fn new() -> Foo { Foo { h: unsafe { foo_new() } } }
    public fn use_(&self, x: Int) -> Int { unsafe { foo_use(self.h, x) } }
}

implement Drop for Foo {
    fn drop(&mut self) { unsafe { foo_free(self.h); } }
}
```

### Jebakan umum {#pitfalls}

- **Jangan panic melintasi batas FFI.** Bungkus badan `extern "C" fn`
  dalam `try { ... } recover { _ => sentinel_error_code }`.
- **Jangan simpan referensi di dalam kode C**. C tidak mengenal CBGR;
  setiap referensi Verum yang Anda teruskan secara efektif menjadi `&unsafe T` di sisi C.
- **Pointer null**: selalu periksa. Gunakan `ptr.is_null()` sebelum mendereferensikannya.
- **Ukuran**: `Int` di Verum secara default berukuran 64-bit; `int` di C berukuran 32-bit.
  Gunakan `Int32` secara eksplisit dalam tanda tangan.
- **Penjajaran dan pengemasan (alignment dan packing)**: `@repr(packed)` jika struct C dikemas (*packed*); jika tidak, asumsikan penjajaran standar.

### Lihat juga {#see-also}

- **[Bahasa → FFI](/id/docs/language/ffi)** — tata bahasa kontrak batas selengkapnya.
- **[intrinsics → memory](/id/docs/stdlib/intrinsics#memory)** — operasi pointer mentah.
- **[sys](/id/docs/stdlib/sys)** — lapisan syscall V-LLSI (contoh FFI yang lebih besar).

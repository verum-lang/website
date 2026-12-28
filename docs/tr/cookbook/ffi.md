---
title: Bir C kütüphanesine çağrı yapma
description: 'extern "C" blokları, sınır sözleşmeleri, tür dönüştürme (marshalling).'
locale: "tr"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/tr/docs/cookbook/ffi"
---

# Bir C kütüphanesine çağrı yapma {#calling-into-a-c-library}

Verum, C ile doğrudan konuşur. Bindgen yok, otomatik üretilen sarmalayıcılar yok —
sınır sözleşmesini bir kez yazarsınız, derleyici onu uygular.

## Hızlı Başlangıç {#quick-start}

Bir `extern "C"` sınırını geçmeye hazır, C-ABI uyumlu bir `@repr(C)` kaydı (`CPoint`)
tanımlayın ve doğrudan Verum içinde çalıştırın:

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

### Sınır {#the-boundary}

Şu işlevleri dışa aktaran bir `libfoo.so` C kütüphanesi verildiğinde:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Bir Verum sarmalayıcısı:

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

`ffi FooC { ... }` bloğu **tür güvenli** sarmalayıcıdır; `extern "C"`
bloğu ise ham bağlamadır. Her giriş noktası `@extern` ile geldiği
kütüphaneyi adlandırır ve bir işlevi izleyen sözleşme tümcecikleri
ona aittir: `requires` / `ensures`, `memory_effects`, `thread_safe`,
`errors_via` ve `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Tümcecikler üstlerindeki işleve bağlanır; bu nedenle bir işlev olmadan
doğrudan tümcecikle açılan bir blok ayrıştırılmaz. Değerleri denetlenir:
`thread_safe = 42` "expected 'true' or 'false'" ile, `memory_effects = Zzz`
ise "expected memory effect" ile reddedilir. Etkileri virgülle değil,
`+` ile birleştirin.

### Küçük kütüphaneler için daha basit biçim {#simpler-form-for-small-libraries}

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

### Tür dönüştürme {#type-marshalling}

| C türü | Verum karşılığı |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (veya `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (C dizgesi) | `*const Byte` + açık uzunluk; `Text.from_utf8` ile `Text`'e dönüştürün |
| `const T *` (dizi) | `*const T` + ayrı uzunluk |
| `T *` (çıkış parametresi) | `*mut T` |
| `void *` | `*const Byte` veya opak tür |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (açık `= N` ayırt edicileri ayrıştırılır ve atılır; özel C enum değerleri için `Int32` sabitleri kullanın) |

### Dizgeler {#strings}

C dizgeleri null sonlandırmalıdır. Geçirmek için:

Hazır bir `to_c_string` yardımcısı yoktur — standart kütüphane arabelleği
elle oluşturur ve `core/sys/fs_watch.vr` bunun modelidir:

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

Almak için:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Uzunluğu bilmeniz gerekir: C size bir dilim değil, bir işaretçi verir.
    // Kütüphane bildirmiyorsa `strlen` kullanın, ardından kod çözün.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr ödünç alınmıştır; sahipliği C'deyse serbest bırakmayın.
}
```

### Yapılar — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` şunları garanti eder:
- Alan sırası = bildirim sırası.
- Doldurma (padding) C ABI ile eşleşir.
- `Copy` türleri için etiket biti (tag bit) yoktur.

İlkel türler üzerindeki şeffaf newtype tanımları için `@repr(transparent)` kullanın.

### Geri çağrımlar (Callbacks) {#callbacks}

macOS'ta libSystem içindeki `bsearch`, iki eleman adresi üzerinde çalışan bir karşılaştırıcı alır. Yabancı işlev üzerinde geri çağrım türünü bildirin ve Verum karşılaştırıcısının adını geçirin. Her elemanı bildirilen genişliğini kullanarak yükleyin.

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

Anahtar ve dizi belleğinin her arama boyunca yaşaması için bu iki çağrı aynı işlev içinde yer almalıdır.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

İlk arama, değeri 41 olan elemana işaret eden bir işaretçi döndürür. İkincisi, 32 mevcut olmadığı için null işaretçi döndürür. Karşılaştırıcı her çağrı sırasında eşzamanlı (senkron) olarak çalışır.

### Bağlama (Linking) {#linking}

`@ffi("libfoo.so")` ve `@extern("libfoo.so")` üzerindeki kütüphane adları,
yabancı kütüphaneyi bildirim yerinde tanımlar. `verum.toml` dosyasında
`[ffi.<name>]` tablosu yoktur — ek yerel kütüphane arama yollarını ve
bağlayıcı (linker) argümanlarını `verum.toml` içindeki `[linker]` altında
(veya `verum build` sırasında platform bağlayıcı ortamı aracılığıyla) geçirin.

### Opak tanıtıcılar (Opaque handles) {#opaque-handles}

Opak `void *` işaretçileri veren C API'leri, `*mut Byte` türünü bir
`@repr(transparent)` yeni tür (newtype) içine sarar:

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

### Tuzaklar {#pitfalls}

- **FFI sınırı boyunca panik yapmayın.** `extern "C" fn` gövdelerini
  `try { ... } recover { _ => sentinel_error_code }` içine sarın.
- **C kodu içinde referans saklamayın.** C, CBGR'yi (yetki tabanlı nesil referansları) bilmez;
  geçirdiğiniz herhangi bir Verum referansı C tarafında fiilen `&unsafe T` haline gelir.
- **Null işaretçiler**: her zaman denetleyin. Başvuruyu çözmeden (dereferencing) önce `ptr.is_null()` kullanın.
- **Boyutlar**: Verum'da `Int` varsayılan olarak 64 bittir; C `int` ise 32 bittir.
  İmzalarda açıkça `Int32` kullanın.
- **Hizalama ve paketleme**: C yapısı paketlenmişse `@repr(packed)` kullanın;
  aksi durumda standart hizalama varsayılır.

### Ayrıca bakınız {#see-also}

- **[Dil → FFI](/tr/docs/language/ffi)** — tam sınır sözleşmesi
  dilbilgisi.
- **[intrinsics → bellek](/tr/docs/stdlib/intrinsics#memory)** — ham
  işaretçi işlemleri.
- **[sys](/tr/docs/stdlib/sys)** — V-LLSI sistem çağrısı katmanı (daha büyük bir
  FFI örneği).

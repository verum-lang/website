---
title: "Виклик бібліотеки C"
description: 'Блоки extern "C", контракти межі, маршалінг типів.'
locale: "uk"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/uk/docs/cookbook/ffi"
---

# Виклик бібліотеки C {#calling-into-a-c-library}

Verum розмовляє мовою C. Жодного bindgen, жодних автогенерованих
обгорток — ви пишете контракт межі один раз, а компілятор його забезпечує.

## Швидкий старт {#quick-start}

Визначте сумісний із C ABI запис `@repr(C)` (`CPoint`), готовий до перетину
межі `extern "C"`, і випробуйте його безпосередньо у Verum:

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

### Межа взаємодії {#the-boundary}

Нехай бібліотека C `libfoo.so` експортує:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Обгортка на Verum:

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

Блок `ffi FooC { ... }` — це **типізована** обгортка; блок `extern "C"` —
сира прив'язка. Кожна точка входу вказує бібліотеку, з якої вона
походить, через `@extern`, а клаузи контракту, що йдуть після функції,
належать їй: `requires` / `ensures`, `memory_effects`, `thread_safe`,
`errors_via` та `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Клаузи приєднуються до функції над ними, тому блок, який відкривається
клаузою без функції, не розбирається синтаксично. Їхні значення
перевіряються: `thread_safe = 42` відхиляється як «expected 'true' or
'false'», а `memory_effects = Zzz` — як «expected memory effect».
Об'єднуйте ефекти через `+`, а не комою.

### Простіша форма для невеликих бібліотек {#simpler-form-for-small-libraries}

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

### Маршалінг типів {#type-marshalling}

| Тип C | Відповідник у Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (або `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (рядок C) | `*const Byte` + явна довжина; перетворюйте на `Text` через `Text.from_utf8` |
| `const T *` (масив) | `*const T` + окрема довжина |
| `T *` (вихідний параметр) | `*mut T` |
| `void *` | `*const Byte` або непрозорий (opaque) тип |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (явні дискримінанти `= N` розбираються та відкидаються; для довільних значень `enum` у C використовуйте константи `Int32`) |

### Рядки {#strings}

Рядки C завершуються нульовим байтом. Щоб передати:

Допоміжної функції `to_c_string` немає — стандартна бібліотека будує
буфер вручну, а зразком є `core/sys/fs_watch.vr`:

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

Щоб отримати:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Ви повинні знати довжину: C повертає вказівник, а не зріз.
    // `strlen`, якщо бібліотека її не повідомляє, а потім декодування.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr запозичений; якщо ним володіє C, не звільняйте.
}
```

### Структури — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` гарантує:
- Порядок полів = порядок оголошення.
- Вирівнювання (padding) відповідає C ABI.
- Відсутність тегових бітів для типів `Copy`.

Для прозорих нових типів поверх примітивів використовуйте `@repr(transparent)`.

### Зворотні виклики (Callbacks) {#callbacks}

На macOS функція `bsearch` із libSystem приймає компаратор над двома адресами елементів. Оголосіть тип зворотного виклику у зовнішній функції та передайте ім'я компаратора Verum. Завантажуйте кожен елемент з урахуванням його оголошеної ширини.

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

Обидва ці виклики мають перебувати в одній функції, щоб пам'ять ключа та масиву залишалася живою протягом кожного пошуку.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Перший пошук повертає вказівник на елемент зі значенням 41. Другий повертає нульовий вказівник, оскільки 32 відсутнє. Компаратор виконується синхронно під час кожного виклику.

### Компонування (Linking) {#linking}

Імена бібліотек у `@ffi("libfoo.so")` та `@extern("libfoo.so")` визначають
зовнішню бібліотеку безпосередньо в місці оголошення. У `verum.toml` немає
таблиці `[ffi.<name>]` — передавайте додаткові шляхи пошуку нативних бібліотек
і аргументи компонувальника в розділі `[linker]` у `verum.toml` (або через
середовище компонувальника платформи під час `verum build`).

### Непрозорі дескриптори {#opaque-handles}

API на C, що видають непрозорі вказівники `void *`, обгортають `*mut Byte`
у новий тип (newtype) з `@repr(transparent)`:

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

### Підводні камені {#pitfalls}

- **Не панікуйте через межу FFI.** Обгортайте тіла `extern "C" fn`
  у `try { ... } recover { _ => sentinel_error_code }`.
- **Не зберігайте посилання всередині коду на C.** C нічого не знає
  про CBGR; будь-яке передане посилання Verum на боці C фактично стає
  `&unsafe T`.
- **Нульові вказівники**: завжди перевіряйте. Використовуйте
  `ptr.is_null()` перед розіменуванням.
- **Розміри**: `Int` у Verum типово має 64 біти; C `int` — 32-бітний.
  У сигнатурах явно використовуйте `Int32`.
- **Вирівнювання та пакування**: `@repr(packed)`, якщо структура C
  упакована; інакше припускається стандартне вирівнювання.

### Дивіться також {#see-also}

- **[Мова → FFI](/uk/docs/language/ffi)** — повна граматика контрактів межі.
- **[intrinsics → memory](/uk/docs/stdlib/intrinsics#memory)** — операції
  із сирими вказівниками.
- **[sys](/uk/docs/stdlib/sys)** — шар системних викликів V-LLSI (більший
  приклад FFI).

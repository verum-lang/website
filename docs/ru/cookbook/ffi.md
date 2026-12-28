---
title: Вызов библиотеки на C
description: 'Блоки extern "C", граничные контракты, маршалинг типов.'
locale: "ru"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/ru/docs/cookbook/ffi"
---

# Вызов библиотеки на C {#calling-into-a-c-library}

Verum говорит на C. Никакого bindgen, никаких автогенерируемых обёрток — вы один раз
описываете граничный контракт, а компилятор обеспечивает его соблюдение.

## Быстрый старт {#quick-start}

Определите совместимую с C ABI запись `@repr(C)` (`CPoint`), готовую к передаче
через границу `extern "C"`, и проверьте её непосредственно в Verum:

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

### Граница {#the-boundary}

Пусть библиотека на C `libfoo.so` экспортирует:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Обёртка на Verum:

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

Блок `ffi FooC { ... }` — это **типизированная** обёртка; блок
`extern "C"` — сырая привязка. Каждая точка входа указывает библиотеку,
из которой она импортируется, с помощью `@extern`, а следующие за функцией
условия контракта относятся именно к ней: `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` и `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Условия прикрепляются к объявленной выше функции, поэтому блок, начинающийся
с условия без функции, не пройдёт синтаксический разбор. Их значения проверяются:
`thread_safe = 42` отклоняется с ошибкой «expected 'true' or 'false'», а
`memory_effects = Zzz` — с «expected memory effect». Объединяйте эффекты памяти через
`+`, а не через запятую.

### Упрощённая форма для небольших библиотек {#simpler-form-for-small-libraries}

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

### Маршалинг типов {#type-marshalling}

| Тип в C | Эквивалент в Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (или `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (C-строка) | `*const Byte` + явная длина; преобразование в `Text` через `Text.from_utf8` |
| `const T *` (массив) | `*const T` + отдельная длина |
| `T *` (выходной параметр) | `*mut T` |
| `void *` | `*const Byte` или непрозрачный тип |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (явные дискриминанты `= N` разбираются и отбрасываются; для пользовательских значений enum в C используйте константы `Int32`) |

### Строки {#strings}

Строки в C завершаются нулевым байтом. Чтобы передать строку:

Вспомогательной функции `to_c_string` нет — стандартная библиотека собирает
буфер вручную, и образцом служит `core/sys/fs_watch.vr`:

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

Чтобы принять строку:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Вы должны знать длину: C даёт указатель, а не срез.
    // Вызовите `strlen`, если библиотека не сообщает длину, затем декодируйте.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr заимствован; если им владеет C, не освобождайте.
}
```

### Структуры — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` гарантирует:
- Порядок полей = порядок объявления.
- Выравнивание (padding) соответствует C ABI.
- Отсутствие битов тега для `Copy`-типов.

Для прозрачных ньютайпов поверх примитивов используйте `@repr(transparent)`.

### Обратные вызовы (callbacks) {#callbacks}

На macOS функция `bsearch` в libSystem принимает компаратор над двумя адресами элементов. Объявите тип обратного вызова во внешней функции и передайте имя компаратора на Verum. Считывайте каждый элемент согласно его объявленной ширине.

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

Оба этих вызова должны находиться в одной и той же функции, чтобы хранилище ключа и массива оставалось живым на время каждого поиска.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Первый поиск возвращает указатель на элемент со значением 41. Второй возвращает нулевой указатель, так как 32 отсутствует. Компаратор выполняется синхронно во время каждого вызова.

### Линковка {#linking}

Имена библиотек в `@ffi("libfoo.so")` и `@extern("libfoo.so")` указывают
внешнюю библиотеку непосредственно в месте объявления. В `verum.toml` нет
таблицы `[ffi.<name>]` — передавайте дополнительные пути поиска нативных
библиотек и аргументы линковщика в секции `[linker]` файла `verum.toml`
(либо через переменные окружения платформенного линковщика во время `verum build`).

### Непрозрачные дескрипторы {#opaque-handles}

API на C, возвращающие непрозрачные указатели `void *`, оборачивают `*mut Byte`
в ньютайп с `@repr(transparent)`:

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

### Подводные камни {#pitfalls}

- **Не паникуйте через границу FFI.** Оборачивайте тела `extern "C" fn`
  в `try { ... } recover { _ => sentinel_error_code }`.
- **Не сохраняйте ссылки внутри кода на C.** C ничего не знает о CBGR (ссылках с поколениями и возможностями);
  любая переданная вами ссылка Verum на стороне C фактически становится `&unsafe T`.
- **Нулевые указатели**: всегда проверяйте. Используйте `ptr.is_null()` перед разыменованием.
- **Размеры**: `Int` в Verum по умолчанию 64-битный; `int` в C — 32-битный.
  Явно указывайте `Int32` в сигнатурах.
- **Выравнивание и упаковка**: используйте `@repr(packed)`, если структура в C
  упакована; в противном случае предполагается стандартное выравнивание.

### См. также {#see-also}

- **[Язык → FFI](/ru/docs/language/ffi)** — полная грамматика граничных
  контрактов.
- **[intrinsics → memory](/ru/docs/stdlib/intrinsics#memory)** — операции с сырыми
  указателями.
- **[sys](/ru/docs/stdlib/sys)** — слой системных вызовов V-LLSI (более крупный
  пример FFI).

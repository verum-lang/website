---
title: Wywołania bibliotek C
description: 'Bloki extern "C", kontrakty graniczne, marshalling typów.'
locale: "pl"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/pl/docs/cookbook/ffi"
---

# Wywołania bibliotek C {#calling-into-a-c-library}

Verum rozumie C. Bez generatorów wiązań (bindgen) i bez automatycznie generowanych wrapperów — kontrakt graniczny piszesz raz, a kompilator egzekwuje jego przestrzeganie.

## Szybki start {#quick-start}

Zdefiniuj zgodny z ABI języka C rekord `@repr(C)` (`CPoint`), gotowy do
przekroczenia granicy `extern "C"`, i przetestuj go bezpośrednio w Verum:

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

### Granica FFI {#the-boundary}

Załóżmy, że biblioteka C `libfoo.so` udostępnia następujące funkcje:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Wrapper w języku Verum:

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

Blok `ffi FooC { ... }` jest **typowanym** wrapperem, natomiast blok `extern "C"` stanowi surowe wiązanie. Każdy punkt wejścia wskazuje bibliotekę źródłową przez `@extern`, a klauzule kontraktu następujące po funkcji należą do niej: `requires` / `ensures`, `memory_effects`, `thread_safe`, `errors_via` oraz `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Klauzule wiążą się z funkcją znajdującą się bezpośrednio powyżej, więc blok zaczynający się od klauzuli bez poprzedzającej funkcji nie przejdzie parsowania. Ich wartości są weryfikowane: `thread_safe = 42` jest odrzucane z komunikatem „expected 'true' or 'false'”, a `memory_effects = Zzz` — z komunikatem „expected memory effect”. Efekty pamięciowe łączy się operatorem `+`, a nie przecinkiem.

### Prostsza forma dla małych bibliotek {#simpler-form-for-small-libraries}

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

### Marshalling typów {#type-marshalling}

| Typ C | Odpowiednik w Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (lub `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (napis C) | `*const Byte` + jawna długość; konwersja do `Text` przez `Text.from_utf8` |
| `const T *` (tablica) | `*const T` + osobna długość |
| `T *` (parametr wyjściowy) | `*mut T` |
| `void *` | `*const Byte` lub typ nieprzezroczysty (opaque) |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (jawne dyskryminatory `= N` są parsowane i odrzucane; dla niestandardowych wartości enum w C użyj stałych `Int32`) |

### Napisy {#strings}

Napisy w C są zakończone bajtem zerowym (null-terminated). Aby przekazać napis:

Nie ma funkcji pomocniczej `to_c_string` — biblioteka standardowa buduje bufor ręcznie, a wzorcem jest `core/sys/fs_watch.vr`:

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

Aby odebrać napis:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Musisz znać długość: C zwraca wskaźnik, a nie wycinek (slice).
    // Użyj `strlen`, jeśli biblioteka nie podaje długości, a następnie zdekoduj.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr jest pożyczony; jeśli należy do C, nie zwalniaj go.
}
```

### Struktury — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` gwarantuje:
- Kolejność pól = kolejność deklaracji.
- Wyrównanie (padding) zgodne z ABI języka C.
- Brak bitów znacznikowych (tag bits) dla typów `Copy`.

Dla przezroczystych nowych typów (newtypes) opakowujących typy prymitywne użyj `@repr(transparent)`.

### Wywołania zwrotne (callbacks) {#callbacks}

W systemie macOS funkcja `bsearch` z biblioteki libSystem przyjmuje komparator operujący na adresach dwóch elementów. Zadeklaruj typ wywołania zwrotnego przy funkcji zewnętrznej i przekaż nazwę komparatora Verum. Odczytuj każdy element zgodnie z zadeklarowaną szerokością.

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

Oba poniższe wywołania muszą znaleźć się w tej samej funkcji, aby pamięć klucza i tablicy pozostała ważna podczas każdego wyszukiwania.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Pierwsze wyszukiwanie zwraca wskaźnik na element o wartości 41. Drugie zwraca wskaźnik pusty (null), ponieważ wartość 32 nie występuje w tablicy. Komparator wykonuje się synchronicznie w trakcie każdego wywołania.

### Linkowanie {#linking}

Nazwy bibliotek w `@ffi("libfoo.so")` i `@extern("libfoo.so")` identyfikują
zewnętrzną bibliotekę w miejscu deklaracji. Plik `verum.toml` nie ma tabeli
`[ffi.<name>]` — dodatkowe ścieżki wyszukiwania bibliotek natywnych i argumenty
linkera przekaż w sekcji `[linker]` w `verum.toml` (lub przez środowisko
linkera platformy podczas `verum build`).

### Uchwyty nieprzezroczyste (opaque handles) {#opaque-handles}

Interfejsy API w C zwracające nieprzezroczyste wskaźniki `void *` opakowują
`*mut Byte` w nowy typ (newtype) z `@repr(transparent)`:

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

### Pułapki {#pitfalls}

- **Nie wywołuj paniki przez granicę FFI.** Otocz ciała funkcji `extern "C" fn` konstrukcją `try { ... } recover { _ => sentinel_error_code }`.
- **Nie przechowuj referencji wewnątrz kodu C.** Kod C nie zna mechanizmu CBGR (referencje generacyjne oparte na uprawnieniach); każda przekazana referencja Verum staje się po stronie C w praktyce `&unsafe T`.
- **Wskaźniki zerowe (null):** zawsze je sprawdzaj. Używaj `ptr.is_null()` przed dereferencją.
- **Rozmiary:** `Int` w Verum jest domyślnie 64-bitowy; `int` w C jest 32-bitowy. W sygnaturach używaj jawnie `Int32`.
- **Wyrównanie i upakowanie (alignment i packing):** użyj `@repr(packed)`, jeśli struktura C jest upakowana; w przeciwnym razie zakładaj standardowe wyrównanie.

### Zobacz też {#see-also}

- **[Język → FFI](/pl/docs/language/ffi)** — pełna gramatyka kontraktów granicznych.
- **[intrinsics → memory](/pl/docs/stdlib/intrinsics#memory)** — operacje na surowych wskaźnikach.
- **[sys](/pl/docs/stdlib/sys)** — warstwa wywołań systemowych V-LLSI (rozbudowany przykład FFI).

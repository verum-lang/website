---
title: Calling into a C library
description: 'extern "C" blocks, boundary contracts, type marshalling.'
---

# Calling into a C library

Verum speaks C. No bindgen, no auto-generated wrappers — you write
the boundary contract once, the compiler enforces it.

## Quick Start {#quick-start}

Define a C-ABI-compatible `@repr(C)` record (`CPoint`) ready to cross an
`extern "C"` boundary and exercise it directly in Verum:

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

### The boundary

Given a C library `libfoo.so` exposing:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

A Verum wrapper:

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

The `ffi FooC { ... }` block is the **typed** wrapper; the
`extern "C"` block is the raw binding. Each entry point names the
library it comes from with `@extern`, and the contract clauses that
follow a function belong to it: `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` and `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

The clauses attach to the function above them, so a block that opens
with a clause and no function does not parse. Their values are checked:
`thread_safe = 42` is rejected as "expected 'true' or 'false'", and
`memory_effects = Zzz` as "expected memory effect". Combine effects with
`+`, not a comma.

### Simpler form for small libraries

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

### Type marshalling

| C type | Verum counterpart |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (or `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (C string) | `*const Byte` + explicit length; convert to `Text` via `Text.from_utf8` |
| `const T *` (array) | `*const T` + separate length |
| `T *` (out-param) | `*mut T` |
| `void *` | `*const Byte` or opaque type |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (explicit `= N` discriminants are parsed and discarded; use `Int32` constants for custom C enum values) |

### Strings

C strings are null-terminated. To pass:

There is no `to_c_string` helper — the standard library builds the
buffer by hand, and `core/sys/fs_watch.vr` is the model:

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

To receive:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // You must know the length: C gives you a pointer, not a slice.
    // `strlen` if the library does not tell you, then decode.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr is borrowed; if C owns it, do not free.
}
```

### Structs — `@repr(C)`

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

`@repr(C)` guarantees:
- Field order = declaration order.
- Padding matches C ABI.
- No tag bits for `Copy` types.

For transparent newtypes over primitives, `@repr(transparent)`.

### Callbacks

On macOS, `bsearch` in libSystem takes a comparator over two element addresses. Declare the callback type on the foreign function and pass the name of the Verum comparator. Load each element using its declared width.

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

These two calls belong in the same function so the key and array storage lives across each search.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

The first lookup returns a pointer to the element with value 41. The second returns a null pointer because 32 is absent. The comparator runs synchronously during each call.

### Linking

Library names on `@ffi("libfoo.so")` and `@extern("libfoo.so")` identify the
foreign library at the declaration site. `verum.toml` does not have an
`[ffi.<name>]` table — pass extra native library search paths and linker
arguments under `[linker]` in `verum.toml` (or through the platform linker
environment during `verum build`).

### Opaque handles

C APIs that hand out opaque `void *` pointers wrap `*mut Byte` in a
`@repr(transparent)` newtype:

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

### Pitfalls

- **Don't panic across the FFI boundary.** Wrap `extern "C" fn`
  bodies in `try { ... } recover { _ => sentinel_error_code }`.
- **Don't store references inside C code**. C doesn't know about CBGR;
  any Verum reference you pass becomes effectively `&unsafe T` on
  the C side.
- **Null pointers**: always check. Use `ptr.is_null()` before dereferencing.
- **Sizes**: `Int` in Verum defaults to 64-bit; C `int` is 32-bit.
  Use `Int32` explicitly in signatures.
- **Alignment and packing**: `@repr(packed)` if the C struct is
  packed; otherwise assume standard alignment.

### See also

- **[Language → FFI](/docs/language/ffi)** — full boundary-contract
  grammar.
- **[intrinsics → memory](/docs/stdlib/intrinsics#memory)** — raw
  pointer operations.
- **[sys](/docs/stdlib/sys)** — the V-LLSI syscall layer (a larger
  FFI example).

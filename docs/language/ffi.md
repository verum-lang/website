---
sidebar_position: 19
title: FFI
description: "Verum documentation: FFI."
---

# Foreign Function Interface

Verum speaks C. Every FFI boundary uses the C ABI — not C++, not
Rust's `extern "Rust"`, not a higher-level binding that hides
marshalling. This is **semantic honesty** applied to interop: the
boundary is a system-level contract, and Verum refuses to pretend
otherwise.

## Quick Start {#quick-start}

Define a C-ABI-compatible `@repr(C)` record (`CMetrics`) with fixed-width FFI
fields (`Int64`, `Float64`) ready to cross an `extern "C"` boundary:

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

## `extern "C"` blocks

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Declares C functions available to Verum. These declarations do not
generate code — they describe the foreign symbol's signature.

:::caution{title="A Text is not a C string"}

A variadic call works — `snprintf(buf, 32, fmt, 42)` returns 2 and
writes `42` at both tiers — but the format argument above is a C
`const char *`, and `Text.as_ptr()` does not give you one. `Text` is
length-prefixed with no terminator, so the callee reads past the end
until it finds a zero byte somewhere in the heap.

Failure depends on adjacent heap memory, which makes it easy to miss.
Strings of identical length can behave differently depending on whatever
byte happens to follow them in memory:

```
"%ld"      succeeds if followed by 0      "%d"       succeeds if followed by 0
"%ld-x"    succeeds if followed by 0      "abcde"    succeeds if followed by 0
"%ld-%ld"  reads past end into adjacent bytes
```

Build the C string yourself with an explicit `0` byte, or pass a byte slice
together with its length where the callee accepts one.

:::

:::note{title="Widths in the variadic tail"}

The tail's arguments have no declared types, so they travel at Verum's
own widths: `Int` as 64-bit, `Float` as 64-bit. That matches what
`%ld`, `%lld`, `%f` and `%p` read. It does **not** match `%d`, which
reads 32 bits — and the truncation is silent:

```
%d   with 4294967338   prints 42
%ld  with 4294967338   prints 4294967338
```

Use the 64-bit specifier, or narrow the value yourself before the call.

:::

## Calling convention

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Calling conventions: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt`, and `naked` (for assembly interop).

## Exposing Verum to C

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

An `@extern("C") public fn` is emitted with C linkage. Its name must be
a valid C identifier.

## Boundary contracts

Every FFI boundary must declare a boundary contract — not just types,
but guarantees:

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

The contract components:

- **`requires`** — preconditions the caller must guarantee.
- **`ensures`** — postconditions the library promises.
- **`memory_effects`** — what the call reads, writes, allocates,
  deallocates. Options:
  - `Pure` — no memory side effects (reads, writes, allocations, or deallocations).
  - `Reads(path, ...)` — reads from the given memory region(s) (the live parser accepts comma-separated paths; `grammar/verum.ebnf` lists the single-path base form).
  - `Writes(path, ...)` — writes to the given memory region(s).
  - `Allocates` — allocates new heap memory (caller takes ownership).
  - `Deallocates(path)` — releases the memory at `path`.
  - Combined with `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — Boolean. Whether the call is safe to invoke
  concurrently without external synchronisation.
- **`errors_via`** — how errors are reported:
  - `None` — infallible.
  - `Errno` — thread-local `errno`.
  - `ReturnCode(pattern)` — sentinel return value. The live parser also accepts comparison expressions such as `ReturnCode(result < 0)` ("negative return values are errors") alongside pattern forms from `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — the call returns a distinguished value; if
    it equals `expr`, the error was signalled. Optional `with Errno`
    suffix says errno carries the error code:
    `ReturnValue(0) with Errno` (or checking `result.is_null()` for pointer returns).
  - `Exception` — foreign unwind/exception boundary in the FFI error
    protocol grammar (`extern "C++"` itself is unsupported; wrap C++
    libraries in an `extern "C"` shim).
- **`@ownership(...)`** — declares a single ownership mode for the
  boundary:
  - `transfer_to = "caller"` — the call returns an owned resource;
    the caller must release it.
  - `transfer_from = "caller"` — the call takes ownership of an
    argument; the caller must no longer use it.
  - `borrow` — no ownership change; caller retains ownership.
  - `shared` — both sides keep a reference-counted view.

These contracts become SMT obligations at every call site.

## Raw pointers

```verum
*const T            // immutable raw pointer
*mut T              // mutable raw pointer
*volatile T         // volatile read
*volatile mut T     // volatile write
```

- Dereferencing is `unsafe`.
- A raw pointer may be null — construct one with `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` and test with `ptr.is_null()` (Verum has no `null` keyword).
- No CBGR protection — these are pure addresses.
- **Mutable out-parameters on pointer aliases**: taking
  `&mut handle as *mut Handle` on a mutable local or parameter whose type is a
  raw-pointer alias (such as `type Handle is *mut Byte;` or `PthreadT`)
  addresses the binding's stack slot rather than the stored pointer value. C
  functions that populate an out-parameter (`*mut Handle`) write the new handle
  directly back to the caller's binding in both Tier 0 and Tier 1 AOT, while
  immutable borrows (`&ptr`) continue to enforce read-only access.

## Layout

Types that cross the FFI boundary must have a stable layout. Use
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // null-terminated UTF-8
    padding: [UInt8; 4],
};
```

Inline fixed-size array fields `[T; N]` inside `@repr(C)` records and
extern-referenced records carry exact C ABI extent, alignment, and element
storage across both source compilation and the serialized VBC wire format,
including arrays of records and nested arrays. Layout resolution expands
through declared type aliases (such as `type CcBytes is [Byte; 20];`),
transparent single-field newtypes (`type Handle is (*mut Byte);`), unit enums
carrying an explicit integer representation (`@repr(UInt8)`, `@repr(Int32)`,
and other fixed-width integer representations), nested inline modules, and
single-function `@ffi("...") extern fn` declarations in addition to
`extern "C"` and `ffi` blocks.

The interpreter marshals between the declared C layout and live Verum element
storage in both directions; an inline fixed array is laid out directly within
the record rather than replaced with a pointer.

Layout validation fails closed at compile time rather than silently
fabricating pointer-sized fields:

- Array extents must resolve to positive constants within the layout size
  limit, and aggregate nesting and alias expansion are depth-bounded (at most
  8 levels).
- Unsupported non-C field types — `Tuple`, unsized `Slice`, `Text`, generic
  types, unresolved type paths, sum types without an explicit integer
  `@repr(...)`, cyclic or over-deep type aliases, and recursive by-value
  records — are compile-time errors.
- Fixed arrays `[T; N]` (directly or through a type alias) cannot be passed
  or returned by value in foreign function signatures. Pass a pointer or
  reference instead: `&[T; N]`, `&mut [T; N]`, `&unsafe [T; N]`,
  `*const [T; N]`, and `*mut [T; N]` remain valid pointer parameters.

On 64-bit ARM and x86 targets, an AOT caller can lend a locally constructed
flat `@repr(C)` record of Boolean and integer fields to a fixed-signature
foreign function. The compiler lays out each field at its declared C offset.
For a mutable parameter it copies the fields back after the call. For example,
Darwin `kevent` reports four available bytes for a pipe containing four bytes.
Its signed filter and the full pointer-sized user value reach the caller.

The native AOT backend must be able to identify the record's allocation and
match its declared field names and types. Native lowering fails closed —
rather than passing raw Verum object headers — on by-value aggregate returns,
by-value aggregate parameters requiring field adaptation, unadapted variadic
or indirect aggregate calls, records with unknown storage, and layouts with
inline arrays or nested records requiring conversion.

`@repr(transparent)` for newtype wrappers:

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## String interop

C strings are `*const Byte` (null-terminated). Verum has no
`from_c_str`: a pointer is not a slice, so you supply the length and
decode explicitly.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` returns `Result<Text, Utf8Error>` — validation is a
value you handle, not something that happens invisibly during a
conversion. `Text.from_utf8_lossy` substitutes replacement characters
instead. Raw non-null-terminated byte sequences use `&unsafe [Byte]`.

## Callbacks

Pass a named Verum function to a function-typed parameter of an `extern "C"` declaration. The native compiler uses the parameter and result types to generate the C entry point. The following comparator receives two pointers to live bytes and returns a negative, zero or positive `Int32`.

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

A callback can take raw pointers and supported scalar values. Its arguments and return value must match the declared C signature. The native entry has program lifetime. The caller must keep any data reached through a pointer alive for each invocation. Captured state, runtime contexts, asynchronous functions, throwing signatures and aggregates passed by value require a different interface.

## Build-system integration

`Verum.toml` (lowercase `verum.toml` is accepted as a legacy fallback):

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

Or use a build script for complex setups. See **[Build system](/docs/tooling/build-system)**.

## What Verum does not do

- **No bindgen**: Verum does not auto-generate FFI bindings from C
  headers. Binding a C library is a deliberate act of contract authoring.
- **No `extern "C++"`**: C++ with its ABI zoo is out of scope. Wrap
  C++ in a C shim.
- **No auto-marshalling**: `Text` does not silently become `char*`.
  You write the conversion.

## Worked example — a minimal `libsodium` binding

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

// FFI byte buffers MUST cross C boundaries as packed `[Byte; N]` arrays
// (or subslices `&[Byte]` / `&mut [Byte]` backed by packed byte storage),
// never `List<Byte>.as_mut_ptr()`, because `List<Byte>` stores 8-byte
// NaN-boxed slots rather than contiguous `uint8_t` bytes.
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

Every unsafe block is narrowly scoped, the boundary contract pins down
what the library reads and writes, and SMT discharges the `requires`
at each call site. See **[Cookbook → FFI](/docs/cookbook/ffi)** for a
full walkthrough including error translation.

## See also

- **[Cookbook → FFI](/docs/cookbook/ffi)** — end-to-end walkthrough
  with error translation across the boundary.
- **[Language → attributes](/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Stdlib → sys](/docs/stdlib/sys)** — the V-LLSI kernel bootstrap
  layer, which uses the same FFI machinery.
- **[Architecture → codegen](/docs/architecture/codegen)** — how the
  LLVM backend emits FFI trampolines.

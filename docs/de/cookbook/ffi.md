---
title: Eine C-Bibliothek aufrufen
description: 'extern "C"-Blöcke, Grenzverträge, Typ-Marshalling.'
locale: "de"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/de/docs/cookbook/ffi"
---

# Eine C-Bibliothek aufrufen {#calling-into-a-c-library}

Verum spricht C. Kein bindgen, keine automatisch generierten Wrapper — Sie schreiben
den Grenzvertrag einmal, der Compiler erzwingt ihn.

## Schnellstart {#quick-start}

Definieren Sie einen C-ABI-kompatiblen `@repr(C)`-Record (`CPoint`), der für
eine `extern "C"`-Grenze bereit ist, und rufen Sie ihn direkt in Verum auf:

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

### Die Grenze {#the-boundary}

Gegeben sei eine C-Bibliothek `libfoo.so`, die Folgendes bereitstellt:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Ein Verum-Wrapper:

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

Der `ffi FooC { ... }`-Block ist der **typisierte** Wrapper; der
`extern "C"`-Block ist die rohe Bindung. Jeder Einstiegspunkt benennt mit `@extern`
die Bibliothek, aus der er stammt, und die Vertragsklauseln, die auf eine Funktion
folgen, gehören zu ihr: `requires` / `ensures`, `memory_effects`, `thread_safe`,
`errors_via` und `@ownership` (`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Die Klauseln hängen an der Funktion über ihnen; ein Block, der mit einer Klausel
ohne Funktion beginnt, parst daher nicht. Ihre Werte werden geprüft:
`thread_safe = 42` wird als „expected 'true' or 'false'“ abgewiesen, und
`memory_effects = Zzz` als „expected memory effect“. Kombinieren Sie Effekte mit
`+`, nicht mit einem Komma.

### Einfachere Form für kleine Bibliotheken {#simpler-form-for-small-libraries}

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

### Typ-Marshalling {#type-marshalling}

| C-Typ | Verum-Gegenstück |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (oder `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (C-String) | `*const Byte` + explizite Länge; über `Text.from_utf8` in `Text` umwandeln |
| `const T *` (Array) | `*const T` + separate Länge |
| `T *` (Out-Param) | `*mut T` |
| `void *` | `*const Byte` oder opaker Typ |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (explizite `= N`-Diskriminanten werden geparst und verworfen; verwenden Sie `Int32`-Konstanten für benutzerdefinierte C-Enum-Werte) |

### Strings {#strings}

C-Strings sind nullterminiert. Zum Übergeben:

Es gibt keinen `to_c_string`-Helfer — die Standardbibliothek baut den Puffer
von Hand auf, und `core/sys/fs_watch.vr` dient als Vorlage:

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

Zum Empfangen:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Sie müssen die Länge kennen: C gibt Ihnen einen Zeiger, keinen Slice.
    // `strlen`, falls die Bibliothek sie nicht nennt, dann dekodieren.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr ist geborgt; falls C der Eigentümer ist, nicht freigeben.
}
```

### Structs — `@repr(C)` {#structs-repr-c}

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

`@repr(C)` garantiert:
- Feldreihenfolge = Deklarationsreihenfolge.
- Padding entspricht der C-ABI.
- Keine Tag-Bits für `Copy`-Typen.

Für transparente Newtypes über Primitiven verwenden Sie `@repr(transparent)`.

### Callbacks {#callbacks}

Unter macOS nimmt `bsearch` in libSystem eine Vergleichsfunktion über zwei
Elementadressen entgegen. Deklarieren Sie den Callback-Typ an der fremden Funktion
und übergeben Sie den Namen der Verum-Vergleichsfunktion. Laden Sie jedes Element mit
seiner deklarierten Breite.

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

Diese beiden Aufrufe gehören in dieselbe Funktion, damit der Speicher von Schlüssel
und Array über jede Suche hinweg bestehen bleibt.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

Die erste Suche gibt einen Zeiger auf das Element mit dem Wert 41 zurück. Die zweite
gibt einen Nullzeiger zurück, da 32 fehlt. Die Vergleichsfunktion läuft während jedes
Aufrufs synchron.

### Linken {#linking}

Bibliotheksnamen auf `@ffi("libfoo.so")` und `@extern("libfoo.so")` identifizieren die
Fremdbibliothek am Deklarationsort. `verum.toml` besitzt keine
`[ffi.<name>]`-Tabelle — übergeben Sie zusätzliche Suchpfade für native Bibliotheken und
Linker-Argumente unter `[linker]` in `verum.toml` (oder über die Plattform-Linker-Umgebung
während `verum build`).

### Opake Handles {#opaque-handles}

C-APIs, die opake `void *`-Zeiger ausgeben, verpacken `*mut Byte` in einen
`@repr(transparent)`-Newtype:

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

### Fallstricke {#pitfalls}

- **Keine Panic über die FFI-Grenze hinweg.** Wickeln Sie `extern "C" fn`-Rümpfe
  in `try { ... } recover { _ => sentinel_error_code }`.
- **Speichern Sie keine Referenzen in C-Code.** C weiß nichts von CBGR;
  jede übergebene Verum-Referenz wird auf der C-Seite faktisch zu `&unsafe T`.
- **Nullzeiger**: immer prüfen. Verwenden Sie `ptr.is_null()` vor dem Dereferenzieren.
- **Größen**: `Int` in Verum ist standardmäßig 64-Bit; C `int` ist 32-Bit.
  Verwenden Sie in Signaturen explizit `Int32`.
- **Ausrichtung und Packing**: `@repr(packed)`, falls das C-Struct gepackt
  ist; andernfalls gilt Standardausrichtung.

### Siehe auch {#see-also}

- **[Sprache → FFI](/de/docs/language/ffi)** — vollständige Grammatik der
  Grenzverträge.
- **[intrinsics → memory](/de/docs/stdlib/intrinsics#memory)** — rohe
  Zeigeroperationen.
- **[sys](/de/docs/stdlib/sys)** — die V-LLSI-Syscall-Schicht (ein größeres
  FFI-Beispiel).

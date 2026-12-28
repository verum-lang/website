---
title: Cómo llamar a una biblioteca C
description: 'Bloques extern "C", contratos de frontera y serialización de tipos.'
locale: "es"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/es/docs/cookbook/ffi"
---

# Cómo llamar a una biblioteca C {#calling-into-a-c-library}

Verum habla C. Sin bindgen ni envoltorios autogenerados: escribes
el contrato de frontera una vez y el compilador lo hace cumplir.

## Inicio rápido {#quick-start}

Define un registro `@repr(C)` compatible con la ABI de C (`CPoint`) listo para
cruzar una frontera `extern "C"` y ejecútalo directamente en Verum:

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

### La frontera {#the-boundary}

Dada una biblioteca C `libfoo.so` que expone:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Un envoltorio en Verum:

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

El bloque `ffi FooC { ... }` es el envoltorio **tipado**; el bloque
`extern "C"` es el enlace crudo. Cada punto de entrada nombra la
biblioteca de la que proviene con `@extern`, y las cláusulas de contrato que
siguen a una función le pertenecen: `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` y `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Las cláusulas se adjuntan a la función anterior, de modo que un bloque que empiece
con una cláusula y sin función no se analiza. Sus valores se comprueban:
`thread_safe = 42` se rechaza como «expected 'true' or 'false'», y
`memory_effects = Zzz` como «expected memory effect». Combina efectos con
`+`, no con coma.

### Forma más sencilla para bibliotecas pequeñas {#simpler-form-for-small-libraries}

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

### Serialización de tipos {#type-marshalling}

| Tipo C | Equivalente en Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (o `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (cadena C) | `*const Byte` + longitud explícita; convierte a `Text` mediante `Text.from_utf8` |
| `const T *` (arreglo) | `*const T` + longitud aparte |
| `T *` (parámetro de salida) | `*mut T` |
| `void *` | `*const Byte` o tipo opaco |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (los discriminantes explícitos `= N` se analizan y se descartan; usa constantes `Int32` para valores personalizados de `enum` de C) |

### Cadenas {#strings}

Las cadenas en C terminan en carácter nulo. Para pasar una:

No existe un ayudante `to_c_string`: la biblioteca estándar construye el
búfer a mano, y `core/sys/fs_watch.vr` es el modelo:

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

Para recibir una:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Debes conocer la longitud: C te da un puntero, no una porción (slice).
    // Usa `strlen` si la biblioteca no te la indica, y luego decodifica.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr es prestado; si C es el propietario, no lo liberes.
}
```

### Estructuras: `@repr(C)` {#structs-repr-c}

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

`@repr(C)` garantiza:
- Orden de campos = orden de declaración.
- El relleno (padding) coincide con la ABI de C.
- Sin bits de etiqueta para tipos `Copy`.

Para nuevos tipos transparentes sobre primitivas, usa `@repr(transparent)`.

### Retrollamadas (callbacks) {#callbacks}

En macOS, `bsearch` en libSystem toma un comparador sobre las direcciones de dos elementos. Declara el tipo de retrollamada en la función foránea y pasa el nombre del comparador de Verum. Carga cada elemento usando su ancho declarado.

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

Estas dos llamadas pertenecen a la misma función para que el almacenamiento de la clave y del arreglo permanezca vivo durante cada búsqueda.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

La primera búsqueda devuelve un puntero al elemento con valor 41. La segunda devuelve un puntero nulo porque 32 está ausente. El comparador se ejecuta de forma síncrona durante cada llamada.

### Enlazado {#linking}

Los nombres de biblioteca en `@ffi("libfoo.so")` y `@extern("libfoo.so")`
identifican la biblioteca foránea en el sitio de declaración. `verum.toml` no
tiene una tabla `[ffi.<name>]` — pasa rutas de búsqueda de bibliotecas nativas
adicionales y argumentos del enlazador bajo `[linker]` en `verum.toml` (o a
través del entorno del enlazador de la plataforma durante `verum build`).

### Manejadores opacos {#opaque-handles}

APIs de C que entregan punteros `void *` opacos envuelven `*mut Byte` en un
newtype `@repr(transparent)`:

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

### Errores comunes {#pitfalls}

- **No entres en pánico a través de la frontera FFI.** Envuelve los cuerpos de
  `extern "C" fn` en `try { ... } recover { _ => sentinel_error_code }`.
- **No almacenes referencias dentro de código C.** C no conoce CBGR;
  cualquier referencia de Verum que pases se convierte en la práctica en `&unsafe T` en
  el lado de C.
- **Punteros nulos**: comprueba siempre. Usa `ptr.is_null()` antes de desreferenciar.
- **Tamaños**: `Int` en Verum es de 64 bits por defecto; `int` en C es de 32 bits.
  Usa `Int32` explícitamente en las firmas.
- **Alineación y empaquetado**: `@repr(packed)` si la estructura C está
  empaquetada; de lo contrario asume la alineación estándar.

### Véase también {#see-also}

- **[Lenguaje → FFI](/es/docs/language/ffi)** — gramática completa de
  contratos de frontera.
- **[intrinsics → memory](/es/docs/stdlib/intrinsics#memory)** — operaciones
  de punteros crudos.
- **[sys](/es/docs/stdlib/sys)** — la capa de llamadas al sistema V-LLSI (un ejemplo
  de FFI más amplio).

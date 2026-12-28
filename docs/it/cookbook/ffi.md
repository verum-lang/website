---
title: Chiamare una libreria C
description: 'Blocchi extern "C", contratti di confine, marshalling dei tipi.'
locale: "it"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/it/docs/cookbook/ffi"
---

# Chiamare una libreria C {#calling-into-a-c-library}

Verum parla C. Nessun bindgen, nessun wrapper generato automaticamente:
scrivi il contratto di confine una sola volta e il compilatore lo fa rispettare.

## Avvio rapido {#quick-start}

Definisci un record `@repr(C)` compatibile con l'ABI C (`CPoint`), pronto ad
attraversare un confine `extern "C"`, ed eseguilo direttamente in Verum:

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

### Il confine {#the-boundary}

Data una libreria C `libfoo.so` che espone:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Un wrapper Verum:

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

Il blocco `ffi FooC { ... }` è il wrapper **tipizzato**; il blocco
`extern "C"` è il binding grezzo. Ogni punto di ingresso nomina la
libreria da cui proviene con `@extern`, e le clausole contrattuali che
seguono una funzione le appartengono: `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` e `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

Le clausole si collegano alla funzione sopra di esse, quindi un blocco che
inizia con una clausola e nessuna funzione non viene analizzato dal parser.
I loro valori vengono verificati: `thread_safe = 42` viene rifiutato con
"expected 'true' or 'false'", e `memory_effects = Zzz` con "expected memory
effect". Combina gli effetti con `+`, non con la virgola.

### Forma più semplice per piccole librerie {#simpler-form-for-small-libraries}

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

### Marshalling dei tipi {#type-marshalling}

| Tipo C | Corrispettivo Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (o `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (stringa C) | `*const Byte` + lunghezza esplicita; converti in `Text` tramite `Text.from_utf8` |
| `const T *` (array) | `*const T` + lunghezza separata |
| `T *` (parametro out) | `*mut T` |
| `void *` | `*const Byte` o tipo opaco |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (i discriminanti espliciti `= N` vengono analizzati e scartati; usa costanti `Int32` per valori enum C personalizzati) |

### Stringhe {#strings}

Le stringhe C sono terminate da un byte nullo. Per passarle:

Non esiste un helper `to_c_string`: la libreria standard costruisce il
buffer manualmente, e `core/sys/fs_watch.vr` funge da modello:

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

Per riceverle:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Devi conoscere la lunghezza: C ti restituisce un puntatore, non una slice.
    // Usa `strlen` se la libreria non la comunica, poi decodifica.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr è preso in prestito; se è di proprietà del codice C, non liberarlo.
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

`@repr(C)` garantisce:
- Ordine dei campi = ordine di dichiarazione.
- Il padding corrisponde all'ABI C.
- Nessun bit di tag per i tipi `Copy`.

Per nuovi tipi trasparenti su primitive, usa `@repr(transparent)`.

### Callback {#callbacks}

Su macOS, `bsearch` in libSystem accetta un comparatore su due indirizzi di
elementi. Dichiara il tipo della callback nella funzione esterna e passa il
nome del comparatore Verum. Carica ciascun elemento usando la sua ampiezza
dichiarata.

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

Queste due chiamate appartengono alla stessa funzione in modo che la
memoria della chiave e dell'array rimanga valida per tutta la durata di
ciascuna ricerca.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

La prima ricerca restituisce un puntatore all'elemento con valore 41. La
seconda restituisce un puntatore nullo perché 32 è assente. Il comparatore
viene eseguito in modo sincrono durante ogni chiamata.

### Collegamento (linking) {#linking}

I nomi di libreria su `@ffi("libfoo.so")` e `@extern("libfoo.so")` identificano
la libreria esterna nel punto di dichiarazione. `verum.toml` non dispone di una
tabella `[ffi.<name>]` — passa percorsi di ricerca aggiuntivi per le librerie
native e argomenti per il linker sotto `[linker]` in `verum.toml` (oppure
tramite l'ambiente del linker della piattaforma durante `verum build`).

### Handle opachi {#opaque-handles}

API C che restituiscono puntatori `void *` opachi avvolgono `*mut Byte` in
un newtype `@repr(transparent)`:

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

### Errori comuni {#pitfalls}

- **Non andare in panic attraverso il confine FFI.** Avvolgi i corpi di
  `extern "C" fn` in `try { ... } recover { _ => sentinel_error_code }`.
- **Non memorizzare riferimenti all'interno del codice C**. Il C non
  conosce CBGR; qualsiasi riferimento Verum passato diventa di fatto
  `&unsafe T` sul lato C.
- **Puntatori nulli**: controlla sempre. Usa `ptr.is_null()` prima di
  dereferenziare.
- **Dimensioni**: `Int` in Verum è a 64 bit per impostazione predefinita;
  `int` in C è a 32 bit. Usa esplicitamente `Int32` nelle firme.
- **Allineamento e packing**: usa `@repr(packed)` se la struct C è
  impacchettata; altrimenti assumi l'allineamento standard.

### Vedi anche {#see-also}

- **[Linguaggio → FFI](/it/docs/language/ffi)** — grammatica completa dei
  contratti di confine.
- **[intrinsics → memory](/it/docs/stdlib/intrinsics#memory)** — operazioni
  su puntatori grezzi.
- **[sys](/it/docs/stdlib/sys)** — il livello syscall V-LLSI (un esempio FFI
  più ampio).

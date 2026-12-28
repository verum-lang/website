---
title: Chamando uma biblioteca C
description: 'Blocos extern "C", contratos de fronteira, marshalling de tipos.'
locale: "pt-br"
canonicalId: "cookbook/ffi"
canonicalSha256: "d606dae6148ff2d9"
slug: "/pt-br/docs/cookbook/ffi"
---

# Chamando uma biblioteca C {#calling-into-a-c-library}

Verum fala C. Sem bindgen, sem wrappers gerados automaticamente — você escreve
o contrato de fronteira uma vez e o compilador o impõe.

## Início rápido {#quick-start}

Defina um registro `@repr(C)` compatível com a ABI de C (`CPoint`), pronto para
atravessar uma fronteira `extern "C"`, e exercite-o diretamente em Verum:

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

### A fronteira {#the-boundary}

Dada uma biblioteca C `libfoo.so` que expõe:

```c
int  foo_init(void);
int  foo_compute(const double *xs, int len, double *out);
void foo_shutdown(void);
```

Um wrapper em Verum:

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

O bloco `ffi FooC { ... }` é o wrapper **tipado**; o bloco
`extern "C"` é a vinculação bruta. Cada ponto de entrada nomeia a
biblioteca de onde vem com `@extern`, e as cláusulas de contrato que
seguem uma função pertencem a ela: `requires` / `ensures`,
`memory_effects`, `thread_safe`, `errors_via` e `@ownership`
(`grammar/verum.ebnf`, *2.7 FFI Boundary Declarations*).

As cláusulas se ligam à função acima delas, portanto um bloco que abre
com uma cláusula e nenhuma função não passa pela análise sintática. Seus valores são verificados:
`thread_safe = 42` é rejeitado como "expected 'true' or 'false'", e
`memory_effects = Zzz` como "expected memory effect". Combine efeitos com
`+`, não com vírgula.

### Forma mais simples para bibliotecas pequenas {#simpler-form-for-small-libraries}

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

### Marshalling de tipos {#type-marshalling}

| Tipo C | Equivalente em Verum |
|---|---|
| `int`, `int32_t` | `Int32` |
| `long`, `int64_t` | `Int64` |
| `unsigned`, `uint32_t` | `UInt32` |
| `size_t` | `USize` |
| `float` | `Float32` |
| `double` | `Float` (ou `Float64`) |
| `bool` / `_Bool` | `Bool` |
| `char *` (string C) | `*const Byte` + comprimento explícito; converta para `Text` via `Text.from_utf8` |
| `const T *` (array) | `*const T` + comprimento separado |
| `T *` (parâmetro de saída) | `*mut T` |
| `void *` | `*const Byte` ou tipo opaco |
| `struct Foo { ... }` | `@repr(C) type Foo is { ... };` |
| `enum Foo { A = 0, B = 1 }` | `@repr(C)` / `@repr(Int32)` `type Foo is \| A \| B;` (discriminantes `= N` explícitos são analisados sintaticamente e descartados; use constantes `Int32` para valores personalizados de enum C) |

### Strings {#strings}

Strings C são terminadas em nulo. Para passar:

Não existe um auxiliar `to_c_string` — a biblioteca padrão constrói o
buffer manualmente, e `core/sys/fs_watch.vr` é o modelo:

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

Para receber:

```verum
unsafe {
    let ptr = c_fn_returning_string();
    // Você precisa saber o comprimento: C entrega um ponteiro, não uma fatia.
    // `strlen` se a biblioteca não informar, e então decodifique.
    // core.intrinsics.memory.slice_from_raw_parts
    let bytes = slice_from_raw_parts(ptr, len);
    let text  = Text.from_utf8(bytes)?;
    // ptr é emprestado; se C for o dono, não libere.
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

`@repr(C)` garante:
- Ordem dos campos = ordem de declaração.
- Preenchimento (padding) compatível com a ABI do C.
- Sem bits de tag para tipos `Copy`.

Para newtypes transparentes sobre tipos primitivos, use `@repr(transparent)`.

### Callbacks {#callbacks}

No macOS, `bsearch` na libSystem recebe um comparador sobre dois endereços de elementos. Declare o tipo de callback na função estrangeira e passe o nome do comparador Verum. Carregue cada elemento usando sua largura declarada.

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

Essas duas chamadas pertencem à mesma função para que o armazenamento da chave e do array permaneça vivo durante cada busca.

```verum
let sorted: [Byte; 4] = [3, 17, 41, 101];
let needle: Byte = 41;
let missing: Byte = 32;
let base = &sorted[0] as *const Byte;
let present = unsafe { bsearch(&needle as *const Byte, base, 4, 1, compare_bytes) };
let absent = unsafe { bsearch(&missing as *const Byte, base, 4, 1, compare_bytes) };
```

A primeira busca retorna um ponteiro para o elemento com valor 41. A segunda retorna um ponteiro nulo porque 32 está ausente. O comparador é executado de forma síncrona durante cada chamada.

### Vinculação (linking) {#linking}

Os nomes de biblioteca em `@ffi("libfoo.so")` e `@extern("libfoo.so")` identificam a
biblioteca estrangeira no local da declaração. `verum.toml` não possui uma
tabela `[ffi.<name>]` — passe caminhos extras de busca de bibliotecas nativas e
argumentos do vinculador sob `[linker]` em `verum.toml` (ou por meio do ambiente do
vinculador da plataforma durante `verum build`).

### Handles opacos {#opaque-handles}

APIs C que entregam ponteiros opacos `void *` envolvem `*mut Byte` em um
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

### Armadilhas {#pitfalls}

- **Não entre em pânico através da fronteira FFI.** Envolva corpos
  `extern "C" fn` em `try { ... } recover { _ => sentinel_error_code }`.
- **Não armazene referências dentro de código C**. O C não conhece CBGR;
  qualquer referência Verum que você passar torna-se efetivamente `&unsafe T`
  no lado C.
- **Ponteiros nulos**: sempre verifique. Use `ptr.is_null()` antes de desreferenciar.
- **Tamanhos**: `Int` em Verum tem 64 bits por padrão; `int` em C tem 32 bits.
  Use `Int32` explicitamente nas assinaturas.
- **Alinhamento e empacotamento**: use `@repr(packed)` se a struct C for
  empacotada; caso contrário, assuma o alinhamento padrão.

### Veja também {#see-also}

- **[Linguagem → FFI](/pt-br/docs/language/ffi)** — gramática completa de
  contratos de fronteira.
- **[intrinsics → memory](/pt-br/docs/stdlib/intrinsics#memory)** — operações
  com ponteiros brutos.
- **[sys](/pt-br/docs/stdlib/sys)** — a camada de syscalls V-LLSI (um exemplo
  maior de FFI).

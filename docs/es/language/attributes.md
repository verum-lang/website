---
sidebar_position: 18
title: Atributos
description: "Anotaciones en tiempo de compilación @name en Verum: derivaciones, disposición en memoria, verificación, FFI, optimización, pruebas y compilación condicional."
locale: "es"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/es/docs/language/attributes"
---

# Atributos {#attributes}

Los atributos (escritos `@name` o `@name(args)`) son anotaciones en tiempo de
compilación adjuntas a la declaración, bloque, campo, variante, rama de `match`
o bucle que les sigue inmediatamente. Controlan la derivación de protocolos, la
disposición en memoria, la estrategia de verificación, el enlace FFI, las
sugerencias de optimización, las pruebas y la compilación condicional.

Esta página es la guía de uso. Para la tabla completa por atributo y los
códigos de validación, consulta el
**[Registro de atributos](/es/docs/reference/attribute-registry)**.

## Inicio rápido {#quick-start}

Combina `@derive(Clone, PartialEq, Eq)`, `@repr(C)` y `@inline(always)` en un
tipo y una función auxiliar dentro de un único archivo ejecutable:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Sintaxis {#syntax}

```verum
@derive(Clone, PartialEq)                  // en un tipo
@verify(thorough)                          // en una función
@cfg(feature = "gpu")                      // en cualquier elemento o bloque
@test                                      // marca una prueba unitaria
public fn api_entry() { ... }
```

Formas:

- `@name` — atributo simple.
- `@name(arg1, arg2)` — argumentos posicionales.
- `@name(key = value)` o `@name(key: value)` — argumentos con nombre (`=` es
  preferible en código nuevo; tanto `=` como `:` son aceptados por la gramática).

Los atributos siempre se adjuntan al elemento **siguiente**. Los atributos a
nivel de módulo (como `@profile(systems)`, `@no_implicit_prelude` o `@cfg(...)`)
se colocan directamente encima del encabezado `module`. Verum utiliza el prefijo
`@` de manera uniforme y no tiene sintaxis de atributos entre corchetes.

## Familias comunes de atributos {#common-attribute-families}

### Derivaciones — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

En la ruta ordinaria de compilación de código fuente, el compilador expande:

- `Clone` (con `@clone(copy)` opcional en campos `Copy`), `PartialEq`, `Eq` y
  `Hash` para registros nominales y tipos suma.
- `Ord` y `Default` para registros de proyecto no vacíos (`PartialOrd` se
  proporciona automáticamente mediante la implementación general de la
  biblioteca estándar para `Ord`).

Solicitar un protocolo no soportado en `@derive(...)` emite la advertencia
`W0507`; implementa ese protocolo explícitamente con
`implement Proto for T { ... }`. Consulta
**[Implementaciones de protocolos derivadas](/es/docs/language/meta/derives)**.

### Disposición en memoria — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // disposición compatible con C
@repr(transparent) type Wrapper is (Int);                   // disposición idéntica a la interna
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // fuerza alineación a 16 bytes
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // elimina relleno entre campos

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` es válido **únicamente en tipos** (nunca en funciones). `@bitfield` no
puede combinarse con `@repr` ni con `@packed`.

### Verificación — `@verify` {#verification-verify}

```verum
@verify(runtime)           // solo aserciones en tiempo de ejecución
@verify(static)            // comprobaciones estáticas a nivel de tipos y CBGR
@verify(formal)            // verificación SMT completa (predeterminado recomendado para producción)
@verify(fast)              // tiempo límite corto; puede desistir en objetivos difíciles
@verify(proof)             // prueba táctica aportada por el usuario, reverificada por el núcleo
@verify(thorough)          // carrera en portafolio con tiempo límite extendido + comprobaciones de terminación
@verify(reliable)          // thorough + acuerdo unánime de doble solucionador
@verify(certified)         // reliable + certificado de prueba exportable reverificado por el núcleo
@verify(synthesize)        // sintetiza un término a partir de la especificación
@verify(complexity_typed)  // verificación en tiempo polinómico de aritmética acotada
@verify(coherent_static)   // comprobaciones estáticas de coherencia operacional
@verify(coherent_runtime)  // coherent_static + emisión de monitor en tiempo de ejecución
@verify(coherent)          // verificación bidireccional completa de coherencia estática + en tiempo de ejecución
```

La estrategia controla **qué tipo de garantía** deseas; el subsistema de
solucionadores elige **qué backend** descarga la obligación mediante el
enrutador de capacidades.

**Semántica de estrategias:**

| Estrategia | ¿SMT? | Multiplicador de tiempo límite | Validación cruzada | Export. de cert. | Cuándo usarla |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | desarrollo / depuración, acepta costo en ejecución |
| `static` | — | n/a | — | — | comprobaciones estructurales / solo CBGR |
| `formal` | ✓ | 1× | — | — | predeterminado para obligaciones de refinamiento |
| `proof` | ✓ / táctica | 1× | reverificación en núcleo | — | pruebas tácticas aportadas por el usuario |
| `fast` | ✓ | 0.3× | — | — | IDE / al escribir, acepta cobertura parcial |
| `thorough` | ✓ | 2× | portafolio | — | compilaciones de lanzamiento, invariantes y terminación obligatorios |
| `reliable` | ✓ | 2× | acuerdo de doble solucionador | — | código de alta garantía que requiere acuerdo entre solucionadores |
| `certified` | ✓ | 3× | portafolio + reproducción en núcleo | ✓ | entrega de certificados de prueba exportables |
| `synthesize` | ✓ | 5× | — | — | derivar cuerpos de función desde especificaciones |
| `complexity_typed` | ✓ | acotado | — | — | fragmentos en tiempo polinómico de aritmética acotada |
| `coherent_static` | ✓ | 1× | — | — | comprobaciones de coherencia operacional en tiempo de compilación |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` más emisión de monitor en tiempo de ejecución |
| `coherent` | ✓ | 2× | bidireccional | — | validación completa de coherencia estática + en tiempo de ejecución |

Los ajustes del lado del solucionador (tiempos límite, límites de memoria,
estrategia de cuantificadores, caché) residen en `verum.toml` bajo
`[verify.solver]` — consulta
**[verificación → ajuste del solucionador](/es/docs/verification/solver-tuning)** y
**[verificación → enrutamiento SMT](/es/docs/verification/smt-routing)**.

**Precedencia** (de mayor a menor):

1. Indicador de CLI (`verum verify --mode thorough` o `-m thorough`).
2. `[verify.profiles.<name>]` si se establece `--verify-profile <name>`.
3. Atributo `@verify(<strategy>)` en el elemento.
4. `[verify].default_strategy` de nivel superior.
5. Valor predeterminado integrado (`formal`).

:::note{title="Sobrescrituras por módulo en el manifiesto"}
`[verify.modules."<path>"]` es aceptado por el analizador del manifiesto
`verum.toml` como una sección reservada a futuro, pero el despacho por módulo
aún no está conectado al flujo de verificación. Usa atributos `@verify(...)` a
nivel de elemento o perfiles nombrados `[verify.profiles.<name>]` con
`--verify-profile` para sobrescrituras activas.
:::

`@verify` no es repetible (`W0403` si se apila dos veces en un mismo elemento).
Encadena estrategias de respaldo en un solo atributo
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... cuerpo de prueba formal ...
}
```

La verificación de respaldo a nivel de proyecto se configura en `verum.toml`
mediante `[verify].default_strategy` (para el flujo de verificación) y
`[profile.<name>].verification` (para perfiles de compilación):

```toml
[verify]
default_strategy = "formal"       # cualquiera de las 13 estrategias de la gramática

[profile.release]
verification = "certified"        # cualquier estrategia o "none" (minúsculas, sin guiones bajos)
```

| Configuración | Predeterminado | Valores aceptados |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Cualquiera de las 13 estrategias de la gramática (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` o cualquier nivel de verificación serializado en minúsculas (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinismo — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // advertencia ante destinatario no determinista (predeterminado)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // error ante destinatario no determinista
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` es un **contrato estructural de determinismo en punto
flotante** que fija la función a una semántica de punto flotante reproducible
bit a bit:

1. **Modo de redondeo** — redondeo al par más cercano; el cuerpo no puede abrir
   un ámbito `with_rounding(...)`.
2. **Sin contracción FMA** — la generación de código emite instrucciones `mul` +
   `add` separadas incluso en hardware con FMA nativo.
3. **Restricción de biblioteca matemática** — las llamadas trascendentes se
   limitan al subconjunto canónico
   [`core.math.ieee754_deterministic`](/es/docs/stdlib/math). Las llamadas a
   funciones de la `libm` de la plataforma se señalan.

La propiedad se propaga: invocar una función que no es `deterministic_fp` emite
una advertencia bajo `@deterministic_fp` y un error estricto bajo
`@deterministic_fp(strict)`.

#### Por qué esto está separado de `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (y su alias `@pure`) declara la propiedad computacional en tiempo de
compilación `Pure` (sin efectos secundarios, costo cero en ejecución). El
determinismo en punto flotante es un eje independiente: una función puede ser
pura y aun así depender del hardware (usando FMA o `libm` de la plataforma), o
impura y aun así determinista en punto flotante (registrando logs mientras
restringe las operaciones de punto flotante al subconjunto determinista).

| Ruta | Recomendación |
|---|---|
| Cómputo de hash de bloque / raíz de estado en consenso | `@deterministic_fp(strict)` |
| Paso CPTP / Lindbladiano sobre matrices de densidad de holones | `@deterministic_fp(strict)` |
| Generación de polinomios de traza STARK / Halo2 | `@deterministic_fp(strict)` |
| Núcleo numérico de compilación reproducible | `@deterministic_fp(strict)` |
| Renderizado de UI limitado por rendimiento, bucles críticos de simulación | dejar sin anotar (FMA + matemática nativa permitidos) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimización — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` acepta `@vectorize`, `@vectorize(force)` o `@vectorize(width: N)`
  en bucles o funciones.
- `@unroll(N)` y `@unroll(full)` se aplican a **bucles** (`@no_unroll`
  desactiva el desenrollado).
- Los pares en conflicto (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) emiten
  `W0402`.

### Pruebas — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Compilación condicional — `@cfg` {#conditional-compilation-cfg}

Las condiciones apiladas sobre una declaración deben cumplirse todas. Una
condición sobre una variante de suma controla si la variante existe. Una
condición sobre un campo con nombre de carga útil controla los campos
disponibles para constructores y patrones.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

En macOS, `Data` tiene un campo y `Darwin` está disponible. En Windows, `Data`
también tiene `extra`, y `ArmWindows` está disponible en AArch64.

`@cfg` no se restringe a declaraciones. También controla un **bloque de
sentencias**, un **método dentro de un bloque `implement`** y puede leerse como
un **valor `Bool`**:

```verum
fn tune() {
    // Bloque de sentencias: los bloques excluidos NO se compilan Y NO se
    // verifican en tipos, por lo que pueden referenciar nombres propios de la plataforma.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Posición de valor: el propio valor de verdad del predicado.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Un bloque condicionado es una **sentencia** y no produce ningún valor, por lo
que una cadena de bloques `@cfg` no puede ser la expresión final de una
función:

```verum
// INCORRECTO — el cuerpo consta de dos sentencias, así que `pick` produce Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Usa sentencias `return` explícitas (con una expresión final de respaldo para
plataformas no listadas), o eleva el predicado a una expresión `if` cuando las
ramas son valores:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Dentro de bloques `implement`, condiciona directamente las definiciones de
métodos por plataforma:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Un cuerpo excluido se descarta antes de la verificación de tipos, por lo que
puede usar importaciones e intrínsecos específicos de su plataforma destino.
Cualquier importación necesaria solo para un bloque condicionado debe llevar el
`@cfg(...)` correspondiente.

### Auxiliares de serialización {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validación {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Documentación {#documentation}

Los comentarios `///` se desazucaran a `@doc("...")`. Adjunta `@doc("...")`
explícitamente cuando generes documentación mediante programa.

### Extracción de programas {#program-extraction}

```verum
// Extrae una prueba constructiva como código ejecutable (objetivo Verum predeterminado).
@extract
public fn double(n: Int) -> Int { n + n }

// Extrae hacia Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Vincula una especificación verificada a un intrínseco de ejecución sin perder
// la signatura superficial verificada por pruebas.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Consulta **[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**
y **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry#program-extraction)**.

## Objetivos de los atributos {#attribute-targets}

Cada atributo registrado especifica qué objetivos del AST puede anotar
(funciones, tipos, campos, variantes, bloques `implement`, protocolos, módulos,
bucles, sentencias, expresiones, parámetros o estáticos).

El compilador aplica las reglas de objetivos directamente:

- Aplicar `@repr(...)` a una función se **rechaza incondicionalmente** en
  `verum check`, `verum verify` y `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Otros desajustes de objetivo emiten `W0401`
  (`@name is not valid on <target>`), los nombres de atributos desconocidos
  emiten `W0400` (o `W0402` en modo de validación estricto), los conflictos
  emiten `W0402` y los atributos no repetibles duplicados emiten `W0403`.

Consulta **[Registro de atributos](/es/docs/reference/attribute-registry)** para
conocer los objetivos permitidos de cada atributo.

## Atributos personalizados {#custom-attributes}

Los manejadores en tiempo de compilación se escriben como declaraciones
`meta fn` usando los contextos meta estándar (`AstAccess`, `TypeInfo`,
`CompileDiag`, `Hygiene`), y se registran con `@derive_macro("Name")`,
`@tagged_literal("tag")` o `@interpolation_handler("name")`. Los atributos de
aviso también pueden inspeccionarse directamente mediante
`core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Valida `content` en tiempo de compilación y emite tokens mediante `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Consulta **[Metaprogramación](/es/docs/language/meta/overview)** y
**[Los cuatro tipos de macros](/es/docs/language/meta/macro-kinds)** para el
modelo completo de registro y expansión.

## Apilamiento {#stacking}

Múltiples atributos se apilan de arriba abajo sobre una declaración:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

El compilador valida cada atributo de la pila frente al elemento objetivo y
comprueba si existen conflictos y duplicados no repetibles.

---
sidebar_position: 18
title: Atributos
description: "Documentación de Verum: Atributos."
locale: "es"
canonicalId: "language/attributes"
canonicalSha256: "021c9356efed2a3c"
slug: "/es/docs/language/attributes"
---

# Atributos {#attributes}

Los atributos (escritos `@name` o `@name(args)`) son anotaciones procesadas
en tiempo de compilación. Cubren derivaciones, FFI, verificación, pistas de
optimización, pruebas, compilación condicional y macros personalizadas.

Esta página es una visión general. La lista exhaustiva se encuentra en el
**[Registro de atributos](/es/docs/reference/attribute-registry)**.

## Sintaxis {#syntax}

```verum
@derive(Clone)                             // sobre un tipo
@verify(thorough)                         // sobre una función
@cfg(feature = "gpu")                      // sobre cualquier elemento
@test                                      // marca una prueba
pub fn api_entry() { ... }
```

Formas:
- `@name` — simple.
- `@name(args)` — con argumentos.
- `@name[tokens]` — forma de árbol de tokens.
- `@name{block}` — forma delimitada por llaves.

Los atributos se adjuntan al elemento **siguiente**. Los atributos internos
(que se adjuntan al elemento contenedor) usan `#!` — poco frecuentes en Verum.

## Familias comunes de atributos {#common-attribute-families}

### Derivaciones — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, Debug, Eq, Hash, Serialize, Deserialize)
type Config is { ... }
```

Cada derivación es una macro procedimental bajo `core.derives`.

### Disposición en memoria — `@repr` {#layout-repr}

```verum
@repr(C)           type CStruct   is { ... };   // disposición compatible con C
@repr(transparent) type Wrapper   is (Inner);   // transparente de un solo campo
@repr(align(16))   type Aligned   is { ... };   // fuerza alineamiento
@repr(packed)      type Packed    is { ... };   // sin relleno (padding)
```

### Verificación — `@verify` {#verification-verify}

```verum
@verify(runtime)      // solo aserciones
@verify(static)       // flujo de datos + CBGR (predeterminado)
@verify(formal)       // verificación formal (recomendado)
@verify(fast)         // tiempo de espera corto; puede rendirse en objetivos difíciles
@verify(thorough)     // compite múltiples estrategias en paralelo
@verify(certified)    // validación cruzada + certificado de prueba exportable
@verify(synthesize)   // sintetiza un término a partir de la especificación
```

La estrategia controla **qué tipo de garantía** deseas; el subsistema
solucionador elige **qué backend** descarga la obligación
(adaptador único o cartera) mediante el enrutador de capacidades.

**Semántica de estrategias:**

| Estrategia | ¿SMT? | Multiplicador de tiempo de espera | Validación cruzada | Export. cert. | Cuándo usarla |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | desarrollo / depuración, aceptar costo en ejecución. |
| `static` | — | n/a | — | — | comprobaciones estructurales / solo CBGR. |
| `formal` | ✓ | 1× | — | — | predeterminado para obligaciones de refinamiento. |
| `fast` | ✓ | 0.3× | — | — | IDE / al escribir, aceptar cobertura parcial. |
| `thorough` | ✓ | 2× | cartera | — | compilaciones release, sin presión de tiempo. |
| `certified` | ✓ | 3× | cartera + reproducción en núcleo | ✓ | entrega de pruebas como artefactos. |
| `synthesize` | ✓ | 5× | — | — | derivar cuerpos de función a partir de especificaciones. |

Los controles del lado del solucionador (tiempos de espera, límites de memoria, estrategia de cuantificadores,
caché, etc.) residen en el manifiesto bajo `[verify.solver]` y
en el manual del operador en
**[verificación → ajuste del solucionador](/es/docs/verification/solver-tuning)**.

El enrutador de capacidades (clase de teoría → backend) está documentado en
**[verificación → enrutamiento SMT](/es/docs/verification/smt-routing)**.

**Precedencia** (de mayor a menor, cuando múltiples fuentes establecen una
política de verificación):

1. Bandera de CLI (`verum verify --strategy thorough`).
2. `[verify.profiles.<name>]` si se establece `--verify-profile <name>`.
3. `[verify.modules."<path>"]` para funciones en ese subárbol de módulos.
4. Atributo `@verify(<strategy>)` en la función.
5. `[verify].default_strategy` de nivel superior.
6. Predeterminado integrado (`formal`).

**Anulación por función:**

```verum
@verify(certified)
@verify(timeout = 60_000)         // anula el multiplicador de tiempo de espera por estrategia
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... cuerpo de prueba formal ...
}
```

El parámetro de nivel de fase `VerificationConfig.mode` (definido en `[verify]`)
actúa como respaldo para funciones **no** anotadas:

| `[verify].mode` | Efecto sobre `fn` sin `@verify` |
|---|---|
| `runtime` | omite SMT por completo (equivalente a `@verify(runtime)`) |
| `auto` | procede con SMT (equivalente al `formal` predeterminado) |
| `proof` | (reservado — futuro enrutamiento de reproducción en núcleo) |

### Determinismo — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // advertencia si el llamado no es determinista (predeterminado)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // error si el llamado no es determinista
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` es un **contrato vinculante de determinismo en punto flotante**.
Fija la función a una semántica de punto flotante reproducible bit a bit
en toda implementación conforme:

1. **Modo de redondeo** — redondeo al par más cercano (*round-to-nearest-even*). El cuerpo no puede abrir un
   ámbito `with_rounding(...)`.
2. **Sin contracción FMA** — la generación de código emite `mul + add` separados incluso
   en hardware con FMA nativo. Dos redondeos, no uno.
3. **Restricción de libm** — las llamadas a la `libm` de ejecución se limitan al
   subconjunto canónico [`core.math.ieee754_deterministic`](/es/docs/stdlib/math)
   (trascendentales con redondeo correcto derivados de CORE-MATH).
   La `libm` del sistema (donde glibc y macOS-libm difieren en el último bit en
   `sin/cos/exp/log`) se señala con diagnósticos.

La propiedad *se propaga*: un cuerpo `@deterministic_fp` que llama a una
función no determinista en punto flotante emite un diagnóstico en el sitio de llamada —
**advertencia** bajo rigor predeterminado (facilita la adopción incremental),
**error estricto** bajo `(strict)` (la ruta de consenso / núcleo).

#### Por qué existe esto y no `@pure` {#why-this-exists-not-pure}

`@pure` (y la forma de palabra clave de primera clase `pure fn`) afirma la ausencia de
efectos secundarios — la propiedad ortogonal Pure del conjunto
`verum_types::computational_properties`. El determinismo de punto flotante es una
propiedad *distinta*: una función puede ser pura pero no determinista
(usa FMA, `sin` de glibc) o no pura pero determinista (registra trazas, pero
solo mediante el subconjunto determinista de libm). Dos atributos, dos ejes.

#### Cuándo usarlo {#when-to-use-it}

| Ruta | Recomendación |
|---|---|
| Cálculo de hash de bloque / raíz de estado en consenso | `@deterministic_fp(strict)` |
| Paso CPTP / lindbladiano sobre matrices de densidad de holones | `@deterministic_fp(strict)` |
| Generación de polinomios de traza STARK / Halo2 | `@deterministic_fp(strict)` |
| Núcleo numérico de compilación reproducible | `@deterministic_fp(strict)` |
| Renderizado de UI limitado por rendimiento, bucles críticos de simulación | dejar sin anotar (libm del sistema + FMA bienvenidos) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(...) -> ...;
```

### Optimización — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { ... }

@cold
fn error_path() { ... }

@vectorize(lanes = 8)
fn sum(xs: &[Float]) -> Float { ... }

@unroll(factor = 4)
fn process(xs: &[Int]) { for x in xs { ... } }
```

### Pruebas — `@test`, `@bench` {#testing-test-bench}

```verum
@test
fn foo_works() { ... }

@test(property)
fn sort_is_idempotent(xs: List<Int>) { ... }

@bench
fn throughput_bench(c: &mut Criterion) { ... }
```

### Compilación condicional — `@cfg` {#conditional-compilation-cfg}

Las condiciones apiladas en una declaración deben cumplirse todas. Una condición en un caso
de tipo suma controla si el caso existe. Una condición en un campo con nombre de
carga útil controla los campos disponibles para constructores y patrones.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

En macOS, `Data` tiene un campo y `Darwin` está disponible. En Windows,
`Data` también tiene `extra`, y `ArmWindows` está disponible en AArch64.

`@cfg` no se limita a declaraciones. También controla un **bloque de
sentencias**, un **método dentro de un bloque `implement`**, y puede leerse
como un **valor `Bool`**:

```verum
fn tune() {
    // Bloque de sentencias: los bloques excluidos no se compilan NI se
    // verifican en tipos, por lo que pueden referenciar nombres exclusivos de la plataforma.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Posición de valor: el propio valor de verdad del predicado.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Un bloque condicionado es una **sentencia**, y ese es el único lugar donde ambos roles
resultan fáciles de confundir. Una sentencia no produce valor, por lo que una cadena de bloques `@cfg`
no puede ser el resultado de una función — la función llega al final y
produce `Unit`:

```verum
// INCORRECTO — el cuerpo son dos sentencias, por lo que `pick` devuelve Unit y el
// tipo declarado nunca se satisface. El diagnóstico recae sobre la
// firma, no sobre ninguno de los bloques.
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Exprésalo con `return`, lo que mantiene intacta la estructura por plataforma:

```verum
fn pick() -> Text {
    @cfg(target_os = "windows")      { return ";"; }
    @cfg(not(target_os = "windows")) { return ":"; }
}
```

o, cuando las plataformas difieren solo en un valor, eleva el predicado a una
expresión y mantén una única salida:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}
```

Prefiere la segunda forma cuando las ramas son valores y la primera cuando son
procedimientos — un cuerpo de `@asm` o sentencias de llamadas al sistema ya es un bloque
de sentencias, y condicionarlo no necesita nada más.

La forma con `return` también conlleva la respuesta a la pregunta que plantea: qué
ocurre en un objetivo que ninguna rama nombra. Nada obliga a que las ramas sean exhaustivas,
así que dale a la función una expresión final simple como caso general y deja las ramas
condicionadas como excepciones:

```verum
fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }

    // Cualquier otro objetivo — este es el valor de la función cuando ninguna rama se ejecutó.
    4096
}
```

Una función escrita así es total por construcción: añadir una cuarta
plataforma no puede convertirla silenciosamente en un muñón que devuelva `Unit`, porque el
final siempre está ahí. Úsalo siempre que exista un valor predeterminado sensato — y
cuando no exista, la ausencia debe ser explícita, no un cuerpo que termina en silencio
después de la última rama.

```verum
implement UnixStream {
    // Un cuerpo por plataforma bajo un único nombre — este es el modismo,
    // no un rodeo. Exactamente uno sobrevive para un objetivo dado.
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Un cuerpo excluido se **descarta**, no solo se omite en tiempo de ejecución: nunca
se verifica en tipos, por lo que puede usar importaciones e intrínsecas que existen únicamente
en su propio objetivo — que es lo que hace utilizable el modismo de método por plataforma.
A la inversa, un nombre que un bloque necesita debe estar condicionado de la misma
forma que el bloque; una importación condicionada para una plataforma y usada sin resguardo es
un error en todas las demás.

### Auxiliares de serialización {#serialisation-helpers}

```verum
@derive(Serialize, Deserialize)
type Message is {
    @serialize(rename = "user_id", skip_if_null)
    id: Maybe<Int>,
    payload: Bytes,
};
```

### Validación {#validation}

```verum
type User is {
    @validate(min = 1, max = 120)
    age: Int,
    @validate(matches = rx#"^[a-z0-9]+$")
    username: Text,
};
```

### Documentación {#documentation}

Los comentarios `///` son azúcar sintáctico de `@doc("...")`. Adjunta cadenas de documentación
explícitamente mediante `@doc("...")` al generar documentación programáticamente.

### Extracción de programas {#program-extraction}

```verum
// Extrae una prueba constructiva como código ejecutable (objetivo Verum predeterminado).
@extract
public fn double(n: Int) -> Int { n + n }

// Extrae a Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Vincula una especificación verificada a una intrínseca de ejecución sin perder
// la firma superficial comprobada por prueba.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Consulta **[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**
para la guía completa y **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry#program-extraction)**
para la tabla por atributo.

## Objetivos de atributos {#attribute-targets}

Cada atributo declara en qué posiciones sintácticas puede aparecer —
esa es la intención de diseño, y actualmente no se cumple tal como se probó.
Se probó `@repr(C)` aplicado directamente a una función (`@repr(C) fn f() {}`)
tanto con `verum check` como con `verum verify`: ninguno lo rechazó,
ambos informaron la función como demostrada/limpia. **La transcripción que
estaba aquí se eliminó en lugar de corregirse** — la validación de objetivos de
atributos para `@repr(C)` sobre una función no la rechaza actualmente,
por lo que una transcripción de «error de compilación» tergiversaría lo que realmente
ocurre. Si esto se aplica para otros atributos mal ubicados es algo
no probado.

Consulta **[Registro de atributos](/es/docs/reference/attribute-registry)** para
la lista completa de objetivos y semántica.

## Atributos personalizados {#custom-attributes}

Los atributos definidos por el usuario son macros procedimentales (consulta
**[Metaprogramación](/es/docs/language/meta/overview)**):

```verum
@meta_macro
meta fn benchmark(f: quote) -> quote {
    quote {
        ${f}
        @test
        fn ${f.name}_bench() {
            let start = Time.now();
            ${f.name}();
            print(f"${f.name} took {start.elapsed()}");
        }
    }
}

@benchmark
fn hot_path() { ... }
```

## Apilamiento {#stacking}

Múltiples atributos se apilan de arriba abajo:

```verum
@cfg(feature = "gpu")
@derive(Debug, Clone)
@verify(thorough)
pub fn gpu_entry() { ... }
```

El compilador los aplica en el orden declarado.

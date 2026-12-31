---
sidebar_position: 5
title: Intrínsecos
description: "Intrínsecos del compilador: aritmética, operaciones bit a bit, punto flotante, memoria, operaciones atómicas, tensores, GPU, tiempo de ejecución y operaciones de hardware de bajo nivel."
status: partial
status_detail: "La cobertura de conformidad en intérprete y nativo abarca los intrínsecos arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor y gpu, con brechas documentadas por submódulo en AOT de nivel 1 bajo seguimiento en INVENTORY.md."
locale: "es"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/es/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrínsecos del compilador {#core-intrinsics-compiler-intrinsics}

El puente proporcionado por el compilador entre el código Verum y las operaciones
de la CPU y del tiempo de ejecución. Los módulos de nivel superior de la biblioteca estándar envuelven estas funciones con API seguras;
esta página enumera la superficie sin procesar para autores de tiempos de ejecución, desarrolladores
de controladores y especialistas en microoptimización.

## Prefiere las API de alto nivel de la biblioteca estándar {#prefer-high-level-apis}

La mayoría del código de aplicación debería importar los envoltorios seguros de alto nivel en lugar de llamar directamente a `core.intrinsics.*`:

| Área de intrínsecos | Usa este módulo de alto nivel en su lugar |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Métodos inherentes en `Int`, `Float`, `UInt*`, `Int*` en [`core.base`](./base) |
| `float` (trigonometría elemental, exp, sqrt, redondeo) | [`core.math`](./math) |
| `atomic` (cargas, escrituras, CAS, barreras) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` en [`core.sync`](./sync) |
| `memory` (asignación, copia, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` en [`core.base`](./base) y [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` y [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) y [`core.runtime`](./runtime) |

## Elegir un grupo de intrínsecos {#choosing-an-intrinsic-group}

Use esta tabla de decisión al implementar primitivas de bajo nivel para el tiempo de ejecución, asignadores o el núcleo que no puedan expresarse mediante los envoltorios de alto nivel de la biblioteca estándar:

| Tarea | Submódulo de intrínsecos | Anillo | Notas |
| --- | --- | --- | --- |
| Aritmética entera verificada, modular, saturante o de ampliación | `core.intrinsics.arithmetic` | Ring 0 | Primitivas con precisión de ancho que respaldan las operaciones inherentes de `Int`/`UInt*` |
| Desplazamientos, rotaciones, desplazamientos en embudo, `clz`/`ctz`/`popcnt`, intercambios de bytes | `core.intrinsics.bitwise` | Ring 0 | Deterministas en Nivel 0 y Nivel 1 |
| Redondeo IEEE 754, FMA/FMS, clasificación y reinterpretación de bits | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Prefiera `core.math` para matemática escalar portable |
| Cargas y escrituras sin bloqueos, CAS, operaciones RMW, barreras de memoria y compilador | `core.intrinsics.atomic` | Ring 0 | Prefiera `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Copias con punteros sin procesar, `uninit`/`zeroed`, bloques volátiles y operaciones sin procesar sobre porciones | `core.intrinsics.memory` | Ring 0 | Preservan testigos de disposición; prefiera los envoltorios seguros de `core.mem` |
| Disposición de tipos en tiempo de compilación (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Propiedades de disposición pertenecientes a la declaración |
| Pistas de salto, trampas, `catch_unwind`, metadatos de destino y `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG del SO y límites de desenrollado |
| Carriles vectoriales, operaciones tensoriales opacas y núcleos de dispositivo/flujo GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Prefiera `core.simd` y `core.math.tensor` |
| Ganchos directos de ABI del tiempo de ejecución (async, CBGR, memoria sin procesar, sync, TLS, scripting) | `core.intrinsics.runtime.*` | Ring 0 | Frontera interna del tiempo de ejecución; use `core.async`/`core.runtime`/`core.sys` |
| Registros específicos de arquitectura, características de CPU y operaciones de núcleo y MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` y `kernel` son `@llvm_only`; `mmio` se ejecuta en ambos niveles |

## Inicio rápido {#quick-start}

Invoca directamente la aritmética verificada, el conteo de bits exacto por ancho y las propiedades de disposición de tipos determinadas por su declaración:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Capas de anillos: Ring 0 frente a Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Subárbol | Anillo | Motivo |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cohesivo)** | Primitivas principales reconocidas por el compilador mutuamente dependientes con `core.base` (`Maybe`, `Result`) y `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cohesivo)** | La detección de características de hardware (`lowlevel.aarch64`) lee `core.sys.linux.auxv`, y `core.sys` se construye directamente sobre estos intrínsecos. |

| Categoría | Módulo / Archivos | Función |
|---|---|---|
| [Aritmética](#arithmetic) | `arithmetic.vr` | Aritmética entera/numérica verificada, modular (wrapping), saturante, con informe de desbordamiento y ancha |
| [Operaciones bit a bit](#bitwise) | `bitwise.vr` | Manipulación de bits, desplazamientos, rotaciones, desplazamientos en embudo, conteos de población/ceros, intercambios de bytes/bits |
| [Punto flotante](#float) | `float.vr` | Matemática elemental, redondeo, FMA/FMS, clasificación IEEE 754 y reinterpretación de bits |
| [Operaciones atómicas](#atomic) | `atomic.vr` | Cargas, escrituras, CAS, operaciones RMW genéricas y con ancho tipado, y barreras de memoria/compilador |
| [Memoria](#memory) | `memory.vr` | Copia en bloque/tipada, punteros sin procesar, porciones, `uninit`/`zeroed`, `list_storage_move`, bloques volátiles |
| [Información de tipos](#type-info) | `type_info.vr` | Propiedades de disposición en tiempo de compilación (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Conversión](#conversion) | `conversion.vr` | Conversiones numéricas, `bitcast`, conversiones de bytes por ordenamiento endian, códecs de bits IEEE 754 |
| [Control](#control) | `control.vr` | Pistas de salto (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG del SO |
| [Plataforma](#platform) | `platform.vr` | Consultas de destino (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Splat vectorial por carril, extracción/inserción, mezcla, aritmética, reducciones, máscaras |
| [Tensores](#tensor) | `tensor.vr` | Creación de tensores con manejadores opacos, forma, álgebra lineal, reducciones, convoluciones, normalización |
| [GPU](#gpu) | `gpu.vr` | Gestión de dispositivos, asignación, transferencias, flujos, eventos, captura de grafos, lanzamiento de núcleos |
| [Tiempo de ejecución](#runtime) | `runtime/*.vr` | ABI de tiempo de ejecución para ops asíncronas, CBGR, motor de E/S, memoria sin procesar, llamadas al sistema, scripting, sincronización, texto, nivel, tiempo, TLS |
| [Bajo nivel](#low-level) | `lowlevel/*.vr` | Intrínsecos de hardware específicos de arquitectura en Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Anotaciones que verá en las declaraciones de intrínsecos:
- `@intrinsic("…")` — vincula una declaración con una clave de intrínseco VBC registrada.
- `@llvm_only` — solo disponible al reducir a LLVM (no en el intérprete
  de VBC).
- `@inline(always)` — el compilador siempre integrará en línea.
- `@target_feature(enable = "…")` — requiere una característica específica de la CPU de destino.

---

## Claves de intrínsecos no registradas {#unimplemented-intrinsic-keys}

Una función declarada con una clave `@intrinsic` no registrada falla de forma
cerrada: al compilar código de usuario se emite una advertencia por la clave
desconocida, y al invocar la función se produce una trampa en tiempo de
ejecución que nombra la clave faltante en lugar de devolver un valor marcador.

Todas las claves de intrínsecos con espacio de nombres `verum.*` declaradas en
`core/` (`verum.io.write_stderr`, `verum.process.exit` y
`verum.x25519.scalar_mult`) están registradas en el registro VBC, por lo que no
quedan claves `verum.*` sin implementar en la biblioteca estándar. Las
primitivas criptográficas (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 y
esquemas poscuánticos), TLS 1.3, QUIC, HTTP/3, las operaciones deterministas de
punto flotante IEEE 754 (`core.math.ieee754_deterministic`), la identidad
SPIFFE, Kubernetes y los clientes de almacenes de secretos
(`core.security.secrets`) están implementados en Verum puro sobre primitivas
VBC registradas en lugar de intrínsecos de host sin implementar.

Las primitivas del lenguaje y de la biblioteca estándar se implementan
directamente como intrínsecos VBC registrados reducidos por el intérprete y el
backend nativo LLVM, sin capas intermedias C/C++ escritas por el proyecto. Se
aplican la selección de destino y las restricciones de nivel (por ejemplo, los
intrínsecos de hardware `@llvm_only` no están disponibles en el intérprete VBC).
Las [herramientas CLI](/es/docs/tooling/cli) informan los diagnósticos de
intrínsecos específicos para el destino seleccionado.

## Estado de conformidad por submódulo {#conformance-status-by-submodule}

Los estados siguen la [convención de estado](./status-convention.md), con
suites de conformidad bajo `core-tests/intrinsics/<module>/`.

| Submódulo | Estado | Suite de conformidad y notas |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — las operaciones enteras genéricas verificadas y saturantes respetan los anchos de operandos declarados; otras familias de operaciones requieren validación por separado. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — los desplazamientos, rotaciones, conteos de bits e intercambios principales están cubiertos; quedan regresiones parciales en seguimiento. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — las utilidades elementales, de redondeo (`roundeven`/`rint`/`nearbyint` mediante `RoundEvenF64`), de extremos (`minimum`/`maximum`) y de clasificación están cubiertas en ambos niveles; la negación polimórfica de punto flotante (`fneg`/`fms`) sigue limitada en el descenso AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — operaciones a nivel de valor y puente de punteros sin procesar; `uninit<T>()` y `zeroed<T>()` preservan los metadatos de disposición de almacenamiento declarada (`InitMemory`) a través de la instanciación genérica en ambos niveles. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — el conjunto del intérprete ejercita load/store/RMW/CAS/barreras; el manejo de la tupla `(observed, succeeded)` de comparación e intercambio en AOT y el almacenamiento atómico mediante punteros sin procesar respaldados por `List` siguen siendo parciales. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — las propiedades de tipos preservan los testigos de declaración en ambos niveles; `needs_drop<T>()` lee el plan de destrucción declarado y rechaza testigos incompletos. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — véase [limitaciones de conversión de bytes](#byte-conversion-limitations); la reinterpretación de bits de Float32 también tiene una limitación en AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — las pistas de salto, operaciones sin efecto y utilidades de aleatoriedad del SO pasan bajo el intérprete; la recuperación de cargas útiles de pánico con `catch_unwind` y el desempaquetado genérico de `expect<T>` bajo aritmética siguen limitados. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — metadatos de destino, capacidad atómica, consultas de características de CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — el intérprete ejecuta núcleos completos de CPU; AOT desciende el grupo principal y genera una trampa explícita en operaciones no soportadas. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` actualmente desciende a un respaldo escalar de un solo carril; `gpu` carece de conformidad completa de backend. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` funciona en ambos niveles; `x86_64`, `aarch64` y `kernel` son privilegiados/`@llvm_only` y no están disponibles en el intérprete. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — las suites puente de tiempo de ejecución que cubren consultas de nivel, relojes, memoria sin procesar, CBGR, futex/spinlock/barreras/waitgroup y ranuras TLS pasan bajo el intérprete. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — el puente de tiempo de ejecución de bajo nivel para UTF-8 y codificación de texto pasa las suites unitarias y de propiedades bajo el intérprete; rutas de integración seleccionadas siguen siendo parciales. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — los puentes intrínsecos de bajo nivel del motor de E/S y las llamadas al sistema del SO siguen sin verificarse. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — el intérprete cubre clasificación de resultados, `last_error_kind`, globales, combustible de entorno aislado y serialización de `List`; AOT sin gancho de compilador informa tipo de error `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — declaraciones ABI sin procesar; prefiera los envoltorios tipados en `core.async` y `core.sys`. |
| `mod` umbrellas | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — prefiera listas explícitas de reexportación en lugar de montajes comodín con llaves. |

Limitaciones transversales abiertas: desreferenciación de punteros sin procesar
bajo comprobaciones de Nivel 0, resolución no determinista de montajes con
comodín en módulos paraguas, cuerpos genéricos precompilados seleccionados de
intrínsecos fuera del conjunto aritmético, coerción de literales `Int` sin tipo
a parámetros `USize`/`ISize` en funciones libres precompiladas, selección de
rama de respaldo de `@cfg` en elementos `const`, y aislamiento de estado entre
pruebas en ejecuciones de intérprete con alta concurrencia.

---

## Aritmética {#arithmetic}

Aritmética genérica sobre `<T>` sin restricciones o `<T: Integer>`. Múltiples variantes cubren
semántica verificada / modular (wrapping) / saturante / con informe de desbordamiento.

Para argumentos enteros del mismo tipo, `checked_add`, `checked_sub`
y `checked_mul` devuelven `None` si el resultado exacto queda fuera del rango de ese
tipo. Las funciones correspondientes `saturating_add`, `saturating_sub` y
`saturating_mul` restringen el resultado al límite más cercano. Por ejemplo,
sumar 250 y 10 como `UInt8` da `None` para la suma verificada y
255 para la suma saturante. Con operandos `Int64`, las mismas llamadas
devuelven `Some(260)` y 260.

```verum
// Básicas
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Verificadas — devuelven Maybe<T>; None en desbordamiento
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Con informe de desbordamiento — devuelven (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Modulares (wrapping) — aritmética modular, sin desbordamiento
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturantes — restringen a T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Comparación
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Aritmética ancha
widening_mul<T: Integer>(a, b) -> (T, T)          // parte baja, parte alta
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilidades
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` devuelve las mitades baja y alta del producto sin signo en el
ancho entero declarado. `widening_mul_signed` interpreta ambos operandos como
valores con signo en complemento a dos de ese ancho. `carrying_add` y
`borrowing_sub` devuelven un acarreo o préstamo sin signo del mismo ancho, incluso
cuando los argumentos tienen un tipo con signo. Por ejemplo, multiplicar dos
valores `255_u8` produce `(1_u8, 254_u8)`. Las operaciones de palabra aceptan enteros
primitivos y sus alias transparentes mediante `core.base.protocols.Integer`.
Convertir un valor `UInt128` con `as T` utiliza el ancho y el signo del destino
cuando `T: Integer`. Por ejemplo, `254_u128` se convierte en `-2_i8` para `Int8` y `254_u8` para `UInt8`.
Los registros definidos por el usuario pueden proveer aritmética mediante protocolos de operadores como `Mul`.

Se proporcionan variantes de ancho específico (p. ej. `wrapping_add_u32`, `saturating_mul_u8`)
para evitar la instanciación genérica en rutas críticas.

### Condiciones de pánico en las formas con trampa {#panic-conditions-on-the-trapping-forms}

Las operaciones que no son `checked` / `wrapping` / `saturating`
entran en pánico con las entradas siguientes. Use la familia `checked_*` para recuperarse
sin entrar en pánico.

| Op | Entra en pánico con (entero con signo T) | Comportamiento flotante |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | desbordamiento / subdesbordamiento | IEEE 754 — satura a `±inf` |
| `div` | `b == 0`; **también** `T.MIN / -1` (el resultado matemático no es representable) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (el resultado matemático `\|T.MIN\|` no es representable) | invierte el signo / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (el par `T.MIN / -1` envuelve en lugar de entrar en pánico) | n/a |

`signum` es total: devuelve `-1` / `0` / `1` para enteros; para un NaN flotante
devuelve NaN. `add` / `sub` / `mul` sobre T sin signo son las
operaciones modulares ordinarias sobre anchos de bits y nunca entran en pánico por
desbordamiento.

### Estado de conformidad — aritmética (parcial) {#conformance-status-arithmetic-partial}

Conjunto: `core-tests/intrinsics/arithmetic/`.

**Cubierto bajo `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(más `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` y
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) y las variantes de ancho específico `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` y `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
envoltorios de comparación (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); y utilidades enteras
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Las operaciones sin
códigos de operación VBC dedicados (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
están implementadas directamente como cuerpos en Verum puro en
`core/intrinsics/arithmetic.vr`. Las declaraciones explícitas `mount X.{name}`
enlazan directamente el nombre del intrínseco montado sin colisionar con
sobrecargas no montadas. Las funciones libres genéricas `min`, `max` y `clamp`
se reducen mediante los intrínsecos de comparación genéricos (`le` / `ge`) para
lograr un ordenamiento exacto en tipos enteros y de punto flotante (equivalente
a `x.min(y)`, `x.max(y)` y `x.clamp(lo, hi)`).

**Limitación conocida:**

- **Despacho de llamadas anidadas:** las llamadas anidadas a intrínsecos genéricos como
  `mul(a, add(b, c))` pueden despachar erróneamente la llamada exterior. Prefiera
  las formas de operador (`==`, `<`, `+`, `*`, …) y los intrínsecos de ancho
  específico (`saturating_add_u32`, …) en expresiones genéricas anidadas.

---

## Operaciones bit a bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (aritm.)  lshr (lógico)  ashr (aritm.)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // desplazamiento en embudo

clz<T>(a) -> Int            // conteo de ceros iniciales
ctz<T>(a) -> Int            // conteo de ceros finales
popcnt<T>(a) -> Int         // conteo de bits activos
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Variantes con tamaño: `clz_u32`, `ctz_u64`, `popcnt_u64`, etc.

Todas las formas genéricas operan con un **ancho de 64 bits** (los valores enteros de VBC son i64 en
tiempo de ejecución — mismo modelo que en [aritmética](#arithmetic)). Las variantes de conteo `_u32`
respetan el ancho: `clz_u32` resta el margen del portador de 32 bits
(`clz64(x) - 32`) y `ctz_u32` establece un bit de guarda (`ctz64(x | 1<<32)`) para que una
palabra completamente en cero dé `32`, no `64`.

`byte_swap_bits` invierte el orden de los bits *dentro* de cada byte (las posiciones de los bytes
quedan intactas) — la identidad `byte_swap_bits = bswap ∘ bitreverse`. `ashr`
extiende el signo; `lshr` rellena con ceros; el `shr` sin prefijo es aritmético.

### Estado de conformidad — operaciones bit a bit (parcial) {#conformance-status-bitwise-complete}

Conjunto: `core-tests/intrinsics/bitwise/`. Tanto `verum test --interp` como
`verum test --aot` ejercitan la superficie pública de operaciones bit a bit, incluidas las leyes del
álgebra booleana (conmutatividad, asociatividad, De Morgan, distributividad,
idempotencia), los invariantes de manipulación de bits (involuciones, preservación de
`popcnt`, inverso de rotación), `clz_u32`/`ctz_u32` con precisión de ancho, los
desplazamientos lógicos y aritméticos a la derecha (`lshr`/`ashr`) y `byte_swap_bits`.
Regresiones seleccionadas siguen en seguimiento en el inventario de conformidad.

En modo de compilación AOT normal, el cog `core` de la biblioteca estándar se sirve desde
el archivo precompilado incrustado para que la generación de código nativo compile
únicamente las funciones alcanzables.

---

## Punto flotante {#float}

```verum
// Elementales
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Redondeo
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fusionadas
fma<T>(a, b, c) -> T       // a*b+c con un único redondeo
fms<T>(a, b, c) -> T       // a*b-c

// Signo / magnitud
copysign<T>(mag, sign) -> T
minnum / maxnum            // manejo de NaN según IEEE 754
minimum / maximum          // sensible a cero con signo
fmod / remquo              fabs / fneg

// Trigonometría
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hiperbólicas
sinh / cosh / tanh / asinh / acosh / atanh

// Clasificación
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Para `Float32` y `Float64`, `exp10(x)` calcula diez elevado a `x`. Ambos
ceros con signo dan uno. El infinito negativo da cero positivo y el infinito
positivo da infinito positivo.

`remquo(x, y)` devuelve el resto IEEE y un `Int`. Redondea el
cociente al entero más cercano, desempatando hacia el entero par.
El resultado entero conserva los siete bits bajos de la magnitud del cociente
con el signo del cociente. Un resto cero conserva el signo de `x`.
Una entrada NaN, un dividendo infinito o un divisor cero dan `(NaN, 0)`. Para un
dividendo finito y un divisor infinito, el resultado es `(x, 0)`.

### Operaciones de bits IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Modelo de tiempo de ejecución: los flotantes de VBC son **f64** IEEE (`Float32` se ensancha a f64 en tiempo de ejecución);
las formas genéricas son naturalmente f64 y `_f32`/`_f64` conservan su ancho. La mayoría de las
funciones despachan mediante un código de operación `MathExtended` (~2 ns).

### Estado de conformidad — punto flotante (parcial) {#conformance-status-float-partial}

Conjunto: `core-tests/intrinsics/float/`. Ambos niveles registran y reducen la
matemática elemental, el redondeo de mitad al par (`roundeven`, `rint`,
`nearbyint` mediante `MathSubOpcode::RoundEvenF64`), `trunc` (mediante
`trunc_f64`), extremos (`minimum`, `maximum`), predicados de clasificación
(`is_subnormal`, `is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`,
`hypot`, `cbrt`, `powi` y las constantes IEEE-754 (`epsilon`, `min_positive`,
`max_float`).

**Limitación conocida — solo AOT (el intérprete pasa):** la negación
polimórfica de punto flotante (`fneg`/`fms`) no niega flotantes en el descenso
AOT.

---

## Operaciones atómicas {#atomic}

`MemoryOrder` tiene cinco variantes: `Relaxed`, `Acquire`, `Release`, `AcqRel`
y `SeqCst`. Toda operación toma un ordenamiento explícito.

| Operación | Restricción genérica | Almacenamiento y resultado |
|---|---|---|
| `atomic_load` | `T: Atomic` | Lee `&T`, devuelve `T` |
| `atomic_store` | `T: Atomic` | Escribe un valor en `&mut T` |
| `atomic_xchg` | `T: Atomic` | Intercambia a través de `&mut T`, devuelve el valor anterior |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Compara e intercambia a través de `&mut T`, devuelve `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Actualiza a través de `&mut T`, devuelve el valor anterior |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Usa comparación con signo y devuelve el valor anterior |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Usa comparación sin signo y devuelve el valor anterior |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Realiza una actualización bit a bit y devuelve el valor anterior |

La operación de comparación e intercambio toma ordenamientos separados para éxito y fallo. La variante
débil puede fallar de forma espuria. `atomic_fence(order)` y `compiler_fence(order)`
proporcionan barreras sin un operando de almacenamiento.

`Atomic` e `Integer` son capacidades independientes: la aritmética entera incluye
valores de 128 bits, mientras que las implementaciones atómicas estándar cubren anchos escalares
de hasta 64 bits. `target_has_atomic<T>()` comprueba el soporte para el destino seleccionado;
una implementación de protocolo por sí sola no establece soporte del destino ni ausencia de bloqueos.

Las 11 operaciones RMW genéricas (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) tienen entradas directas en el registro
que preservan el ancho (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` y `atomic_cmpxchg_weak` aún apuntan mediante alias a operaciones VBC
de 64 bits, por lo que debe usar las primitivas explícitas de ancho específico para un
almacenamiento más estrecho. Las funciones genéricas de reenvío también pueden ser
rechazadas con `E312` mientras el verificador establece la procedencia de la referencia
almacenada. Estas limitaciones están en la ruta del envoltorio genérico, independientemente
de la consulta de capacidad del destino. Véase la
[implementación del despacho de intrínsecos](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitivas directas de VBC con ancho específico {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Tamaño de entero (ancho de puntero de la plataforma) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Cada intrínseco `atomic_cas_*` devuelve `(T, Bool)` — `(observed_value, succeeded)`:
en caso de éxito `observed == expected` y se instala `desired` (`succeeded == true`);
en caso de fallo `observed` es el valor actual de la celda y la celda permanece
intacta (`succeeded == false`). Las constantes `ORDERING_*` forman la
escala de intensidad `UInt8` (`Relaxed` = `0` … `SeqCst` = `4`) que consumen los intrínsecos tipados
por ancho; el tipo algebraico `MemoryOrder` es la superficie tipada sobre ellas.

### Estado de conformidad — operaciones atómicas (parcial) {#conformance-status-atomic-partial}

Conjunto: `core-tests/intrinsics/atomic/`. Las pruebas de conformidad de un solo hilo
verifican la semántica de valores (resultado de lectura-modificación-escritura y valor
previo devuelto) para load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
comparación e intercambio y barreras bajo el intérprete. Las operaciones atómicas de
carga, escritura, comparación e intercambio y RMW también funcionan de forma uniforme a
través de límites de llamada tanto en registros escalares locales expuestos como en
campos de registros en el Nivel 0 y el Nivel 1, rechazando limpiamente antes del acceso
a memoria los soportes incompatibles (encabezados de objetos gestionados del montón,
anchos escalares discordantes, direcciones retiradas de registros expuestos, operandos
no enteros y escrituras a través de préstamos de solo lectura).

**Limitaciones conocidas — solo AOT:** las pruebas operativas que ejecutan operaciones
atómicas mediante un puntero sin procesar obtenido de `List.as_mut_ptr()`
fallan en AOT (incluidos `store` y `load` simples) debido a la ruta de
almacenamiento de punteros sin procesar respaldada por `List` en AOT, y no a
las instrucciones atómicas en sí. El tipo `MemoryOrder`, las constantes
`ORDERING_*` y las barreras pasan en ambos niveles. La semántica de
ordenamiento entre hilos pertenece a un conjunto de concurrencia (fuera de
alcance aquí).

---

## Memoria {#memory}

```verum
// En bloque
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Tipadas
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // comportamiento indefinido si se solapan
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // fuga intencional, sin destructor
transmute<S, D>(value: S) -> D                    // reinterpretar bits

// Punteros
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Porciones (inseguro)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Inicialización sin procesar
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operaciones de un solo registro de core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operaciones de bloque inseguras y de almacenamiento de listas de core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Auxiliares relacionados: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Conversión a referencia
ptr_to_ref<T>(p: *const T) -> &T                   // comportamiento indefinido si es nulo
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Una porción sin procesar sobre `*const Byte` lee bytes contiguos comenzando en la dirección
suministrada. Para escribir bytes en el sitio, suministre un `*mut Byte` a
`slice_from_raw_parts_mut`. La longitud cuenta elementos. Cuando el propietario es un
`List<Byte>`, utilice su método `as_slice()` o `as_mut_slice()` para que la vista
conserve la disposición de almacenamiento de la lista.

`list_storage_move` mueve `count` ranuras de elementos dentro de una lista prestada
de forma exclusiva y devuelve `()`. Ambos rangos deben caber dentro de la capacidad
de la lista y pueden solaparse. La operación deja la longitud sin cambios y
no ejecuta clonaciones ni destrucciones de elementos. Quien llama debe rastrear qué ranuras
permanecen inicializadas y garantizar que cada valor activo se destruya exactamente una vez. Mover una
referencia entre ranuras preserva su tiempo de vida original.

Las llamadas directas `@intrinsic("replace", slot, replacement)` siguen el mismo contrato
verificado de escritura en ranura que `core.base.memory.replace`: el comprobador de tipos
verifica la aridad, exige una referencia mutable exclusiva a la ranura, comprueba el tipo
del reemplazo, aplica las reglas de préstamos en llamadas y consumo afín, rechaza escapes
de referencias verificadas, preserva el rastreo de origen de la carga útil anterior en el
valor devuelto y conserva la procedencia de escritura de préstamos almacenados en la ranura
de destino.

### Seguimiento de la inicialización {#tracking-initialization}

Utilice `Maybe<T>` cuando necesite comprobar si una ranura contiene un valor.
`is_some()` comprueba la variante sin leer el almacenamiento sin procesar. `replace(value)`
almacena `Some(value)` y devuelve la opción anterior. `take()` devuelve la
opción actual y deja `None`. Cero es una carga útil válida.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

En `core.intrinsics.memory`, las funciones inseguras `uninit<T>()` y
`zeroed<T>()` devuelven `T` directamente y preservan la disposición de
almacenamiento declarada de `T` (`InitMemory`) a través de la instanciación
genérica en ambos niveles de ejecución. Inicialice el almacenamiento procedente
de `uninit<T>()` antes de leerlo o destruirlo. Utilice el resultado de
`zeroed<T>()` como valor únicamente cuando el patrón de bits todo en ceros sea
válido para `T`.

Para la inicialización manual, `core.base.memory.MaybeUninit<T>` envuelve un
único `T` sin etiqueta de inicialización. Rastree usted mismo las escrituras exitosas,
incluidas las escrituras a través de `as_mut_ptr()`. Llame a `assume_init()`,
`assume_init_ref()` o `assume_init_mut()` solo después de establecer que la
ranura contiene un `T` válido. Una referencia sin procesar no puede establecer ese hecho.

El método `write(value)` del envoltorio sobrescribe la ranura sin destruir la carga
útil anterior. Destruir el envoltorio también omite el destructor de la carga útil. Antes de
reutilizar o liberar el almacenamiento, mueva hacia fuera o destruya cualquier valor activo exactamente una vez.

### Memoria sin procesar y alineación {#raw-memory-and-alignment}

Utilice `ptr_is_aligned<T>` para comprobar la dirección frente a `T.alignment`. Esta
comprobación no lee el valor ni establece que la dirección esté activa.
Utilice `ptr_read_unaligned<T>` o `ptr_write_unaligned<T>` para un valor en una
dirección que pueda carecer de la alineación natural de `T`. Quien llama requiere
una región activa, legible o escribible, que cubra el valor completo. Un valor
leído desde el almacenamiento debe tener una representación válida para su tipo declarado.
Llame a `volatile_copy` y `volatile_set` dentro de un bloque `unsafe`. El conteo está en
elementos. Suministre un entero concreto de ancho de 8, 16, 32 o 64 bits, `Float32`,
`Float64`, `Bool` o `Char`. Un parámetro de tipo abierto o un registro del mismo
tamaño no puede establecer el tipo de elemento.

Para un conteo distinto de cero, proporcione punteros alineados y suficiente espacio escribible
en el destino. Una copia también necesita elementos de origen inicializados y legibles.
Se permiten rangos solapados. Una autocopia realiza cada lectura y escritura
volátil. Un conteo de cero permite punteros nulos. El acceso volátil no proporciona
atomicidad ni sincronización.

Una escritura sin procesar transfiere la propiedad de su argumento y omite el destructor
del contenido anterior. Libere primero cualquier propietario anterior. Después de leer un
valor afín de vuelta, consuma ese propietario una vez y trate los bytes antiguos como
no inicializados. Un registro con múltiples campos ocupa ranuras de valores de Verum
completas. Para un formato de transmisión externo, lea campos escalares individuales y tenga en cuenta
el orden de bytes explícitamente.

---

## Información de tipos {#type-info}

Utilice las propiedades de tipos para la disposición del almacenamiento y la identidad. Conservan los argumentos
de tipo exactos a través de llamadas genéricas y bytecode guardado.

| Propiedad | Resultado | Significado |
|----------|--------|---------|
| `T.size` | `Int` | Tamaño de almacenamiento declarado en bytes |
| `T.alignment` | `Int` | Alineación de almacenamiento requerida |
| `T.stride` | `Int` | Paso alineado entre elementos de arreglo |
| `T.bits` | `Int` | Tamaño de almacenamiento declarado en bits |
| `T.id` | `UInt64` | Identidad verificada dentro de un programa enlazado |
| `T.name` | `Text` | Nombre de diagnóstico del tipo completo |

Los tamaños provienen de la declaración resuelta, incluidos los alias y los argumentos
genéricos. La grafía de un tipo no establece su disposición. La falta de metadatos de
disposición es un error; no produce un tamaño de palabra de máquina predeterminado.

`T.id` identifica el tipo resuelto completo dentro de un programa enlazado.
Los alias comparten identidad con sus destinos; las declaraciones nominales y los argumentos
genéricos permanecen distintos. La implementación comprueba la clave completa antes de
aceptar un identificador compacto. Los testigos faltantes o una colisión producen un
error. Estos números no son esquemas persistentes ni identificadores entre compilaciones.
Véase [propiedades de tipos](/es/docs/language/type-properties#names-and-identifiers).

`T.name` resuelve alias e incluye propietarios nominales y argumentos genéricos.
Es texto de diagnóstico, no una clave única ni autorización para convertir un valor.
Los tipos invocables cuyo contrato computacional completo no esté disponible para VBC
y las proyecciones sin resolver se rechazan en lugar de recibir un nombre borrado.

`core.intrinsics.type_info` exporta dos consultas adicionales:

- `needs_drop<T>() -> Bool` informa si el plan de destrucción real perteneciente a la
  declaración realiza limpieza. La falta de evidencia de campo o destructor es
  un error. Un registro propio requiere limpieza incluso si sus campos son escalares.
- `min_align() -> USize` obtiene la alineación primitiva mínima a partir de la
  disposición de bytes declarada.


---

## Conversión {#conversion}

```verum
// Entero ↔ flotante
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Precisión
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Reinterpretación a nivel de bits
unsafe fn bitcast<S, D>(x: S) -> D   // escalares numéricos de igual ancho

// Disposiciones de bytes
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Ancho específico: entrada/salida Int, con arreglos de 2, 4 u 8 bytes
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Ordenamiento de bytes (endianness)
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Conveniencia
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Utilice `bitcast` dentro de un bloque `unsafe` para reinterpretar los bits de un
entero o un valor de punto flotante IEEE. Ambos argumentos de tipo deben resolverse a
escalares numéricos de igual ancho de bits. Una referencia, registro o manejador no puede
servir como escalar numérico solo porque su almacenamiento tenga el mismo tamaño.

Para los pares IEEE fijos, utilice `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
y `f64_from_bits`. El intérprete rechaza patrones NaN binary64 que
entrarían en conflicto con sus etiquetas de valor. En destinos little-endian, `to_le`
y `from_le` preservan el orden de los bytes y `to_be` y `from_be` lo invierten.

### Estado de conformidad — conversión (parcial) {#conformance-status-conversion-partial}

Conjunto: `core-tests/intrinsics/conversion/`.

El soporte de conversión de bytes depende de la declaración numérica seleccionada y del
backend de ejecución. Las declaraciones en
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
especifican formas de resultado; el productor seleccionado también determina su almacenamiento.

### Limitaciones de conversión de bytes {#byte-conversion-limitations}

Las comprobaciones ordinarias del intérprete en macOS arm64 verifican cada byte de salida para
estas formas:

| Llamada y enlace de resultado | Intérprete |
|---|---|
| `UInt64.to_be_bytes()`, tipo de resultado inferido | Los bytes esperados pasan, incluidas lecturas indexadas en un bucle. |
| `UInt64.to_be_bytes()` o `UInt64.to_le_bytes()`, resultado explícito `[Byte; 8]` | Los bytes esperados pasan. |
| Literal tipado `[Byte; 8]` | Los bytes esperados pasan. |
| `UInt16.to_be_bytes()` con `[Byte; 2]`, o `UInt32.to_be_bytes()` con `[Byte; 4]` | Los bytes esperados pasan. |

La validación AOT sigue siendo independiente. Controles enfocados de LLVM/JIT cubren
cuerpos numéricos seleccionados y almacenamiento de resultados de llamadas a arreglos, pero no establecen
programas AOT completos, conversiones inversas ni uso arbitrario en fronteras de función.
Los consumidores nativos con almacenamiento no demostrado conservan los
[rechazos de compilación documentados](/es/docs/architecture/codegen#storage-of-array-call-results).

Los arreglos de bytes de tamaño fijo no tienen una única disposición de almacenamiento universal. Funciones
seleccionadas con firmas de arreglo idénticas pueden devolver valores empaquetados o respaldados por
lista. Vincular un resultado a `[Byte; N]` no lo copia por sí mismo en un
búfer de bytes contiguo. Ni un tipo de retorno declarado ni una comprobación de elementos exitosa
establecen un puntero de bytes sin procesar seguro para FFI. Siga el
[contrato de búferes de bytes](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
para el productor y consumidor reales en el backend de destino.

[`Sha256.digest`](/es/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
también devuelve el resumen esperado para una entrada de respuesta conocida a través del intérprete
ordinario, incluida su conversión interna de longitud big-endian. Otros resúmenes
y la ejecución nativa de resúmenes necesitan su propia validación.

La reinterpretación de bits de Float32 tiene una limitación independiente en AOT:
`f32_to_bits` y `f32_from_bits` pueden devolver `0` en lugar del patrón de bits
esperado.

---

## Control {#control}

```verum
trap() -> !                         // abortar — «no debería ejecutarse»
unsafe fn unreachable() -> !         // pista de comportamiento indefinido
debugtrap()                          // punto de interrupción
nop()                                 // marcador de posición sin operación
unsafe fn assume(cond: Bool)          // pista para el optimizador
likely(cond: Bool) -> Bool            // pista de predicción de saltos
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // inmediato; sin desenrollado de pila
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG del sistema operativo
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` ejecuta una función de retorno de llamada síncrona y devuelve su valor en `Result.Ok`. Si captura un pánico, el error es un `IntrinsicPanicInfo`. Llame a `message()` para tomar prestado su texto y a `location()` para obtener un `IntrinsicSourceLocation` opcional prestado. Lea el sitio con `file()`, `line()`, `column()` y `offset()`. La entrada `panic_impl` suministra el archivo, la línea y la columna y registra un desplazamiento cero. [Pruebas de carga útil de pánico](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Estado de conformidad — control (sin verificar) {#conformance-status-control-value-surface-both-tiers}

Conjunto: `core-tests/intrinsics/control/` (`verum test --interp` y `--aot`).

Los intrínsecos de **pista de salto** son semánticamente transparentes — guían al
optimizador pero deben devolver su operando primario sin cambios: `likely(c)` /
`unlikely(c)` devuelven `c`, y `expect<T>(v, hint)` devuelve `v` (la pista es
solo informativa).

`likely`, `unlikely` y `expect` se reducen mediante el intrínseco registrado
`expect`, que devuelve su primer argumento sin cambios y trata el operando de
pista como meramente orientativo en ambos niveles de ejecución.

Las operaciones cubiertas incluyen la identidad de pista de salto (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` y pistas incrustadas en el flujo de control.

**Limitación conocida:** `expect<T>` genérico puede devolver una representación de valor
empaquetada cuyo uso aritmético (`acc + expect(i * i, 0)`) produce un resultado
incorrecto; las pistas no genéricas `likely` y `unlikely` no se ven afectadas.

Las pruebas de carga útil de pánico cubren la finalización normal de la función de retorno de llamada y la recuperación de un pánico localizado en el intérprete, incluida la ejecución desde bytecode serializado. La cobertura de operaciones divergentes y de precarga sigue siendo parcial.

---

## Plataforma {#platform}

Las constantes de destino y modo de compilación utilizan la configuración de compilación seleccionada.
`is_debug()` sigue su indicador de aserciones de depuración; `is_release()` es su complemento.
Estas consultas describen el destino, no la máquina que ejecuta el compilador.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // codificación compacta, véase platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // instrucción pause / yield
```

En x86_64, `rdtscp()` lee el contador de marca de tiempo y `IA32_TSC_AUX`
juntos. El sistema operativo elige el valor auxiliar. Puede tener un
significado diferente al de un identificador de procesador. La ejecución requiere permiso para usar
CPUID y leer el contador, y falla en una CPU sin RDTSCP. Esta operación
no proporciona una barrera de memoria completa ni sincronización entre núcleos.

`target_has_atomic<T>()` informa el soporte de almacenamiento atómico para un tipo entero,
booleano o de puntero declarado, incluidos los alias. Combina el límite de ancho atómico
del backend seleccionado con los anchos implementados por VBC. Un tamaño igual no convierte
a un registro en atómico; los argumentos de tipo sin resolver se rechazan. El bytecode genérico conserva
el testigo de tipo y lo evalúa contra el destino de ejecución.

`target_has_feature(feature: Text)` comprueba el catálogo de características de CPU seleccionado por
nombre exacto. Los nombres deshabilitados y desconocidos devuelven `false`; los metadatos de destino
no disponibles son un error. Las opciones de CPU y características gobiernan tanto las consultas como la
generación de código nativo. Los nombres de CPU inválidos y los interruptores de características se rechazan.

El soporte de almacenamiento atómico sigue el modelo de ejecución del destino; no promete
hilos con memoria compartida. Por ejemplo, WebAssembly puede soportar operaciones de almacenamiento
atómico en su modelo de un solo hilo sin la característica de CPU `atomics`. Utilice
la consulta de características cuando esa distinción importe. Estas funciones no extienden
los predicados `@cfg` soportados. Los integradores independientes de VBC deben suministrar las capacidades
del destino explícitamente; las capacidades faltantes nunca se convierten en una respuesta estimada.

---

## SIMD {#simd}

Primitivas a nivel de carril (`core/intrinsics/simd.vr`). La API de nivel superior reside en
[`simd`](/es/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Reducciones horizontales
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Aritmética elemento a elemento
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Comparaciones y selección con máscara
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Operaciones bit a bit y de desplazamiento
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensores {#tensor}

Cómputo de tensores en tiempo de ejecución sobre **manejadores opacos** (`Int`
en la superficie). Respalda a `math.tensor` y la pila de diferenciación
automática. El intérprete ejecuta núcleos de CPU
(`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
incluidos); el Nivel 1 desciende directamente a LLVM IR sin capas intermedias
C/C++.

**Contrato de transmisión y codificación de subcódigos de operación.** Todo
intrínseco de tensores emite `Opcode::TensorExtended` (`0xFC`) con operandos
`[dst][mode?][arg-registers…]` — todos los valores llegan en registros, nunca
como inmediatos en línea, y la envoltura de bytes de operandos (no las lecturas
de la rama) hace avanzar el flujo de instrucciones. Esta es la única autoridad
compartida por el emisor, las ramas del intérprete y la reducción AOT. Dentro
de `TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` tiene asignado el subcódigo **`0xB9`**.
- El byte de subcódigo **`0xFF`** está reservado permanentemente como
  `TENSOR_EXT_ESCAPE_SUB_OP` para envolturas de escape extendidas
  `TensorExtSubOpcode`
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` es permanentemente `None`, lo que
  garantiza que los operandos de `BatchNorm` no puedan colisionar con las
  envolturas de escape.

### Tipos de datos de elementos (constantes `DTYPE_*`) {#element-dtypes-dtype-constants}

Pase estas constantes a `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — reflejan la codificación de bytes `DType` en tiempo de ejecución:

| Constante | Id | | Constante | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Las lecturas (`tensor_get_scalar → Float`) y escrituras (`tensor_set_scalar`,
rellenos, copias `from_slice`) **convierten el tipo de datos** en ambas
direcciones, incluidos los tensores F32 y enteros. La asignación nativa de
tensores, la inicialización desde slices y la liberación (`verum_tensor_free`)
calculan el tamaño en bytes del búfer de respaldo a partir del `dtype` `u8`
almacenado en la cabecera del tensor (`16` bytes por elemento para
`DTYPE_COMPLEX128` y `8` bytes por elemento para los tipos escalares), de modo
que los anchos de asignación y liberación siempre coinciden.

### Tablas de códigos de operación {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensor Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 reduce todo).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Los valores de byte están definidos por `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` y `CompareOp` en las definiciones de instrucciones de VBC.

### Superficie por grupo {#surface-by-group}

```verum
// Creación                         // Fábricas
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Forma                            // Indexación
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List de manejadores
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List de manejadores
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Elemento a elemento                // Álgebra lineal
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Reducciones                      // Normalización
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // por carril
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE estable
tensor_argmax(t, axis)  // → TENSOR de índices I64 (axis<0 ⇒ global plano)
tensor_topk(t, k, axis) // → tensor de VALORES, ordenado desc.
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Convoluciones (relleno válido, paso 1)
tensor_conv(input, kernel)     // operandos 1-D envueltos automáticamente a NCHW
tensor_conv2d(input, kernel)   // entrada NCHW, núcleo OIHW

// Avanzadas
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Contratos de salida única {#single-output-contracts}

La superficie `.vr` devuelve UN manejador, por lo que cada descomposición devuelve
su **factor primario** documentado: `tensor_qr → Q`,
`tensor_svd → valores singulares`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → valores propios`, `tensor_topk → valores`,
`tensor_split → handle` (que devuelve un manejador a la lista dividida). Las tuplas de retorno multifactor
no se exponen a través de esta superficie de manejadores sin procesar; utilice
las descomposiciones de `core.math.linalg` cuando necesite todos los factores.

### Contrato por nivel {#tier-contract}

* **Intérprete (Nivel 0)** — superficie completa, núcleos de CPU;
  conformidad: `core-tests/intrinsics/tensor`.
* **AOT (Nivel 1)** — el grupo principal (`new`/`fill`/`from_slice`/
  acceso a elementos/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) desciende a cuerpos de IR nativos; cualquier
  otra operación desciende a una trampa en tiempo de ejecución que nombra la
  operación no soportada en lugar de a una función externa sin definir, de
  modo que una operación no soportada falla en el sitio de llamada en vez de
  hacerlo en el enlazado. `reduce` y `softmax` que respetan el eje se
  encuentran entre las operaciones sin descenso de Nivel 1.

### Limitaciones conocidas {#open-defects}

| Limitación | Qué significa para usted |
|---|---|
| La difusión (broadcasting) no devuelve nada para una fila repetida contra una matriz | Expanda el operando explícitamente antes de la operación. |
| `det` y `trace` responden a través del canal de valores incorrecto | Sus resultados no son utilizables; calcúlelos a partir de una factorización en su lugar. |
| La reducción y softmax ignoran `axis` cuando se compilan anticipadamente (AOT) | Reducen sobre todo el tensor. Bajo el intérprete sí se respeta `axis`. |
| Los tensores carecen de reclamación automática y formateo `Display` | Los tensores nativos almacenan metadatos internos de cabecera de `dtype` y forma para la asignación y `verum_tensor_free`, pero no se reclaman automáticamente en bucles prolongados y se muestran como manejadores sin procesar dentro de cadenas f-string. |
| El acceso a elementos ignora los pasos (strides) de una vista | Lea a través del tensor base en lugar de hacerlo a través de una vista. |

---

## GPU {#gpu}

Intrínsecos de orquestación de bajo nivel (`core/intrinsics/gpu.vr`) utilizados por `math.gpu` y `@kernel`. Toda función en esta capa sin procesar es no genérica e intercambia manejadores y códigos de estado `Int` opacos:

```verum
// Gestión de dispositivos
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Asignación de memoria
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transferencias
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Flujos (streams) y eventos
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Lanzamiento de núcleos (6 argumentos: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API de grafos (captura + reproducción)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Enumeración
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Perfilado
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Tiempo de ejecución {#runtime}

Intrínsecos de la capa de tiempo de ejecución en `core/intrinsics/runtime/` que respaldan características activas del tiempo de ejecución. Véase [`runtime`](/es/docs/stdlib/runtime)
para las variantes configuradas.

### Asíncrono (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Este módulo declara la ABI sin procesar del tiempo de ejecución. Sus manejadores opacos no implementan
`Future`, y una declaración por sí sola no establece soporte del backend.

La función tipada de sondeo de un solo disparo es
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Invoca la implementación seleccionada de `Future.poll` una vez con el
`&mut Context` del llamador, devolviendo `Some(value)` para `Poll.Ready(value)`
y `None` para `Poll.Pending`. Un futuro pendiente puede clonar el despertador
(waker) suministrado para una notificación posterior, y un valor listo preserva
cualquier tiempo de vida de referencia suministrado por el futuro o el contexto.
No impulsa un ejecutor.

Las operaciones sin procesar `@intrinsic("future_poll_sync")` y
`@intrinsic("exec_with_recovery")` no tienen implementación.
Las llamadas a estas declaraciones son rechazadas por la máquina virtual; la reducción AOT rechaza
las declaraciones alcanzables no soportadas. Ni un resultado pendiente ni una recuperación
exitosa pueden inferirse de estas operaciones sin procesar. Utilice la interfaz tipada `Future`
para el sondeo; las API de recuperación requieren su propia implementación y
validación.

Otras declaraciones sin procesar reexportadas desde `core.intrinsics` incluyen
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` y `supervisor_set_parent`,
junto con `RecoveryError` (reexportado desde `RawRecoveryError`) y los envoltorios
de manejador opaco `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque` y `RawSingleThreadExecutorOpaque`. Véanse
[async](/es/docs/stdlib/async) y [runtime](/es/docs/stdlib/runtime) para las API
tipadas y sus limitaciones.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Llamadas al sistema (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Tiempo (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` consulta el anfitrión de ejecución en tiempo de ejecución. La reducción AOT suministra
una implementación para Linux y macOS; los destinos no soportados se rechazan.
Un fallo de consulta al sistema operativo se informa como error en lugar de devolver un
conteo de procesadores fabricado.

### Memoria sin procesar (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Operaciones de memoria sobre direcciones sin procesar (punteros `Int`) — la capa con granularidad de bytes
debajo de los punteros tipados de `core/intrinsics/memory.vr`. Las direcciones son enteros
simples (obtenga una de `cbgr_allocate` o de FFI); todos los desplazamientos están en bytes.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // sin solapamiento (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // seguro ante solapamiento (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // rellena con value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // envoltorio sobre memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // hasta el primer NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

El sufijo `_addr` en `memcpy_addr`, `memmove_addr`, `memset_addr` y
`memcmp_addr` distingue estas funciones con direcciones `Int` de las declaraciones
con puntero tipado `memcpy`, `memmove`, `memset` y `memcmp` en
`core.intrinsics.memory`.

### Llamadas al sistema del SO (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Intrínsecos centralizados de frontera con el núcleo que respaldan a `core.sys`,
`core.io`, `core.net` y `core.base.panic`. Las declaraciones preservan la convención
de nombres `__*_raw`; el Nivel 0 despacha a través de los manejadores del tiempo de
ejecución VBC mientras que el Nivel 1 emite LLVM IR específico del triple de destino
(`syscall`/`svc #0` en Linux, `libSystem` en macOS, `kernel32`/`ntdll` en Windows).

| Grupo | Funciones |
|---|---|
| **E/S de archivos** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **E/S con timeout de reactor** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (estado: `>0` progreso, `0` vacío/ninguno, `-1` EOF, `-2` tiempo agotado, `-3` error de reactor, `-4` error de E/S) |
| **Tiempo y asign. sin procesar** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Procesos y entorno** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Contexto, defer y sincr.** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr y salida** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Motor de E/S y sockets (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Intrínsecos de bajo nivel para multiplexor de disponibilidad y opciones de socket
que respaldan a `core.io.engine` (`epoll` en Linux, `kqueue` en macOS, IOCP + WinSock en Windows):

```verum
// Multiplexor de disponibilidad
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Opciones de socket
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// E/S asíncrona de sockets mediada por el motor
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Scripting incrustado (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Enlaces del intérprete VBC de anfitrión a script debajo de la API ergonómica
[`core.script`](/es/docs/stdlib/script). El código de aplicación debe preferir
`core.script`; use estos intrínsecos únicamente al construir enlaces de anfitrión
personalizados. La compilación de código fuente requiere un gancho de compilador
instalado (disponible en la CLI y el REPL); los binarios AOT reducidos sin gancho
de compilador informan el tipo de error `4` (`compiler-unavailable`).

| Grupo | Tipos / Funciones |
|---|---|
| **Manejadores opacos** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Motor y sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Eval y sesiones enlazadas** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` ninguno, `1` compilación, `2` ejecución, `3` entrada no encontrada, `4` compilador no disponible, `5` interno) |
| **Inspección de resultados** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opaco), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Serialización de colecciones** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Globales y callbacks** | Lado del anfitrión: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Lado del script: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Mundos compartidos** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Sincronización (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Primitivas sin procesar de WaitGroup:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validación — sin trampa (devuelve el veredicto; las trampas estilo ChkRef son
// las comprobaciones en el sitio de desreferenciación, no esta API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Puente público de asignación — API de puntero de usuario sobre el modelo
// AllocationHeader de 32 bytes (size@0, align@4, generation@8, epoch@12,
// flags@20). Ambos niveles comparten la disposición: AOT mediante el tiempo de
// ejecución verum_cbgr_*, el intérprete mediante una implementación bit a bit idéntica.
// La alineación se respeta hasta 32 (potencia de dos); 0 = fallo.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // sin efecto si es 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserva min(old,new)

// Primitivas adicionales de ciclo de vida y comprobación en tiempo de ejecución:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Texto (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

La copia es propietaria de sus bytes UTF-8 y conserva los NUL incrustados. La longitud cuenta bytes. Ambas operaciones aceptan texto prestado, incluidos los valores creados en tiempo de ejecución.

| Operación | Resultado |
| --- | --- |
| `text_capacity(&Text)` | Capacidad de almacenamiento utilizable en bytes |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Vista de bytes sin procesar y auxiliares de ciclo de vida de almacenamiento propio |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` y `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` propio |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` y `(Char, Int)` para una porción de bytes |
| `char_encode_utf8(ch, buf)` | Número de bytes UTF-8 escritos en la porción mutable de bytes |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Predicados de clasificación de caracteres Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Conversión de mayúsculas/minúsculas, escape de depuración y consulta de categoría general Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Ganchos en tiempo de ejecución de pánico con mensaje `Text` y aserción de depuración |


### Nivel de ejecución (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true en el intérprete VBC (Nivel 0); false en AOT
get_tier() -> UInt8             // 0 = intérprete VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // pista de promoción de nivel
```

`get_tier()` informa del nivel de ejecución VBC/AOT (`0` para el intérprete
VBC, `3` para LLVM AOT); Verum compila al intérprete VBC o a AOT nativo sin
JIT. Los niveles de seguridad de referencias CBGR (`ExecutionTier`) son un tipo
independiente definido en `core.runtime.env`.

---

## Bajo nivel (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` se ubica en **Ring 1 (`platform`)** en lugar de Ring 0
porque la detección de hardware interactúa con `core.sys` (por ejemplo,
`lowlevel.aarch64` inspecciona `core.sys.linux.auxv`). Los intrínsecos
específicos de arquitectura en `x86_64`, `aarch64` y `kernel` son `@llvm_only`
y no están disponibles en el intérprete de VBC; las primitivas de registros
volátiles en `lowlevel.mmio` son compatibles en ambos niveles.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Elemento | Signatura / Tipo | Descripción |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Instantánea portable de capacidades de CPU del destino. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Ancho máximo de registro SIMD del destino en bits. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Ancho preferido de registro SIMD del destino en bits. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Accesos volátiles a registros de E/S mapeados en memoria y barreras de memoria,
compartidos entre controladores *bare-metal* (`core.sys.mmio`) y sincronización
de bajo nivel. Tanto el intérprete como AOT nativo emiten accesos volátiles del
ancho del registro (los punteros deben apuntar a almacenamiento activo y
naturalmente alineado).

```verum
// Cargas y escrituras volátiles de registro
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Barreras de memoria (BarrierKind es reexportado por core.sys.mmio)
public type BarrierKind is
    | Compiler    // Evitar solo reordenamiento del compilador
    | Acquire     // Barrera de carga
    | Release     // Barrera de escritura
    | AcqRel      // Acquire + release
    | SeqCst;     // Consistencia secuencial completa

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Barrera de sincronización de datos

@intrinsic("isb")
public fn isb();   // Barrera de sincronización de instrucciones
```

En destinos con sistema operativo (intérprete y AOT), `barrier(kind)` es
actualmente un envoltorio sin efecto mientras que `volatile_load_acquire` /
`volatile_store_release` y los intrínsecos atómicos portan semántica de
ordenamiento explícita; las compilaciones de núcleo y embebidas emparejan
`volatile_*` con `dsb()` e `isb()`.


### `lowlevel/x86_64.vr` (solo x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Manipulación de bits
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Criptográficas
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Privilegiadas y control del núcleo
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Temporización / serialización
rdtsc / rdtscp / mfence / lfence / sfence / pause

// E/S por puertos
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (solo aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Todo campo de capacidad lleva el prefijo `has_`, incluidos los que
// antes se abreviaban aquí; `sve_width` es el único UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // el alias portable
cpu_features() -> Aarch64CpuFeatures

// NEON flotante
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON entero
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Producto punto (acumulativo: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Criptográficas
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atómicas LSE
ldadd_i64 / swp_i64 / cas_i64

// Registros del sistema y excepciones
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Barreras de memoria
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Caché y TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Pistas
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Entradas de arranque
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prólogos / epílogos de interrupción y control de interrupciones
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Referencias cruzadas {#cross-references}

- **[simd](/es/docs/stdlib/simd)** — envoltorios de alto nivel sobre los intrínsecos SIMD.
- **[math](/es/docs/stdlib/math)** — capas libm, tensores y GPU construidas sobre estos intrínsecos.
- **[mem](/es/docs/stdlib/mem)** — CBGR (referencias generacionales basadas en capacidades) utiliza los intrínsecos atómicos y de memoria.
- **[sys](/es/docs/stdlib/sys)** — los intrínsecos de llamadas al sistema impulsan las operaciones de plataforma.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
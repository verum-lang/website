---
sidebar_position: 5
title: Intrínsecos
description: "Más de 700 intrínsecos del compilador: aritmética, operaciones bit a bit, punto flotante, memoria, operaciones atómicas, tensores, GPU, tiempo de ejecución y bajo nivel."
status: partial
locale: "es"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "8e42afac8db60021"
slug: "/es/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrínsecos del compilador {#core-intrinsics-compiler-intrinsics}

El puente proporcionado por el compilador entre el código Verum y las operaciones
de la CPU y del tiempo de ejecución. Los módulos de nivel superior de la biblioteca estándar envuelven estas funciones con API seguras;
esta página enumera la superficie sin procesar para autores de tiempos de ejecución, desarrolladores
de controladores y especialistas en microoptimización.

**~700 intrínsecos públicos** en 26 archivos, agrupados por categoría.

| Categoría | Archivo | Cantidad aproximada |
|---|---|---|
| [Aritmética](#arithmetic) | `arithmetic.vr` | 100+ |
| [Operaciones bit a bit](#bitwise) | `bitwise.vr` | 40+ |
| [Punto flotante](#float) | `float.vr` | 100+ |
| [Operaciones atómicas](#atomic) | `atomic.vr` | 80+ |
| [Memoria](#memory) | `memory.vr` | 50+ |
| [Información de tipos](#type-info) | `type_info.vr` | 10 |
| [Conversión](#conversion) | `conversion.vr` | 40+ |
| [Control](#control) | `control.vr` | 20 |
| [Plataforma](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [Tensores](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [Tiempo de ejecución](#runtime) | `runtime/*.vr` | 80+ |
| [Bajo nivel](#low-level) | `lowlevel/*.vr` | 90+ |

Anotaciones que verá:
- `@vbc_direct_lowering` — VBC (Verum Bytecode) tiene un código de operación dedicado.
- `@llvm_only` — solo disponible al reducir a LLVM (no en el intérprete
  de VBC).
- `@requires_runtime` — necesita una característica específica del tiempo de ejecución (hilos, etc.).
- `@inline(always)` — el compilador siempre integrará en línea.
- `@target_feature("…")` — requiere una característica específica de la CPU.

---

## Claves de intrínsecos sin implementar {#unimplemented-intrinsic-keys}

Una función declarada con una clave `@intrinsic` no registrada produce una trampa al ser invocada.
Por ejemplo, derivar una clave pública Ed25519 requiere `verum.ed25519.keygen`.
El diagnóstico nombra la clave faltante. La multiplicación escalar X25519 tiene una
operación VBC registrada.

Las siguientes familias aún tienen operaciones sin una implementación registrada.
Los conteos se refieren a claves distintas en el árbol de código fuente. La selección de destino puede excluir
una declaración de una compilación particular.

| Familia | Claves | Código afectado |
|---|---|---|
| `verum.crypto.*` | 54 | Backends acelerados de resúmenes y cifrado |
| `verum.libm_deterministic.*` | 34 | Operaciones reproducibles de punto flotante |
| `verum.quic.*` | 17 | Transporte QUIC |
| `verum.tls.*` | 17 | Capa de registros TLS |
| `verum.k8s.*` | 12 | Cliente de Kubernetes |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | Carga de programas eBPF |
| `verum.spiffe.*` | 11 | Identidad SPIFFE |
| `verum.h3.*` | 10 | Cliente y servidor HTTP/3 |
| `verum.pq.*` | 9 | Firmas poscuánticas y encapsulación de claves |
| `verum.vault.*` | 9 | Secretos de Vault |

El [informe del precompilador](/es/docs/tooling/cli) identifica los módulos y las
operaciones afectados en una compilación particular. Una API declarada aún puede fallar al ser invocada.

## Estado de conformidad por submódulo {#conformance-status-by-submodule}

Los estados siguen la [convención de estado](./status-convention.md); los
hallazgos detallados por módulo residen en `core-tests/intrinsics/<module>/audit.md`.
«Ambos niveles» significa que el conjunto pasa bajo `verum test --interp` Y `--aot`.

| Submódulo | Estado | Situación |
|---|---|---|
| `arithmetic` | ⚠️ partial | Para la suma, resta y multiplicación de enteros, las funciones genéricas verificadas y saturantes usan el rango declarado de los operandos. Otras familias de operaciones necesitan validación por separado. |
| `bitwise` | ✅ complete | Ambos niveles en verde (127/127). |
| `float` | ⚠️ partial | Intérprete 85 activas; 7 fijadas (`roundeven/rint/nearbyint`, `minimum/maximum`, `is_subnormal`/clasificación de signo necesitan códigos de operación); clúster libm de AOT abierto (`fneg`/`fms`, `hypot`/`cbrt`/`expm1`/`log1p`/`powi`). |
| `memory` | ⚠️ partial | Las operaciones a nivel de valor y el puente de punteros sin procesar están cubiertos. `memcpy`, `memmove`, `memset`, `memcmp` y `secure_zero` aceptan tanto una dirección entera como un puntero, y `ptr_is_aligned_to` está disponible. |
| `atomic` | ⚠️ partial | Intérprete 30/30; AOT 25/30 (tupla `(observed, succeeded)` de comparación e intercambio bajo AOT — ATOMIC-CAS-AOT). |
| `type_info` | partial | Las propiedades de tipos preservan los testigos de declaración en ambos niveles de ejecución. `needs_drop<T>()` lee el plan de destrucción declarado; se rechazan los testigos incompletos. |
| `conversion` | ⚠️ partial | Los resultados de bytes con ordenamiento endian presentan fallos de representación en el intérprete y en AOT; véase [limitaciones de conversión de bytes](#byte-conversion-limitations). La reinterpretación de bits de Float32 también tiene una limitación en AOT. |
| `control` | ⚠️ partial | Ambos niveles 36/36; 1 fijada (etiquetado erróneo del resultado genérico `expect<T>` bajo aritmética). |
| `platform` | ✅ complete | Ambos niveles en verde. |
| `tensor` | ⚠️ partial | Toda la superficie se ejecuta bajo el intérprete con núcleos de CPU reales, y su conjunto de conformidad pasa sin omitir ninguna prueba. El formato de transmisión que usa cada intrínseco de tensores — `[dst][mode?][arg-registers]` — es ahora una única autoridad compartida por el emisor y el intérprete; una auditoría anterior halló que aproximadamente treinta de setenta operaciones se habían desviado de él, razón por la cual las tablas de operaciones de esta página se verifican contra las enumeraciones en lugar de mantenerse manualmente. **Compilación anticipada (AOT):** las operaciones principales (`new`, `fill`, `from_slice`, acceso a elementos, `binop`, `unop`, `matmul`, `reduce`, `reshape`, `transpose`, `softmax`, `clone`) compilan a código real; cualquier otra operación genera un error en tiempo de ejecución nombrándose a sí misma en lugar de fallar en el enlazado. |
| `simd` / `gpu` | ❔ undocumented | Ninguna de las dos superficies está documentada aún. `simd` espera la corrección de un defecto de resolución de nombres que vuelve no determinista la búsqueda de intrínsecos, y la incorporación de las operaciones splat y reduce; `gpu` espera una corrección en la forma de sus operandos y su primer conjunto de conformidad. Trate ambas como no disponibles en lugar de no probadas. |
| `lowlevel/*` | ⚠️ partial | Los archivos de arquitectura (x86_64/aarch64/kernel/mmio) son solo de auditoría (privilegiados/`@llvm_only`). La superficie multiplataforma del módulo paraguas (`CpuCapabilities`, `detect_capabilities()`, constantes de ancho SIMD) está cubierta por el conjunto de pruebas; **CFG-CONST-SELECT-1** fijado (`@cfg` en elementos `const` toma la rama de respaldo — `MAX_SIMD_WIDTH` = 128 en aarch64). |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ partial | Conjuntos completos, intérprete en verde; véanse las auditorías para los residuales de AOT por módulo. |
| `runtime/sync` | ⚠️ partial | Los controles del intérprete y las comprobaciones dirigidas de AOT bajo `--exact` cubren las firmas declaradas de nivel de referencia y mutabilidad. |
| `runtime/os` | ⚠️ partial | Pruebas unitarias + integración + **leyes de propiedades** (identidad de ida y vuelta sobre un dominio UTF-8, álgebra de búsqueda, ciclo de vida de eliminación) — 9/9 en intérprete. |
| `runtime/io` | ⚠️ partial | Pruebas unitarias + **leyes algebraicas del motor** (sondas de deriva sin descriptores de archivo) — 6/6 en intérprete. La superficie de registro pertenece a los conjuntos de red. |
| `runtime/tls` | ⚠️ partial | El álgebra de ranuras y el comportamiento de ranura ausente tienen controles de regresión: leer una ranura ausente devuelve un puntero nulo. |
| `runtime/scripting` | ⚠️ partial | Los controles del intérprete cubren clasificación de resultados, `last_error_kind` persistente, globales, combustible de entorno aislado y serialización de `List`. AOT informa tipo de resultado fallido 4 porque no tiene gancho de compilador. |
| `runtime/async_ops` / `runtime/syscall` | ❔ undocumented | Excepciones deliberadas solo de auditoría: la superficie asíncrona tiene pruebas de conformidad en `core-tests/async/intrinsics/`; las llamadas al sistema sin procesar son un campo minado de portabilidad (números específicos de cada plataforma). |
| `mod` umbrellas | ⚠️ partial | Listas explícitas de reexportación fijadas en verde. **UMBRELLA-REEXPORT-RESOLVE-1**: las reexportaciones con comodín a través de montajes con llaves de módulos paraguas se resuelven de forma NO DETERMINISTA en cada ejecución (índice de nombres por recorrido de mapa) — bloques de aceptación confirmados en los conjuntos. |

Clases transversales abiertas: MEM-PTR-DEREF-TIER0-1,
UMBRELLA-REEXPORT-RESOLVE-1, ARCHIVE-GENERIC-BODY-NIL-1 (cuerpos genéricos archivados
frente a gemelos locales — corregido por SERIALIZE-STUB-IDENTITY-1/v20 para la
batería aritmética; barrido más amplio pendiente), LITERAL-SIZED-ALIAS-COERCE-1
(literales `Int` sin tipo frente a parámetros `USize`/`ISize` de funciones libres archivadas),
CFG-CONST-SELECT-1, INTERP-SWEEP-ISOLATION-1 (contaminación cruzada entre pruebas con
threads=16).

---

## Aritmética {#arithmetic}

Aritmética genérica sobre `T: Numeric`. Múltiples variantes cubren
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
checked_rem / checked_neg / checked_shl / checked_shr

// Con informe de desbordamiento — devuelven (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Modulares (wrapping) — aritmética modular, sin desbordamiento
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### Estado de conformidad — aritmética ⚠️ parcial {#conformance-status-arithmetic-partial}

Conjunto: `core-tests/intrinsics/arithmetic/`
(unitarias + propiedades + integración + regresión + `audit.md`).
**106 pruebas activas en VERDE bajo `--interp`; 42 fijadas con `@ignore`.**

**Verificado (interp):** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum`; `checked_add/sub/mul/div` (+ `_u64`);
`add_overflow` `sub_overflow` `mul_overflow` **y los
alias `overflowing_add/sub/mul`**; `wrapping_add/sub/mul/neg/shl/shr`
(Int) y las variantes de ancho específico `wrapping_*_u8/_i8/_u32`;
`saturating_mul/neg/abs` y `saturating_*_u8/_u16/_u32/_i32`;
`ilog2`. El conjunto de aritmética también ejercita `min`, `max` y `clamp` en
enteros pequeños. Estas funciones libres genéricas utilizan `minnum`
y `maxnum` de punto flotante en sus definiciones fuente. Para un ordenamiento entero exacto, utilice
los métodos de receptor `x.min(y)`, `x.max(y)` y `x.clamp(lo, hi)`.

**Reducción aritmética:**

- **Envoltorios de comparación `eq/ne/lt/le/gt/ge`** — `emit_intrinsic_direct_opcode`
  no tenía rama para los DirectOpcodes `EqI/NeI/LtI/LeI/GtI/GeI`, por lo que estos
  envoltorios que devuelven Bool caían en un respaldo `LoadNil` (resguardo nil). Ahora
  emiten `CmpI`. EN VERDE.
- **`overflowing_add/sub/mul`** — se añadieron los alias faltantes en el registro (no tenían
  entrada y se reducían silenciosamente a `nil`). EN VERDE.
- **Ancho de `checked_neg` / `checked_abs`** — las formas genéricas ahora emiten los bytes
  `width=64, signed=1` que leen los manejadores `CheckedNeg`/`CheckedAbs` del
  intérprete (correcto para AOT + `@intrinsic` directo + envoltorio de usuario nuevo).
  Aún restringido bajo el envoltorio de la biblioteca estándar por la colisión de nombres siguiente.

**Resolución de nombres montados:**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` — colisión de nombres sin calificar
  CORREGIDA.** Estos se resolvían a las sobrecargas no montadas de
  `core.math.checked.*` (devolviendo `CheckedResult`/`nil`) en lugar de a las
  versiones de intrínsecos explícitamente montadas, porque la resolución clasificaba
  los candidatos por tipo de argumento y un argumento tipado `Int` (`Int.MAX`) coincidía con la
  firma concreta `Int64`. Un `mount X.{name}` explícito ahora posee el nombre sin
  calificar. También se corrigió la emisión de bytes de ancho de `SaturatingNeg`/`SaturatingAbs`
  (expuesta una vez que la colisión dejó de enmascararla).

**Defectos abiertos (fijados con `@ignore`):**

- **(B) Entradas faltantes en el registro — `is_power_of_two`, `checked_rem`.** Sin
  entrada `lookup_intrinsic` → el cuerpo archivado es un resguardo `LoadNil`.
- **(D) Despacho de llamadas anidadas — `mul(a, add(b,c))`.** El intrínseco exterior se
  calcula erróneamente como el interior (`a + b + c` en lugar de `a·(b+c)`).
- **`ARITH-MISSING-INTRINSICS-1`.** `overflowing_neg/shl/shr`,
  `wrapping_div/rem/abs`, `wrapping_next_power_of_two`, `widening_mul[_signed]`,
  `carrying_add`, `borrowing_sub`, `checked_shl/shr`,
  `checked_next_power_of_two`, `ilog10`, `leading_sign_bits`, `saturating_div`
  aún no tienen implementación en el registro/despacho.

Hasta que se corrijan (A)–(D), prefiera las formas de operador (`==`, `<`, `+`, `*`, …) y los
intrínsecos de ancho específico (`saturating_add_u32`, …) frente a las funciones libres
genéricas.

---

## Operaciones bit a bit {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (aritm.)  lshr (lógico)  ashr (aritm.)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // desplazamiento en embudo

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

### Estado de conformidad — operaciones bit a bit ✅ completo {#conformance-status-bitwise-complete}

Conjunto: `core-tests/intrinsics/bitwise/`
(unitarias + propiedades + integración + regresión + `audit.md`).
**Ambos niveles en VERDE mediante `verum test`: intérprete 127/127, AOT 127/127; 0 `@ignore`.**
Cada función pública es ejercitada; las leyes del álgebra booleana (conmutatividad,
asociatividad, De Morgan, distributividad, idempotencia) y los invariantes de manipulación de bits
(involuciones, preservación de popcnt, inverso de rotación) quedan fijados por el conjunto
de propiedades.

**Reducción bit a bit** (registro, generación de código, intérprete y LLVM):

- **`bitnot` / `lshr` / `ashr` devolvían `nil`.** El registro solo contenía los nombres
  semánticos de *envoltorio* (`bitand` …); los nombres autoritativos de cuerpo `@intrinsic`
  (`and`/`or`/`xor`/`not`) y los desplazamientos lógicos/aritméticos a la derecha no estaban
  registrados. Ahora `and`/`or`/`xor`/`not` → `Band`/`Bor`/`Bxor`/`Bnot`,
  `lshr` → `Ushr`, `ashr` → `Shr`; se añadió la rama de emisión faltante para `Ushr`.
- **`clz_u32`/`ctz_u32` ignoraban el ancho** (`clz_u32(1)` daba `63`, no `31`).
  Nuevas secuencias en línea con ancho correcto.
- **`byte_swap_bits` no estaba registrado.** Nueva secuencia en línea `bswap ∘ bitreverse`.

**Nivel 1 (AOT):** el conjunto bit a bit pasa **127/127 bajo `verum test --aot`**.
Esto requirió una corrección sistémica del compilador (`SYSTEMIC-AOT-EAGER-CORE-1`): el arnés
de pruebas escribe su archivo fusionado dentro del cog `core`, y
`load_project_modules` cargaba ansiosamente *todo* el crate `core` como proyecto
— arrastrando módulos inalcanzables de la biblioteca estándar hacia la generación de código nativo y abortando por
funciones hoja sin definir. En modo de compilación `Normal`, el cog `core` de la biblioteca estándar ahora se
sirve exclusivamente desde el archivo precompilado incrustado y nunca se
compila ansiosamente como proyecto, lo que desbloquea AOT para **todos** los conjuntos de `core-tests`.

---

## Punto flotante {#float}

```verum
// Elementales
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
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

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

Modelo de tiempo de ejecución: los flotantes de VBC son **f64** IEEE (`Float32` se ensancha a f64 en tiempo de ejecución);
las formas genéricas son naturalmente f64 y `_f32`/`_f64` conservan su ancho. La mayoría de las
funciones despachan mediante un código de operación `MathExtended` (~2 ns).

### Estado de conformidad — punto flotante ⚠️ parcial {#conformance-status-float-partial}

Conjunto: `core-tests/intrinsics/float/`
(unitarias + propiedades + integración + regresión + `audit.md`).
**En verde bajo el intérprete (algunas fijadas con `@ignore`); la ruta AOT presenta una cola de fallos.**

**Correcciones incorporadas:**

- **`trunc` devolvía su entrada sin cambios** — `trunc<T>` flotante compartía el nombre
  `@intrinsic("trunc")` sin calificar con `conversion.itrunc` entero (que es un `Mov`
  sin efecto en ancho i64/f64). Se enrutó `trunc` flotante a su `trunc_f64` dedicado
  (redondeo hacia cero).
- **`fneg` → `nil` (y `fms` basura)** — `fneg` no tenía entrada en el registro; se creó un
  alias hacia el `neg` polimórfico (`PolyNeg`, compatible con flotantes). Cierra `fneg` + `fms`.
- **`epsilon`/`min_positive`/`max_float` → `nil`** — usaban nombres `@intrinsic`
  no registrados; ahora son literales IEEE-754 simples.

**Abiertas — intérprete (necesitan nuevos códigos de operación):**

- `FLOAT-ROUNDMODES-1` — `roundeven`/`rint`/`nearbyint` (redondeo de mitad al par).
- `FLOAT-MINMAX-1` — `minimum`/`maximum` (IEEE 754-2019, con propagación de NaN).
- `FLOAT-CLASSIFY-1` — `is_subnormal`/`is_sign_negative`/`is_sign_positive`.

**Abiertas — solo AOT (`FLOAT-AOT-LIBM-1`, intérprete en verde):** `fneg`/`fms` (la ruta
AOT de `PolyNeg` no niega flotantes) y las funciones respaldadas por libm
`hypot`/`cbrt`/`expm1`/`log1p`/`powi` (reducción AOT).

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

Los envoltorios genéricos no están completamente calificados para su uso en tiempo de ejecución. Sus alias actuales
de VBC seleccionan operaciones de 64 bits incluso para un tipo más estrecho; utilice las primitivas
explícitas de ancho específico para dicho almacenamiento. Las funciones genéricas de reenvío también
pueden ser rechazadas con `E312` mientras el verificador establece la procedencia de la
referencia almacenada. Estas limitaciones están en la ruta del envoltorio genérico, independientemente
de la consulta de capacidad del destino. Véase la
[implementación del despacho de intrínsecos](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitivas directas de VBC con ancho específico {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Tamaño de entero (ancho de puntero de la plataforma) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` devuelve un par `(observed_value, succeeded)`: en caso de éxito
`observed == expected` y se instala el nuevo valor; en caso de fallo `observed` es
el valor actual y la celda permanece intacta. Las constantes `ORDERING_*` forman la
escala de intensidad `UInt8` (`Relaxed`=0 … `SeqCst`=4) que consumen los intrínsecos tipados
por ancho; el tipo algebraico `MemoryOrder` es la superficie tipada sobre ellas.

### Estado de conformidad — operaciones atómicas ⚠️ parcial {#conformance-status-atomic-partial}

Conjunto: `core-tests/intrinsics/atomic/`
(unitarias + propiedades + integración + regresión + `audit.md`).
**En verde bajo el intérprete; aproximadamente la mitad del conjunto falla bajo AOT.**

Una prueba de conformidad de un solo hilo fija la **semántica de valores** de cada operación
(resultado de lectura-modificación-escritura + valor previo devuelto) sobre una celda atómica activa,
no el ordenamiento entre hilos. **No se necesitó ninguna corrección en los intrínsecos atómicos** — toda la
superficie operativa (load/store, `fetch_add/sub/and/or/xor`, `exchange`,
comparación e intercambio, barreras) es correcta bajo el intérprete.

**Abierto — solo AOT (`ATOMIC-AOT-RAWPTR-1`):** las 14 pruebas operativas ejecutan
operaciones atómicas mediante un puntero sin procesar `List.as_mut_ptr()`; esa ruta de puntero
sin procesar / respaldo de `List` en AOT falla (incluso `store`/`load`), por lo que pertenece a la misma familia que el
defecto de arreglos de bytes en AOT, no a las operaciones atómicas. El tipo algebraico `MemoryOrder` + constantes ORDERING
+ barreras pasan en ambos niveles. La semántica de ordenamiento entre hilos pertenece a
un conjunto de concurrencia (fuera de alcance aquí).

---

## Memoria {#memory}

```verum
// En bloque
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// Tipadas
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // comportamiento indefinido si se solapan
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // fuga intencional, sin destructor
transmute<S, D>(value: S) -> D                    // reinterpretar bits

// Punteros
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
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
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// Inicialización sin procesar
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operaciones de un solo registro de core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operaciones de bloque inseguras de core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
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
`zeroed<T>()` devuelven `T` directamente. Inicialice el almacenamiento procedente de `uninit<T>()`
antes de leerlo o destruirlo. Utilice el resultado de `zeroed<T>()` como valor
únicamente cuando el patrón de bits todo en ceros sea válido para `T`.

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
dirección que pueda carecer de la alineación natural de `T`. Quien llama aún necesita
una región activa, legible o escribible, que cubra el valor completo. Un valor
leído desde el almacenamiento debe tener una representación válida para su tipo declarado.
Llame a `volatile_copy` y `volatile_set` dentro de un bloque `unsafe`. El conteo está en
elementos. Suministre un entero concreto de ancho de 8, 16, 32 o 64 bits, `Float32`,
`Float64`, `Bool` o `Char`. Un parámetro de tipo abierto o un registro del mismo
tamaño no puede establecer el tipo de elemento.

Para un conteo distinto de cero, proporcione punteros alineados y suficiente espacio escribible
en el destino. Una copia también necesita elementos de origen inicializados y legibles.
Se permiten rangos solapados. Una autocopia sigue realizando cada lectura y escritura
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

### Estado de conformidad — conversión ⚠️ parcial {#conformance-status-conversion-partial}

Conjunto: `core-tests/intrinsics/conversion/`
(unitarias + propiedades + integración + regresión + `audit.md`).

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
unreachable() -> !                   // pista de comportamiento indefinido
debugtrap()                          // punto de interrupción
nop()                                 // marcador de posición sin operación
assume(cond: Bool)                    // pista para el optimizador
likely(cond: Bool) -> Bool            // pista de predicción de saltos
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // inmediato; sin desenrollado de pila
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG del sistema operativo
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` ejecuta una función de retorno de llamada síncrona y devuelve su valor en `Result.Ok`. Si captura un pánico, el error es un `IntrinsicPanicInfo`. Llame a `message()` para tomar prestado su texto y a `location()` para obtener un `IntrinsicSourceLocation` opcional prestado. Lea el sitio con `file()`, `line()`, `column()` y `offset()`. La entrada `panic_impl` suministra el archivo, la línea y la columna y registra un desplazamiento cero. [Pruebas de carga útil de pánico](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Estado de conformidad — control ✅ superficie de valores (ambos niveles) {#conformance-status-control-value-surface-both-tiers}

**En verde tanto en el intérprete como en AOT** (una fijada con `@ignore`), mediante
`core-tests/intrinsics/control/` (`verum test`).

Los intrínsecos de **pista de salto** son semánticamente transparentes — guían al
optimizador pero deben devolver su operando primario sin cambios: `likely(c)` /
`unlikely(c)` devuelven `c`, y `expect<T>(v, hint)` devuelve `v` (la pista es
solo informativa).

**Corrección incorporada (`CONTROL-EXPECT-NIL`):** `likely` / `unlikely` / `expect` todos
reducen a `@intrinsic("expect", value, hint)`, que **no tenía entrada en el registro** —
por lo que el nombre se resolvía a `LoadNil` y cada llamada de pista de salto devolvía `nil`.
Se registró `expect` con la secuencia en línea de identidad-`Mov`-del-primer-argumento
(devuelve el valor e ignora el operando de pista). Corregido en ambos niveles.

Verificado en verde: identidad de pista de salto (Int / Bool / Text), llamadas sin operación
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` no constante, y pistas incrustadas en flujo de control
realista (un bucle caliente con `likely`, una rama rara con `unlikely`) calculando
resultados idénticos a la forma sin pistas.

**Residual conocido (fijado con `@ignore`):** `expect<T>` genérico devuelve el valor con una
representación mal etiquetada (empaquetada) — correcta para comparar/imprimir/asignar, pero
**la aritmética sobre el resultado produce basura** (`acc + expect(i*i, 0)`); las formas
no genéricas `likely` / `unlikely` no se ven afectadas.

Las pruebas de carga útil de pánico cubren la finalización normal de la función de retorno de llamada y la recuperación de un pánico localizado en el intérprete, incluida la ejecución desde bytecode serializado. El conjunto de conformidad de control enumera la cobertura restante para las operaciones divergentes y de precarga. [Auditoría de conformidad de control](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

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

Primitivas a nivel de carril. La API de nivel superior reside en [`simd`](/es/docs/stdlib/simd).

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## Tensores {#tensor}

Cómputo de tensores en tiempo de ejecución sobre **manejadores opacos** (`Int` en la superficie
hasta que aterrice el tipo de manejador dedicado). Respalda a
`math.tensor` y la pila de diferenciación automática. El intérprete ejecuta núcleos de CPU
reales (`interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
incluidos); el Nivel 1 reduce a cuerpos de IR `verum_tensor_*`.

**Contrato de transmisión.** Todo intrínseco de tensores emite
`TensorExtended` con operandos `[dst][mode?][arg-registers…]` — todos los
valores llegan en registros, nunca como inmediatos en línea, y la
envoltura de bytes de operandos (no las lecturas de la rama) hace avanzar el flujo de
instrucciones. Esta es la única autoridad compartida por el emisor, las
ramas del intérprete y la reducción AOT.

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
direcciones, incluidos los tensores F32 y enteros.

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
`tensor_cumulative`: 0 sum · 1 prod.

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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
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

### Contratos de salida única (hasta que aterrice la superficie multisalida) {#single-output-contracts-until-the-multi-output-surface-lands}

La superficie `.vr` devuelve UN manejador, por lo que cada descomposición devuelve
su **factor primario** documentado: `tensor_qr → Q`,
`tensor_svd → valores singulares`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → valores propios`, `tensor_topk → valores`,
`tensor_split`/`split_at → List de manejadores`. La superficie completa
multifactor aún se está completando.

### Contrato por nivel {#tier-contract}

* **Intérprete (Nivel 0)** — superficie completa, núcleos reales;
  conformidad: `core-tests/intrinsics/tensor`.
* **AOT (Nivel 1)** — el grupo principal (`new`/`fill`/`from_slice`/
  acceso a elementos/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) tiene cuerpos de IR reales; cualquier otra operación
  actualmente se reduce a un **pánico ruidoso en tiempo de ejecución** que nombra la operación
  (`"<op>: no Tier-1 lowering yet"`) en lugar de a una
  función externa declarada sin definir, de modo que una operación no soportada falla donde la
  invocó en vez de hacerlo en el enlazado. `reduce` y `softmax` que respetan el eje
  están entre las aún no reducidas.

### Defectos abiertos {#open-defects}

| Limitación | Qué significa para usted |
|---|---|
| La difusión (broadcasting) no devuelve nada para una fila repetida contra una matriz | Expanda el operando explícitamente antes de la operación. |
| `det` y `trace` responden a través del canal de valores incorrecto | Sus resultados no son utilizables; calcúlelos a partir de una factorización en su lugar. |
| La reducción y softmax ignoran `axis` cuando se compilan anticipadamente (AOT) | Reducen sobre todo el tensor. Bajo el intérprete sí se respeta `axis`. |
| Un manejador de tensor no lleva cabecera | Se muestra como ruido dentro de una cadena f-string y los tensores no se reclaman — un bucle prolongado crece en memoria. |
| El acceso a elementos ignora los pasos (strides) de una vista | Lea a través del tensor base en lugar de hacerlo a través de una vista. |

---

## GPU {#gpu}

Intrínsecos de orquestación utilizados por `math.gpu` y `@kernel`.

```verum
// Gestión de dispositivos
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// Asignación de memoria
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// Transferencias
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// Flujos (streams) y eventos
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// Lanzamiento de núcleos
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// API de grafos (captura + reproducción)
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// Enumeración
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// Perfilado
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## Tiempo de ejecución {#runtime}

Intrínsecos anotados con `@requires_runtime`. Véase [`runtime`](/es/docs/stdlib/runtime)
para las variantes configuradas.

### Asíncrono (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Este módulo declara la ABI sin procesar del tiempo de ejecución. Sus manejadores opacos no implementan
`Future`, y una declaración por sí sola no establece soporte del backend.

La función tipada de sondeo de un solo disparo es
`core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>`.
Invoca la implementación seleccionada de `Future.poll` una vez con un despertador (waker) sin operación,
devolviendo `Some(value)` para `Poll.Ready(value)` y `None` para `Poll.Pending`.
No impulsa un ejecutor ni programa despertares posteriores.

Las operaciones sin procesar `@intrinsic("future_poll_sync")` y
`@intrinsic("exec_with_recovery")` no tienen implementación.
Las llamadas a estas declaraciones son rechazadas por la máquina virtual; la reducción AOT rechaza
las declaraciones alcanzables no soportadas. Ni un resultado pendiente ni una recuperación
exitosa pueden inferirse de estas operaciones sin procesar. Utilice la interfaz tipada `Future`
para el sondeo; las API de recuperación requieren su propia implementación y
validación.

Otras declaraciones sin procesar incluyen `spawn_with_env`, `executor_spawn`,
`executor_block_on`, `default_executor`, `spawn_supervised` y
`supervisor_set_parent`. Sus contratos usan los tipos de manejador `Raw*` declarados
en el módulo. Véanse [async](/es/docs/stdlib/async) y
[runtime](/es/docs/stdlib/runtime) para las API tipadas y sus limitaciones.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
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
simples (obtenga una de `cbgr_allocate` o de FFI); todos los desplazamientos están en BYTES.

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // sin solapamiento
memmove(dst: Int, src: Int, n: Int) -> Int     // seguro ante solapamiento
memset(dst: Int, value: Int, n: Int) -> Int    // rellena con value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // hasta el primer NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Conformidad: `core-tests/intrinsics/runtime/mem_raw/` (leyes de solapamiento en ambas
direcciones, `strlen` hasta el primer NUL, direccionamiento con granularidad de bytes, verificación cruzada
de ordenamiento endian de la plataforma), ejecutada sobre bloques activos de `cbgr_allocate` en ambos niveles.

### Sincronización (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validación — sin trampa (devuelve el veredicto; las trampas estilo ChkRef son
// las comprobaciones en el sitio de desreferenciación, no esta API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// Puente público de asignación — API de puntero de usuario sobre el modelo
// AllocationHeader de 32 bytes (size@0, align@4, generation@8, epoch@12,
// flags@20). Ambos niveles comparten la disposición: AOT mediante el tiempo de
// ejecución verum_cbgr_*, el intérprete mediante una implementación bit a bit idéntica.
// La alineación se respeta hasta 32 (potencia de dos); 0 = fallo.
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // sin efecto si es 0
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // preserva min(old,new)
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
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` y `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` propio |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` y `(Char, Int)` para una porción de bytes |
| `char_encode_utf8(ch, buf)` | Número de bytes UTF-8 escritos en la porción mutable de bytes |


### Modo de ejecución (`runtime/mode.vr`) {#execution-mode-runtime-mode-vr}

```verum
is_interpreted() -> Bool       // verdadero cuando se ejecuta bajo el intérprete de VBC
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` es el nivel de seguridad de CBGR (referencias generacionales basadas en capacidades) de la *referencia actual*,
no el modo de ejecución del proceso. El modo de ejecución siempre es uno
de dos valores — Verum no tiene un compilador JIT.

---

## Bajo nivel (`@llvm_only`) {#low-level}

Intrínsecos directos de hardware. **No** están disponibles en el intérprete de VBC.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr` (solo x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// Manipulación de bits
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Criptográficas
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// Privilegiadas
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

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

// Producto punto
vdotq_s32(a, b) / vdotq_u32(a, b)

// Criptográficas
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atómicas LSE
ldadd_i64 / swp_i64 / cas_i64

// Registros del sistema
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// Barreras de memoria
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Caché
dc_cvac / dc_civac / ic_ivau

// Pistas
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Entradas de arranque
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prólogos / epílogos de interrupción
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## Referencias cruzadas {#cross-references}

- **[simd](/es/docs/stdlib/simd)** — envoltorios de alto nivel sobre los intrínsecos SIMD.
- **[math](/es/docs/stdlib/math)** — capas libm, tensores y GPU construidas sobre estos intrínsecos.
- **[mem](/es/docs/stdlib/mem)** — CBGR (referencias generacionales basadas en capacidades) utiliza los intrínsecos atómicos y de memoria.
- **[sys](/es/docs/stdlib/sys)** — los intrínsecos de llamadas al sistema impulsan las operaciones de plataforma.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — `@llvm_only`, `@requires_runtime`, `@target_feature`.
---
sidebar_position: 1
title: math
description: "Pila matemática por capas: libm, álgebra lineal, cálculo, tensores, diferenciación automática, redes neuronales, SSM, agentes y matemática pura."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan para core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), mientras que los subárboles de computación científica (incluyendo advanced, autodiff, checked, complex, internal, tensor), redes neuronales/SSM/agentes, matemática pura e ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) y marcos fundacionales (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) cuentan con cobertura parcial en el intérprete; la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/es/docs/stdlib/math"
---

# `core.math` — Matemáticas {#core-math-mathematics}

`core.math` es la biblioteca matemática por capas de Verum: una pila de
computación científica de 10 capas junto con una rama de matemática pura,
∞-topos y marcos fundacionales. Sin dependencia de libm: cada rutina
escalar, trascendental y de álgebra lineal está implementada en Verum sobre
intrínsecos de CPU.

- **Capas de anillos** (`core/rings.toml`):
  - **Ring 2 (`data`)**: pila matemática principal (`core.math` y
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: submódulos puente con el tiempo de ejecución y
    vectores (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: catálogos de axiomas de marcos externos y
    autorreconocimiento (`core.math.frameworks`, `core.math.foundations`).
- **Rutas de montaje:** `core.math` reexporta los elementos de uso habitual de
  las Capas 0–7, o permite importar submódulos individuales directamente (como
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott` o `core.math.frameworks`).
- **Cuándo elegir `core.math` frente a alternativas:** use `core.math.simple`
  para utilidades prácticas de tensores y entrenamiento, `core.math.advanced`
  para mosaicos explícitos, búferes y núcleos de CPU personalizados, `core.simd`
  para carriles SIMD portables sin procesar y `core.random` para generación
  pseudoaleatoria escalar o aleatoria criptográficamente segura.

## Cómo elegir un dominio de `core.math` {#choosing-a-math-domain}

| Carga de trabajo | Empiece por | Anillo | Puntos de entrada típicos |
|---|---|---|---|
| Matemática escalar, aritmética entera, enteros grandes, vectores de bits | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, división euclidiana / suelo / techo |
| Vectores, matrices, descomposiciones, cálculo numérico | `linalg`, `calculus`, `complex` | Ring 2 | Operaciones matriciales, transposición, integración y diferenciación numéricas |
| Tensores, diferenciación automática, redes neuronales, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, diferenciación automática hacia adelante y hacia atrás, capas |
| Colectivos distribuidos y PRNG vectorial | `distributed`, `random_vec` | Ring 3 | Metadatos de colectivos, RNG vectorial divisible |
| Matemática pura, HoTT/cúbica, ∞-topos y axiomas de marcos | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Caminos, fibraciones, teorías epistémicas, OWL 2 FS |

## Inicio rápido {#quick-start}

Monte directamente un submódulo específico; aquí `core.math.integers` para división euclidiana/suelo y operaciones de teoría de números:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Estado de los módulos {#module-status}

Cada módulo auditado de `core.math.*` realiza el seguimiento de su conformidad en `core-tests/math/`
bajo la [convención de estados compartida](./status-convention.md#status-keywords):

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — variantes de `DivMode`, división euclidiana/suelo/techo, MCD/MCM y aritmética modular |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — construcción de `RandomKey` y operaciones con claves PRNG divisibles |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` y primitivas de estado de agente |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — aritmética sin signo de precisión arbitraria `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — constructores y operaciones de vectores de bits de ancho fijo |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — transposición de matrices y superficie de datos de álgebra lineal |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — superficie `OttType` de teoría de tipos observacional |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — variantes y etiquetas de estratificación MSFS `Stratum` |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — porciones de bytes, portadores enteros, propiedad de almacenamiento, conversiones, vistas con paso y límites en intérprete y AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — comparaciones exactas bit a bit para `exp`, `exp2`, `expm1`, `ln` y `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — subconjunto de diferenciación automática hacia adelante y hacia atrás |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — tipos y metadatos de comunicación colectiva |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — extremos con signo, empates y magnitudes bajo intérprete y AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` y operaciones `Int64` comprobadas/saturantes |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — categorías finitas, objetos, morfismos y búsqueda de composición |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — portadores diferenciables, descriptores de GPU, protocolo neuronal `Module`, primitivas de RAG/guardrails/SSM y PRNG vectorial |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Suites de matemática pura, ∞-topos y teoría de categorías en [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) que cubren estructuras algebraicas/topológicas/analíticas, caminos HoTT/cúbicos, modalidades cohesivas, extensiones de Kan, convolución de Day, matrices de densidad de lógica cuántica, protocolos de categorías simpliciales/de modelos/∞-categorías/∞-topos, sigma-álgebras de Giry, geometría diferencial sintética y testigos portadores epistémicos, de Diakrisis y de MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Suites de portadores de axiomas de marcos en [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) que cubren clasificación de catástrofes, etiquetas epistémicas, clases y recuentos de OWL 2 FS, unicidad del registro canónico de marcos y protocolos de testigos categóricos/geométricos |

## Visión general de las capas {#layer-overview}

Los submódulos planos en `core/math/` son archivos `.vr` individuales (sin `/`
final); solo `frameworks/`, `foundations/`, `rich_s/` y `s_definable/` son
subdirectorios.

```text
Capa 9  Agentes, barreras y RAG                  agent  guardrails  rag
Capa 8  Modelos de espacio de estados y distr.   ssm  distributed (Ring 3)
Capa 7  Redes neuronales                         nn
Capa 6  Diferenciación automática                differentiable  autodiff
Capa 5  GPU / acelerador                         gpu
Capa 4  Sistema de tensores                      tensor
Capa 3  Análisis numérico y aleatoriedad vect.   calculus  random_vec (Ring 3)  (PRNG escalar: core.random.deterministic)
Capa 2  Álgebra lineal (estilo BLAS)             linalg
Capa 1  Matemática escalar                       constants  elementary  hyperbolic  special
Capa 0  Fundamentos                              ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Matemática pura:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Fundamentos de ∞-topos:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Paquetes fundacionales y de marcos:** subdirectorios `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, además de los módulos Diakrisis y
MSFS de nivel superior (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Otros:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Capa 0 — Fundamentos {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Las funciones de descomposición devuelven registros con tres campos públicos. `sign`
es verdadero para un bit de signo negativo. `exponent` es el campo de exponente
sesgado sin signo. `mantissa` contiene los bits de fracción almacenados. La función
de composición correspondiente acepta el tipo registro que se muestra a continuación.

| Formato | Descomponer | Registro | Componer |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` y `classify_f32` distinguen entre valores cero, subnormales, normales,
infinitos y NaN. El módulo también proporciona los predicados correspondientes,
además de `signbit` y `copysign`. Para binary64, `next_up`
y `next_down` devuelven el valor representable adyacente en la dirección
elegida. `ulp_distance` cuenta los pasos representables, trata ambos
ceros con signo como iguales y devuelve `UInt64.MAX` si cualquiera de las entradas es NaN.

El intrínseco `core.intrinsics.conversion.f64_from_bits` reinterpreta un
`UInt64` como binary64. Los bitcasts nativos y las constantes flotantes serializadas
preservan los 64 bits, incluidas las cargas útiles de NaN.

Los registros del intérprete preservan todo valor finito, infinito y NaN
señalizador. Para un NaN silencioso, el signo y los 48 bits inferiores de fracción siempre sobreviven.
Los tres bits superiores de carga útil (bits de fracción 50 a 48) determinan qué
NaN silenciosos caben exactamente. Un NaN silencioso positivo cabe cuando estos bits son cero.
Un NaN silencioso negativo cabe para los valores del cero al seis. Para cualquiera de los casos
restantes, un bitcast explícito o la carga de una constante flotante informa del límite del
registro. Los resultados aritméticos, los flotantes importados desde un script o una llamada externa y
los flotantes leídos de almacenamiento empaquetado pueden tener ya estos tres bits puestos a cero
cuando `f64_to_bits` observa el valor.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

El módulo exporta `sqrt(x: Float) -> Float` y
`sqrtf(x: Float32) -> Float32`. Ambas preservan el signo del cero.
Devuelven infinito positivo para infinito positivo y NaN para entradas negativas
distintas de cero. El intérprete y el código nativo usan una raíz cuadrada con la
precisión declarada.

`hypot(x, y)` y `hypotf(x, y)` calculan la longitud de un vector
bidimensional. Si cualquiera de las componentes es infinita, el resultado es infinito positivo
incluso cuando la otra componente es NaN. Dos componentes cero producen cero
positivo.

`cbrt(x)` y `cbrtf(x)` calculan la raíz cúbica real. Preservan el
signo del cero y del infinito y aceptan entradas finitas negativas.

Estas cuatro funciones operan sobre los significandos enteros y redondean una vez
al resultado representable más cercano, eligiendo el significando par en caso de
empate. Los nombres terminados en `f` toman y devuelven `Float32`. Los otros dos
usan `Float` (binary64).

La exponencial natural `exp(x)` calcula *e* elevado a *x*. La exponencial en base
dos `exp2(x)` calcula dos elevado a *x*. Ambas usan binary64.
Las funciones binary32 correspondientes son `expf(x)` y `exp2f(x)`.
Las cuatro devuelven uno para cualquier signo de cero, cero para infinito negativo
e infinito positivo para infinito positivo. Las entradas NaN producen NaN.

Usa `expm1(x)` para *e* elevado a *x* menos uno, o `expm1f(x)` para
binary32. Estas funciones restan uno antes de redondear. Esto preserva
resultados pequeños cerca de cero, donde redondear primero la exponencial puede dar
exactamente uno. Ambas preservan el signo del cero. El infinito negativo se asigna a
−1, el infinito positivo a infinito positivo y NaN a NaN.

La implementación acota el resultado mediante aritmética entera. Para la
exponencial natural, primero encierra el resto tras restar un
múltiplo de ln(2). Aumenta la precisión hasta que ambos extremos redondean al
mismo valor, incluso para resultados subnormales. Si el presupuesto de precisión
se agota antes de que los extremos coincidan, la operación entra en pánico.

El resto de las funciones trigonométricas (`sin`, `cos`, `tan`, `asin`, `acos`,
`atan`, `atan2`), hiperbólicas (`sinh`, `cosh`, `tanh`), logarítmicas (`ln`,
`log2`, `log10`, `ln1p`) y de potencia (`pow`) — junto con sus equivalentes
`*f` en binary32 — también están implementadas en Verum puro dentro de
`core/math/ieee754_deterministic.vr`, mediante envolventes adaptativas de punto
fijo construidas únicamente sobre los intrínsecos registrados
`sqrt_f64`/`sqrt_f32` y `f{32,64}_{to,from}_bits`. Para funciones trascendentes
de propósito general más rápidas sin redondeo exacto bit a bit, consulta
`core.math.libm` o `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory proporciona mod_pow
```

`gcd`, `gcd_binary` y `lcm` devuelven enteros con signo no negativos. Entran en
pánico si el resultado supera `Int.MAX`. Las formas comprobadas `try_gcd` y
`try_lcm` devuelven `Maybe<Int>`. Por ejemplo, `try_gcd(Int.MIN, -12)`
devuelve `Some(4)`, y `lcm(0, Int.MIN)` devuelve cero.

`gcd_magnitude(a, b)` devuelve el divisor exacto como `UInt64`. También está
disponible como `core.math.number_theory.gcd`. Para `(Int.MIN, 0)` el divisor
es 9223372036854775808. Para calcular un mínimo común múltiplo con un resultado
`UInt64`, usa `try_lcm_magnitude(a, b)`. Devuelve `None` cuando el
producto supera `UInt64.MAX`.

`core.math.number_theory.prime_factors` factoriza la magnitud y repite
cada primo según su multiplicidad. Para `Int.MIN` devuelve 63 factores dos.
`IntFraction.try_new(p, q)` reduce ambos componentes antes de comprobar sus
rangos con signo. Devuelve `None` para un denominador cero o una fracción
reducida que no pueda tener un denominador positivo con ambos componentes en
`Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Envoltorios aritméticos seguros contra desbordamientos (una capa fina sobre intrínsecos, pero
utilizando tipos de refinamiento para documentar invariantes).

### `math.big_uint` {#math-biguint}

Enteros sin signo de precisión arbitraria (`BigUint`) almacenados como extremidades
`List<UInt32>` normalizadas en orden *little-endian* sin extremidades cero finales
(`BigUint.zero()` tiene cero extremidades). Diseñados para verificación de clave
pública RSA/DH y aritmética modular donde los enteros fijos de 64 bits no bastan.

| Elemento | Signatura | Semántica |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Identidades aditiva y multiplicativa |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Construye a partir de un entero sin signo de 64 bits |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Decodifica bytes de transmisión *big-endian* (elimina los bytes cero iniciales) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Codifica en *big-endian* rellenando con ceros a la izquierda hasta `target_len`; devuelve `Maybe.None` si es negativo o demasiado pequeño para contener `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` si y solo si `self` no tiene extremidades |
| `BigUint.bit_len` | `fn(&self) -> Int` | Posición del bit activo más alto (`0` para cero) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Comparación de tres vías (`-1`, `0`, `+1`) e igualdad por valor |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Suma sin signo exacta |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Devuelve `Maybe.None` en caso de subdesbordamiento (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Multiplicación escolar de extremidades `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | División larga normalizada en base `2^32` (Algoritmo D); devuelve `BigUint.zero()` si `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Desplazamiento lógico a la izquierda de `n` bits |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Exponenciación binaria de derecha a izquierda por cuadrados y multiplicaciones reduciendo módulo `modulus` en cada paso |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="No es de tiempo constante"}
`core.math.big_uint` realiza multiplicación escolar de tiempo variable y
exponenciación modular dependiente de saltos. Es apropiado para verificación de
clave pública y exponentes públicos, no para firma ni descifrado con clave secreta
sobre exponentes sensibles.
:::

### `math.libm` {#math-libm}

Biblioteca matemática escalar en Verum puro (`sin`, `cos`, `exp`, `log`, `pow`, etc.)
implementada sobre las primitivas a nivel de bit anteriores sin dependencia de la
biblioteca C. `core.math.libm.atan` y `atan2` usan una serie polinómica corta
cerca de `|x| = 1`; prefiere `core.math.elementary` para `atan`/`atan2` con
reducción de rango o `core.math.ieee754_deterministic` para resultados
correctamente redondeados.

---

## Capa 1 — Matemática escalar {#layer-1-scalar-math}

### Multiplicación compleja {#complex-multiplication}

`core.math.complex.Complex<T>` admite `left * right` cuando las componentes
implementan `Copy` y la suma, la resta y la multiplicación devuelven cada una
`T`. Por ejemplo, `Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` es igual a
`Complex<Int>.new(-7, 22)`.

Para componentes que implementan `Clone`, `left.product(&right)` toma prestados ambos
operandos y multiplica sus componentes clonadas. Mantén vivos los operandos si
el tipo de componente puede tomar prestado del receptor de un clon. `left.scale(&factor)`
multiplica ambas componentes por un escalar prestado de tipo `T`.

:::note{title="Comportamiento y precisión de la matemática escalar"}

Los controles registrados de `core.math.elementary` usan entradas distintas de cero para
distinguir la función seleccionada de un resultado con valor por defecto:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Cada uno es el número correcto. Las desviaciones restantes son de precisión
ordinaria, no un destinatario erróneo: `exp`, `expm1` y `log` alcanzan alrededor de nueve
dígitos significativos, lo cual corresponde a la implementación en Verum puro de esta pila
y no a la libm de la plataforma.

`atan` utiliza reducción de rango para preservar su rango `(−π/2, π/2)` y
evitar la convergencia lenta de una serie de Taylor corta cerca de `|x| = 1`.
Las comparaciones registradas arrojan:

```text
entrada atan de elementary    referencia
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

El error máximo registrado en `[−40, 40]` es `1.65e-10`; esto es un
control numérico acotado, no una garantía sobre todas las entradas de coma flotante.
`atan2` utiliza la misma implementación.

**Tres implementaciones de `atan`.** `core.math.elementary.atan` / `atan2` usa
reducción de rango y alcanza una precisión de alrededor de `1.65e-10`
(`atan(1.0) ≈ 0.7853981636`); `core.math.libm.atan` / `atan2` evalúa
una serie de Taylor corta cerca de `|x| = 1` (`atan(1.0) ≈ 0.7543`); y
`core.math.ieee754_deterministic.atan` / `atan2` utiliza encierros adaptativos de
punto fijo para resultados binary64 correctamente redondeados
(`atan(1.0) = 0.7853981633974483`). Un `mount core.math.*` simple resuelve a
`core.math.elementary`; nombra el módulo explícitamente cuando el redondeo
estricto importe.

`core.math.elementary.asin` y `acos` toman valores en `[−1, 1]` y
devuelven radianes. En `0.5` los resultados son π/6 y π/3 con precisión de coma
flotante. Cerca de `1`, `acos` calcula el ángulo pequeño directamente.
Para una entrada cuyo rango es desconocido, `asin_safe` y `acos_safe`
devuelven `None` para NaN o un valor fuera del intervalo.
:::

### `math.constants` {#math-constants}

Constantes fundamentales binary64/binary32 y alias de tipos de refinamiento para
dominios matemáticos:

| Símbolo | Definición / Valor | Dominio o función |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Constantes `Float` | Constantes circulares, exponencial y razón áurea (más `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Constantes IEEE 754 `Float` | Valores especiales y límites binary64 (más `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` para `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Intervalo abierto `(0, 1)` (`Probability` es alias de `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Intervalo cerrado `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Ángulo principal `[-π, π)` en radianes |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Ángulo no negativo `[0, 2π)` en radianes |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Coeficiente de correlación `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Entero no negativo, entero positivo y dimensión matricial positiva |

### `math.elementary` {#math-elementary}

```verum
// Trigonometría
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Exponenciales y logaritmos
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Potencias y raíces
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Redondeo
floor / ceil / round / rint / trunc / fract

// Mínimo/máximo/acotación
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Operaciones fusionadas
fma(a, b, c)                            // (a*b + c) con un solo redondeo
lerp(a, b, t)                            // interpolación lineal
inverse_lerp(a, b, x) -> Float           // dónde se sitúa x en [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // reasigna x de [lo1, hi1] a [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Variantes seguras — devuelven Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Funciones hiperbólicas e hiperbólicas inversas en Verum puro construidas sobre
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Funciones especiales en Verum puro (aproximaciones de Lanczos / Stirling y
desarrollos en serie) construidas sobre `core.math.elementary`.

---

## Capa 2 — Álgebra lineal {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` toma una lista en orden por filas (row-major). Ambas dimensiones deben
ser no negativas, su producto debe caber en `Int`, y la lista debe tener esa
cantidad de elementos. Una lista vacía puede representar una matriz con cero filas o cero
columnas. `get(row, col)` y `set(row, col, value)` requieren que ambas coordenadas estén
dentro de su propio eje. Una coordenada fuera de límites provoca un pánico.

`transpose()` intercambia los conteos de filas y columnas, incluso cuando alguno es
cero. `matmul()` sobre una matriz de `m` por `k` y una matriz de `k` por `n` devuelve una
matriz de `m` por `n` en orden por filas. Cuando `k` es cero, cada entrada de salida
es la identidad aditiva. `matvec()` sigue la misma regla para cada fila de salida.

`Vector.get(i)` y `Matrix.get(row, col)` devuelven el elemento por valor.
Ambas entran en pánico ante un índice fuera de límites. Su receptor `@noescape &self`
limita el préstamo compartido del contenedor a la llamada. Cualquier referencia
almacenada en el elemento devuelto conserva su tiempo de vida original.

`Vector.get_ref(i)` y `Matrix.get_ref(row, col)` devuelven una referencia compartida al
elemento almacenado. Ambas comprueban cada índice, incluido su límite inferior. Usa
estos accesores para inspeccionar un elemento afín a través de su propietario.
Para un elemento copiable, `Vector.get_or(i, default)` devuelve el elemento cuando
el índice está dentro de los límites y el valor suministrado en caso contrario.

`clone()` en cualquiera de los contenedores requiere `T: Clone` y llama a la implementación
de clonado del elemento. `Vector.swap(&mut other)` intercambia las listas subyacentes
de vectores de igual longitud. `Matrix.swap_rows(i, j)` intercambia las dos filas en
su sitio. Ambos intercambios también admiten elementos sin una implementación de clonado.

`gemv` acepta `Transpose.NoTrans`, `Transpose.Trans` y `Transpose.ConjTrans`.
Para una matriz con `m` filas y `n` columnas, una multiplicación transpuesta lee
`m` elementos de entrada y actualiza `n` elementos de salida. Un desajuste de forma provoca un pánico.

`gemm` calcula `C = α op(A) op(B) + β C`. Los dos indicadores de transposición
seleccionan independientemente la matriz original, su transpuesta o su transpuesta
conjugada compleja. Las dimensiones internas deben coincidir y `C` debe tener
los conteos de filas y columnas resultantes. Con una dimensión interna vacía, la
operación escala `C` por `β`.

`trsm` sobrescribe `B` con la solución de `op(A) X = α B` por la izquierda
o `X op(A) = α B` por la derecha. El indicador de triángulo describe la matriz
cuadrada almacenada `A` antes de la transposición. `DiagonalType.Unit` trata su
diagonal como unos.

`syrk` actualiza el triángulo seleccionado de una salida cuadrada con
`α A Aᵀ + β C` o `α Aᵀ A + β C`. El triángulo opuesto conserva sus
entradas originales. Este producto simétrico usa la transposición ordinaria incluso cuando
el invocador suministra `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` y `Matrix<T>` tienen dimensiones en tiempo de ejecución. `StaticVector<T, N>`
y `StaticMatrix<T, M, N>` llevan sus dimensiones positivas como parámetros `meta USize`.
`StaticMatrix.from_rows` toma exactamente `M` filas de `N` elementos.
Llamar a `into_rows()` consume la matriz y devuelve las filas en su
orden original.
El intérprete de VBC admite extraer estas filas fijas. La compilación nativa
de un programa que las extrae e indexa puede detenerse mientras demuestra el
almacenamiento del arreglo devuelto a través del flujo de control.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Nivel 1 (operaciones vectoriales)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // índice del máximo |elemento|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Nivel 2 (matriz-vector)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // resolución triangular
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // rango-1 simétrico

// Nivel 3 (matriz-matriz)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Descomposiciones
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Solucionadores
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` selecciona un pivote por magnitud en cada columna. `T` es el
tipo de elemento de la matriz y `R` es el tipo real devuelto por su norma. Usa
`lu_solve` con el mismo factor cuadrado para sucesivos lados derechos.
Un cero exacto en la diagonal del factor superior hace que `lu_solve` entre en pánico.
`solve<T, R>` devuelve `Maybe.None` para una matriz cuadrada singular. `inverse<T, R>`
resuelve cada columna de la inversa con una única factorización LU y también
devuelve `Maybe.None` para una matriz singular.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` factoriza una matriz cuadrada simétrica definida positiva usando su
triángulo inferior. Un pivote no positivo devuelve `Maybe.None`. Pasa el factor
a `cholesky_solve` para resolver otro sistema con la misma matriz.

Para una matriz real con al menos tantas filas como columnas, `qr_solve` usa su
factorización QR de Householder para resolver mínimos cuadrados. Para rango de columna completo,
el residuo es ortogonal a las columnas de la entrada. Si una entrada diagonal
del factor triangular tiene una magnitud menor o igual al épsilon de máquina, `qr_solve`
establece esa componente de la solución en cero.

Para una matriz real finita con `m` filas y `n` columnas, `svd(&a).into_factors()`
devuelve `(u, values, vt)`. Con `k = min(m, n)`, `u` tiene `k` columnas
ortonormales, `values` contiene `k` valores singulares no negativos en orden
descendente, y `vt` es el factor derecho transpuesto completo de `n` por `n`. Multiplicar
`u`, la diagonal de `values` y las primeras `k` filas de `vt` reconstruye `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` devuelve `Maybe.Some` con la razón entre el valor singular
mayor y el menor. Un espectro vacío o un valor singular mínimo igual a cero produce
`Maybe.None`. `cond(&a)` entra en pánico con un espectro vacío. Para una matriz singular,
divide uno entre cero en el tipo escalar. `Float` y `Float32` devuelven
infinito positivo. `rank(&a, tol)` cuenta los valores singulares estrictamente por encima de la
tolerancia absoluta no negativa. Las columnas de `null_space(&a, tol)` forman una
base ortonormal para el espacio nulo derecho correspondiente.

Para una matriz cuadrada simétrica finita, `eigh(&a).into_eigenpairs()` devuelve
los autovalores en orden descendente y una matriz cuyas columnas son sus
autovectores correspondientes. Una entrada asimétrica dispara una aserción.
`into_eigenvalues()` consume la misma descomposición y devuelve únicamente sus
autovalores como una `List<T>`.

Para una matriz cuadrada real finita, `schur(&a).into_factors()` devuelve `(t, z)`.
Las columnas ortogonales de `z` satisfacen `a z = z t`. La diagonal de `t`
contiene bloques reales de uno por uno y bloques de dos por dos para pares conjugados.
`eig(&a).into_parts()` devuelve vectores paralelos de partes reales e imaginarias
en orden de bloque. Cada par conjugado lista primero su parte imaginaria positiva.
La iteración de Schur entra en pánico si alcanza su límite de iteraciones.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` comienza con el vector normalizado de todos unos.
Se detiene cuando la norma euclídea de `a v − λ v` es como máximo `tol`
o se agota el presupuesto de iteraciones. `inverse_iteration(&a, sigma, max_iter, tol)`
reutiliza la factorización de `a − sigma I`. Vectores unitarios sucesivos que difieren
solo en el signo representan la misma dirección. Una resolución desplazada singular entra en pánico.

---

## Capa 3 — Análisis numérico y números aleatorios {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Diferenciación
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // segunda derivada, O(h²)
diff_central_5pt(f, x, h) -> Float           // plantilla de 5 puntos, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // diferencia central con optimal_h
richardson(f, x, h, order: USize) -> Float   // order en 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integración
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // requiere n par positivo
simpson38(f, a, b, n: USize) -> Float        // requiere n positivo divisible por 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2, 3 o 5 puntos (por defecto 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Solucionadores de EDO — sistema dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Búsqueda de raíces
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // porta la última aproximación

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // derivada explícita df
newton(f, x0, tol, max_iter: USize) -> RootResult               // sin derivada (dif. central)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimización
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Observe la distinción entre `newton` y `newton_raphson`: `newton` no requiere
derivada y aproxima `f'(x)` mediante diferencias centrales usando
`optimal_h(x)`, mientras que `newton_raphson` acepta una derivada analítica
`df`. Cada buscador de raíces devuelve `RootResult` (`Found(x)` o
`NoConvergence(last)`), y cada optimizador devuelve `OptimResult` (que porta el
punto final `x`, el valor objetivo `f_val`, el indicador de convergencia
`converged` y el número de iteraciones `iterations`).

### Muestreo aleatorio (`core.random.deterministic`) {#mathrandom}

Los generadores pseudoaleatorios deterministas y las distribuciones escalares o de
listas residen en `core.random.deterministic` (Ring 1.5). Los muestreadores con
valores vectoriales que devuelven o toman prestado `core.math.linalg.Vector<Float>`
residen por separado en `core.math.random_vec` (Ring 3, documentado más abajo).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// GENERADORES EN BRUTO — un flujo de bits, nada más.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // dos palabras: semilla y flujo

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// MUESTREO — `Rng` es un REGISTRO que contiene una clave, y es dueño de los
// métodos de distribución con estado. Los generadores en bruto anteriores NO tienen esto.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Muestreadores escalares y de listas con clave en core.random.deterministic"}
`Rng` es un envoltorio con estado sobre `RandomKey` (`{ high: UInt64, low: UInt64 }`),
mientras que los generadores en bruto como `XorShift128` y `PCG` son tipos
separados. Las funciones libres sin estado que toman una clave en
`core.random.deterministic` incluyen `uniform_01`, `uniform`, `uniform_int`,
`uniform_int_range`, `normal_01`, `normal`, `truncated_normal`, `exponential`,
`bernoulli`, `bernoulli_vec` (devuelve `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement` y
`choice_without_replacement`.

Los muestreadores de `Vector<Float>` — incluidos `categorical`,
`categorical_logits`, `multinomial` y los generadores vectoriales `*_vec` —
residen en `core.math.random_vec`, no en `core.random.deterministic`.
:::

### Muestreadores vectoriales (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` sirve de puente entre `core.random.deterministic.RandomKey`
(Ring 1.5) y `core.math.linalg.Vector<Float>` (Ring 2), por lo que se ubica en
**Ring 3 (`runtime`)** para preservar dependencias de anillo estrictamente
descendentes. Cada función divide la `RandomKey` suministrada en subclaves
independientes por elemento mediante `key.split_n(...)`.

| Función | Signatura | Semántica |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Muestrea `n` valores independientes en `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Muestrea `n` valores independientes en `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Muestrea `n` valores normales estándar `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Muestrea `n` valores normales `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Muestrea `n` extracciones exponenciales con tasa `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Muestrea un índice de categoría en `0..probs.len()` a partir de probabilidades normalizadas |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Muestreo Gumbel-max numéricamente estable a partir de log-probabilidades sin normalizar |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Realiza `n` extracciones categóricas independientes y devuelve conteos por categoría |

---

## Capa 4 — Sistema de tensores {#layer-4-tensor-system}

Un `DynTensor<T>` tiene un tipo de elemento y una forma determinados en tiempo de ejecución.
`Tensor<T>` y `RuntimeShapedTensor<T>` son alias del mismo tipo.
Un `DynTensor<USize>` puede portar índices, y un `DynTensor<Bool>` puede portar
los predicados producidos por una comparación elemento a elemento. Pasa esa máscara a
`where_tensor(&mask, &x, &y)` para seleccionar un elemento de `x` en cada posición verdadera
y de `y` en cada posición falsa. Los tres tensores deben tener la
misma forma y dispositivo. El resultado conserva la forma y el tipo de elemento de `x`.
En CPU, `ge(&scores, &zero)` incluye puntuaciones iguales a cero. Para puntuaciones
`[-1, 3, 0, -2]`, la máscara selecciona los valores segundo y tercero de `x`
y el primero y cuarto de `y`. Cada operando usa sus propios pasos (strides).

Las consultas de forma usan la misma interfaz para todo tipo de elemento. `rank()` y
`ndim()` dan el número de ejes. `dim(axis)` lee la longitud de un eje
y requiere `axis < rank()`. Las funciones aritméticas declaran sus propios
requisitos. Por ejemplo, `tensor_sqrt` requiere un elemento `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

El compilador acepta una consulta de rango sobre un tensor de índices. Aplicar
`tensor_sqrt` a ese tensor produce un error de restricción de tipo en la llamada.
La misma distinción rige para funciones genéricas sobre el tipo de elemento.

`core.math.tensor.Device.from_device_id(id)` convierte un identificador del registro
a `Maybe<Device>`. El identificador de CPU produce `Maybe.Some(Device.CPU)`. Una GPU indexada conserva su índice. Un identificador de TPU produce `Maybe.None`.
`Device.current()` lee esta ubicación desde el `ComputeDevice` suministrado.
Dos ubicaciones de CPU se comparan como iguales. Dos ubicaciones de GPU se comparan como iguales cuando sus
índices de dispositivo coinciden. Una ubicación de CPU y una de GPU se comparan como distintas.
`core.math.simple.device()` lee la ubicación predeterminada del registro. Ambas
informan de una ubicación no compatible si el identificador seleccionado no puede representarse.

Los constructores de `core.math.simple` `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` y `tensor` requieren el `ComputeDevice` del invocador.
`layer_norm(shape)` usa el mismo contexto para crear tensores de escala y sesgo.
`rms_norm(width)` lo usa para crear el tensor de escala.
Las funciones de muestreo `rand` y `randn`, y los constructores de capas
`linear` y `linear_no_bias`, requieren tanto `Random` como `ComputeDevice`.
Un invocador puede declarar estos contextos en su signatura o proporcionarlos
antes de la llamada. Por ejemplo, las siguientes declaraciones superan la verificación de tipos.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` acepta longitudes de eje con signo. Un `-1` solicita
la longitud única que preserva el conteo de elementos de entrada. Para 24 elementos,
`[2, -1, 3]` se resuelve en `[2, 4, 3]`. Una forma vacía describe un
escalar. Para un tensor vacío, `[3, -1]` se resuelve en `[3, 0]`, mientras que
`[0, -1]` deja el eje inferido ambiguo. El cálculo de forma
rechaza múltiples ejes inferidos, otras longitudes negativas, un producto que
supere `USize` y un cambio en el conteo de elementos.

Los tensores rellenos usan el almacenamiento en CPU seleccionado por el `ComputeDevice` del invocador.
`full<Float>` almacena valores de 64 bits y `full<Float32>` almacena valores de 32 bits.
`zeros_like`, `ones_like` y `full_like` reservan memoria en el dispositivo del tensor
de entrada con su misma forma. Una forma vacía contiene un escalar. Un eje de longitud
cero hace que el tensor sea vacío y preserva las demás longitudes de eje. El almacenamiento en CPU
admite hasta ocho ejes. Una solicitud de relleno en una GPU falla
antes de la asignación.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Con un proveedor de CPU, `make_sheet().get(&[1, 2])` lee `-3.5` y las otras
cinco coordenadas conservan `7.25`. Las factorías de CPU `eye`, `arange` y
`linspace` exponen la forma y el tipo de elemento de su almacenamiento calculado.
Por ejemplo, `eye(2)` tiene forma `[2, 2]`, con unos en su diagonal.

`core.math.tensor.mm` multiplica dos tensores de rango dos. Por ejemplo,
`[[1, -2, 3], [4, 0, -1]]` por `[[2, 1], [-1, 3], [0, 2]]`
da `[[4, 1], [8, 2]]`. `bmm` empareja matrices en dos tensores de rango tres
con tamaños de lote iguales. `matmul` difunde (broadcasts) las dimensiones de lote iniciales y
contrae el último eje del operando izquierdo con el eje de filas de matriz del
operando derecho. Los ejes de lote de tamaño uno pueden expandirse de forma independiente.
Dos vectores producen un producto escalar. Un vector emparejado con una matriz
produce un vector. Una contracción vacía produce ceros. Dimensiones de
contracción o lote incompatibles lanzan un error.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` cuenta los elementos en el orden lógico de `source`. El desplazamiento `offset` determina el primer elemento de la vista. Con la forma `[2, 2]`, los pasos `[3, -1]` y el desplazamiento `2`, la vista selecciona los índices `[[2, 1], [5, 4]]`. La vista mantiene activo el almacenamiento del tensor base. `to_tensor()` materializa los valores seleccionados.

`core.math.advanced.tensor_with_buffer` toma prestado un segmento mutable sin copiar sus elementos. Con la forma `[2, 2]` y los pasos `[3, 1]`, las filas ocupan las posiciones `0, 1` y `3, 4`. La posición `2` queda intacta. Conserva la vista que devuelve `write` para el siguiente acceso. Para invertir el orden de las filas, usa `HostTensorView<Float>.at_offset` con los pasos `[-3, 1]` y el origen `3`. Los intervalos de los ejes deben ser disjuntos para permitir la escritura.

`core.math.internal.tensor_debug_info` ofrece una instantánea de un `DynTensor`. El campo `id` identifica el resultado en el entorno de ejecución. `storage_size` indica los bytes reservados para los datos. Puede diferir del producto del número lógico de elementos por el tamaño de su tipo.

Para multiplicar dos matrices en la CPU, elige la implementación de `PrecisionMode` según el tipo de los elementos. Usa `MatrixFloat32` para `Float32` y `MatrixFloat64` para `Float`. Ambos modos preservan los valores subnormales y redondean al valor más cercano, con desempate al par. `core.math.advanced.matmul_precise` usa bloques de tamaño 32 en cada eje. `matmul_tiled` recibe tres tamaños de bloque positivos y requiere que `ComputeDevice` seleccione la CPU. Ambas funciones rechazan los modos `Float16`, `BFloat16` y `TensorFloat32`, así como cualquier precisión incompatible con el tipo de los elementos.

En `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` toma posesión de un lote de tareas `CpuTask`. `record_event(&work, 2)` marca el punto posterior a la segunda tarea sin ejecutar ninguna. Conserva el flujo que devuelve `wait_event(work, &event)`. Esta llamada ejecuta las tareas hasta la marca sin repetir las ya completadas. `stream_synchronize` ejecuta las restantes y devuelve el flujo. `with_stream` las ejecuta y pasa el estado final a una función de devolución de llamada. El flujo rechaza los eventos de otros lotes y no envía tareas a la GPU.

En `core.math.advanced`, conserva el nuevo `KernelRegistry<T>` que devuelve `register_kernel` si tiene éxito. El registro original no cambia. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` busca el nombre exacto y toma prestados los tensores de entrada. Admite tensores `Float` o `Float32` en CPU. Antes de llamar a las dos funciones registradas, comprueba el soporte SIMD del destino y el número de entradas. Primero calcula la forma esperada. Si el rango o la longitud de algún eje del resultado difiere, devuelve `KernelError.ShapeMismatch`.

En un tensor de índices `indices: DynTensor<USize>`, la llamada a `indices.cast<Float32>()` conserva la forma y redondea cada entero directamente a binary32. Por ejemplo, `16777217` se convierte en `16777216`. Conserva el tensor original para consultar posiciones exactas.

### Reducciones y clasificación {#reductions-and-classification}

En VBC, `core.math.simple.sum`, `mean`, `min` y `max` reducen todo el
tensor a un escalar. `sum_dim` y `mean_dim` eliminan el eje seleccionado y
mantienen los ejes restantes en orden. Un eje negativo cuenta desde el final.
Para un tensor que contiene los enteros del 0 al 23 en forma
`[2, 3, 4]`, la suma a lo largo del eje 1 tiene forma `[2, 4]` y su elemento
en `[1, 2]` es 54. `core.math.tensor.sum_keepdim` preserva ese eje
con longitud uno. Un eje fuera del rango del tensor lanza un error.
En el backend nativo de macOS, una reducción de eje sobre la forma `[2, 3]` puede
producir un tensor de un elemento donde se requieren tres sumas por columna.

En VBC, `core.math.tensor.softmax` y `log_softmax` normalizan cada carril
a lo largo del eje seleccionado. Las filas son independientes cuando el eje es `-1`.
Para los logits `[[1000, 1001], [1000, 999]]`, la primera fila tiene probabilidades
`[0.26894142, 0.73105858]`. A lo largo del eje `0`, la primera columna tiene
probabilidades `[0.5, 0.5]`. Ambas funciones preservan la forma del tensor y su
tipo de elemento. El softmax nativo normaliza todos los elementos juntos en
lugar de hacerlo por eje.

`core.math.tensor.one_hot<Float32>(labels, 3)` convierte un `DynTensor<USize>`
que contiene `[2, 0, 1]` en las tres filas `[0, 0, 1]`, `[1, 0, 0]` y
`[0, 1, 0]` en VBC. `one_hot<Float>` produce entradas de doble precisión.
Las etiquetas deben formar un tensor de rango uno, el conteo de clases debe ser positivo y
cada etiqueta debe ser menor que ese conteo. Un vector de etiquetas vacío produce
la forma `[0, classes]`. La operación one-hot nativa lanza un error.

`core.math.tensor.accuracy` cuenta elementos iguales en tensores de la misma
forma. `top_k_accuracy` acepta puntuaciones de forma `[rows, classes]` y
un índice de clase por fila, que puede provenir de `argmax_axis`. Cuando las puntuaciones
empatan, el índice de clase menor se clasifica primero. Los índices de clase deben estar en rango
y `k` debe estar entre uno y el número de clases. Para puntuaciones
y etiquetas con signo, `true_positives`, `false_positives` y `false_negatives`
usan valores mayores que cero como la clase positiva.

En VBC con un proveedor de cómputo en CPU, `bernoulli<Float>(shape, p)` toma una
extracción uniforme del proveedor `Random` activo por cada elemento. Una extracción por debajo de
`p` produce 1.0, y una extracción igual o superior a `p` produce 0.0. El rango aceptado
para `p` es de 0 a 1 inclusive. Para logits de forma
`[rows, classes]`, `categorical_sample<Float>(&logits)` extrae una vez por
logit y devuelve un índice de clase entero para cada fila.



---

## Capa 5 — GPU {#layer-5-gpu}

`get_registry()` descubre dispositivos en su primera llamada y devuelve una instantánea
compartida. La CPU ocupa el índice cero. `get_registry().get_device(DeviceId.cpu())` devuelve
la información de su procesador, y `select_device(DeviceSelector.ByIndex(i))`
devuelve `None` para un índice más allá del registro. En el intérprete predeterminado,
las asignaciones y copias en `DeviceId.cpu()` usan memoria del anfitrión. La enumeración
física de GPU mediante este registro no está disponible para Metal, CUDA, ROCm ni
Vulkan.

| Operación | Resultado |
|---|---|
| `get_registry().device_count()` | Número de dispositivos registrados, incluida la CPU |
| `GPUBuffer.allocate(count, device)` | Almacenamiento propio para `count` elementos del tipo de búfer declarado |
| `to_device(&values[..], device)` | Búfer propio que contiene los elementos del slice del anfitrión |
| `to_host(&buffer)` | Una nueva `List<T>` en el orden original de los elementos |
| `buffer.free()` | Consume el búfer y libera su asignación |
| `parallel_devices(&ids[..], &data[..], f)` | Aplica `f(device, &element)` en orden de dispositivos y devuelve los resultados en una lista |

Las transferencias aceptan enteros de tamaño de máquina, enteros de 8, 16, 32 y 64 bits,
`Float32` y `Float`. Comprueban el tipo de elemento y el conteo de bytes antes de
copiar. Un slice numérico vacío produce un búfer vacío y al leerse de vuelta entrega
una lista vacía. El mapeo de dispositivos requiere al menos un elemento de entrada por cada
dispositivo solicitado.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` avanza un `DevicePtr<T>` en `n` elementos. El
manejador original conserva su dirección. Avanzar tres elementos desplaza tres
bytes para `UInt8` y seis bytes para `UInt16`. El desplazamiento en bytes debe caber en
`ISize`. El resultado debe permanecer dentro de la misma asignación o apuntar uno más allá de su
final. Solo puede desreferenciarse un puntero dentro de los límites.

`MemorySpace` describe la ubicación, y `PinnedBuffer<T>` identifica un rango fijado (pinned)
del anfitrión. La API de kernels declara `launch(config, kernel, args)` y
`device_synchronize()`. Sus tipos de flujo, evento y grafo son `GpuStream`,
`GpuEvent` y `CudaGraph`.

Consulta [`simd.gpu`](/es/docs/stdlib/simd#gpu-simd-gpu) e
[`intrinsics → gpu`](/es/docs/stdlib/intrinsics#gpu) para consultar los intrínsecos
del lado del dispositivo.

---

## Capa 6 — Diferenciación automática {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Elige ForwardMode cuando output_dim > input_dim y ReverseMode en caso contrario.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradientes
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Productos vector-jacobiano
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Orden superior
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // producto hessiano-vector
gnvp(f, &x, &v) -> Vector<Float>            // producto Gauss–Newton

// Control
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memoria
core.math.autodiff.checkpoint(f, x)         // marca la cinta de gradientes activa
recompute(values)
```

`ComputeGraph.new()` crea un grafo vacío. `record_op` registra las dependencias en el orden de los operandos. Las entradas externas no generan aristas. Usar dos veces el mismo valor calculado añade dos aristas. Si reutilizas un identificador de salida o usas una entrada como salida, `record_op` devuelve un error sin modificar el grafo. El registro de las operaciones por sí solo no calcula los gradientes.

`core.math.autodiff.TensorTape` registra explícitamente las operaciones en CPU. Llama a `watch(&w)` para cada hoja del grafo. Usa `apply` para `Add`, `Sub`, `Mul`, `Div`, `Neg` y la suma de todos los elementos con `Sum`. Para una operación propia, llama a `register_vjp` y `apply_custom` en la misma cinta. `backward(&loss)` requiere un tensor de pérdida registrado de un solo elemento. `get_grad(&w)` devuelve el gradiente solo de las hojas que contribuyeron a la pérdida.

Para promediar los gradientes de dos pasos, llama a `accumulated_backward(&first, 2, false)`, vuelve a llamar a `watch` para los mismos pesos, registra el segundo grafo y llama a `accumulated_backward(&second, 2, true)`. La media local solo está disponible tras el último paso. Con `w = 3` y pérdidas `w²` y `4w`, el gradiente es `(6 + 4) / 2 = 5`. Crea otra cinta para el siguiente lote.

### Ámbitos de registro {#recording-scopes}

`GradientScope.no_grad()` suspende el registro en la cinta actual. `GradientScope.enable_grad()` puede reanudar el registro dentro de un ámbito `no_grad`. `GradientScope.inference_mode()` mantiene el registro suspendido incluso a través de llamadas anidadas a `enable_grad`. Liberar la guarda restaura el modo envolvente. Una excepción comprobada restaura el modo que estaba activo al entrar en la expresión `try` del bloque de recuperación.

El registro se limita al cálculo en curso y no requiere un proveedor de `AutodiffContext`. `with_no_grad(f)` y `with_inference(f)` mantienen la guarda correspondiente mientras se ejecuta `f`. Iniciar una derivada mientras el registro está suspendido informa de un error. Un cálculo escalar realizado mientras el registro está suspendido sigue aportando su valor al resultado y aporta cero a su derivada.

### Posiciones de puntos de control {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` devuelve
posiciones de capas en orden creciente. Una secuencia vacía no tiene posiciones. Para una
secuencia no vacía, la posición cero representa la entrada inicial. El presupuesto limita
cuántas posiciones adicionales conserva la programación. Nueve capas con una ranura
adicional dan `[0, 5]`. Con ocho ranuras, el espaciado de raíz cuadrada da `[0, 3, 6]`.

### Puntos de control de tensores {#tensor-checkpoints}

En el intérprete de bytecode, `core.math.advanced.checkpoint(segment, inputs)`
ejecuta un segmento de tensor una vez. Su `GradientCheckpoint` es propietario del segmento y de sus
tensores de entrada. Llama a `value()` para el resultado directo y a `pullback(seed)` para
una lista de gradientes de entrada en el orden de entrada. Cada pullback recalcula el segmento.
Implementa `CheckpointSegment.forward` de modo que la reproducción genere el mismo resultado
a partir de las entradas guardadas. Su `pullback` recibe esas entradas, la salida
recalculada y el gradiente entrante. Suministra el producto vector–jacobiano para tu
operación. La semilla debe coincidir con la forma y el dispositivo de la salida, y cada gradiente
devuelto debe coincidir con su entrada.

Para el cuadrado de 3, una semilla de −2 da el gradiente −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Para una secuencia de segmentos unarios, `optimal_checkpoint(layers, input)` conserva
la entrada en cada frontera de bloque. Cada bloque contiene hasta
`ceil(sqrt(layers.len()))` capas. Una pasada hacia atrás visita los bloques en
orden inverso, recalcula las salidas de cada bloque y aplica los pullbacks de los
segmentos del último al primero. Una secuencia vacía devuelve la entrada y deja pasar
la semilla. La función cualificada por separado `core.math.autodiff.checkpoint`
marca la cinta de gradientes activa en el intérprete. Usa la API de tensores anterior
cuando una pasada hacia atrás necesite reproducir un segmento suministrado.

### Escalado de pérdida en precisión mixta {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` toma un `Float` positivo
y finito. `scale_loss` aplica esa escala antes de redondear el resultado a
la precisión de almacenamiento del tensor. Por ejemplo, con escala 4 un gradiente Float32
almacenado de −10 se desescala a −2.5. `unscale_and_check(&mut grads)` actualiza
cada tensor de la lista, incluidas las vistas con pasos (strided). Devuelve `false` cuando
cualquier resultado es infinito o NaN. Ese paso reduce la escala a la mitad y reinicia el
contador de crecimiento. Después de 2.000 pasos finitos consecutivos, la escala se duplica.
Una actualización conserva la escala anterior si el nuevo valor sufriría subdesbordamiento a cero
o desbordamiento a infinito.

### Hessianos de funciones escalares {#hessians-of-scalar-functions}

`hessian(f)(&point)` evalúa la función de retorno (callback) una vez y devuelve una
`Matrix<Float>` cuadrada en orden por filas. Cada coordenada de entrada tiene su propia
derivada, incluidas las coordenadas con valores iguales. Un punto vacío da
una matriz de cero por cero. La función de retorno toma un `Vector<Float>` compartido y
devuelve un `Float` finito. Usa `point.get_or(i, 0.0)` para leer una coordenada.

`hvp(f, &point, &direction)` calcula el hessiano multiplicado por una dirección en una
pasada direccional. Toma una componente de dirección finita por cada coordenada de entrada.
Para `f(x, y) = x³ + 2xy + xy²` en `(-2, 3)`, las filas del hessiano son
`[-12, 8]` y `[8, -4]`. La dirección `(2, -3)` da `(-48, 28)`.

Ambas operaciones diferencian las instrucciones escalares alcanzadas por la función de retorno.
Rechazan una coordenada de entrada no finita e informan de un error si la función de retorno
almacena una coordenada diferenciada en un campo de registro.

### Derivadas escalares en modo directo {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` devuelve un `JVPResult`. Llama a `primal()` para tomar prestado el
valor de `f(x)` y a `tangent()` para tomar prestada la derivada direccional. La
función de retorno se ejecuta una vez. Para el cuadrado de 3, una dirección de −2 da un valor
primal de 9 y una tangente de −12. Una dirección cero da una tangente cero.
Para una función que siempre devuelve 3, la tangente es cero incluso cuando su
entrada también es igual a 3.

El intérprete y el backend nativo de macOS admiten estos polinomios de `Float`,
incluida una función de retorno que captura un coeficiente independiente.
Un registro de gradiente anidado lanza un error de diferenciación de orden superior.
Pasar un registro con su propia implementación de `Differentiable` lanza un
error de portador no compatible durante la diferenciación escalar directa.

### Gradientes escalares en el intérprete {#scalar-gradients-in-the-interpreter}

`grad(f)` devuelve una función derivada. `value_and_grad(f)` devuelve una función
que evalúa el primal una vez y devuelve tanto su valor como su derivada.
El tipo de entrada para estas funciones síncronas implementa `Differentiable` y
`Copy`. Un testigo `Copy` garantiza que retirar la entrada no pueda ejecutar un
destructor de usuario. Las interfaces generales `vjp` y `jvp` toman una entrada `Differentiable`.
Su cinta escalar ejecuta aritmética `Float` en el intérprete.

Para `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` da `(20.0, 33.0)`,
y `value_and_grad(f)(-1.0)` da `(80.0, -107.0)`.

`grad_argnums(f, positions)` toma una función de retorno con un argumento posicional.
Seleccionar `[0]` devuelve una lista que contiene la cotangente de ese argumento. Seleccionar
`[]` evalúa la función de retorno una vez y devuelve una lista vacía. Una posición repetida
o un índice fuera de la lista de parámetros de la función de retorno lanza un error cuando se
construye la transformación.

`jacobian` y `gnvp` toman una función de retorno de tipo `fn(&Vector<Float>) ->
Vector<Float>`. Sus entradas y derivadas son vectores. Ejecutar estos
productos sobre vectores no vacíos requiere registro agregado, que la cinta escalar
del intérprete no admite.

`vjp(f, x)` evalúa `f` una vez. El resultado conserva su valor primal y las operaciones
registradas. Llama a `primal()` para tomar prestado ese valor y a `pullback(seed)` para
multiplicar la derivada por una semilla cotangente. Cada pullback comienza con la
semilla suministrada, de modo que puedes reutilizar un resultado tras diferenciar otra entrada.

Para `f(x) = x³ − 4x + 1`, el primal en 2 es 1 y la derivada es 8.
Una semilla de −0.5 da −4. En −1 el primal es 4 y la derivada es −1.
Una semilla de 3 da entonces −3. El intérprete retiene la cinta escalar registrada
después de que el resultado sale de ámbito, por lo que los registros repetidos pueden aumentar la memoria.

En el intérprete, cada registro escalar puede contener hasta 65.536 nodos de tensor. La entrada, los
resultados intermedios y cualquier operando registrado por separado cuentan hacia este límite. Si la
cinta no puede almacenar otra operación, el intérprete rechaza esa derivada.
Un nuevo registro comienza con su propia capacidad.

Durante el registro de gradientes escalares `Float`, un método fuente numérico seleccionado
aporta la aritmética ejecutada por su cuerpo. El receptor y los argumentos explícitos
conservan sus conexiones de gradiente a través de la llamada, al igual que el
escalar devuelto. Esto cubre valores directos y referencias locales pasadas a un
`self` por valor. Los receptores por referencia cuyo origen en la cinta de gradientes no pueda
recuperarse producen un error de gradiente no compatible.
Una regla de derivada integrada para un nombre como `sin` se aplica cuando esa operación
integrada se ejecuta. Un método fuente con ese nombre sigue su propio cuerpo.

Este comportamiento del intérprete no establece diferenciación de tensores ni nativa,
ni valida la transformación independiente del compilador para funciones
`@differentiable`. Consulta [compilación de autodiff](/es/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Atención por producto escalar escalado {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` toma consultas
de forma `[B,H,Q,D]`, claves de forma `[B,H,K,D]` y valores de forma
`[B,H,K,V]`. Su salida tiene forma `[B,H,Q,V]`. Los tres tensores
comparten dispositivo. Cada lote y cabeza calcula su propio softmax sobre las
claves con una escala de `1 / sqrt(D)`. La anchura de características debe ser positiva,
y una secuencia de consultas no vacía necesita al menos una clave.

`memory_efficient_attention_pullback(q, k, v, dy)` acepta una cotangente
con la forma de salida y devuelve los tres gradientes de entrada en orden de consulta,
clave y valor. El pullback recalcula una fila de pesos de atención
a la vez. Ambas funciones admiten tensores `Float` y `Float32` en CPU dentro
del intérprete. Llama directamente al pullback del tensor para esta operación.

Para un lote y una cabeza, las consultas `[0, ln(3)]` y las claves `[0, 1]`
dan probabilidades por fila `[1/2, 1/2]` y `[1/4, 3/4]`. Con valores
`[[2, -1], [6, 3]]`, la salida es `[[4, 1], [5, 2]]`. Una cotangente de salida
de `[[2, -1], [-3, 2]]` da gradientes de consulta `[1, -0.75]`.

### Valores tangentes y coeficientes escalares {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` define `Differentiable` y `AutodiffScalar`.
Ambos están disponibles a través de `core.math` y `core.math.autodiff`.
Llama a `primal.zero_tangent()` para obtener una identidad aditiva. Un vector conserva su
longitud, una matriz conserva sus conteos de filas y columnas, y un tensor dinámico usa
la forma y el dispositivo del tensor primal.

`Float`, `Vector<Float>` y `Matrix<Float>` implementan `Differentiable`.
Sus tangentes tienen el mismo tipo que el primal. `scale_tangent` multiplica
cada elemento por el coeficiente suministrado y devuelve la tangente escalada.
Los tensores dinámicos implementan el protocolo para elementos que satisfacen
`AutodiffScalar`, el cual extiende `RealField` con
`from_float(value: Float) -> Self`.

La conversión `Float` preserva el coeficiente. La conversión `Float32`
redondea a binary32. Por ejemplo, 16777217 se convierte a
16777216 como `Float32` y permanece como 16777217 como `Float`. Estas conversiones
permiten que las reglas tensoriales expresen una constante en el tipo del elemento.
La implementación escalar independiente de `Differentiable` es para `Float`.
Los registros definidos por el usuario pueden implementar el protocolo directamente.
`@derive(Differentiable)` informa la advertencia `W0507` porque el compilador
no tiene generador para ese protocolo.

---

## Capa 7 — Redes neuronales {#layer-7-neural-networks}

Elige un contrato de paso directo según las dependencias que necesite la capa. `Module<In, Out>` tiene un método `forward(&self, input: In) -> Out` libre de contextos. `StochasticModule<In, Out>` declara `using [Random, ComputeDevice]` en la misma operación. Importa `Random` desde `core.context.random` y `ComputeDevice` desde `core.math.gpu`. Ambos protocolos exponen `parameters()` y `parameters_mut()` para tomar prestados los pesos tensoriales.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` y las capas de normalización implementan `Module`. Sus constructores pueden requerir un dispositivo o inicialización aleatoria incluso cuando su paso directo es libre de contextos. `Dropout`, `MultiHeadAttention`, `FeedForward` y `TransformerBlock` implementan `StochasticModule`. Los bloques de atención y transformador toman `AttentionInput(input, mask)`. Para un modelo de espacio de estados que contiene atención, usa la restricción estocástica al llamar a `Jamba`, `JambaLayer` o `MoETransformerBlock`.

`Dropout.new(p)` acepta `0 ≤ p < 1` y comienza en modo de entrenamiento. `eval()` lo cambia a inferencia. La inferencia y el entrenamiento con `p == 0` devuelven la entrada sin cambios y realizan cero extracciones aleatorias. Con `p` positivo, la operación directa muestrea una máscara y escala los elementos retenidos por `1 / (1 - p)`. Una llamada a un proveedor `Random` inyectado implementado con métodos de registro ordinarios también puede fallar en tiempo de ejecución al seleccionar el método del proveedor.

Usa `Parameterized.params()` y `params_mut()` para registros de parámetros con estado de gradiente. `Parameter.from_tensor(data)` toma un tensor flotante existente. `Parameter.new(shape)` crea ceros y requiere `ComputeDevice`. Un optimizador recibe las referencias mutables de los parámetros en `step` y `zero_grad`. Tanto `SGD.simple(lr)` como `AdamW.new(lr, weight_decay)` admiten leer y cambiar la tasa de aprendizaje a través de `Optimizer`.

`core.math.simple.train` acepta un modelo que implemente tanto `Trainable<SimpleTensor, SimpleTensor>` como `Parameterized`. Implementa `zero_grad` para limpiar los gradientes del modelo y `backward` para acumular la derivada suministrada en sus parámetros. Cada lote no vacío suministra un índice de clase entero por cada fila de logits. El bucle de entrenamiento limpia gradientes, ejecuta los pasos directo e inverso del modelo y luego pasa `params_mut()` a `AdamW.step`. El optimizador conserva sus momentos entre épocas dentro de la misma llamada a `train`. Una época vacía deja los pesos sin cambios.

Por ejemplo, considera un modelo de dos clases que suma un sesgo por clase a entradas cero. Comienza ambos sesgos en `1.0` y entrena en la clase `1`, una vez por época. En el intérprete VBC en CPU, dos épocas con la tasa de aprendizaje integrada `0.001` y decaimiento de pesos `0.01` dan sesgos de aproximadamente `0.9979800363` y `1.0019799639`. La pérdida reportada baja de `0.6931` a `0.6921`.

En modo de entrenamiento, `BatchNorm.new(channels).forward(input)` conserva el eje 1 para canales y calcula la media y la varianza poblacional de cada canal a través del lote y de todos los ejes espaciales. La salida tiene la misma forma que la entrada. Con la escala inicial de uno y desplazamiento de cero, un canal con entrada constante produce ceros.

| Operación | Entradas |
| --- | --- |
| `Linear.new` | Anchura de entrada, anchura de salida, indicador de sesgo |
| `Embedding.new` | Tamaño del vocabulario, anchura de incrustación (embedding) |
| `Conv2d.new` | Canales de entrada, canales de salida, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Slice de forma / anchura / conteo de características |
| `MultiHeadAttention.new` | Anchura de incrustación, conteo de cabezas, probabilidad de dropout |
| `FeedForward.new` | Anchura, anchura oculta, probabilidad de dropout, activación |
| `TransformerBlock.new` | Anchura, conteo de cabezas, anchura oculta, probabilidad de dropout |
| `RoPE.new` | Anchura par positiva y base de frecuencia positiva |
| `SGD.new` | Tasa de aprendizaje, momento, decaimiento de pesos |
| `CosineScheduler.new` | Tasa inicial, tasa mínima, pasos de calentamiento, pasos totales |
| `LinearWarmup` | `target_lr` y `warmup_steps` |
| `cross_entropy_loss` | Logits flotantes `[batch, classes]` e índices de clase enteros `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tensores de predicción y objetivo |
| `clip_grad_norm` | Lista mutable de parámetros y norma máxima no negativa |

Las funciones de activación incluyen `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis` y `softplus`.

---

## Capa 8 — SSM y computación distribuida {#layer-8-ssm-distributed}

### `math.ssm` — modelos de espacio de estados {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

En el intérprete de bytecode, `DataParallel<M, I, O>.new(model, devices)` configura un `Module<DynTensor<I>, DynTensor<O>>` clonable para procesar un lote de filas. `I` y `O` toman `Float` por defecto. Pasa un slice no vacío de entradas `Device.CPU`. Con una entrada de CPU, `forward` llama al modelo original una vez. Con múltiples entradas visita los fragmentos (shards) no vacíos en orden, dando a cada uno un clon del modelo. Los tamaños de los fragmentos difieren a lo sumo en una fila, asignando las filas adicionales a los primeros fragmentos. Por ejemplo, cinco filas y dos entradas producen lotes de tres y dos. Las salidas se concatenan a lo largo del eje cero en orden de entrada. Un lote vacío pasa por el modelo original una vez.

`parameters()` y `parameters_mut()` exponen los pesos del modelo original. Los cambios realizados allí son visibles para los clones creados por el siguiente `forward`. Las entradas de GPU se rechazan al construir el envoltorio. En macOS, la compilación nativa de un paso directo con múltiples réplicas puede detenerse antes de la ejecución cuando el compilador no puede determinar el almacenamiento de un arreglo empaquetado a través de las ramas.

`ProcessGroup.world()` lee `WORLD_SIZE` y `RANK` del trabajador lanzado,
o `OMPI_COMM_WORLD_SIZE` y `OMPI_COMM_WORLD_RANK` de Open MPI. Cada par
debe suministrarse junto. Si ambos pares existen, sus tamaños y rangos deben
coincidir. Sin ninguno de los pares, un proceso tiene rango cero en un mundo de uno.
`ProcessGroup.from_ranks(ranks)` toma una lista ordenada no vacía de rangos
globales distintos. Su `rank()` es la posición del invocador en esa lista. Un invocador
fuera del grupo no puede participar. [Entorno de worker](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Entorno de Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

En un grupo de un solo miembro, las reducciones preservan los valores suministrados. `all_gather`
y `gather` añaden un eje inicial de longitud uno. `broadcast` y `gather`
identifican su origen o destino por rango global. Una operación colectiva que
requiera un segundo proceso informa de que el transporte entre procesos no está disponible.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
divide las características de salida entre el grupo. Con la recolección desactivada, cada rango
devuelve sus propias columnas de salida. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` divide las características de entrada. Ambos
constructores requieren `Random` y `ComputeDevice`, y el conteo de características
particionado debe ser divisible exactamente por el tamaño del grupo. `with_bias()` añade un
sesgo entrenable inicializado en cero. `parameters_mut()` expone la matriz
de pesos local seguida de su sesgo opcional.

`RowParallelLinear.local_contribution(input)` calcula el producto local
antes de la suma o el sesgo. Para la entrada completa `[1, 2, 3, 4]` y filas de pesos
locales `[1, 2]` y `[3, 4]`, las dos contribuciones son `5` y `25`.
Con `input_is_parallel` activado, pasa únicamente las características de entrada de este rango.
Un `forward` paralelo por filas completo suma las contribuciones y añade el sesgo
una vez. Requiere la operación colectiva del grupo, al igual que un `forward` paralelo
por columnas con recolección.

`DistributedDataParallel` toma un modelo y un grupo de procesos.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` toma una lista
ordenada de etapas unarias `CheckpointSegment<T>` y sus rangos globales. Para el
`OneFOneBSchedule` local, `forward_backward_1f1b(inputs, &objective)` ejecuta
cada microlote a través de cada etapa, aplica el objetivo escalar y luego llama
al `pullback` de cada etapa en orden inverso. Una ubicación remota falla antes de que se
ejecute la primera etapa. Las demás variantes de planificación no tienen ejecutor.

El objetivo es un `CheckpointSegment<T>` unario cuya salida tiene un elemento.
Su pullback recibe una semilla de `1 / num_microbatches`. El
`PipelineStep<T>` devuelto expone la pérdida media mediante `mean_loss()` y un gradiente
de entrada por microlote, en orden de entrada, mediante `input_gradients()`. Para
las entradas `2` y `−1`, etapas `x²` y `3x + 1`, y un objetivo al cuadrado, la
pérdida media es `92.5` y los gradientes de entrada son `156` y `−24`.

`FSDP<M, In, Out>` envuelve un `Module<In, Out>`. Los tipos de entrada y salida
toman `DynTensor<Float>` por defecto. En un grupo de un solo miembro, cada parámetro y su
gradiente conservan sus formas y valores originales. Las llamadas a `parameters_mut()`
cambian el modelo usado por el siguiente `forward`. `NoShard` y `ShardGradOp` pueden
ejecutar un paso directo replicado localmente. Con varios participantes, `FullShard`
requiere un intercambio de parámetros y `reduce_scatter_grads()` requiere un
intercambio de gradientes. Solicitar cualquiera de los intercambios o configurar precisión mixta
produce un error antes de una llamada al modelo o actualización de parámetros.

`ActorMesh.spawn(dims, init, capacity)` crea actores locales y buzones FIFO acotados. El lanzador admite un anfitrión. Llama a `init(rank)` una vez por GPU lógica y ranura de pipeline en orden de rango. Por ejemplo, `MeshDims.new(1, 2, 2)` crea cuatro actores con rangos del 0 al 3. Usa `mesh.state_at(rank)` para leer el estado actual de un actor.

Llama a `mesh.broadcast(message)` con un mensaje clonable del tipo del actor. Su `List<Bool>` registra si cada buzón aceptó el mensaje en orden de rango. Un buzón lleno o cerrado devuelve `false`. Llamar a `mesh.process_one(rank)` entrega el mensaje más antiguo a ese actor y devuelve su respuesta opcional. Un buzón vacío informa `TryRecvError.Empty` mientras está abierto y `TryRecvError.Disconnected` tras cerrarse.

`mesh.slice_mesh(selector)` selecciona rangos a lo largo de los ejes de anfitrión, GPU y pipeline. Dos selecciones superpuestas se dirigen a los mismos actores. Pasa la malla original al método `broadcast`, `process_one` o `close` de una selección. Para una malla con dos GPUs y dos ranuras de pipeline, seleccionar GPU 1 y todas las ranuras de pipeline apunta a los rangos 2 y 3.

`RdmaRef<T>.from_local(value, actor)` transfiere la propiedad del valor al transporte. Proporciona un `RdmaContext` de confianza con un identificador de dominio único e implementa `RdmaPayload` para el tipo del valor. El token de región identifica una generación del registro. `fetch` y `write` comprueban el dominio y la vigencia del registro antes de la transferencia. El registro puede revocarse después de `is_valid()`, por lo que el proveedor debe volver a comprobar el propietario y la generación al leer o escribir. La biblioteca estándar no incluye un controlador de hardware RDMA.

---

## Capa 9 — Agentes, RAG y barreras de seguridad {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` toma un mensaje de sistema y suministra el esquema JSON
devuelto por `T.json_schema()`. Implementa `JsonSchemaType` y
`TryFrom<JsonValue, Error = AgentParseError>` en el tipo de resultado. Los ejemplos
pasados a `add_example` usan `core.encoding.json.JsonValue`.
`parse_response` acepta un documento JSON completo o una respuesta JSON en bloque cercado (fenced),
rechaza claves de objeto duplicadas y propaga el error de conversión del tipo de
resultado. Un error de sintaxis incluye su desplazamiento en bytes dentro de la respuesta.

`FunctionCall.parse_arguments<T>()` lee un documento JSON completo de la llamada. Implementa `TryFrom<JsonValue, Error = AgentParseError>` en `T` para validar los argumentos decodificados. Texto adicional al final, bloques cercados de Markdown y valores rechazados por la conversión devuelven un error.

`PromptTemplate<Params>` usa los valores de texto suministrados por `Params.to_map()`. Para una plantilla como `é {name}, {name}`, renderizar con el nombre `Ada` produce `é Ada, Ada`. El renderizado preserva los marcadores desconocidos y las llaves dentro de los valores de reemplazo. Usa `validate(&params)` para comprobar que cada marcador tenga un valor suministrado.

`Agent.think(&mut self, observation: Text)` devuelve una respuesta `Text`.
`Agent.act(&mut self, action: Text)` devuelve `Result<JsonValue, Error>`. Su valor de éxito usa `core.encoding.json.JsonValue`.
Ambos métodos reciben una petición propia, que un agente con estado puede guardar
después de que la llamada retorne.

Registra una `Tool` con `LLMAgent.with_tool(tool)` o `ReActAgent.with_tool(tool)` y usa el agente devuelto. `Tool.execute` recibe un `Map<Text, JsonValue>` compartido y devuelve `Result<JsonValue, Error>`. Una herramienta que suma el conteo de caracteres de una etiqueta a un número recibe el texto `é,к` y el entero `7` de `score(label="é,к", count=7)`, y puede devolver `JsonValue.JsonInt(10)`. La forma JSON `{"name":"score","arguments":{"label":"x","count":3}}` pasa los mismos tipos de argumento. Una herramienta desconocida o un argumento con nombre malformado devuelve un error.

Una llamada exitosa a una herramienta añade su resultado JSON a la conversación. Una ejecución ReAct presenta ese resultado al modelo como su siguiente observación, o presenta el error cuando una herramienta falla. Una respuesta final termina el bucle. Agotar `with_max_iterations(n)` devuelve un error. Reemplazar una herramienta bajo el mismo nombre preserva la herramienta en cualquier otro agente que aún la posea. Llamadas directas consecutivas a `act` sobre el mismo `LLMAgent` registrado pueden informar de un diagnóstico de referencia almacenada durante la comprobación de tipos.

Un `LLMAgent` incluye la instrucción de sistema y los turnos anteriores cuando genera una respuesta. `generate(&prompt)` lee el historial de la conversación. `think(observation)` también guarda el mensaje del usuario y la respuesta del asistente como un turno. Llamar a `reset()` borra los turnos y preserva la instrucción de sistema.

`with_max_tokens(n)` limita cada respuesta a `n` tokens generados. Un presupuesto cero omite la llamada al modelo. Con un presupuesto positivo, el tokenizador debe suministrar un prefijo no vacío. El modelo recibe el prefijo completo en cada paso y suministra logits con forma `[1, prefix length, vocabulary]`. La generación se detiene antes de añadir EOS (ID de token 2) a la respuesta.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` acepta
implementaciones separadas de `Guardrail`. Por ejemplo, un
`LengthGuardrail.max_only(3).with_truncation()` de entrada pasa `"écl"` al
agente para la observación `"éclair"`. La regla de salida comprueba la respuesta
de `think`. Una acción bloqueada devuelve un error antes de que `act` alcance al
agente subyacente.

`GuardedAgent<A>` toma `GuardrailChain` por defecto para ambos tipos de política. Una
cadena que posee reglas heterogéneas lanza un error en tiempo de ejecución
cuando libera una regla borrada por tipo. Llamadas mutables repetidas sobre un agente con
estas cadenas también pueden producir un diagnóstico de referencia almacenada durante la
comprobación de tipos. Los tipos de regla concretos preservan su información de propiedad.

`LlmTokenizer.encode(&text)` devuelve una `List<U32>`, y `decode(tokens)` toma un `&[U32]`. Para alimentar IDs de tokens a un modelo, construye un tensor de CPU con `DynTensor.from_indices(values, shape)`. Los valores de entrada son un `&[USize]` en orden por filas y su conteo debe ser igual al producto de las dimensiones. `to_indices()` devuelve los valores enteros exactos en orden por filas.

`SpeculativeDecoder.new(draft, target, k)` toma dos modelos causales que implementan `Module<DynTensor<USize>, DynTensor<Float>>`. Pasa un tensor de tokens en CPU no vacío con forma `[1, length]` a `generate_step(&ids)`. Cada modelo recibe un prefijo completo y devuelve logits con forma `[1, prefix length, vocabulary]`. El borrador (draft) propone `k` tokens voraces (greedy). Una única llamada al objetivo comprueba las propuestas frente a las predicciones de las posiciones de entrada precedentes.

El resultado es un par que contiene la `List<U32>` emitida y su longitud. En la primera discrepancia, la lista termina con la corrección del objetivo. Si todas las propuestas coinciden, la lista incluye un token adicional del objetivo. Un presupuesto de cero llama al objetivo una vez y devuelve un token.

`ContinuousBatcher.new(model, max_batch_size)` acepta un tamaño de lote positivo. Envía IDs de tokens y un presupuesto de generación con `add_request` y guarda el ID de petición devuelto. Cada `step()` admite peticiones en cola por orden de llegada, realiza una llamada al modelo para las peticiones activas que necesitan tokens y devuelve pares `(id, tokens)` completados. Una petición se completa al alcanzar su presupuesto de tokens o al emitir EOS (ID de token 2). Una petición con presupuesto cero devuelve una lista vacía. Un presupuesto positivo requiere un prefijo no vacío.

El modelo recibe un tensor de CPU con relleno a la derecha (right-padded) con forma `[batch, time]` y devuelve logits con forma `[batch, time, vocabulary]`. El planificador toma cada predicción en el token final de esa petición. Un paso que solo contiene peticiones de presupuesto cero omite la llamada al modelo.

En el intérprete, `sample_top_p(logits, p)` trata los elementos de un `DynTensor<Float>` no vacío como una distribución. Ordena las probabilidades de tokens de mayor a menor, conserva el prefijo más corto cuyas probabilidades sumen al menos `p` y muestrea dentro de ese prefijo. El `U32` devuelto es el índice en orden lógico por filas. Con masa de probabilidad cero, el muestreador selecciona el token más probable. Un tensor vacío o un `p` fuera de `[0, 1]` lanza un error. El backend nativo reduce esta operación a argmax para todo `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` construye una capa de inferencia a partir de un `Linear` y preserva su sesgo opcional. Cada fila de salida de la matriz de pesos obtiene su propia escala y punto cero. Ambos anchos de código admitidos, 4 y 8 bits, usan almacenamiento en bytes con signo. En el intérprete, `forward` acepta un vector de entrada o un lote de vectores cuya última dimensión es la anchura de entrada.

`CallableTool<Params, Output>` analiza un documento JSON y llama a la función suministrada cuando `Params.try_from` acepta su valor. Implementa `JsonSchemaType` y `TryFrom<JsonValue, Error = AgentParseError>` en el tipo de parámetro, e `Into<JsonValue>` en el tipo de salida. Por ejemplo, una herramienta que duplica un entero no negativo devuelve `JsonValue.JsonInt(14)` para el texto de argumento `7`. Un JSON malformado y los valores rechazados por el tipo de parámetro producen un error.

`FunctionCallingAgent.with_tool(tool)` registra una `ExecutableTool`. Su esquema suministra el nombre, la descripción y el esquema de parámetros enviados al modelo. `generate_with_tools(messages)` acepta una respuesta del modelo con un arreglo `tool_calls`. Cada entrada suministra un ID, un nombre y un valor de argumento JSON. Por ejemplo, esta respuesta llama a dos herramientas aritméticas en orden.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Cuando `offset` suma tres y `scale` multiplica por tres, la siguiente entrada del modelo contiene `5` bajo `first` y `12` bajo `second`. Los errores de herramienta también portan su ID de llamada. El modelo puede entonces devolver su texto final. Un lote que supere el presupuesto restante ejecuta cero llamadas. Un argumento faltante o un lote vacío devuelve un error. `ToolChoice.Required` exige una llamada inicial, `Specific(name)` comprueba todo el lote frente a ese nombre, y `None` omite el despacho de herramientas.

`FunctionCallResult.success(id, value).to_message_content()` devuelve `MessageContent.FunctionResultContent`. Su campo público `name` contiene el ID de llamada y su campo público `content` contiene el texto JSON del resultado.

`MemoryStore.new(model, dimension)` toma un modelo de incrustación (embedding) que devuelve un vector finito y distinto de cero de la dimensión especificada para cada texto. `add(content, metadata)` almacena una entrada. `add_batch(contents, metadata_list)` empareja cada texto con el mapa de metadatos en la misma posición y requiere listas de igual longitud.

`retrieve(&query, k)` devuelve hasta `k` pares de texto y similitud coseno, ordenados por puntuación con las entradas anteriores primero en caso de empates. Un almacén vacío o un límite cero devuelve una lista vacía sin invocar al modelo. `remove(predicate)` elimina cada entrada cuyos metadatos satisfacen el predicado.

### `math.guardrails` {#math-guardrails}

Usa `ClassificationResult.new()` para crear un resultado vacío. Llama a
`set_score(label, score)` para registrar o reemplazar una confianza entre 0 y 1
inclusive. `get(&label)` devuelve `Maybe<Float>`. Una etiqueta faltante devuelve
`Maybe.None`. Una puntuación de cero devuelve `Maybe.Some(0.0)`.
`exceeds_threshold(&label, threshold)` acepta la igualdad y devuelve `false`
para una etiqueta faltante.

| API | Propósito |
|---|---|
| `ContentClassifier.new(model)` | Envuelve un modelo con los umbrales de categoría predeterminados. |
| `Guardrail` | Protocolo para comprobar texto de entrada y de salida. |
| `PIIFilter.with_patterns(patterns, replacement)` | Usa patrones de censura y texto de reemplazo suministrados por el invocador. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Comprueba las puntuaciones de temas frente a las listas configuradas. |
| `GuardrailChain.new(mode)` | Ensambla comprobaciones de entrada y salida bajo un `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Adjunta comprobaciones separadas a la entrada y a la salida del agente. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight toma 0.5 por defecto
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` acepta un slice prestado de documentos. Un invocador puede
construir una `List<Document>` local y pasar su slice a un almacén genérico.
Un almacén que conserve documentos más allá de la llamada debe poseer los datos que
retiene. La implementación HNSW clona los documentos que tienen incrustaciones (embeddings).

`TextChunker.chunk` mide el tamaño y el solapamiento en valores escalares Unicode. El separador cuenta hacia el tamaño objetivo. Con un objetivo de cuatro, un solapamiento de uno y `|` como separador, `A𝄞|λ|界` produce `A𝄞|λ` y `λ|界`. Los párrafos se mantienen intactos, por lo que un fragmento (chunk) puede superar el objetivo.

`TextChunker.chunk_with_metadata(&text, &metadata)` devuelve una lista de documentos.
Cada documento posee un mapa de metadatos con las entradas suministradas, el
`chunk_index` basado en cero y el conteo `total_chunks`. Un `source` de texto suministra el prefijo
de ID de documento. Por ejemplo, una fuente `manual` da `manual_0` y `manual_1`.
Una fuente faltante o de otro tipo da el prefijo `doc`.
El mapa de entrada conserva su contenido original.

`Document.clone()` otorga a la copia su propio mapa de metadatos. Puedes reemplazar o añadir
una entrada de metadatos en la copia mientras el documento original conserva sus entradas.

`HNSWIndex.search(&query, k)` clasifica los vecinos por distancia euclídea y devuelve
hasta `k` pares de ID de documento y puntuación de similitud. La puntuación es
`1 / (1 + distance)`, de modo que los vecinos más cercanos aparecen primero. Una búsqueda con `k = 0`
devuelve una lista vacía.

---

## Matemática pura {#pure-mathematics}

Interfaces, modelos ejecutables y supuestos matemáticos explícitos usados
por el sistema de verificación y `theory_interop`. El soporte varía según la rama:
un protocolo declarado, una comprobación booleana de leyes y una prueba verificada por el núcleo proporcionan
garantías diferentes.

- **`algebra`** — grupos, anillos, cuerpos, retículos, módulos.
- **`graph`** — estructuras de grafos categóricas, simpliciales y espectrales.
  `graph.dijkstra` calcula pesos mínimos desde un vértice en un grafo dirigido
  con pesos de arista no negativos. El `Map` devuelto asigna cero al vértice
  de inicio, incluso si está ausente del grafo, y omite los demás vértices inalcanzables.
  Las aristas paralelas y las aristas de peso cero participan en el mismo cálculo de camino.
  El intérprete ejecuta el algoritmo sobre `AdjacencyList`. En macOS, la compilación
  nativa se detiene al resolver el iterador de rango entero en el
  barrido de distancia mínima.
- **`category`** — categorías, funtores, transformaciones naturales,
  adjunciones, mónadas, límites, colímites.
- **`topology`** — topología general (point-set), variedades, homología.
- **`analysis`** (y `analysis_axioms`) — análisis real, funcional y teoría de la medida.
- **`logic`** — proposiciones como tipos, términos de prueba, decidibilidad.
- **`hott`** — HoTT cúbica: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, además de portadores concretos `PathInt` (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Un proveedor de cociente `Q` usa una relación `R`
  que implementa `QuotientRelation<A>`. Para un par ordenado `(a, b)`,
  `R.at(a, b)` da el tipo de su evidencia. Dado un testigo de ese tipo,
  `Q.relate(a, b, witness)` devuelve un camino desde `Q.class(a)` hasta `Q.class(b)`.
- **`hott_theorems`** — teoremas demostrados de transporte HoTT, grupoide de
  caminos, `ap` y `PathInt` concreto (véase más abajo).
- **`cubical`** — operaciones de intervalo, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — opéradas, opéradas `E_n`, ∞-opéradas.
- **`number_theory`** (y `number_theory_axioms`) — naturales de Peano,
  primos, divisibilidad, aritmética modular.
- **`coding`** — código de Hamming binario `[7, 4, 3]` y plano de Fano `PG(2, 2)`
  (véase más abajo).

### Teoremas de teoría de tipos homotópica (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` demuestra propiedades de transporte, grupoide de caminos,
funtorialidad y caminos enteros sobre las primitivas de `core.math.hott` sin
ninguna declaración `axiom`:

| Grupo | Táctica de descarga | Teoremas demostrados |
| --- | --- | --- |
| Lemas de transporte (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Estructura de grupoide de tipos (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funtorialidad de `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Leyes concretas de `PathInt` e igualdad | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Codificación algebraica (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` implementa el código de Hamming binario perfecto `[7, 4, 3]`
sobre `F_2` mediante aritmética pura de bits, junto con su estrato de peso 3: el
plano de Fano de siete rectas `PG(2, 2)`. Las palabras son máscaras de bits `Int`
donde la coordenada `j ∈ 1..=7` corresponde al bit `j - 1` y la columna `j` de
la matriz de comprobación de paridad `H` es `binary(j)`, de modo que el síndrome
de un error de un solo bit en la coordenada `j` es igual a `j`.

| Elemento | Signatura / Valor | Semántica |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Máscaras de fila de comprobación de paridad del código de Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Conteo de población SWAR sin bucles (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Peso módulo 2 (`0` o `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` en palabras código, o coordenada `1..=7` del único error de un solo bit más cercano |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` si y solo si `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Corrige cualquier error de un solo bit (identidad en palabras código) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Codificador sistemático que coloca `d0..d3` en las coordenadas `3, 5, 6, 7` y los bits de paridad en `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Extrae el cuarteto de datos de 4 bits (`0..15`) de una palabra código |
| `hamming_codewords` | `fn() -> List<Int>` | Las 16 palabras código en orden ascendente |
| `fano_lines` | `fn() -> List<Int>` | Siete rectas de Fano de `PG(2, 2)` como máscaras de palabra código de peso 3 de 7 bits |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Siete rectas de Fano como subconjuntos de 3 puntos `{p, (p + 1) % 7, (p + 3) % 7}` de `{0..6}` |

Teoremas demostrados (`proof by auto`) en `core.math.coding`:
`hamming7_perfect_tiling` (las bolas de radio 1 alrededor de las 16 palabras
código teselan de forma única las 128 palabras de 7 bits) y
`hamming7_weight_census` (distribución exacta de pesos `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // corromper coordenada 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Modelos categóricos y evidencia de leyes {#categorical-models-and-law-evidence}

Una `InfinityCategory` declara su tipo de objetos `Object`, su tipo de flechas
`Arrow` y las operaciones puras de extremos `source` y `target`. Para
`p: &F` con `F: InfPresheaf<C>`, `p.sections(c)` es el tipo de secciones
de ese prehaz en el objeto `c`. La restricción a lo largo de `f: C.Arrow` toma una
sección de tipo `p.sections(C.target(f))` y devuelve una de tipo
`p.sections(C.source(f))`. Una sección de otro prehaz o de otro
extremo necesita evidencia de que los dos tipos coinciden.

Un sitio empareja una categoría con una topología sobre esa categoría. Dados `category: C`
y `topology: J`, donde `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` construye un `Site<C, J>`. Sus métodos `category()`
y `topology()` toman prestados los valores suministrados. Por ejemplo, en una
categoría con un objeto y su flecha identidad, la topología más gruesa
exige que la criba contenga la identidad. La topología en la que toda
criba cubre también acepta la criba vacía.

El modelo terminal `point_simplicial_set()` implementa `InfinityTopos` con
un objeto y una flecha, ambos de tipo `()`. Su presentación de prehaz usa
la categoría vacía. En cada grado, la única familia vacía de componentes
corresponde al símplex constante en el vértice cero. Tomar una cara o una
degeneración rechaza un símplex en un vértice distinto. En este modelo,
`is_presentable()` devuelve `true`, e `is_cocartesian_closed()` comprueba los
dos compuestos de evaluación y transposición sobre la flecha única. Ambos
métodos devuelven `Bool`.
[Modelo de punto terminal](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Un modelo `SheafInfinityTopos<C>` declara su `Topology`, un tipo de hazificación
para cada prehaz y un tipo de haz representable para su incrustación de Yoneda.
Para un `site: Site<C, X.Topology>`,
`construct_sheaf_topos<C, X>(site)` llama a `X.from_site(site)` y devuelve
el modelo `X` elegido por el invocador.
[Declaraciones de haces y sitios](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Para morfismos geométricos `f: X → Y` y `g: Y → Z`,
`compose_geometric(f, g)` devuelve un morfismo de `X` a `Z`.
Llamar a `apply_direct_image(&simplex)` aplica las acciones directas de
`f` y luego `g`. Llamar a `apply_inverse_image(&simplex)` aplica las acciones
inversas de `g` y luego `f`. Las dos categorías intermedias deben coincidir.
`id_geometric<X>()` suministra acciones identidad que preservan el símplex
de entrada. La biblioteca almacena las declaraciones de adjunción y exactitud por la izquierda
como booleanos. Evaluar una aplicación simplicial comprueba su acción en esa entrada.
[Declaraciones de morfismos geométricos](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
expone `Category<Obj, Mor>` con portadores explícitos de objetos y morfismos.
`Mor` es un tipo plano: `source` y `target` son operaciones, no índices que
restrinjan qué objetos conecta un morfismo. `compose(f, g)` significa **g después de f**.
Su signatura no impone `target(f) == source(g)`; un modelo general
debe manejar esa condición de dominio explícitamente.

Los métodos `left_identity`, `right_identity` y `associativity` devuelven
`Bool`. Son consultas de diagnóstico. La conformidad con el protocolo y un `true`
devuelto no establecen las leyes universales de categoría ni proporcionan valores
de prueba del núcleo.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
proporciona `TerminalCategory`, que implementa `Category<(), ()>`. Tiene un
objeto y una flecha, por lo que todo par de flechas es composable. Sus operaciones
de identidad, composición, origen y destino son ejecutables; las consultas de leyes
comparan expresiones construidas a partir de esas operaciones. La comprobación de código fuente, un consumidor
genérico de categorías y la serialización/ejecución VBC ejercitan este modelo
concreto. No es una implementación de Set, Cat ni Top, y el módulo
no proporciona ningún testigo universal de accesibilidad o de construcción de Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
conserva los portadores en `AccessibleCategory<Obj, Mor, kappa>` y
`LambdaPresentable<Obj, Mor, C, lambda>`, donde `C` debe implementar
`Category<Obj, Mor>`. El `underlying_object` de un objeto presentable devuelve
`Obj`. Estas interfaces enuncian requisitos de modelo; sus consultas booleanas
no son pruebas de regularidad, presentabilidad ni accesibilidad. Las declaraciones
escritas como `axiom` siguen siendo supuestos explícitos.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
almacena presentaciones finitas. Construir `FiniteCategory` o añadir una entrada de tabla
no certifica sus leyes. Sus APIs de consulta de identidad y composición
devuelven `Text` vacío para entradas faltantes, por lo que los invocadores no deben interpretar una
entrada faltante como una identidad o un compuesto establecido.

El [verificador nativo de categorías finitas](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
independiente valida una instantánea de presentación finita. Exige una identidad para cada
objeto y un compuesto para cada par composable, comprueba extremos y
comprueba las ecuaciones de identidad y asociatividad. También vuelve a comprobar las entradas
de tabla almacenadas, incluidas las afectadas al reemplazar un morfismo. Este verificador
no es invocado automáticamente por la API de presentación de Verum, y el éxito
para un modelo finito enumerado no demuestra una afirmación sobre una categoría
infinita.

### Fundamentos de ∞-topos {#topos-foundations}

El módulo de nivel superior `core.math` reexporta `OrthomodularLattice` desde
`core.math.algebra`, `MeasurableSpace` desde `core.math.analysis` y
`SymmetricMonoidalCategory` desde `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, medida, conmutador.
- **`giry`** — `ProbabilityMeasure`, mónada de Giry, `LlmOracle`.
  Usa `FunctorProposal.new(name, log_prob)` para suministrar puntuaciones en orden
  de vocabulario. El método `softmax_probs(&proposals)` del oráculo devuelve una probabilidad por
  propuesta en el mismo orden. A temperatura 2, puntuaciones de `2 * ln(3)`, cero
  e infinito negativo dan probabilidades de 0.75, 0.25 y cero.
  El infinito negativo enmascara una propuesta. Una lista vacía produce una lista vacía.
  Una lista no vacía debe contener una puntuación finita. El método rechaza NaN y el
  infinito positivo, y el oráculo requiere una temperatura positiva y finita.
- **`epistemic`** — grafos finitos de afirmaciones y cobertura de estados.
  `Theory.is_covered_by(&witnesses)` acepta una lista de mapas desde IDs de afirmaciones
  hasta `EpistemicStatus`. Cada afirmación objetivo debe aparecer en al menos un mapa
  en su estado o por encima de él. Diferentes mapas pueden atestiguar diferentes afirmaciones.
  Un objetivo vacío queda cubierto por la familia vacía. Una afirmación objetivo retractada
  sigue necesitando un testigo bajo su propio ID.
  [Declaraciones de teoría y estado](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — estructura cohesiva: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — convolución de Day finita, la unidad de Yoneda y
  `CognitiveExtension`.
- **`sdg`** — geometría diferencial sintética: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), y envoltorios modales
  `ImModality` / `RhModality`.

#### Esperanzas y entropía relativa {#expectations-and-relative-entropy}

Un `MeasuredSpace` suministra `integrate_reference`, que integra un observable
escalar sobre su medida de referencia. Usa `Shared.new(space)` una vez y pasa
clones de ese manejador a densidades sobre la misma medida de referencia.
`ProbabilityMeasure.new(density, reference)` requiere una densidad de tipo
`fn(Float) -> NonNegative`, donde `NonNegative` proviene de `core.math.constants`.
El constructor comprueba que la masa integrada difiera de uno en como máximo
`1e-12`. `measure.expect(&observable)` pondera el observable por la densidad.
Los puntos de densidad cero aportan cero, incluso cuando el observable es infinito allí.

Por ejemplo, asigna a los puntos 0 y 1 pesos de referencia 2 y 1. Las densidades
`p = (1/8, 3/4)` y `q = (1/4, 1/2)` dan entonces probabilidades `(1/4, 3/4)`
y `(1/2, 1/2)`. La media de `p` es 0.75. Con logaritmos naturales,
`kl_divergence(&p, &q)` es aproximadamente 0.130812 y la inversa es aproximadamente 0.143841.
Un conjunto de masa `p` positiva donde `q` se anula da infinito positivo.
`RadonNikodym.new(q, p)` da la densidad de `p` respecto a `q`, aquí 0.5
en el punto 0 y 1.5 en el punto 1. El constructor rechaza masa `p` positiva
sobre un conjunto `q`-nulo. Su derivada toma el valor cero en puntos nulos comunes.

Una medida de Dirac evalúa el observable en su punto. Construye una con
`giry_unit(reference, point)`, o usa `measure.into_giry()` para una densidad.
`giry_map(mu, f, target)` calcula esperanzas componiendo el observable
con `f`. `giry_bind(mu, kernel)` integra la esperanza condicional del núcleo
respecto a `mu`. Construye el núcleo con
`MarkovKernel.new(source, target, conditional)`, usando el mismo origen compartido
que `mu`. Para componer dos núcleos, comparte el primer destino con el segundo origen.

`core.math.quantum_logic.axiom_antitone(a, b)` y `axiom_orthomodular_law(a, b)`
aceptan un `OrthomodularLattice` con `PartialEq`. Ambos derivan el orden de
`a.meet(b).eq(a)`. Cuando `a ≤ b`, el primero comprueba `b⊥ ≤ a⊥` y el segundo
comprueba `a ∨ (a⊥ ∧ b) = b`. Ambas implicaciones se cumplen cuando `a ≤ b` es falso.
`Bool2` y `Pow2` en `core.math.examples` proporcionan esta igualdad.

En `core.math.day_convolution`, `Presheaf<C>` porta el manejador del conjunto de secciones,
la restricción y las funciones de funtorialidad para una categoría base `C: Category<Int, Int>`.
Llama a `day_conv(base, f, g)` para emparejar dos prehaces sobre esa categoría.
Los cinco argumentos de `convolve` son la convolución prestada, un testigo
prestado que implementa `SmcFull<C>`, el objeto destino y dos funciones que
enumeran las secciones de `f` y `g` en un objeto. Para cada flecha desde
`a ⊗ b` hacia el destino, el resultado contiene un `FactorizationTriple` por
par de secciones. Sus campos públicos son `obj_a`, `obj_b`, `mor`, `fa`
y `gb`. Esta lista es la presentación libre del cofin (coend). Calcular el
cofin en sí requiere cocientar por reindexación a lo largo de morfismos.
[Declaraciones de convolución de Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` toma un modelo que implementa `CohesiveStructure<H>`
y recopila su topos base, cuatro funtores, tres modalidades compuestas y tres
testigos de adjunción en un registro `CohesiveToposData<H>`.
`differentially_cohesive_data<H, M>` toma un modelo `DifferentiallyCohesive<H>`
e incluye sus tres modalidades infinitesimales y dos adjunciones adicionales
en `DifferentiallyCohesiveData<H>`. Ambos requieren
`H: InfinityTopos`. El modelo suministra funciones síncronas sobre manejadores
enteros de objetos.

`composed_apply<H>(&modality, &handle)` aplica la función interna una vez
y pasa su resultado a la función externa. La modalidad conserva su
topos ambiente declarado `H`. Cuando la función interna suma cuatro y la función
externa triplica el resultado, la modalidad de forma compuesta asigna el manejador
`5` a `27`.
[Declaraciones de cohesión](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Construir objetos transformados y demostrar las leyes de cohesión para una carga útil
requiere un modelo ambiente concreto y morfismos de comparación verificados. Los envoltorios
modales en `sdg` exponen sus valores subyacentes.
[Declaraciones de SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Recubrimientos finitos de Čech {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
devuelve `Result<CechNerve, CechNerveError>`. En el nivel `k`, una componente
consta de `k + 1` posiciones ordenadas en el recubrimiento. El índice representa
los niveles del 0 al 5 y acepta como máximo `MAX_CECH_COMPONENTS` (1,000,000)
componentes en todos los niveles solicitados. Comprueba el conteo antes de
asignar su copia del recubrimiento. Calcula tuplas individuales bajo demanda.

`component_count(level)` da el número de tuplas. `component(level,
ordinal)` devuelve los manejadores de sus miembros en orden lexicográfico de posiciones.
`face(level, ordinal, position)` elimina una posición y
`degeneracy(level, ordinal, position)` la repite. Estas operaciones devuelven
`Maybe`. Manejadores iguales en posiciones distintas conservan ordinales separados.
Para un recubrimiento `[1001, -12]`, el ordinal 2 en el nivel 1 denota `[-12, 1001]`.
Sus caras tienen los ordinales 0 y 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` comprueba
una sección global entera propuesta de un prehaz finito con valores en conjuntos. Suministra
una implementación de `CechRestrictions` cuyo `to_member` restringe el
candidato a un miembro del recubrimiento. Sus `from_first` y `from_second` restringen
las dos secciones locales al mismo solapamiento ordenado. Un recubrimiento no vacío
requiere nivel 1. La comprobación compara todas las secciones locales y cada solapamiento
ordenado de forma exacta. Un fallo identifica los datos faltantes o la primera
discrepancia. El éxito verifica este candidato. La existencia de una sección
para toda familia compatible, la unicidad y el descenso superior requieren
evidencia matemática adicional.

Los invocadores suministran primero los morfismos de restricción y manejan el
`Result` devuelto por `compute_cech_nerve` antes de comprobar el candidato.
[Declaraciones de Čech finito](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Miscelánea {#miscellaneous}

- **`complex`** — números complejos (`Complex<T>`).
- **`category_finite`** — presentaciones finitas de categorías: objetos, morfismos,
  tablas de identidad y composición.
- **`bitvec`** — vectores de bits de ancho fijo para hardware verificado y criptografía.
- **`observational`** — teoría de tipos observacional (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — implementaciones de referencia desarrolladas que cubren las capas
  de álgebra, categorías, simplicial y topología.
- **`internal`** — `core.math.bytecode.FunctionBody` genera código VBC sin bifurcaciones para la aritmética escalar, el recuento de bits y la lectura de metadatos de tensores. `core.math.mlir.MLIRBuilder` genera MLIR para operaciones escalares. `emit` infiere el tipo del resultado y `emit_typed` comprueba el tipo solicitado. Antes de añadir una instrucción, ambos constructores comprueban el tipo de los operandos y que les pertenezcan. `finish` devuelve los bytes o el texto del módulo sin ejecutar el código generado.

  En `core.math.internal`, `ffi_symbol` busca una coincidencia exacta de biblioteca y símbolo en las entradas `FFIExport` que proporcionas. Si no encuentra ninguna o hay varias, devuelve un error. `ffi_call_raw` comprueba el número de argumentos antes de llamar al adaptador registrado. El adaptador acepta de cero a tres argumentos `USize` y devuelve un valor `USize`. La búsqueda no carga bibliotecas ni interpreta enteros como direcciones de funciones.

  `copy_bytes` y `fill_bytes` validan todo el rango antes de escribir el primer byte. Si los rangos se solapan en un mismo slice mutable de bytes, usa `copy_bytes_within`. `compare_bytes` compara los bytes como enteros sin signo, incluidos los bytes de valor cero. Si un rango no es válido, estas funciones devuelven `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` devuelve un `IntegerValue`. Los enteros que se pueden representar con signo en 48 bits caben directamente en una palabra VBC. Para los valores fuera de ese rango, `IntegerValue` almacena un `I64` de su propiedad. `to_int()` recupera el número original. Un índice de una tabla de la máquina virtual no es válido como palabra VBC que codifica directamente el entero.

- **`simple` / `advanced`** — API de conveniencia / API de grano fino.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  toma prestado un rango de una `List<Byte>` existente. Devuelve
  `Maybe.Some(workspace)` cuando el rango cabe en la lista inicializada y
  sus bytes ocupan direcciones consecutivas. Un rango vacío es válido.
  Posiciones fuera de rango y tramos no vacíos de ranuras de bytes de tamaño palabra devuelven
  `Maybe.None`. El espacio de trabajo utiliza el almacenamiento direccionable en anfitrión suministrado.

  `workspace.alloc(size, alignment)` devuelve un slice mutable de exactamente
  `size` bytes. La alineación es una potencia positiva de dos medida en la
  dirección de almacenamiento real, incluida la posición inicial de un subslice.
  Un espacio insuficiente y una alineación inválida devuelven `Maybe.None` y preservan
  el cursor. Una solicitud de cero bytes puede consumir relleno de alineación. Un almacenamiento
  vacío sin dirección de byte admite alineación uno.
  `capacity()` informa la longitud original, `used()` incluye el relleno y
  `remaining()` informa el espacio aún disponible. Tras el último uso de un slice
  devuelto, `reset()` hace que todo el búfer vuelva a estar disponible y preserva
  su contenido.

  Para realizar reservas sucesivas, pasa el espacio de trabajo a una función que tome
  `&mut Workspace`. Una segunda llamada directa a `alloc` sobre un espacio de trabajo local extraído
  de `Maybe.Some` puede informar `E312` incluso después del último uso del primer slice.
- **`tactics`** — biblioteca de tácticas para automatización de pruebas.

---

## Paquetes fundacionales y de marcos de referencia {#foundational-and-framework-packages}

Junto con las capas de computación científica y matemática pura, `core.math`
aloja cuatro subdirectorios y un conjunto de módulos MSFS y Diakrisis de nivel
superior que dan soporte a la metaclasificación formal, la auditoría de límites
de prueba y la interoperación entre marcos.

:::info{title="Distinción entre teoremas demostrados y axiomas @framework"}
Los módulos de esta rama combinan dos clases distintas de declaraciones:

- **Las declaraciones `theorem` demostradas** son descargadas por la pila de
  verificación de Verum (`proof by auto`, `proof by cubical`, etc.) y no
  introducen nuevas suposiciones externas más allá de los símbolos que citan.
- **Las declaraciones `axiom` con `@framework(<corpus>, "<citation>")`** son
  postulados explícitos de frontera de confianza que citan resultados de la
  literatura matemática externa. Toda dependencia transitiva de un axioma
  `@framework` queda registrada en los certificados de prueba y se enumera
  mediante `verum audit --framework-axioms`.
:::

### Subdirectorios bajo `core/math/` {#subdirectories-under-core-math}

| Subdirectorio | Anillo | Contenido | Teoremas demostrados frente a axiomas `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` en Ring 2) | Paquetes de citas externas: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (metaclasificador), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; subdirectorios anidados `owl2_fs/` (Semántica Directa W3C OWL 2 en `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); y catálogo en tiempo de ejecución `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Casi en su totalidad axiomas `@framework` emparejados con auxiliares puros del registro en tiempo de ejecución (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — espejo parametrizado por testigos de las reglas del núcleo de Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Solo axiomas `@framework(diakrisis, ...)` (sin declaraciones `theorem` demostradas). |
| `rich_s/` | Ring 2 | Portadores de metateoría rica razonable `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), miembros canónicos (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, ∞-topos de Lurie, cohesivo, NCG, motívico) y contraejemplos de independencia (`non_examples`). | Solo axiomas `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Clase `S_S` de estructuras S-definibles (`class_s_s`: `SSMembership`, `RefinedSSMembership`), axiomas y portador del Lema 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`) y `theorems`. | Mixto: `class_s_s` y `axioms` declaran axiomas `@framework(msfs, ...)`; `lemma_3_4.vr` reexporta esos axiomas y demuestra `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` demuestra `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global` y `msfs_refined_ss_depth_nonneg`. |

### Módulos Diakrisis y MSFS de nivel superior {#top-level-diakrisis-and-msfs-modules}

| Módulo | Anillo | Tipos clave y portadores ejecutables | Frontera entre `theorem` demostrado y `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, testigos constructivos (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Solo axiomas `@framework(msfs, ...)` (Proposición 2.2 / 2.3 y refutación `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Solo axiomas `@framework(diakrisis, ...)` (ascenso de universo `κ_1 → κ_2`, reflexión de Drake, no representabilidad, cota ajustada de 2 inaccesibles) |
| `core.math.meta_cls` y `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Dividido: `meta_cls.vr` declara axiomas de paso `@framework(msfs, ...)`; `meta_cls_theorems.vr` demuestra `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full` y `msfs_theorem_9_6_meta_classification_stabilization_full` como `theorem`s sobre esos testigos |
| `core.math.syn_mod_axioms` y `core.math.syn_mod` | Ring 2 | Portadores categóricos `Syn(F)` / `Mod(F)` y puente de accesibilidad | Dividido: `syn_mod_axioms.vr` declara axiomas `@framework(msfs, ...)`; `syn_mod.vr` demuestra `msfs_definition_3_3_o2_via_accessibility` y `syn_mod_lemma_3_4_steps_2_3` como `theorem`s |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Solo axiomas `@framework(msfs, ...)` (Definición 4.4 y puentes de paso AFN-T) |
| `core.math.dual_absolute_layer` y `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness` y protocolos de paso de testigos | Dividido: `dual_absolute_layer.vr` declara axiomas `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` demuestra `msfs_theorem_10_4_ac_oc_morita_duality_full` como `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` demostrado (`diakrisis_refined_t_alpha_rank_nonneg`); cero declaraciones `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` demostrado (`open_question_status_dichotomy`); cero declaraciones `axiom` |

---

## Véase también {#see-also}

- **[simd](/es/docs/stdlib/simd)** — vectores SIMD utilizados internamente por `math.tensor`.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — primitivas sin procesar de CPU/GPU.
- **[theory_interop](/es/docs/stdlib/theory-interop)** — registro de teorías, traducción, auditoría de coherencia y coordenadas MSFS que consumen `math.infinity_topos`, `math.kan_extension` y `math.giry`.
- **[action](/es/docs/stdlib/action)** — promulgaciones del lado DC y catálogo de mónadas de Kleisli emparejados con `core.math`.
- **[architecture](/es/docs/stdlib/architecture)** — fundamento `@arch_module` y anotaciones de estratos MSFS.
- **[proof](/es/docs/stdlib/proof)** — certificados de prueba que verifican las obligaciones de los módulos matemáticos.
- **[Verificación → cúbica y HoTT](/es/docs/verification/cubical-hott)** — tipos de camino cúbicos modelados por `math.hott` y `math.hott_theorems`.
- **[Verificación → axiomas de marco](/es/docs/verification/framework-axioms)** — auditoría de postulados `@framework` en `core.math.frameworks`.

---
sidebar_position: 4
title: Registro de atributos
description: "Documentación de Verum: Registro de atributos."
locale: "es"
canonicalId: "reference/attribute-registry"
canonicalSha256: "684481ebfec38ec2"
slug: "/es/docs/reference/attribute-registry"
---

# Registro de atributos {#attribute-registry}

Todos los atributos estándar, organizados por propósito. Cada fila enumera el
atributo, sus objetivos válidos y una semántica en una línea.

:::caution{title="Veinticuatro de estos aún no existen"}
Comprobado pasando cada atributo documentado al compilador, un archivo por
atributo, con `@zzq_control_absent` y `@inline` como controles dentro de la
misma ejecución:

    92 atributos documentados probados
    24 informan `warning<W0400>: unknown attribute`

También faltan en la tabla de atributos estándar del compilador, así que nada
en ninguna parte los implementa:

`@access_pattern` `@autopoietic` `@bit_offset` `@branch_probability`
`@cap` `@cpu_dispatch` `@cut_elimination` `@device` `@effect`
`@extract` `@extract_contract` `@extract_witness` `@frequency` `@fuzz`
`@infinity_category` `@lto` `@ludic_design` `@meta_macro` `@no_lto`
`@no_return` `@reduce` `@requires_runtime` `@tactic`
`@vbc_direct_lowering`

Un atributo desconocido es una **advertencia**, no un error, por lo que
escribir uno es una operación nula silenciosa: el código compila y el atributo
no hace nada. Eso importa especialmente para `@cap`: véase la nota sobre
[capacidades](/es/docs/stdlib/security/capabilities).

### Cobertura de atributos {#attribute-coverage}

La ejecución anterior probó los 92 atributos de ESTA página. Repetirla sobre
cada bloque ```` ```verum ```` del sitio — 145 atributos, un archivo de prueba
para cada uno, con `@zzq_control_nonsense` dentro de cada archivo para que una
sonda muerta sea visible por nombre en lugar de como un cero silencioso — arroja
**77 advertidos**, de los cuales 47 están escritos en posición de atributo (los
otros 30 son llamadas a metafunciones como `@stringify(x)`, que no son
atributos y se espera que emitan advertencia si se aplican como uno). Once de los
47 ya están nombrados arriba; los 36 restantes aparecen en páginas que no
ofrecen ninguna advertencia al lector:

`@admissibility_certificate` `@arch_corpus` `@assign_to`
`@bridge_encoding` `@bridge_foundation` `@bridge_tier`
`@context_adaptive_literal` `@corecursive` `@current_location`
`@declarative` `@deterministic` `@display` `@generated_for_shape`
`@grad` `@interpolation_handler` `@lift` `@meta` `@mtac`
`@mtac_decision` `@plan` `@println` `@proc_macro`
`@proc_macro_attribute` `@proc_macro_derive` `@repeat`
`@retracted_as_of` `@runtime` `@serde` `@specialise_for`
`@suffixed_literal` `@suppress` `@tactic_provider` `@tag` `@theorem`
`@traced` `@trigger`

Un grupo en esa lista no es un conjunto de atributos faltantes, sino vocabulario
prestado. `@proc_macro`, `@proc_macro_derive`, `@proc_macro_attribute` y
`@declarative` son las palabras de Rust para declarar una macro. Verum declara
una con el **modificador `meta`**, y eso funciona hoy:

```verum
meta fn twice(x: Int) -> Int { x + x }      // compila sin errores
```

`grammar/verum.ebnf` lo dice con todas sus letras — «User-defined macros
(declared with `meta`)» — y no tiene ninguna producción `proc_macro`. El único
`proc_macro_*` en el árbol es una macro derive de **Rust** dentro del *crate*
de enlaces de LLVM.

`@repr` fue la única sonda que el control marcó como no probada: en una función
es un error de objetivo, que aborta antes de la comprobación de atributo
desconocido. Ejecutada de nuevo en un tipo — donde corresponde —, el control se
dispara y `@repr(C)` no advierte sobre nada, así que es conocido. 145 probados,
ninguno sin probar.

Trece más eran desconocidos hasta el mismo día por una razón distinta: estaban
registrados pero faltaban en la propia lista del analizador sintáctico, por lo
que el compilador los llamaba desconocidos mientras el registro los conocía.
Esos ya funcionan (`@trusted`, `@linkage`, `@section`, `@ownership`,
`@visibility`, `@weak` y otros siete), y `make check-parser-attrs` evita que las
dos listas vuelvan a divergir.
:::

## Derive {#derive}

| Atributo | Objetivo | Resultado |
| --- | --- | --- |
| `@derive(Clone)` | Tipo de valor nominal | Reconstruye el valor usando las operaciones declaradas de sus componentes. |
| `@clone(copy)` | Campo nombrado de un tipo que deriva `Clone` | Copia exactamente el valor almacenado. Requiere `Copy` en su portador y preserva el refinamiento declarado del campo. |
| `@derive(PartialEq)` | Tipo de valor nominal | Genera una comparación estructural usando las implementaciones de los campos. |
| `@derive(Eq)` | Tipo de valor nominal | Genera comparación estructural y requiere `Eq` en sus componentes. |
| `@derive(Hash)` | Tipo de valor nominal | Calcula el hash de los campos y del discriminador activo para tipos suma. |
| `@derive(Ord)` | Registro de proyecto no vacío | Genera comparación lexicográfica. La biblioteca estándar proporciona `PartialOrd` mediante su implementación general (*blanket*) para `Ord`. |
| `@derive(Default)` | Registro de proyecto no vacío | Construye el registro a partir de los valores predeterminados de los tipos de sus campos. |

Un `derive` no soportado en un proyecto produce `W0507`. Un tipo que requiera
`Copy`, serialización, visualización (*display*) o un constructor (*builder*)
necesita una implementación explícita del contrato correspondiente. Véanse los
[ejemplos de derive](/es/docs/language/meta/derives).

## Disposición de memoria {#layout}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@repr(C)` | type | Disposición compatible con C, sin reordenamiento |
| `@repr(transparent)` | type (un campo) | disposición idéntica a la del tipo interno |
| `@repr(align(N))` | type | fuerza la alineación a N |
| `@repr(packed)` | type | sin relleno entre campos |
| `@repr(u8)`, `@repr(u16)`, `@repr(u32)`, `@repr(u64)` | tipo suma | Selecciona el ancho del discriminante. |

La [consulta de disposición de tipos](/es/docs/language/type-properties) puede
derivar el tamaño y la alineación de un tipo suma con datos en cada variante
para una única representación sin signo de 8, 16 o 32 bits. El primer campo
comienza en el siguiente límite de ocho bytes.

## Verificación {#verification}

El atributo `@verify` toma una **estrategia semántica**: el solucionador
subyacente (adaptador único, portafolio, …) es un detalle de implementación
elegido por el enrutador de capacidades. Las estrategias están dispuestas en una
escalera de ordinales ν estrictamente monótona; véase
**[verificación → verificación gradual](../verification/gradual-verification.md)**
para la escalera completa y su semántica operacional.

El conjunto completo admitido por la gramática:

| Atributo | Objetivos | ordinal ν | Semántica |
|----------|-----------|:---------:|-----------|
| `@verify(runtime)`           | fn, type | 0          | comprobación de aserciones solo en tiempo de ejecución; sin prueba formal |
| `@verify(static)`            | fn, type | 1          | verificación estática solo a nivel de tipos |
| `@verify(fast)`              | fn, type | 2          | optimiza para verificación rápida (enrutador de capacidades con tiempo límite reducido); puede sacrificar completitud en objetivos difíciles |
| `@verify(complexity_typed)`  | fn, type | < ω (n)    | verificación de aritmética acotada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tiempo polinómico; presupuesto de CI ≤ 30 s. Úsese para protocolos criptográficos, tiempo real y embebidos |
| `@verify(formal)`            | fn, type | ω          | verificación SMT completa con la estrategia predeterminada (opción predeterminada recomendada para producción) |
| `@verify(proof)`             | fn, type | ω + 1      | bloque de tácticas provisto por el usuario; el núcleo vuelve a comprobarlo. Domina a SMT y admite inducción. Úsese para teoremas y lemas fundacionales |
| `@verify(thorough)`          | fn, type | ω · 2      | máxima completitud; carrera de portafolio con tiempo límite extendido; `decreases` / `invariant` / `frame` obligatorios |
| `@verify(reliable)`          | fn, type | ω · 2 + 1  | `thorough` + acuerdo entre solucionadores: dos adaptadores independientes deben devolver ambos UNSAT; cualquier desacuerdo → UNKNOWN |
| `@verify(certified)`         | fn, type | ω · 2 + 2  | `reliable` + materialización de certificado, recomprobación del núcleo, exportación multiformato — requerido para exportación `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)`   | fn, type | ω · 2 + 3  | coherencia operacional débil — α-cert + afirmación simbólica ε; polinómico en `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)`  | fn, type | ω · 2 + 4  | coherencia operacional híbrida — α-cert + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min |
| `@verify(coherent)`          | fn, type | ω · 2 + 5  | coherencia operacional estricta — comprobación bidireccional α/ε; exponencial simple; CI ≤ 30 min. Úsese para código de seguridad crítica que requiera coherencia operacional completa |
| `@verify(synthesize)`        | fn, type | ≤ ω · 3 + 1 | modo de síntesis — genera un término que satisface la especificación en lugar de comprobarla; el enrutador de capacidades delega a un adaptador capaz de sintetizar (basado en SyGuS) |
| `@verify(assume)`            | fn, type | —          | vía de escape — confiar en el programador; **no se realiza ninguna verificación**. Fuera de la escalera; úsese solo cuando la obligación se establezca por medios externos a la tubería de verificación (revisión manual, herramientas externas, axioma fundacional). Rastreado en auditoría mediante `verum audit --assumptions` |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | Marca una afirmación como un axioma confiable tomado de un marco externo. `name` es el identificador del marco (sintaxis de identificador); la cadena es una cita legible por humanos (artículo / URL / sección). Expuesto por `verum audit --framework-axioms` para revisión de cadena de suministro. |

Se pueden encadenar múltiples estrategias (`@verify([proof, static, runtime])`)
para expresar una *cadena de respaldo* de verificación: gana la primera
estrategia exitosa; las estrategias posteriores sirven como red de seguridad para
obligaciones que las anteriores no pudieron descargar. Las cadenas se escriben
de izquierda al de mayor confianza; la escalera de estrategias del lado del
núcleo impone monotonía estricta, por lo que `@verify([runtime, proof])` se
rechaza como una cadena mal formada (el respaldo en tiempo de ejecución nunca
puede fortalecer una prueba).

## Seguridad {#safety}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@trusted` | fn | marca la función como verificada como segura a pesar de operaciones inseguras (rastreado en auditoría) |
| `@unsafe_fn` | fn | marca la función como que requiere un contexto inseguro |
| `@must_use` | fn, type, param | advierte si el valor de retorno no se usa |
| `@unreachable` | rama de `match`, expr | documenta que esta ruta de código es inalcanzable |
| `@deterministic_fp` | fn | semántica de punto flotante reproducible bit a bit. Fija el modo de redondeo a redondeo al par más cercano; prohíbe la contracción FMA (la generación de código emite mul+add separados incluso en objetivos con FMA); restringe las llamadas a libm a `core.math.ieee754_deterministic` (trascendentes con redondeo correcto derivados de CORE-MATH). Por defecto advierte ante llamador/llamado no determinista (facilita la adopción incremental). |
| `@deterministic_fp(strict)` | fn | modo estricto: cualquier llamada a una función sin punto flotante determinista es un error de compilación en lugar de una advertencia. Requerido para rutas de consenso, dinámica de Lindblad paso CPTP y generación de trazas STARK. |

Nota: el estado de función pura usa la forma de palabra clave **`pure fn`** en
la signatura de la función (comprobado por `verum_types::computational_properties`
como una propiedad en tiempo de compilación de 0 ns), no un atributo. Véase
**[lenguaje → atributos](/es/docs/language/attributes)** para la sintaxis
canónica.

## Extracción de programas {#program-extraction}

Los atributos `@extract*` marcan pruebas constructivas y teoremas para la
**extracción de programas** mediante `verum extract`: el archivo emitido contiene
el *contenido computacional* de la función en el lenguaje objetivo elegido.
Esto es distinto de `verum export`, que emite *certificados de prueba* para ser
recomprobados por un demostrador externo.

### Gramática de argumentos {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

El argumento nominal `realize=` acorta la ruta de síntesis del cuerpo: el emisor
genera un envoltorio ligero que delega en la función nativa nombrada. Esto
preserva la signatura superficial verificada mientras vincula el andamiaje
extraído a una primitiva de tiempo de ejecución escrita a mano (*stub*
criptográfico, envoltorio intrínseco, llamada al sistema foránea).

### Tabla de atributos {#attribute-table}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@extract` | fn, theorem, lemma, corollary | extrae como programa ejecutable en el objetivo predeterminado (`verum`). |
| `@extract(<target>)` | igual | extrae a `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | igual | vincula la superficie verificada a la función nativa `fn` en lugar de sintetizar. Objetivo predeterminado = `verum`. |
| `@extract(<target>, realize="fn")` | igual | combina objetivo explícito + vinculación nativa. |
| `@extract_witness` | theorem | emite solo el testigo existencial de una prueba constructiva de existencia; la obligación de prueba se descarga en la escalera de verificación de Verum y no se vuelve a emitir. |
| `@extract_witness(<target>)` | theorem | igual con objetivo explícito. |
| `@extract_witness(realize="fn")` | theorem | vinculación del testigo a una función nativa. |
| `@extract_witness(<target>, realize="fn")` | theorem | combinación completa. |
| `@extract_contract` | fn con tipos de refinamiento | preserva el refinamiento como comprobación de contrato en tiempo de ejecución en el código extraído. |
| `@extract_contract(<target>)` | igual | con objetivo explícito. |
| `@extract_contract(realize="fn")` | igual | envoltorio de contrato vinculado a una primitiva nativa. |
| `@extract_contract(<target>, realize="fn")` | igual | combinación completa. |

Una misma declaración puede llevar múltiples atributos `@extract*`: cada uno
emite un archivo separado en el directorio de su objetivo.

### Rutas de salida {#output-paths}

`verum extract` escribe un archivo por cada par (declaración, objetivo):

| Objetivo | Ruta | Recomprobable por |
|----------|------|-------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Sobrescriba el directorio padre con `verum extract --output <dir>`.

### Ejemplos {#examples}

```verum
// Extracción predeterminada a Verum — recomprobable con `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Extracción a OCaml con cuerpo completo.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Extracción solo del testigo (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    where (Int { result * result <= n })
{ ... }

// Extracción que preserva el contrato a través de una frontera FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Vincular una especificación verificada a un envoltorio intrínseco de ejecución.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Objetivo Coq + vinculación nativa combinados.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Despliegue multiobjetivo de una única definición verificada.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Para la guía completa — matriz de cobertura, pista de auditoría, errores
comunes, integración en la tubería de compilación — véase
**[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**.

Los valores predeterminados de todo el proyecto y las anulaciones por módulo
viven en la sección `[verify]` de `verum.toml` — véase
**[referencia → verum.toml](/es/docs/reference/verum-toml#verify-formal-verification)**.

## FFI {#ffi}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@extern("C")` | fn, bloque extern | Enlazado de C |
| `@extern("C", calling_convention = "X")` | fn | anula la convención de llamada |
| `@ownership(transfer_to = "caller" \| "callee")` | elemento ffi | transferencia de propiedad en la frontera |
| `@ownership(borrow = [...])` | elemento ffi | los parámetros se prestan, no se transfieren |

## Destino y despacho {#target-dispatch}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@device(cpu)` | fn | ejecuta en CPU (predeterminado, normalmente implícito) |
| `@device(gpu)` | fn | enruta a través de la tubería MLIR GPU — activa `VbcToMlirGpuLowering` en la Fase 7 |
| `@kernel` | fn | marca como kernel de GPU (implica `@device(gpu)`) con semántica de lanzamiento de kernel |
| `@differentiable` | fn | sintetiza un compañero VJP en diferenciación automática de la Fase 4a |
| `@thread_local` | static | almacenamiento local por hilo |
| `@naked` | fn | sin prólogo / epílogo (solo trampolines en ensamblador) |
| `@intrinsic("name")` | fn | primitiva provista por el compilador (declaración adelantada) |

## Optimización {#optimisation}

### Expansión en línea {#inlining}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@inline`            | fn | sugiere expansión en línea (el compilador decide — equivalente a `@inline(suggest)`) |
| `@inline(always)`    | fn | fuerza la expansión en línea en cada sitio de llamada |
| `@inline(never)`     | fn | prohíbe la expansión en línea (p. ej., para rutas de error frías) |
| `@inline(release)`   | fn | expande en línea solo en compilaciones *release*; se trata como `suggest` en compilaciones de depuración |
| `@hot`               | fn | marca como ruta caliente; sesga la optimización y disposición |
| `@cold`              | fn | marca como ruta fría; sesga en sentido contrario |
| `@likely`            | rama | sugerencia de predicción de saltos — probablemente tomada |
| `@unlikely`          | rama | sugerencia de predicción de saltos — probablemente no tomada |

### Bucles y vectorización {#loops-vectorisation}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@unroll`             | bucle | la forma simple solicita desenrollado completo — equivalente a `@unroll(full)` |
| `@unroll(N)`          | bucle | desenrolla exactamente `N` iteraciones |
| `@unroll(full)`       | bucle | desenrolla completamente el bucle |
| `@no_unroll`          | bucle | impide el desenrollado del bucle |
| `@vectorize`          | bucle | habilita la autovectorización (predeterminado — equivalente a `@vectorize(auto)`) |
| `@vectorize(force)`   | bucle | fuerza la vectorización; emite un diagnóstico si el bucle no puede vectorizarse |
| `@simd(prefer)`       | bucle | intenta vectorizar, recurre a escalar si resultara inseguro |
| `@simd(never)` / `@no_vectorize` | bucle | deshabilita la vectorización por completo |
| `@vectorize(width: N)` | bucle | sugerencia opcional de ancho (p. ej., 4, 8, 16); ortogonal al modo |
| `@no_alias`           | bucle | afirma que los punteros en el cuerpo del bucle no tienen *aliasing* |
| `@ivdep`              | bucle | afirma que no existen dependencias de datos entre iteraciones (sugerencia estilo Intel) |
| `@parallel`           | bucle | marca para autoparalelización |
| `@reduce(op)`         | bucle | declara un operador de reducción (`add` / `multiply` / `min` / `max` / `bitand` / `bitor` / `bitxor` / `and` / `or`; la forma de operador `+` / `*` / `&` / `|` / `^` / `&&` / `||` se analiza a la misma variante) |
| `@prefetch(read \| write, locality: N)` | expr | sugerencia de precarga en caché; `locality` es 0–3 (0 = *streaming* / sin localidad temporal; 3 = alta localidad temporal) |
| `@access_pattern(sequential \| random \| streaming)` | campo, expr | declara el patrón de acceso para optimizaciones de disposición / precarga |

### Generación de código {#code-generation}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn | anula el nivel de optimización global para esta función |
| `@multiversion`         | fn | emite múltiples versiones para despacho por características de CPU |
| `@cpu_dispatch(features)` | fn | tabla de despacho por característica de destino |
| `@target_cpu("name")`   | fn, módulo | fuerza una CPU de destino específica (p. ej., `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | habilita / deshabilita características específicas de CPU |
| `@black_box`            | fn, expr | barrera de optimización — impide el plegado de constantes a través del valor |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | fuerza la evaluación en tiempo de compilación / plegado con optimización / propagación agresiva respectivamente |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | semántica de punto flotante reproducible bit a bit — véase [Seguridad](#safety) |

### LTO y enlazado {#lto-linkage}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@no_lto`              | fn, módulo | excluye de la optimización en tiempo de enlazado (LTO) |
| `@lto(always)`         | fn, módulo | fuerza LTO incluso en compilaciones de depuración |
| `@lto(thin)`           | fn, módulo | usa Thin LTO para esta unidad |
| `@visibility(hidden \| default \| protected)` | fn, static | visibilidad de símbolo |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn, static | enlazado granular. `weak` / `linkonce*` / `common` admiten múltiples definiciones (fusionadas por el enlazador); las demás requieren una definición única. |
| `@weak`                | fn, static | abreviatura de `@linkage(weak)` |
| `@naked`               | fn | no emite prólogo / epílogo (control a nivel de ensamblador) |
| `@used`                | fn, static | conserva el símbolo aunque parezca no referenciado |
| `@no_return`           | fn | la función nunca retorna (entra en pánico / aborta / entra en bucle infinito) |
| `@link_section("name")` | fn, static | coloca en una sección ELF / Mach-O / PE con nombre |
| `@no_mangle`           | fn, static | deshabilita la decoración de nombres (*name mangling*) |
| `@link_name("name")`   | fn, static | anula el nombre de enlazador |

### PGO (optimización guiada por perfil) {#pgo-profile-guided-optimisation}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@profile`                   | fn | marca para perfilado (la pasada de instrumentación recopila conteos) |
| `@profile("name")`           | fn | perfila bajo un grupo con nombre (separa informes calientes / fríos) |
| `@frequency(N)`              | fn | llamadas esperadas por segundo suministradas manualmente; el optimizador las trata como un oráculo cuando no hay datos de PGO |
| `@branch_probability(P)`     | rama | probabilidad de toma de rama suministrada manualmente (`0.0`–`1.0`) |

### Disposición de memoria {#memory-layout}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@align(N)`            | type, field | fuerza la alineación a `N` bytes |
| `@bit_offset(N)` / `@bits(N)` | campo de bits | ubicación / ancho a nivel de bits |
| `@endian(little \| big)` | type, field | orden de bytes para serialización |
| `@section(idx)`        | static | coloca en un índice de sección del enlazador distinto del predeterminado |
| `@register_block` / `@register_offset(N)` | type | disposición de E/S mapeada en memoria |
| `@bitfield`            | type | declara un registro empaquetado de campos de bits |

### Disciplina de niveles {#tier-discipline}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@vbc_direct_lowering` | fn (intrínseco) | La función intrínseca se reduce directamente a un código de operación VBC sin un marco de llamada normal. Se usa en primitivas de tiempo / CPU / espera en `core/intrinsics/runtime/`; los usuarios no deben aplicar manualmente este atributo. |
| `@llvm_only`           | fn | la función no puede ejecutarse en el intérprete VBC (Nivel 0). El compilador rechaza ejecuciones `--tier=interpret` que alcancen esta función. |
| `@requires_runtime`    | fn | declara una dependencia específica de característica del entorno de ejecución (p. ej., ejecución asíncrona, despacho de GPU); no proporcionarla produce un diagnóstico tipado en tiempo de enlazado. |

## Pruebas {#testing}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@test` | fn (sin argumentos) | registra como prueba unitaria; pasa si y solo si retorna sin entrar en pánico |
| `@property` | fn (parámetros tipados) | prueba basada en propiedades — el arnés alimenta N entradas aleatorias por invocación (100 por defecto) y realiza reducción integrada (*shrinking*) al fallar. Véase **[Herramientas → Pruebas basadas en propiedades](/es/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | anula el número de iteraciones por propiedad (entero positivo). |
| `@property(seed = 0x…)` | fn | fija una única semilla determinista — útil para CI y para reproducir un fallo específico. |
| `@test_case(args…)` | fn (parámetros posicionales) | parametriza una prueba. Repetir el atributo expande la función en `fn_name[0]`, `fn_name[1]`, … Cada caso se ejecuta como una entrada de prueba separada. Los argumentos aceptan literales `Int`, `Bool`, `Text`, `Float` (y formas negadas). |
| `@ignore` / `@ignored` | fn | omite en ejecuciones normales. Aparece en `--format pretty` con `… ignored`. Vuelva a habilitar con `--include-ignored` (todas) o `--ignored` (solo ignoradas). |
| `@bench` | fn | registra como *benchmark* — véase **[Herramientas → Benchmarking](/es/docs/tooling/testing#benchmarking)** para las opciones del arnés (`--warm-up-time`, `--measurement-time`, líneas base, etc.). |
| `@bench(group)` | fn | asocia el *benchmark* a un grupo con nombre (se muestra en el informe y se preserva en la salida JSON/CSV). |
| `@fuzz` | fn | registra como objetivo de *fuzzing* (infraestructura de fuzzing VCS — distinta de PBT). |

## Compilación condicional {#conditional-compilation}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@cfg(feature = "X")` | cualquiera | incluye si la característica X está habilitada |
| `@cfg(target_os = "X")` | cualquiera | guarda de sistema operativo |
| `@cfg(target_arch = "X")` | cualquiera | guarda de arquitectura |
| `@cfg(debug_assertions)` | cualquiera | solo en modo de depuración |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | cualquiera | composición |

## Parámetros y campos {#parameters-fields}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@unused` | param | silencia las advertencias de parámetro no usado |
| `@must_use` | fn, type, field | advierte si se descarta el resultado |
| `@validate(min = X, max = Y)` | field | deriva un refinamiento |
| `@validate(matches = rx#"...")` | field | validación por expresión regular |
| `@serialize(rename = "...", skip, skip_if_null)` | field | control de serialización |
| `@deserialize(default, alias = "...")` | field | control de deserialización |

## Meta {#meta}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@const expr` | expr | fuerza la evaluación en tiempo de compilación |
| `@meta_macro` | meta fn | expone como macro invocable `@name(...)` |
| `@tactic` | meta fn | expone como táctica de prueba |
| `@llvm_only` | fn | no puede ejecutarse en el intérprete VBC |
| `@requires_runtime` | fn | necesita una característica específica del entorno de ejecución |

## Documentación {#documentation}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@doc("...")` | cualquiera | comentario de documentación |
| `@doc(hidden)` | cualquiera | excluye de la documentación generada |
| `@deprecated(since = "...", note = "...")` | cualquiera | marca como obsoleto |

## Miscelánea {#miscellaneous}

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@std` | cualquiera | marcador de biblioteca estándar |
| `@internal` | cualquiera | solo interno (ignorado por `verum doc`) |
| `@specialize` | impl | instancia de especialización |
| `@universe_poly` | fn, type | habilita el polimorfismo de universos |
| `@cap(name = "X", domain = "Y")` | fn | No soportado como anotación de autorización integrada; véanse las [limitaciones de capacidades](/es/docs/stdlib/security/capabilities). |

## Supresión y promoción de lints {#lint-suppression-promotion}

Anulaciones de severidad en el código fuente para `verum lint`. El primer
argumento es el nombre de la regla como **literal de cadena** (en *kebab-case*,
coincide exactamente con las claves de `[lint.severity]`); `reason = "..."` es
opcional hoy, pero recomendable.

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@allow("rule", reason = "...")` | fn, type, theorem/lemma/corollary, axiom, nivel de módulo | suprime diagnósticos de la regla nombrada para todo lo que esté dentro del rango fuente del elemento |
| `@deny("rule")` | igual | fuerza la regla a **error** para todo dentro del rango del elemento |
| `@warn("rule")` | igual | fuerza la regla a **advertencia** |

Ejemplos:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ true };

@deny("todo-in-code")
public fn release_critical() { … }

@warn("deprecated-syntax")
fn experimental() { … }
```

En caso de solapamiento gana la supresión más específica (rango fuente más
pequeño); los atributos en el código fuente siempre prevalecen sobre
`[lint.severity]` y las opciones de CLI.
Véase **[Referencia → Configuración de lints → pila de precedencia](/es/docs/reference/lint-configuration#precedence-stack)**.

## Atributos de asesoramiento Diakrisis Parte B {#diakrisis-part-b-advisory-attributes}

Estos atributos anotan funciones, teoremas y tipos según los ejes fundacionales
de Diakrisis. Son *informativos*: el compilador no despacha sobre ellos; se
validan mediante metafunciones en `core/meta/diakrisis_attrs.vr` y se exponen
a herramientas posteriores (auditoría, IDE, futuras escaleras de verificación)
sin inflar la gramática.

| Atributo | Objetivos | Semántica |
|----------|-----------|-----------|
| `@effect(<kind>)` | fn, theorem | clasificador de efecto computacional. Clases: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | nivel (∞,∞)-categórico. Nivel: entero \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | coordenada de punto fijo ε + presupuesto de aproximación de profundidad finita (Teorema 141.T). |
| `@ludic_design` | type, value | marca un valor como diseño de lúdica (árbol de prueba evaluado perezosamente). |
| `@cut_elimination[(bound = <int>)]` | fn, theorem | cota de pasos de eliminación de cortes. Predeterminado 1000. |

Ejemplos:

```verum
// Función clasificada como que realiza E/S.
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

// Marcador de tipo de (∞, 1)-categoría (nivel Lurie HTT).
@infinity_category(omega)
public type Topos is { ... };

// Cómputo recursivo autopoiético con corte de profundidad 32.
@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

// Diseño de prueba de lúdica con cota predeterminada de eliminación de cortes (1000).
@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

// Cota inferior explícita para CI con presupuesto ajustado.
@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

**Nota de arquitectura**: estos atributos son marcadores informativos, no
primitivas de despacho del compilador. Viven en el metasistema según el
principio *los atributos tipados están reservados para el despacho interno del compilador*.
La validación reside en las metafunciones `parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design` y
`parse_cut_elimination` (todas en `core/meta/diakrisis_attrs.vr`).

### Lectura de atributos de asesoramiento {#reading-advisory-attributes}

Lea el nombre y el rango fuente mediante `Attribute.name()` y `Attribute.span()`.
`first_arg()` y `get_arg(index)` toman prestados los argumentos en el orden
del código fuente. Un argumento faltante, un índice negativo o un índice fuera
de rango devuelve `Maybe.None`. `AttributeArg.is_named()` distingue los
argumentos nominales de los posicionales. `has_name(name)`, `as_ident()`,
`as_string()` y `as_int()` comprueban el nombre real del argumento y la clase
de su valor.

`get_named_arg(name)` toma prestado el primer argumento coincidente.
`named_args()` y `positional_args()` conservan cada uno el orden de las
entradas coincidentes, incluidos los duplicados. `as_key_values()` devuelve
nombres en propiedad y valores prestados. Para conservar pares clave-valor
completos después de que el atributo salga de ámbito, consúmalo con
`into_key_values()`. Ambas operaciones preservan los nombres duplicados y
omiten las entradas posicionales.

`as_ident_list()` copia los valores identificadores de los argumentos
posicionales y nominales, en orden del código fuente. Los identificadores
repetidos conservan sus posiciones. Los literales de cadena y los números se
omiten. Los nombres devueltos siguen disponibles después de que el atributo
salga de ámbito.

Los analizadores informativos conservan el rango fuente suministrado. Por
ejemplo, un identificador `ExN` pasado a `parse_effect_attr` produce la clase
canónica `DiakrisisEffectKind.Exception`. Un literal de cadena con la misma
ortografía produce `Maybe.None`. Lea el valor validado con `kind()`, `level()`,
`epsilon()` y `depth()`, o `bound()`, según el atributo.

## Atributos personalizados {#custom-attributes}

Definidos por el usuario mediante `@meta_macro` (véase
**[Lenguaje → metaprogramación](/es/docs/language/meta/overview)**).

Los atributos informativos Diakrisis Parte B anteriores se implementan ellos
mismos mediante esta misma infraestructura de metamacros: los usuarios pueden
añadir sus propios clasificadores en metamódulos hermanos sin modificar el
compilador.

## Véase también {#see-also}

- **[Lenguaje → atributos](/es/docs/language/attributes)** — guía a nivel de
  uso.
- **[Lenguaje → metaprogramación](/es/docs/language/meta/overview)** — cómo
  escribir los suyos propios.
- **[Referencia → gramática](/es/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  clasificación completa de atributos (internos del compilador frente al
  metasistema).

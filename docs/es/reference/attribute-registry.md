---
sidebar_position: 4
title: Registro de atributos
description: "Referencia completa de los atributos de declaración de Verum, objetivos válidos, argumentos y reglas de validación."
locale: "es"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/es/docs/reference/attribute-registry"
---

# Registro de atributos {#attribute-registry}

Todos los atributos de declaración estándar, organizados por propósito. Cada tabla enumera la
escritura del atributo, sus objetivos válidos y su semántica.

Los atributos de declaración son validados por el validador de atributos del analizador sintáctico
(`crates/verum_fast_parser/src/attr_validation.rs`) y el registro estándar de atributos
(`crates/verum_types/src/attr/standard.rs`). Todo atributo de
`standard.rs` es reconocido por `attr_validation.rs`, junto con los atributos
de especificación consumidos por el compilador y el prefijo `@builtin_*`.

:::caution{title="Códigos de validación de atributos y nombres no registrados"}

El validador del analizador sintáctico emite cuatro códigos de diagnóstico para los atributos de declaración:

| Código | Significado |
| ------ | ----------- |
| `W0400` | Atributo desconocido (aceptado como advertencia sin efecto en el modo predeterminado). |
| `W0401` | Atributo válido aplicado a un objetivo no compatible (por ejemplo, `@inline` en un campo o `@value` en una función). |
| `W0402` | Par de atributos en conflicto en un mismo elemento (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), o atributo desconocido rechazado en modo estricto (`allow_unknown = false`). |
| `W0403` | Atributo no repetible duplicado (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Además, `@repr` sobre una función se rechaza incondicionalmente como un error
de compilación durante la validación de objetivos del pipeline
(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
invocada desde `phase_type_check`).

**Atributos actualmente no registrados (emiten `W0400`):** los siguientes nombres están
documentados como anotaciones de nivel de diseño o no compatibles y **no** están
registrados en `attr_validation.rs`:

- `@cap` — no compatible como anotación de autorización integrada (véase
  [capacidades](/es/docs/stdlib/security/capabilities)).
- `@fuzz` — anotación de banco de pruebas fuzz de VCS (no está en la tabla de atributos del compilador).
- `@requires_runtime` — marcador no registrado de dependencia de funcionalidad en tiempo de ejecución (no implementado; emite `W0400` en el código fuente).
- `@tactic` — las tácticas de prueba se declaran mediante sintaxis de tácticas en lugar de un atributo.
- `@vbc_direct_lowering` — marcador interno de reducción (lowering), no es un atributo de código fuente registrado.

**Convenciones de nomenclatura de Verum:** Verum declara macros con `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`
y `@interpolation_handler("name")`, todos ellos registrados. Utilice las
grafías canónicas `@noreturn`, `@offset(N)` y `@ignore`.

:::

## Inicio rápido {#quick-start}

Combine `@derive(Clone, PartialEq, Eq)`, `@repr(C)` y `@inline(always)` en un
registro y una función auxiliar verificados por el registro de atributos:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derivación {#derive}

| Atributo | Objetivo | Resultado |
| --- | --- | --- |
| `@derive(Clone)` | Tipo de valor nominal | Reconstruye el valor usando las operaciones declaradas de sus componentes. |
| `@clone(copy)` | Campo con nombre de un tipo que deriva `Clone` | Copia el valor almacenado exactamente. Requiere `Copy` en su portador y preserva el refinamiento declarado del campo. |
| `@derive(PartialEq)` | Tipo de valor nominal | Genera una comparación estructural usando las implementaciones de los campos. |
| `@derive(Eq)` | Tipo de valor nominal | Genera una comparación estructural y requiere `Eq` en sus componentes. |
| `@derive(Hash)` | Tipo de valor nominal | Calcula el hash de los campos y del discriminador activo en los tipos suma. |
| `@derive(Ord)` | Registro de proyecto no vacío | Genera una comparación lexicográfica. La biblioteca estándar proporciona `PartialOrd` mediante su implementación general para `Ord`. |
| `@derive(Default)` | Registro de proyecto no vacío | Construye el registro a partir de los valores predeterminados de los tipos de sus campos. |

Una derivación no compatible en un proyecto produce `W0507`. Un tipo que requiera `Copy`,
serialización, visualización o un constructor necesita una implementación explícita del
contrato correspondiente, salvo que se construya mediante un generador de derivación registrado en herramientas.
Véase [implementaciones de protocolos derivadas](/es/docs/language/meta/derives).

## Disposición en memoria {#layout}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@repr(C)` | `type` | Disposición compatible con C, sin reordenación de campos |
| `@repr(transparent)` | `type` (un campo) | disposición idéntica a la del campo interno |
| `@repr(align(N))` | `type` | fuerza la alineación a `N` bytes |
| `@repr(packed)` | `type` | sin relleno (padding) entre campos |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | tipo suma | selecciona el ancho del discriminante (también se aceptan `Int8`..`Int64` con signo, `Byte`, `USize`/`ISize` y alias en minúsculas como `u8`..`u64`) |
| `@align(N)` | `type`, campo | fuerza la alineación a `N` bytes |
| `@packed` | `type` | elimina el relleno entre campos (en conflicto con `@bitfield`) |
| `@bitfield` | `type` | declara un contenedor de campos de bits empaquetado (en conflicto con `@repr` y `@packed`) |
| `@bits(N)` | campo | especifica el ancho en bits `N` para un campo en un tipo `@bitfield` |
| `@offset(N)` | campo | especifica el desplazamiento explícito en bits `N` en una disposición `@bitfield` dispersa |
| `@endian(big \| little \| native)` | `type`, campo | especifica el orden de bytes para campos de bits multibyte y serialización |
| `@register_block` | `type` | marca un bloque de registros de hardware mapeado en memoria |
| `@used` | `static`, `const` | evita la eliminación de código muerto del símbolo |

La [consulta de disposición de tipos](/es/docs/language/type-properties) puede derivar el tamaño
y la alineación de una suma con datos en cada variante para una única representación sin signo de 8,
16 o 32 bits. El primer campo comienza en el siguiente límite de ocho bytes.

## Verificación {#verification}

El atributo `@verify` recibe una **estrategia semántica** — el solucionador
subyacente (adaptador único, portafolio, …) es un detalle de implementación elegido
por el enrutador de capacidades. Las estrategias se disponen en una escalera
estrictamente monótona de ordinales ν; véase
**[verificación → verificación gradual](../verification/gradual-verification.md)**
para la escalera completa y su semántica operacional.

El conjunto completo admitido por la gramática:

| Atributo | Objetivos | ordinal ν | Semántica |
| -------- | --------- | :-------: | --------- |
| `@verify(runtime)` | `fn`, `type` | 0 | solo comprobación de aserciones en tiempo de ejecución; sin prueba formal |
| `@verify(static)` | `fn`, `type` | 1 | solo verificación estática a nivel de tipos |
| `@verify(fast)` | `fn`, `type` | 2 | optimiza para verificación rápida (enrutador de capacidades con tiempo límite reducido); puede sacrificar completitud en objetivos difíciles |
| `@verify(complexity_typed)` | `fn`, `type` | < ω (n) | verificación en aritmética acotada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tiempo polinómico; presupuesto CI ≤ 30 s. Úsese para protocolos criptográficos, tiempo real, sistemas embebidos |
| `@verify(formal)` | `fn`, `type` | ω | verificación SMT completa con la estrategia predeterminada (valor predeterminado recomendado para producción) |
| `@verify(proof)` | `fn`, `type` | ω + 1 | bloque de tácticas proporcionado por el usuario; el núcleo vuelve a comprobarlo. Domina sobre SMT y admite inducción. Úsese para teoremas / lemas fundacionales |
| `@verify(thorough)` | `fn`, `type` | ω · 2 | máxima completitud; carrera en portafolio con tiempo límite extendido; `decreases` / `invariant` / `frame` obligatorios |
| `@verify(reliable)` | `fn`, `type` | ω · 2 + 1 | `thorough` + concordancia entre solucionadores: dos adaptadores de solucionador independientes deben devolver ambos UNSAT; cualquier desacuerdo → UNKNOWN |
| `@verify(certified)` | `fn`, `type` | ω · 2 + 2 | `reliable` + materialización de certificados, recomprobación del núcleo, exportación multiformato — requerido para exportar `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | `fn`, `type` | ω · 2 + 3 | coherencia operacional débil — certificado α + afirmación ε simbólica; polinómica en `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | `fn`, `type` | ω · 2 + 4 | coherencia operacional híbrida — certificado α + monitor ε en tiempo de ejecución; acotado por traza; CI ≤ 5 min |
| `@verify(coherent)` | `fn`, `type` | ω · 2 + 5 | coherencia operacional estricta — comprobación bidireccional α/ε; exponencial simple; CI ≤ 30 min. Úsese para código crítico para la seguridad que requiera coherencia operacional completa |
| `@verify(synthesize)` | `fn`, `type` | ≤ ω · 3 + 1 | modo de síntesis — genera un término que satisface la especificación en lugar de comprobarlo; el enrutador de capacidades despacha a un adaptador capaz de sintetizar (basado en SyGuS) |
| `@framework(name, "citation")` | `axiom`, `theorem`, `lemma` | — | marca una sentencia como un axioma confiable tomado de un marco externo. Expuesto por `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | `axiom`, `theorem`, `lemma` | — | cita de puente de traducción entre marcos. |

Se pueden encadenar múltiples estrategias (`@verify([proof, static, runtime])`) para
expresar una *cadena de respaldo* de verificación — la primera estrategia exitosa gana;
las estrategias posteriores sirven de red de seguridad para las obligaciones que las
anteriores no pudieron descargar. Las cadenas se escriben de izquierda a más confiable; la
escalera de estrategias del lado del núcleo impone monotonía estricta, por lo que `@verify([runtime, proof])`
se rechaza como una cadena mal formada.

## Seguridad {#safety}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@trusted` | `fn` | marca la función como verificada como segura a pesar de operaciones inseguras (rastreado en auditoría) |
| `@unsafe_fn` | `fn` | marca la función como necesitada de un contexto inseguro |
| `@must_use` / `@must_use("msg")` | `fn`, `type` | advierte si el valor de retorno no se utiliza |
| `@must_consume` | `type` | alias de `type linear` — el valor debe consumirse exactamente una vez |
| `@must_handle` | `type` | tipo de error/resultado que los llamadores deben manejar |
| `@noescape` | parámetro | restringe un préstamo de parámetro gestionado a la llamada síncrona |
| `@unreachable` | rama de `match`, expresión | documenta que esta ruta de código es inalcanzable |
| `@pure` | `fn` | alias de atributo que afirma ausencia de efectos secundarios (prefiera el modificador `pure fn`) |
| `@deterministic_fp` | `fn` | semántica de punto flotante reproducible bit a bit. Fija el modo de redondeo a redondeo al par más cercano; prohíbe la contracción FMA; restringe las llamadas a libm a `core.math.ieee754_deterministic`. Por defecto advierte ante un llamado no determinista. |
| `@deterministic_fp(strict)` | `fn` | modo estricto: cualquier llamada a una función llamada no `deterministic-fp` es un error en tiempo de compilación en lugar de una advertencia. |
| `@constant_time` | `fn` | marca una ruta de código criptográfico como de tiempo constante |

Nota: el estado de función pura utiliza canónicamente el modificador de palabra clave **`pure fn`**
en la signatura de la función (rastreado por `verum_types::computational_properties`
en tiempo de compilación con sobrecarga cero en tiempo de ejecución), en lugar de `@pure`. Véase
**[lenguaje → atributos](/es/docs/language/attributes)**.

## Extracción de programas {#program-extraction}

Los atributos `@extract*` marcan pruebas constructivas y teoremas para la
**extracción de programas** mediante `verum extract`: el archivo emitido contiene
el *contenido computacional* de la función en el lenguaje de destino elegido.
Esto es distinto de `verum export`, que emite *certificados de prueba*
para su recomprobación por un demostrador externo.

### Gramática de argumentos {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

El argumento con nombre `realize=` omite la ruta de síntesis del cuerpo —
el emisor genera un envoltorio ligero que delega en la función nativa
nombrada. Esto preserva la signatura superficial verificada
mientras vincula el andamiaje extraído a una primitiva en tiempo de ejecución
escrita a mano (stub criptográfico, envoltorio de intrínseca, llamada al sistema externa).

### Tabla de atributos {#attribute-table}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@extract` | `fn`, `theorem`, `lemma`, `corollary` | extrae como programa ejecutable en el destino predeterminado (`verum`). |
| `@extract(<target>)` | mismos | extrae a `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | mismos | vincula la superficie verificada a la función nativa `fn` en lugar de sintetizar. Destino predeterminado = `verum`. |
| `@extract(<target>, realize="fn")` | mismos | destino explícito + vinculación nativa combinados. |
| `@extract_witness` | `theorem` | emite solo el testigo existencial de una prueba constructiva de existencia; la obligación de prueba se descarga en la escalera de verificación de Verum y no se vuelve a emitir. |
| `@extract_witness(<target>)` | `theorem` | igual con destino explícito. |
| `@extract_witness(realize="fn")` | `theorem` | vinculación del testigo a una función nativa. |
| `@extract_witness(<target>, realize="fn")` | `theorem` | combinación completa. |
| `@extract_contract` | `fn` con tipo de refinamiento | preserva el refinamiento como una comprobación de contrato en tiempo de ejecución en el código extraído. |
| `@extract_contract(<target>)` | mismos | con destino explícito. |
| `@extract_contract(realize="fn")` | mismos | envoltorio de contrato vinculado a una primitiva nativa. |
| `@extract_contract(<target>, realize="fn")` | mismos | combinación completa. |

Una misma declaración puede llevar múltiples atributos `@extract*` —
cada uno emite un archivo separado en el directorio de su destino.

### Rutas de salida {#output-paths}

`verum extract` escribe un archivo por cada par (declaración, destino):

| Destino | Ruta | Recomprobable por |
| ------- | ---- | ----------------- |
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Sobrescriba el directorio padre con `verum extract --output <dir>`.

### Ejemplos {#examples}

```verum
// Extracción predeterminada a Verum — recomprobable mediante `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Extracción a OCaml con cuerpo completo.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Extracción solo del testigo (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Extracción con preservación de contratos a través de una frontera FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Vincula una especificación verificada a un envoltorio de intrínseca en tiempo de ejecución.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Destino Coq + vinculación nativa combinados.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Despliegue multidestino de una única definición verificada.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Para la guía completa — matriz de cobertura, pista de auditoría, errores comunes e
integración con el pipeline de compilación — véase
**[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**.

Los valores predeterminados de todo el proyecto y las anulaciones por módulo residen en la sección `[verify]`
de `verum.toml` — véase
**[referencia → verum.toml](/es/docs/reference/verum-toml#verify-formal-verification)**.

## FFI y plataforma {#ffi-and-platform}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@extern("C")` | `fn`, bloque `extern` | enlazado C |
| `@extern("C", calling_convention = "X")` | `fn` | sobrescribe la convención de llamada |
| `@export` / `@export("C")` | `fn` | exporta símbolo para FFI |
| `@import(from = "lib", name = "sym")` | `fn` | importa símbolo externo |
| `@link(name = "lib", kind = static \| dylib)` | módulo | enlaza una biblioteca externa |
| `@calling_convention(C \| stdcall \| ...)` | `fn` | especifica la convención de llamada de la función |
| `@no_mangle` | `fn`, `static` | preserva el nombre del símbolo para el enlazado |
| `@link_name("name")` | `fn` | sobrescribe el nombre del símbolo para el enlazador |
| `@link_section("name")` | `fn` | coloca el símbolo en una sección ELF / Mach-O / PE con nombre |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | elemento FFI | transferencia de propiedad en la frontera |
| `@ownership(borrow)` / `@ownership(shared)` | elemento FFI | propiedad prestada o compartida a través de la frontera |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (predeterminado; ignorado fuera de Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (sin ventana de consola; ignorado fuera de Windows) |

## Destino, despacho y concurrencia {#target-dispatch-and-concurrency}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@device(cpu)` | `fn` | ejecuta en CPU (predeterminado) |
| `@device(gpu)` | `fn` | enruta a través de reducción para GPU |
| `@kernel` | `fn` | marca como un kernel de GPU con semántica de lanzamiento de kernel |
| `@differentiable(wrt = "x, y", mode = ...)` | `fn` | habilita diferenciación automática (experimental) |
| `@thread_local` | `static`, `const` | almacenamiento por hilo |
| `@lock_level(level = N)` | `type` | declara nivel de ordenación de bloqueos para prevención de interbloqueos |
| `@deadlock_detection(enabled = ..., timeout = ...)` | `fn`, módulo | habilita la detección de interbloqueos en tiempo de ejecución |
| `@naked` | `fn` | omite prólogo y epílogo de función (solo trampolines en ensamblador) |
| `@interrupt` | `fn` | marca un manejador de interrupciones |
| `@intrinsic("name")` | `fn` | vincula la declaración a una intrínseca VBC provista por el compilador |

## Optimización {#optimisation}

### Expansión en línea {#inlining}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@inline` | `fn` | sugiere expansión en línea (el compilador decide — equivalente a `@inline(suggest)`) |
| `@inline(always)` | `fn` | fuerza la expansión en línea en cada punto de llamada |
| `@inline(never)` | `fn` | prohíbe la expansión en línea (para rutas de error frías) |
| `@inline(release)` | `fn` | expande en línea solo en compilaciones release; se trata como `suggest` en compilaciones de depuración |
| `@hot` | `fn` | marca como ruta caliente; sesga la optimización y disposición (en conflicto con `@cold`) |
| `@cold` | `fn` | marca como ruta fría; sesga en sentido contrario (en conflicto con `@hot` y `@inline`) |
| `@likely` | expresión, rama de `match` | sugerencia de predicción de salto — probablemente tomada (en conflicto con `@unlikely`) |
| `@unlikely` | expresión, rama de `match` | sugerencia de predicción de salto — probablemente no tomada (en conflicto con `@likely`) |

### Bucles y vectorización {#loops-vectorisation}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@unroll(N)` | bucle | desenrolla el bucle `N` iteraciones (en conflicto con `@no_unroll`) |
| `@unroll(full)` | bucle | desenrolla el bucle por completo |
| `@no_unroll` | bucle | impide el desenrollado del bucle (en conflicto con `@unroll`) |
| `@vectorize` | bucle, `fn` | habilita la autovectorización (predeterminado — equivalente a `@vectorize(auto)`) |
| `@vectorize(force)` | bucle, `fn` | fuerza la vectorización; emite un diagnóstico si el bucle no puede vectorizarse |
| `@vectorize(width: N)` | bucle, `fn` | sugerencia opcional de ancho SIMD (p. ej. 4, 8, 16); ortogonal al modo |
| `@simd` / `@simd(prefer)` / `@simd(never)` | bucle, `fn` | alias de vectorización SIMD para `@vectorize` |
| `@no_vectorize` | bucle, `fn` | deshabilita la vectorización por completo (en conflicto con `@vectorize`) |
| `@no_alias` | bucle, `fn`, parámetro | afirma que los punteros no tienen aliasing |
| `@ivdep` | bucle | afirma ausencia de dependencias de datos entre iteraciones |
| `@parallel` | bucle | marca para ejecución paralela del bucle |
| `@reduce(op)` | bucle | declara un operador de reducción (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, o los tokens de operador correspondientes) |
| `@prefetch(access = read \| write, locality = N)` | sentencia, expresión | sugerencia de precarga en caché; `locality` es 0–3 (0 = streaming; 3 = alta localidad temporal) |
| `@assume(expr)` | sentencia, expresión | proporciona un predicado de suposición para optimización |
| `@access_pattern(sequential \| random \| streaming)` | campo, expresión | declara el patrón de acceso para optimizaciones de disposición y precarga |

### Generación de código {#code-generation}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@optimize(none \| size \| speed \| balanced)` | `fn`, módulo | sobrescribe el nivel de optimización |
| `@multiversion` | `fn` | emite múltiples versiones para despacho por características de CPU |
| `@cpu_dispatch(features)` | `fn` | tabla de despacho por característica de destino |
| `@target_cpu("name")` | `fn`, módulo | apunta a una CPU específica (p. ej. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | `fn` | habilita o deshabilita características específicas de CPU |
| `@black_box` | expresión | barrera de optimización que impide el plegado de constantes a través de un valor de benchmark |
| `@optimize_barrier` | sentencia | impide que el compilador reordene a través de una sentencia |
| `@const_eval` / `@const_fold` / `@const_prop` | `fn` | fuerza la evaluación / el plegado / la propagación en tiempo de compilación |
| `@deterministic_fp` / `@deterministic_fp(strict)` | `fn` | semántica de punto flotante reproducible bit a bit — véase [Seguridad](#safety) |

### LTO y enlazado {#lto-linkage}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@no_lto` | `fn`, módulo | excluye de la optimización en tiempo de enlazado |
| `@lto(always)` | `fn`, módulo | fuerza LTO incluso en compilaciones de depuración |
| `@lto(thin)` | `fn`, módulo | usa Thin LTO para esta unidad |
| `@visibility(hidden \| default \| protected)` | `fn` | visibilidad del símbolo |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | `fn` | enlazado de grano fino (`weak` / `linkonce*` / `common` fusionan duplicados) |
| `@weak` | `fn` | abreviatura de `@linkage(weak)` |
| `@noreturn` | `fn` | la función nunca retorna (entra en pánico, aborta o entra en bucle infinito) |
| `@section("name")` | `fn` | coloca el símbolo en una sección de enlazador con nombre |

### PGO (optimización guiada por perfil) y control de módulos {#pgo-profile-guided-optimisation-and-module-control}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@profile(application \| systems \| research)` | módulo | declara el perfil de lenguaje del módulo |
| `@feature(enable: ["..."])` | módulo | habilita funcionalidades opcionales del lenguaje para el módulo |
| `@no_implicit_prelude` | módulo | deshabilita las importaciones implícitas del preludio |
| `@frequency(N)` | `fn` | llamadas esperadas por segundo especificadas manualmente cuando no hay datos PGO disponibles |
| `@branch_probability(P)` | expresión, rama de `match` | probabilidad de salto tomado especificada manualmente (`0.0`–`1.0`) |

### Disciplina de niveles {#tier-discipline}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@llvm_only` / `@llvm_only(reason = "...")` | `fn` | la función no puede ejecutarse en el intérprete VBC de Nivel 0; `--tier=interpret` rechaza las llamadas que lleguen a ella |
| `@vbc_direct_lowering` | `fn` (intrínseca) | marcador interno no registrado (no es un atributo orientado al usuario; emite `W0400` en el código fuente) |
| `@requires_runtime` | `fn` | marcador no registrado (no implementado; emite `W0400` en el código fuente) |

## Pruebas {#testing}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@test` | `fn` (sin argumentos) | registra como prueba unitaria; pasa si y solo si retorna sin entrar en pánico |
| `@property` | `fn` (parámetros tipados) | prueba basada en propiedades — el arnés introduce entradas aleatorias (256 por defecto) y las reduce al fallar. Véase **[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing)**. |
| `@property(runs = N)` | `fn` | sobrescribe el recuento de iteraciones por propiedad (entero positivo). |
| `@property(seed = 0x…)` | `fn` | fija una única semilla determinista para CI o reproducción. |
| `@test_case(args…)` | `fn` (parámetros posicionales) | parametriza una prueba. Repetir el atributo se expande en casos de prueba separados que aceptan literales `Int`, `Bool`, `Text` y `Float`. |
| `@ignore` / `@ignore("reason")` | `fn` | omite en ejecuciones normales; se reactiva con `--include-ignored` o `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | `fn` | la prueba pasa solo si entra en pánico (opcionalmente coincidiendo con la subcadena del mensaje). |
| `@bench` / `@bench(group)` | `fn` | registra como benchmark — véase **[Herramientas → Benchmarking](/es/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | `fn` | marcador de banco de pruebas fuzz de VCS (no registrado en el validador del analizador sintáctico; emite `W0400`). |

## Compilación condicional {#conditional-compilation}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@cfg(feature = "X")` | cualquiera | incluye si la característica `X` está habilitada |
| `@cfg(target_os = "X")` | cualquiera | guarda de sistema operativo de destino (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | cualquiera | guarda de arquitectura de destino (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | cualquiera | guarda de compilación de depuración o de pruebas |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | cualquiera | combinadores booleanos de predicados |

## Parámetros, serialización y validación {#parameters-serialization-and-validation}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@unused` | parámetro, campo, elemento | silencia advertencias de elementos sin usar |
| `@must_use` | `fn`, `type` | advierte si se descarta el resultado |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | `type`, campo | restricciones de validación |
| `@range(min = X, max = Y)` | campo | restricción de rango numérico |
| `@length(min = N, max = N, exact = N)` | campo | restricción de longitud de texto o colección |
| `@pattern("regex")` | campo | restricción de expresión regular |
| `@custom(validator_path)` | `type`, campo | función validadora personalizada |
| `@serialize(rename = "...", as = ..., with = path)` | `type`, campo, variante | personaliza la serialización |
| `@deserialize(rename = "...", default = ..., with = path)` | `type`, campo | personaliza la deserialización |
| `@skip_serialize` | campo | excluye el campo de la serialización |
| `@skip_deserialize` | campo | excluye el campo de la deserialización |
| `@rename(name = "...")` | campo, variante | nombre serializado alternativo |
| `@flatten` | campo | inserta en línea los campos anidados durante la serialización |
| `@default` / `@default(expr)` | campo, variante | valor predeterminado cuando falta durante la deserialización |
| `@flag("-x")` / `@positional` | campo | marcadores de argumentos de línea de comandos para `ShellRender` |

## Registro del metasistema {#meta-system-registration}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@derive_macro("Name")` | `meta fn` | registra un manejador de macro de derivación personalizado |
| `@tagged_literal("tag")` | `meta fn` | registra un manejador de literal etiquetado en tiempo de compilación (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | registra un manejador seguro de interpolación de cadenas (`name"..."`) |
| `@const_eval` | `fn` | fuerza la evaluación en tiempo de compilación |
| `@llvm_only` | `fn` | no puede ejecutarse en el intérprete VBC |

## Documentación {#documentation}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@doc("...")` | cualquiera (repetible) | comentario de documentación (`///` se desazucara a `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | cualquiera | marca el elemento como obsoleto |
| `@experimental` | cualquiera | marca la API como experimental / inestable |
| `@todo` / `@todo("...")` | cualquiera (repetible) | marca una implementación incompleta |

## Protocolos y varios {#protocols-and-miscellaneous}

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@std` / `@std(Group)` | `fn` | provisión automática de contextos estándar |
| `@specialize` / `@specialize(negative = ..., rank = N)` | `impl` | especialización de implementación de protocolo |
| `@marker` | `protocol` | marca el protocolo como protocolo marcador (sin métodos) |
| `@auto` | `protocol` | implementa automáticamente el protocolo para tipos que cumplan los requisitos |
| `@sealed` | `protocol`, `type` | impide implementaciones o extensiones externas |
| `@prototype` | `fn`, módulo | habilita inferencia de tipos relajada para prototipado rápido |
| `@internal` | cualquiera | solo interno (excluido de la documentación generada) |
| `@universe_poly` | `fn`, `type` | marca la declaración como polimórfica en universos |
| `@sync_cleanup` | `type` | semántica de limpieza síncrona |
| `@cap(name = "X", domain = "Y")` | `fn` | no registrado / no compatible como anotación de autorización integrada; véase [limitaciones de capacidades](/es/docs/stdlib/security/capabilities). |

## Supresión y promoción de lint {#lint-suppression-promotion}

Anulaciones de severidad en el código fuente para `verum lint`. El primer argumento es el
nombre de la regla (coincidente con las claves de `[lint.severity]`); `reason = "..."` es opcional
y recomendable.

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@allow("rule", reason = "...")` | cualquiera (repetible) | suprime diagnósticos de la regla nombrada dentro del ámbito del elemento |
| `@deny("rule")` | cualquiera (repetible) | fuerza la regla nombrada a **error** dentro del ámbito del elemento |
| `@warn("rule")` | cualquiera (repetible) | fuerza la regla nombrada a **advertencia** |

Ejemplos:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

La supresión más específica (menor rango en el código fuente) prevalece en caso de solapamiento;
los atributos en el código fuente siempre prevalecen sobre `[lint.severity]` y las opciones de CLI.
Véase **[Referencia → Configuración de lint → pila de precedencia](/es/docs/reference/lint-configuration#precedence-stack)**.

## Atributos consultivos de Diakrisis {#diakrisis-advisory-attributes}

Estos atributos anotan funciones, teoremas y tipos a lo largo de los ejes fundacionales
de Diakrisis. Son *consultivos* — el compilador los acepta sin
despacho codificado de forma fija, y el análisis semántico reside en `core/meta/diakrisis_attrs.vr`
para que las herramientas posteriores (auditoría, IDE, escaleras de verificación) puedan inspeccionarlos.

Tenga en cuenta que `@effect(<kind>)` aquí es un clasificador consultivo de Diakrisis — es
independiente de las **propiedades computacionales** inferidas de Verum (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) y de los **contextos** en tiempo de ejecución (`using [...]`).

| Atributo | Objetivos | Semántica |
| -------- | --------- | --------- |
| `@effect(<kind>)` | `fn`, `theorem` | Clasificador consultivo de Diakrisis. Clases: `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | `type` | Nivel (∞,∞)-categórico: entero \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | `fn` | Coordenada de punto fijo ε + presupuesto de aproximación de profundidad finita. |
| `@ludic_design` | `type`, valor | marca un valor como un diseño de lúdica (árbol de prueba de evaluación perezosa). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | `fn`, `theorem` | límite de pasos de eliminación de cortes (predeterminado 1000). |

Ejemplos:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Lectura de atributos consultivos {#reading-advisory-attributes}

Lea el nombre y el rango en el código fuente mediante `Attribute.name()` y `Attribute.span()`.
`first_arg()` y `get_arg(index)` toman prestados argumentos en el orden del código fuente. Un
argumento ausente, un índice negativo o un índice pasado el final devuelve `Maybe.None`.
`AttributeArg.is_named()` distingue los argumentos con nombre de los posicionales.
`has_name(name)`, `as_ident()`, `as_string()` y `as_int()` comprueban el
nombre y el tipo de valor del argumento.

`get_named_arg(name)` toma prestado el primer argumento coincidente. `named_args()` y
`positional_args()` conservan el orden del código fuente, incluidos los duplicados. `as_key_values()`
devuelve nombres en propiedad y valores prestados; `into_key_values()` consume el
atributo para producir pares clave-valor en propiedad. Ambos preservan los nombres duplicados y omiten
las entradas posicionales.

`as_ident_list()` copia valores de identificador de argumentos posicionales y con nombre
en el orden del código fuente, omitiendo literales de cadena y números.

Los analizadores consultivos en `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) conservan el rango en el código fuente proporcionado. Por ejemplo, un
identificador `ExN` pasado a `parse_effect_attr` produce
`DiakrisisEffectKind.Exception`, mientras que un literal de cadena con la misma grafía
produce `Maybe.None`. Lea los valores validados con `kind()`, `level()`,
`epsilon()` y `depth()`, o `bound()`.

## Atributos personalizados {#custom-attributes}

Los manejadores definidos por el usuario en tiempo de compilación se escriben con `meta fn` y se registran
con `@derive_macro("Name")`, `@tagged_literal("tag")` o
`@interpolation_handler("name")` (véase
**[Lenguaje → metaprogramación](/es/docs/language/meta/overview)**). Los clasificadores
consultivos también pueden analizarse directamente a partir de valores `Attribute` usando
`core.meta.attribute`, tal como lo hace `core.meta.diakrisis_attrs`.

## Véase también {#see-also}

- **[Lenguaje → atributos](/es/docs/language/attributes)** — guía de nivel
  de uso.
- **[Lenguaje → metaprogramación](/es/docs/language/meta/overview)** —
  escritura de metafunciones y manejadores.
- **[Referencia → metafunciones](/es/docs/reference/meta-functions)** —
  funciones `@name(...)` en posición de expresión.
- **[Referencia → gramática](/es/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  producciones gramaticales de atributos.

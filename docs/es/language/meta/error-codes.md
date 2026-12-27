---
sidebar_position: 9
title: Diagnósticos meta
description: "Referencia completa de códigos de error del subsistema meta (M0xx–M6xx), errores de metafunciones en posición de expresión (E0410, E0441–E0446), advertencias de atributos (W0400–W0403), advertencias de etapas (W1000–W1002) y avisos del linter meta."
locale: "es"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/es/docs/language/meta/error-codes"
---

# Diagnósticos del subsistema meta {#meta-subsystem-diagnostics}

El subsistema de metaprogramación emite diagnósticos estructurados a través de
la canalización estándar de diagnósticos del compilador (`verum build`,
`verum check` y el LSP).

Esta página documenta cada código emitido por:

1. **Validación de metafunciones y atributos**
   (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Evaluador meta, entorno aislado, citado e higiene**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Linter meta** (`crates/verum_compiler/src/meta/linter/`) — comprobaciones
   de seguridad y protección en cuerpos de `meta fn`.

## Inicio rápido {#quick-start}

Llama a metafunciones implementadas en posición de expresión (`@file()`,
`@stringify(...)`) cuyas aridades exactas son validadas por el registro del
compilador:

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Errores de metafunciones en posición de expresión (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Validados frente a la autoridad única `verum_ast::meta_fn::REGISTRY` antes de la
inferencia de tipos:

| Código | Condición |
|------|-----------|
| `E0410` | Metafunción desconocida: `@name(...)` no nombra ni una metafunción registrada del compilador, ni `@builtin_*`, ni una declaración `meta` en ámbito. |
| `E0441` | `@name(...)` nombra una macro `meta` declarada en ámbito, pero la expansión de macros a nivel de expresión aún no tiene descenso implementado. |
| `E0442` | `@name(...)` está registrada con `Status::Unimplemented` (reservada por el lenguaje, no existe descenso). |
| `E0443` | Metafunción invocada con un número incorrecto de argumentos (violación de `Arity`). |
| `E0444` | Un argumento de la metafunción infringe su `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), o se utiliza un marcador de tipo cúbico en posición de valor. |
| `E0445` | Error en tiempo de compilación lanzado por la propia llamada `@error("...")` del programa. |
| `E0446` | Metafunción de aridad distinta de cero nombrada sin paréntesis (no puede pasarse como valor; envuélvela en una lambda). |
| `E0000` / `W0000` | Diagnóstico emitido dentro de una `meta fn` mediante las funciones integradas `compile_error` / `compile_warning` (`using [CompileDiag]`); en posición de expresión, utilice `@error("...")` (`E0445`) o `@warning("...")`. |

## Advertencias de atributos de declaración, derivaciones y etapas {#declaration-attribute-derive-and-stage-warnings}

| Código | Categoría | Significado |
|------|----------|---------|
| `W0400` | Atributo | Atributo desconocido (aceptado como advertencia sin efecto en el modo de validación predeterminado). |
| `W0401` | Atributo | Atributo válido colocado en un objetivo no soportado (nota: `@repr` en una función es un error de compilación incondicional). |
| `W0402` | Atributo | Atributos en conflicto sobre un mismo elemento (p. ej. `@cold` + `@hot`), o atributo desconocido rechazado en modo estricto (`allow_unknown = false`). |
| `W0403` | Atributo | Atributo no repetible duplicado sobre un mismo elemento (p. ej. dos atributos `@verify` o dos `@inline`). |
| `W0507` | Derivación | `@derive(...)` se aceptó sintácticamente pero no genera ninguna implementación para el protocolo solicitado en este tipo. |
| `W1000` | Etapas | Desajuste de etapa en una expresión `quote`. |
| `W1001` | Etapas | Etapa meta sin usar. |
| `W1002` | Etapas | Advertencia de degradación de etapa. |

## Códigos de error del evaluador meta (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) agrupa los errores de
evaluación en tiempo de compilación en siete familias numeradas. Algunos
códigos seleccionados también llevan un sufijo equivalente de código `E` estándar
(indicado entre paréntesis) por compatibilidad con las herramientas.

### `M0xx` — Errores meta centrales {#m0xx-core-meta-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Función meta no encontrada en ámbito |
| `M002` | `MetaArityMismatch` | Número incorrecto de argumentos para una función meta |
| `M003` | `TypeMismatch` (`E101`) | Desajuste de tipos en una expresión meta |
| `M004` | `MetaEvaluationFailed` | Fallo general de evaluación en tiempo de compilación |
| `M005` | `CircularDependency` | Dependencia de llamada circular entre funciones meta |
| `M006` | `InvalidMetaStage` | Nivel de etapa inválido en `meta(N)` o `quote(M)` |
| `M007` | `MetaStageMismatch` | Violación de coherencia de etapas (`current` frente a `target`) |
| `M008` | `MetaFunctionNotPure` | La función meta tiene efectos secundarios no permitidos en tiempo de compilación |

### `M1xx` — Errores de funciones integradas meta {#m1xx-meta-builtin-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M101` | `UnknownBuiltin` | Nombre de función integrada meta desconocido |
| `M102` | `ArityMismatch` | Número incorrecto de argumentos para una función integrada meta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | El tipo del argumento no coincide con la signatura de la función integrada |
| `M104` | `BuiltinEvalError` | Falló la ejecución de la función integrada meta |
| `M105` | `BuiltinNotAvailable` | La función integrada no está disponible en la etapa actual |
| `M106` | `AssertionFailed` | Falló una aserción durante la ejecución en tiempo de compilación |

### `M2xx` — Errores de contexto meta {#m2xx-meta-context-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M201` | `MissingContext` (`E100/E101`) | La función integrada requiere un contexto no declarado en `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nombre de contexto desconocido en una cláusula `using` |
| `M203` | `ContextCapabilityDenied` | Operación denegada por las capacidades del contexto activo |
| `M204` | `ContextScopeViolation` | Contexto meta utilizado fuera de su ámbito válido |
| `M205` | `DuplicateContext` | El mismo contexto aparece más de una vez en `using [...]` |

### `M3xx` — Errores de entorno aislado y límites de recursos {#m3xx-sandbox-and-resource-limit-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M301` | `ForbiddenOperation` (`E103`) | Operación prohibida en el entorno aislado meta (reloj, RNG, lanzamiento de procesos, FFI, global mutable) |
| `M302` | `MemoryLimitExceeded` | Presupuesto de memoria excedido (predeterminado del entorno aislado: `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Profundidad de recursión excedida (predeterminado del entorno aislado: `1_000`) |
| `M304` | `IterationLimitExceeded` | Presupuesto de iteraciones de bucle excedido (predeterminado del entorno aislado: `1_000_000`) |
| `M305` | `TimeoutExceeded` | Presupuesto de tiempo de ejecución excedido (predeterminado del entorno aislado: `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Se intentó E/S de archivos o red en un contexto meta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Se intentó una construcción `unsafe` en un contexto meta |
| `M308` | `PathTraversalBlocked` | Ruta absoluta, recorrido con `..` o enlace simbólico que escapa del proyecto bloqueado en `BuildAssets` |

Cuando encuentres `M301` o `M306`, cambia a la alternativa autorizada en tiempo
de compilación: `BuildAssets.load_text` / `BuildAssets.load` para archivos de
solo lectura acotados al proyecto, `ProjectInfo.package_version()` /
`ProjectInfo.target_triple()` para metadatos deterministas de compilación y
`Hygiene.gensym(...)` para identificadores únicos.

### `M4xx` — Errores de citado e higiene {#m4xx-quote-and-hygiene-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M400` | `InvalidQuoteSyntax` | Sintaxis malformada dentro de un bloque `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Empalme `$` utilizado fuera de cualquier bloque `quote` envolvente |
| `M402` | `HygieneViolation` | Captura accidental de nombre detectada por la comprobación de higiene |
| `M403` | `GensymCollision` | Colisión interna de símbolo generado |
| `M404` | `ScopeResolutionFailed` | El enlace no puede resolverse en el código generado |
| `M405` | `QuoteStageError` | Etapa objetivo inválida (`quote(target)` donde `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` invocado sobre un tipo sin representación de tokens en tiempo de compilación |
| `M407` | `InvalidTokenTree` | Árbol de tokens malformado dentro de un citado |
| `M408` | `CaptureNotDeclared` | Identificador capturado sin un enlace explícito ni empalme de parámetro |
| `M409` | `RepetitionMismatch` | Longitudes de secuencia desajustadas en una expansión `$[for ...]` |

### `M5xx` — Errores de cómputo a nivel de tipos {#m5xx-type-level-computation-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M501` | `TypeReductionFailed` | El cómputo a nivel de tipos no pudo reducirse |
| `M502` | `NormalizationDiverged` | La normalización de tipos excedió el límite de iteraciones |
| `M503` | `SMTVerificationFailed` | El solucionador SMT no pudo verificar una restricción de tipo |
| `M504` | `ProofConstructionFailed` | No se pudo construir el término de prueba para el objetivo |
| `M505` | `RefinementViolation` | Predicado de refinamiento violado en tiempo de compilación |
| `M506` | `MetaWhereUnsatisfied` | Restricción `where meta` no satisfecha |

### `M6xx` — Errores de evaluación `const` {#m6xx-const-evaluation-errors}

| Código | Variante | Significado |
|------|---------|---------|
| `M601` | `NonConstExpression` | La expresión no puede evaluarse en tiempo de compilación |
| `M602` | `ConstOverflow` | Desbordamiento de entero durante la evaluación `const` |
| `M603` | `DivisionByZero` | División por cero durante la evaluación `const` |
| `M604` | `ConstTypeMismatch` | Desajuste de tipos en una expresión `const` |
| `M605` | `IndexOutOfBounds` | Índice de arreglo o porción fuera de límites en evaluación `const` |
| `M606` | `PatternNotExhaustive` | Patrones no exhaustivos en un `match` `const` |
| `M607` | `NoMatchingArm` | Ninguna rama coincidente en un `match` `const` |

## Emisión de diagnósticos desde funciones meta (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Los autores meta informan diagnósticos orientados al llamador mediante
`core.meta.contexts.CompileDiag`:

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

No existe un método `abort`: emite los diagnósticos y devuelve
`TokenStream.empty()` para que la compilación informe todos los hallazgos en una
sola pasada. `CompileDiag.has_errors()`, `.error_count()` y `.warning_count()`
inspeccionan los contadores acumulados.

Para diagnósticos con múltiples tramos y sugerencias de corrección, utiliza
`DiagnosticBuilder`:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Avisos del linter meta (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) comprueba
los cuerpos de `meta fn` frente a dieciocho patrones de seguridad y protección:

- **Errores de seguridad (siempre `error`):** inyección SQL, inyección de
  comandos, recorrido de rutas, ejecución dinámica de código, acceso inseguro a
  memoria, E/S oculta, mutación global y exposición de datos sensibles.
- **Advertencias de protección y rendimiento (predeterminado `warning`):**
  concatenación de cadenas con entradas externas, interpolación de formato
  insegura, confusión de tipos, conversiones sin comprobar, posibles pánicos en
  tiempo de compilación (`panic` / `unwrap`), recursión no acotada, bucles no
  acotados, acceso a APIs de tiempo de ejecución, operaciones no deterministas,
  uso excesivo de recursos y complejidad ciclomática por encima del umbral.
- **Cumplimiento de anotaciones:** una función marcada con `@safe` que active
  cualquier patrón inseguro falla con un error de lint; una función sin anotar
  con patrones inseguros recibe una advertencia y se marca automáticamente como
  `@unsafe`.

## Lectura de un diagnóstico {#reading-a-diagnostic}

Cada diagnóstico informa severidad, código, mensaje, tramo primario y tramos
secundarios, notas y líneas de ayuda opcionales:

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` y `verum check` muestran los diagnósticos en formato legible por
humanos por `stderr` (ninguno de los dos comandos acepta actualmente la opción
`--format json`). Los diagnósticos JSON legibles por máquina están disponibles a
través del LSP y en los comandos que admiten salida JSON, como
`verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json` y
`verum verify --lsp-mode`.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — reglas del entorno aislado y
  presupuestos de recursos.
- **[Citado e higiene](./quote-and-hygiene)** — higiene basada en conjuntos de
  ámbitos y `M400`–`M409`.
- **[Etapas](./staging)** — aritmética de etapas y `M006` / `M007` / `M405` /
  `M406`.
- **[Referencia → metafunciones](/es/docs/reference/meta-functions)** — `E0410`
  y `E0441`–`E0446`.
- **[stdlib → meta](/es/docs/stdlib/meta)** — referencia de la API de
  `CompileDiag`.

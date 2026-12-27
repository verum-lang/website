---
sidebar_position: 5
title: Citas multietapa
description: Metaprogramación por etapas de N niveles en Verum — meta(N), quote(M), lift entre etapas, $(stage N){ ... } y escapes $$.
locale: "es"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/es/docs/language/meta/staging"
---

# Citas multietapa {#multi-stage-quoting}

En la metaprogramación de una sola etapa, una `meta fn` se ejecuta en la **etapa 1** y produce código para la **etapa 0** (tiempo de ejecución). Verum generaliza esto a **citas de N etapas**: una función de etapa 2 genera funciones meta de etapa 1, una función de etapa 3 genera funciones de etapa 2, y así sucesivamente.

## Inicio rápido {#quick-start}

Separa las etapas en tiempo de compilación (`@const fn` evaluada en constantes
`const`) de la ejecución en tiempo de ejecución de etapa 0 en `fn main()`:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Etapas y aritmética de etapas {#stages-and-stage-arithmetic}

| Etapa | Sintaxis | Genera |
|:-----:|----------|--------|
| 0 | `fn` (tiempo de ejecución) | Se ejecuta en tiempo de ejecución |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` o `quote(0) { ... }` → código de etapa 0 |
| 2 | `meta(2) fn` | `quote { ... }` o `quote(1) { ... }` → código `meta fn` de etapa 1 |
| 3 | `meta(3) fn` | `quote { ... }` o `quote(2) { ... }` → código `meta(2) fn` de etapa 2 |

El invariante fundamental de coherencia de etapas (`grammar/verum.ebnf` `meta_modifier` y `quote_expr`, aplicado mediante el código de error **`M405`**):

> Dentro de una función en la etapa `N`, `quote { ... }` sin argumento apunta a la etapa `N - 1`.
> Un `quote(M) { ... }` explícito **debe satisfacer `M < N`**.

Escribir `quote(2) { ... }` directamente dentro de una `meta(2) fn` es un error de etapa (`M405: Quote stage 2 >= current stage 2`); una función de etapa 2 cita código de **etapa 1** con `quote(1) { ... }` (o `quote { ... }` sin argumento), y dentro de esa `meta fn` de etapa 1 generada, `quote(0) { ... }` (o `quote { ... }` sin argumento) cita código de **etapa 0**.

## Cuándo vale la pena usar múltiples etapas {#when-multi-stage-is-worth-it}

La mayor parte del código en tiempo de compilación solo necesita la etapa 1. Recurra a `meta(2)` cuando tenga un problema genuino de generación en dos niveles:

- **Bibliotecas generadoras de macros** — una biblioteca genera derives o códecs especializados de etapa 1 adaptados a un esquema o protocolo proporcionado por el usuario.
- **Especialización por etapas** — la etapa 2 emite un generador de etapa 1 especializado para dimensiones o disposiciones fijas, que la etapa 1 luego expande en núcleos en tiempo de ejecución.
- **Generadores de tácticas** — la etapa 2 produce tácticas de prueba reutilizables de etapa 1.

## Declaración de una función de etapa 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // La etapa 2 genera código de etapa 1 con quote(1) (o quote sin argumento):
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // La etapa 1 genera código de tiempo de ejecución de etapa 0 con quote(0) (o quote sin argumento):
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

Leyendo de fuera hacia dentro:

1. `meta(2) fn generator_for<T>` se ejecuta en la etapa 2.
2. `quote(1) { ... }` baja la etapa de 2 a 1, produciendo los tokens de una `meta fn inner()` de etapa 1.
3. Dentro de `inner()`, `quote(0) { ... }` baja la etapa de 1 a 0, produciendo una función en tiempo de ejecución.

## Referencias entre etapas {#cross-stage-references}

Un enlace creado en la etapa `N` **no es visible implícitamente** dentro de un bloque citado que apunte a la etapa `N - 1` o inferior; debe cruzar la frontera de etapa explícitamente. Tres mecanismos manejan esto:

### `lift(expr)` — elevar un valor a tokens {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` evalúa `expr` en la etapa actual e incrusta su valor como literal de token en la salida citada (azúcar sintáctico para `$(stage current){ expr }`):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // enlace de etapa 1
    quote(0) {
        let y: Int = lift(x);    // fijado como literal 42 en código de etapa 0
    }
}
```

### `$(stage N){ expr }` — escape explícito de etapa {#stage-n-expr-explicit-stage-escape}

Evalúa `expr` en la etapa `N` y empalma el resultado en la cita envolvente:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Profundidad de empalme multietapa (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

El número de caracteres `$` iniciales selecciona cuántos niveles de cita hacia arriba lee un empalme:

- `$var` — empalma desde el productor de la cita envolvente (etapa `N - 1` dentro de un generador de etapa `N`, o etapa 1 dentro de una cita de etapa 0).
- `$$var` — empalma desde un nivel de cita más externo (etapa 2 hacia una cita de etapa 0 anidada dentro de una cita de etapa 1).
- `$$$var` — empalma desde dos niveles más externos (etapa 3 hacia etapa 0).

La misma regla se aplica a empalmes de expresión (`${expr}`, `$${expr}`) y repeticiones (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // empalmado literalmente desde etapa 2 hacia etapa 0
            }
        }
    }
}
```

Escribir `$body` en el `quote(0)` interno buscaría un enlace de etapa 1 llamado `body` en lugar del parámetro de etapa 2.

## Errores de discordancia de etapa {#stage-mismatch-errors}

El compilador rastrea la etapa de cada función, cita y enlace, emitiendo errores estructurados de la serie `M` y advertencias de lint `W10xx` ante infracciones:

| Código | Causa | Solución |
|--------|-------|----------|
| `M006` | Nivel de etapa no válido en `meta(N)` o `quote(M)` | Utilice un nivel de etapa entero no negativo válido |
| `M007` | Violación de coherencia de etapas | Mantenga las llamadas entre etapas ordenadas de etapa superior a etapa inferior |
| `M405` | `QuoteStageError`: `quote(target)` tiene `target >= current` | Asegúrese de que `target < current` (p. ej. `quote(1)` dentro de `meta(2) fn`) |
| `M406` | `LiftTypeMismatch`: el valor no puede elevarse a tokens | Extraiga una representación elevable (primitivo, `Text`, `TokenStream`, `List`) antes de llamar a `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint de etapa: discordancia de etapa de cita, etapa sin usar o degradación de etapa | Alinee las anotaciones de etapa con el anidamiento real de citas |

## Límites de `lift` {#lift-limits}

Los valores con una representación canónica de token en tiempo de compilación pueden elevarse (primitivos como `Int`, `Float`, `Bool`, `Char`, `Text`, `TokenStream`, `Token` y `List` de valores elevables). Los valores sin representación de origen no pueden elevarse y fallan con **`M406`**:

- Punteros a función o clausuras.
- Referencias (`&T`, `&checked T`, `&unsafe T`).
- Manejadores opacos en tiempo de ejecución (sockets, descriptores de archivo, mutexes).

Extraiga metadatos serializables (nombres, conteos, constantes primitivas) antes de llamar a `lift(...)`.

## Etapas e higiene {#staging-and-hygiene}

Cada etapa mantiene su propio conjunto de ámbitos de higiene. Utilice `Hygiene.stage_unique_ident(base)` (o `StageInfo.stage_unique_ident(base)`) al generar identificadores que deban permanecer distintos entre etapas anidadas:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // enlace distinto generado en etapa 2
                let $inner_name = 2;   // enlace distinto generado en etapa 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Depuración de código multietapa {#debugging-multi-stage-code}

1. **Contexto `StageInfo` (`core.meta.contexts.StageInfo`)** — consulte el estado de etapa directamente dentro de una `meta fn` y regístrelo mediante `CompileDiag.emit_note(...)`:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Límites por etapa: `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnósticos de discordancia de etapa** — informan el tramo infractor junto con la etapa actual, la etapa destino y la sugerencia correctiva en el mensaje de diagnóstico.

## Ejemplo práctico — especialización de núcleos por etapas {#practical-example-staged-kernel-specialisation}

Un generador de etapa 2 acepta dimensiones de tensor en tiempo de compilación y emite una función meta de etapa 1 adaptada a esa forma, la cual a su vez emite una función en tiempo de ejecución de etapa 0 con el tamaño de mosaico calculado fijado:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — canalización multipasada y garantías del entorno aislado.
- **[Citas e higiene](./quote-and-hygiene)** — citas de una sola etapa e higiene por conjuntos de ámbitos.
- **[API de flujos de tokens](./token-api)** — `TokenStream`, `Token`, `MetaSpan` y `StageInfo`.
- **[Diagnósticos](./error-codes)** — `M006`, `M007`, `M405`, `M406` y `W1000`–`W1002`.

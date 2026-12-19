---
sidebar_position: 5
title: Citación multietapa
description: "Ejecución de funciones meta que producen funciones meta: referencias entre etapas, `lift` y el escape `$$`."
locale: "es"
canonicalId: "language/meta/staging"
canonicalSha256: "5b83b5d2ca73bf6e"
slug: "/es/docs/language/meta/staging"
---

# Citación multietapa {#multi-stage-quoting}

En la metaprogramación ordinaria, una `meta fn` en la **etapa 1** produce
código que se ejecuta en la **etapa 0** (el programa propiamente dicho). Eso
basta para derivaciones, DSL sencillos y la mayor parte de la generación de
código en tiempo de compilación. A veces no es suficiente.

Verum admite **citación de N etapas**: una función `meta` puede producir a su
vez otra función `meta`, que produce otra, y así sucesivamente. Cada etapa
adicional abre nuevas formas de factorizar el trabajo en tiempo de
compilación, pero también añade complejidad conceptual. Esta página trata
sobre cuándo necesita más de una etapa, cómo gestionar la contabilidad
adicional y cómo rastrea el compilador las referencias que cruzan fronteras
de etapa.

## Las etapas de un vistazo {#stages-at-a-glance}

| Etapa | Qué se ejecuta dónde                                                      |
|:-----:|---------------------------------------------------------------------------|
| 0     | Tiempo de ejecución — el programa que ejecuta el usuario                  |
| 1     | Tiempo de compilación — funciones `meta`, derivaciones, macros de atributo|
| 2     | Meta-meta — una función `meta` que genera otra función `meta`             |
| 3     | Meta-meta-meta — rara vez necesaria; reservada para escribir extensiones  |

Una `meta fn` ordinaria está en la etapa 1. Su cuerpo puede contener bloques
`quote { ... }` dirigidos a la etapa 0. Cuando la función `meta` retorna, el
`TokenStream` devuelto se empalma en el código de etapa 0.

Una `meta(2) fn` está en la etapa 2. Su cuerpo puede contener bloques
`quote(2) { ... }` dirigidos a la etapa 1. Dentro de una cita de etapa 2
puede anidar una cita de etapa 1: así es como se construye una función `meta`
que construye una función `meta`.

## Cuándo merece la pena usar múltiples etapas {#when-multi-stage-is-worth-it}

La mayoría de las tareas de metaprogramación necesitan exactamente una etapa.
Recurra a `meta(2)` solo cuando tenga una necesidad genuina de generación de
código en dos niveles:

- **Bibliotecas generadoras de macros** — una biblioteca que exporta una
  `meta fn` `@declare_codec<Proto>()`, donde el usuario desea definir su
  propia macro estilo `@derive(Codec)` especializada en ese protocolo.
- **Evaluación por etapas para rendimiento** — producir una `meta fn`
  especializada en tiempo de compilación que a su vez elabore más detalles
  en una etapa posterior de compilación (habitual en frameworks de ML:
  especializar kernels por forma ahora, fusionar pasadas después).
- **Scripts de prueba que producen tácticas** — una `meta(2) fn` genera un
  combinador de tácticas que el motor de pruebas ejecutará en la etapa 1
  frente a un objetivo específico.

Si no puede señalar una de estas necesidades, probablemente quiera una
`meta fn` de una sola etapa. La citación multietapa tiene un coste cognitivo
real.

## Declaración de una función multietapa {#declaring-a-multi-stage-function}

```verum
meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();

    quote(2) {
        // Esto es etapa 2, produciendo etapa 1.
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Esto es etapa 1, produciendo etapa 0.
            quote {
                fn make_${lift(name)}() -> ${lift(name)} {
                    ${lift(name)} { ... }
                }
            }
        }
    }
}
```

Leyendo de fuera hacia dentro:

1. `meta(2) fn generator_for<T>` se ejecuta en tiempo de compilación.
2. Devuelve un `quote(2)`: tokens que, al empalmarse, se convierten en una
   `meta fn` (etapa 1).
3. Esa `meta fn`, al invocarse en tiempo de compilación, devuelve una cita
   que, al empalmarse, se convierte en una función de etapa 0.

## Referencias entre etapas {#cross-stage-references}

La contabilidad interesante consiste en cómo un valor vinculado en la etapa N
pasa a estar disponible dentro de una cita de etapa (N − 1). La regla:

> Una vinculación de etapa N es **invisible** dentro de una cita de etapa
> (N − 1) a menos que la transporte explícitamente a través de la frontera de
> etapa.

Dos operaciones transportan valores entre etapas:

### `lift(value)` — valor en tokens {#lift-value-value-into-tokens}

`lift` convierte un valor en tiempo de compilación en un token literal. El
valor debe implementar `Quotable`.

```verum
meta fn staged() -> TokenStream {
    let x = compute_at_compile_time();   // vinculación de etapa 1
    quote {
        let y = ${lift(x)};              // el valor de x queda fijado
                                         //   como un literal de etapa 0
    }
}
```

`${lift(x)}` y `${x}` son equivalentes para la mayoría de los tipos; `lift`
hace explícito el cruce. Prefiera `lift` en código multietapa para que la
frontera sea legible.

### `$(stage N){ expr }` — empalme de evaluación entre etapas {#stage-n-expr-cross-stage-evaluation-splice}

La forma general. `$(stage N){ expr }` evalúa `expr` en la etapa N y empalma
el resultado en la cita envolvente. Abreviatura: `${expr}` cuando la etapa no
es ambigua (normalmente la etapa inmediatamente superior).

```verum
meta(2) fn outer() -> TokenStream {
    let fields = compute_fields();   // vinculación de etapa 2

    quote(2) {
        meta fn generated() -> TokenStream {
            let f_list = $(stage 2){ lift(fields) };
                                     // evalúa en etapa 2,
                                     // empalma el literal f_list
                                     // en el cuerpo meta de etapa 1
            quote {
                $[for f in f_list { ${f.to_tokens()} }]
            }
        }
    }
}
```

### `$$var` — tokens sin procesar a través de una frontera de etapa {#var-raw-tokens-across-one-stage-boundary}

Cuando desee empalmar un **árbol de tokens** (no un valor) desde una etapa
exterior en una cita interior, `$$var` realiza el desescape de una etapa. Cada
`$` adicional elimina una etapa.

```verum
meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(2) {
        meta fn inner() -> TokenStream {
            quote {
                $$body          // estos tokens vienen desde etapa 2,
                                //   literalmente, hacia etapa 0
            }
        }
    }
}
```

Un error frecuente es escribir `$body` dentro de una cita doblemente anidada
esperando tokens: obtendrá un error porque `$body` busca una vinculación de
etapa 1, no de etapa 2.

## Errores de discordancia de etapas {#stage-mismatch-errors}

El compilador rastrea la etapa de cada vinculación y cada empalme. Las
discordancias se notifican como un `MacroError` con un diagnóstico que
identifica las vinculaciones en ambos lados. Las formas habituales:

| Error                                                         | Solución                                            |
|---------------------------------------------------------------|-----------------------------------------------------|
| Referenciar un valor de etapa 2 como `${x}` desde etapa 0     | Use `${lift(x)}` o `$(stage 2){ x }`                |
| Empalmar tokens de etapa 1 con `$x` en etapa 0                | Use `$$x` o calcule en etapa 1 y luego aplique `lift` |
| Llamar a `TypeInfo.…` en etapa 0 desde dentro de una cita     | Mueva la llamada fuera del `quote { ... }`          |
| Usar `$expr` cuando `expr` no es `Quotable`                   | Implemente `Quotable` para el tipo o use `lift`     |

## Límites de `lift` {#lift-limits}

No todo valor puede elevarse con `lift`. El compilador exige una
implementación de `Quotable` —que existe para todos los tipos literales
integrados, `TokenStream`, `Ident` y cualquier `List<T: Quotable>`—, pero no
para elementos que carecen de forma canónica en tokens. No puede aplicar
`lift` a:

- Un puntero a función o clausura (sin forma en código fuente).
- Un `&T` o `&checked T` (una referencia no tiene valor en tiempo de
  compilación).
- Un manejador opaco (descriptor de archivo, mutex, etc.).

Los fallos de `lift` aparecen como un `MacroError` que señala la llamada
`lift(...)` infractora y nombra el tipo que carece de una implementación de
`Quotable`. La solución consiste casi siempre en extraer la información
serializable pertinente antes de elevar —por ejemplo, aplicar `lift` al
identificador numérico de un tipo, no al tipo en sí.

## Citación multietapa e higiene {#staging-and-hygiene}

Cada etapa tiene su propio contexto de higiene. Un identificador introducido
en una cita de etapa 1 es invisible desde la etapa 0 a menos que se
transporte explícitamente empalmándolo en el punto de cruce de etapa.

```verum
meta(2) fn cross_hygiene() -> TokenStream {
    let outer_name = Hygiene.gensym("outer");

    quote(2) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Hygiene.gensym("inner");
            quote {
                let ${lift(outer_name)} = 1;   // etapa 2 exterior
                let $inner_name = 2;           // etapa 1 interior
                // ${outer_name} y $inner_name
                // son dos vinculaciones distintas, garantizado.
            }
        }
    }
}
```

## Depuración de código multietapa {#debugging-multi-stage-code}

Los errores de etapas son notoriamente opacos; el compilador le ofrece tres
herramientas:

1. **`verum build --show-expansions`** vuelca el código fuente posterior a
   la expansión de cada cita de la compilación, preservando la información de
   etapa para que pueda ver exactamente dónde cruza una frontera un empalme.
   *(No implementado: la opción se rechaza como un argumento inesperado.)*

2. **`StageInfo.current_stage()` / `StageInfo.quote_target_stage()`**
   devuelven la etapa actual y la etapa en la que se empalmará una cita
   circundante. Llámelas desde el cuerpo de una `meta fn` y emita el
   resultado con `CompileDiag.emit_note(...)` para comprobar rápidamente en
   qué etapa se encuentra. Ambas son reales —`StageInfo` es un `context`,
   declarado junto con `TypeInfo`, `AstAccess`, `Hygiene` y `CompileDiag`, y
   cuenta con veinticuatro métodos— entre ellos `max_stage()`,
   `quote_depth()`, `is_valid_transition(from, to)`,
   `stage_unique_ident(base)`, `generation_chain()` y los cuatro límites de
   etapa (`stage_iteration_limit`, `stage_recursion_limit`,
   `stage_memory_limit`, `stage_timeout_ms`). Los nombres más cortos
   `current()` y `target()` no están disponibles.

3. **Los diagnósticos de discordancia de etapas** nombran la etapa en la que
   se encuentra, la etapa que intentó generar, la etapa esperada y una
   sugerencia. Esta entrada solía prometer **cuatro intervalos** —el empalme,
   la vinculación, la etapa de cada uno y una corrección sugerida—; el
   diagnóstico lleva **un** intervalo opcional; los tres números de etapa y
   la sugerencia están en el texto del mensaje, no en intervalos separados.

## Ejemplo práctico — una especialización por etapas {#practical-example-a-staged-specialisation}

Una biblioteca de redes neuronales expone un atributo `@specialise_for(shape)`
que produce una versión especializada por tipo de una función de paso hacia
adelante (*forward pass*) en tiempo de compilación. La macro toma un parámetro
de forma y luego produce una función `meta` que puede especializarse aún más
durante la compilación en tiempo de ejecución:

```verum
@proc_macro_attribute(specialise_for)
pub meta(2) fn specialise_for(
    shape: List<Int>,
    f: FnAst
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    quote(2) {
        // meta fn de etapa 1 especializada para esta forma.
        meta fn generated_for_shape() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            let tile = pick_tile_size($(stage 2){ lift(shape) });
            quote {
                fn specialised_forward(input: ${lift_type(shape)})
                    -> ${lift_type(shape)}
                {
                    // Kernel específico de forma con tile = $tile.
                    ${lift(expand_kernel(shape, tile))}
                }
            }
        }

        // Invocar inmediatamente la meta fn generada.
        @generated_for_shape
    }
}
```

Uso:

```verum
@specialise_for([32, 64, 64, 256])
fn forward(input: Tensor) -> Tensor { ... }
```

En tiempo de compilación, `specialise_for` produce una `meta fn` de etapa 1
`generated_for_shape` que se expande de inmediato, generando una función
`specialised_forward` de etapa 0 adaptada al tamaño de tesela elegido. La
función `forward` original se conserva como implementación de referencia para
pruebas de corrección; la variante especializada es la que se ejecuta en
producción.

## Véase también {#see-also}

- **[Modelo de compilación](./compilation-model)** — cómo encajan las etapas
  en la canalización de compilación multipasada.
- **[Citas e higiene](./quote-and-hygiene)** — citación de una sola etapa
  (el caso habitual).
- **[API de flujo de tokens](./token-api)** — los tipos que usará para
  transportar valores entre etapas.
- **[Diagnósticos](./error-codes)** — diagnósticos de discordancia de etapas
  y fallos de `lift`.

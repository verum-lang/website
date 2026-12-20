---
sidebar_position: 3
title: Mejores prácticas
description: Patrones en los que convergen la biblioteca estándar y el código Verum en producción.
locale: "es"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/es/docs/guides/best-practices"
---

# Mejores prácticas {#best-practices}

Modismos y principios de organización en los que convergen los usuarios experimentados.
Breves, con criterio definido y justificados.

## Modela tu dominio y luego tus datos {#model-your-domain-then-your-data}

Verum te ofrece tipos de refinamiento, tipos suma, tipos registro y newtypes.
Úsalos en ese orden al dar forma a un nuevo dominio.

1. **Tipos de refinamiento** para capturar invariantes: `Port is Int { 1..=65535 }`,
   `NonEmpty<T> is List<T> { self.len() > 0 }`.
2. **Tipos suma** para capturar alternativas que deben manejarse de forma exhaustiva:
   `type Outcome is Success(Data) | Failure(Reason)`.
3. **Registros** para agrupar campos con nombre: `type User is { id, name, email }`.
4. **Newtypes** para distinguir primitivas estructuralmente idénticas:
   `type UserId is (Int) { self > 0 }`.

No recurras a un simple `Int` o `Text` cuando un newtype resolvería el problema.

## Haz irrepresentables los estados inválidos {#make-invalid-states-unrepresentable}

El compilador solo puede prevenir los errores que hayas plasmado en el sistema de tipos. Sustituye
las comprobaciones defensivas en tiempo de ejecución por codificación a nivel de tipos:

```verum
// Débil — cada llamador debe recordar comprobarlo
fn process(user: User, is_authenticated: Bool) { ... }

// Fuerte — el tipo garantiza que la comprobación ya ocurrió
fn process(user: AuthenticatedUser) { ... }
```

## Mantén los refinamientos pequeños {#keep-refinements-small}

Un predicado corto y decidible le cuesta milisegundos al solucionador SMT; uno
complejo con cuantificadores, manipulación de cadenas y referencias entre
parámetros puede costar segundos. Si un refinamiento crece, extrae un
predicado auxiliar puro con nombre: reutiliza fragmentos de prueba y acelera el solucionador.

## Empieza con `@verify(static)` y sube de nivel donde valga la pena {#start-with-verify-static-upgrade-where-it-pays}

Toda función obtiene verificación estática sin costo adicional. Recurre a
`@verify(formal)` en funciones donde los contratos razonan realmente
sobre valores. Usa `@verify(thorough)` para código crítico de seguridad: criptografía,
invariantes de protocolo o núcleos.

## Prefiere la concurrencia estructurada {#prefer-structured-concurrency}

Cualquier `spawn` que deba terminar antes de que retorne el llamador pertenece
a un bloque `nursery`. Las tareas de tipo «lanzar y olvidar» (publicadores de métricas,
bucles de larga duración) pertenecen a un `Supervisor`. Un `spawn` aislado es solo para
trabajo muy breve de «ejecuta esto ahora, no nos importa cuándo termine».

## Haz que los contextos formen parte de la signatura de tipo {#make-contexts-part-of-the-type-signature}

Si tu función usa `Database`, decláralo explícitamente: `using [Database]`. No lo
ocultes detrás de una «configuración global». El compilador propaga la
declaración a través de `spawn` y `.await`; las pruebas pueden usar `provide` con un doble de prueba
sin necesidad de ningún framework de mocking.

Agrupa los conjuntos habituales mediante `using Name = [...]`:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Prefiere `&T` antes que `&checked T` y este antes que `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Usa `&T` por defecto.** El análisis de escape promueve la mayoría de ellas automáticamente.
- **Pide `&checked T` explícitamente** cuando incluso 1.2–1.7 ns importen y
  quieras que el compilador demuestre que puedes omitir la comprobación.
- **Recurre a `&unsafe T` solo** cuando necesites FFI o primitivas; acompáñalo
  siempre de un comentario `// SAFETY: ...`.

## Devuelve `Result<T, E>` y propaga con `?` {#return-result-propagate-with}

No lances pánicos ante errores recuperables. Una biblioteca que entra en pánico ante
entradas inválidas es mucho más difícil de componer que una que devuelve `Result`.

## Usa enumeraciones de error tipadas en los límites de biblioteca {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Los llamadores pueden hacer `match` con precisión; los cambios internos no rompen
el manejo en los puntos de llamada.

## Adopta `Maybe` en lugar de valores centinela {#embrace-maybe-over-sentinel-values}

`Maybe.None` es más claro que `-1`, `""` o `List.new()` como
valores de marcador de posición. El compilador obliga a manejarlo; los centinelas se degradan con el tiempo.

## Mantén las funciones cortas; extrae sin contemplaciones {#keep-functions-short-extract-ruthlessly}

Las signaturas de tipo explícitas de Verum hacen que las funciones largas resulten incómodas. Es
intencional: te impulsa hacia unidades pequeñas y componibles. Apunta a
funciones con contratos evidentes y deja que el sistema de tipos las documente.

## Prefiere iteradores frente a bucles basados en índices {#prefer-iterators-to-index-based-loops}

```verum
// No hagas esto
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// Haz esto
for x in xs.iter() {
    process(x);
}
```

Los iteradores se componen, son seguros respecto a límites y permiten variantes
paralelas o perezosas sin refactorización.

## Escribe `@test` cerca del código bajo prueba {#write-test-near-the-code-under-test}

Las pruebas unitarias con `@test` viven en el mismo archivo que el código probado (o en
un archivo `_test.vr` contiguo). Las pruebas de integración van en `tests/`. No
acumules código exclusivo de pruebas en el código fuente principal sin una puerta
`@cfg(test)`.

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## Pruebas basadas en propiedades para todo lo algebraico {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

El VCS de Verum incorpora un marco de pruebas basadas en propiedades. Úsalo para
invariantes de estructuras de datos, ciclos de ida y vuelta en analizadores sintácticos y cualquier otra cosa
cuya especificación sea una identidad matemática.

## Los benchmarks van junto al código que miden {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
}
```

Ejecútalos con `verum bench`. Mantén benchmarks significativos: no compares
código intensivo en constructores salvo que eso sea precisamente lo que quieres medir.

## La documentación es un entregable de primer nivel {#documentation-is-a-first-class-deliverable}

Añade `///` en cada elemento `public`. Incluye un ejemplo breve cuando la signatura
no sea autoexplicativa. El generador de documentación (`verum doc`) los extrae en
un sitio navegable.

## Organización de un cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # reexportaciones de la API pública
│   ├── types.vr           # tipos fundamentales
│   ├── parser.vr          # un concepto por archivo
│   ├── serde.vr
│   └── internal/          # auxiliares no públicos
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Convenciones de nomenclatura — en orden {#naming-surface-in-order}

1. **Sustantivos** — `User`, `Request`, `Connection`.
2. **Adjetivos** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verbos** — `process`, `validate`, `connect`.
4. **Adverbios** (poco frecuentes) — `eagerly_collect`, `lazily_map`. Solo cuando
   existen una variante económica y otra costosa y ambas merecen conservarse.

## No sobreparametrices {#don-t-over-parameterise}

Una función que recibe `Collection<Display + Hash + Ord>` probablemente está
haciendo demasiado. Inclínate hacia tipos concretos hasta que el polimorfismo
se justifique por sí solo. Añade genéricos cuando tengas al menos dos llamadores concretos.

## Optimiza después de perfilar {#optimise-after-profiling}

`verum profile` y `verum bench` son tus fuentes de verdad. No
optimices a mano antes de medir: el análisis de escape de CBGR es sorprendentemente
bueno, y LLVM aún mejor. La combinación suele superar al código «rápido»
escrito a mano.

## Véase también {#see-also}

- **[Guía de estilo](/es/docs/guides/style-guide)** — las reglas de
  bajo nivel.
- **[Patrones de refinamiento](/es/docs/cookbook/refinements)**.
- **[Nursery](/es/docs/cookbook/nursery)**.

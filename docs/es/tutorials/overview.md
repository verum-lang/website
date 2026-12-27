---
sidebar_position: 1
title: Tutoriales
description: Proyectos guiados de varios pasos. Ve de cero a un programa funcional.
slug: "/es/docs/tutorials"
locale: "es"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Tutoriales {#tutorials}

Proyectos más extensos, paso a paso. Cada tutorial produce un programa ejecutable
y enseña una parte coherente del lenguaje. Están diseñados para leerse
**en cualquier orden**: cada uno enumera sus requisitos previos y cubre
bien un área conceptual.

**Requisitos previos para todos los tutoriales**:
[Instalación](/es/docs/getting-started/installation) y
[Recorrido por el lenguaje](/es/docs/getting-started/tour).

¿Buscas fragmentos breves orientados a tareas?
Consulta **[Recetas](/es/docs/cookbook)**.

## Inicio rápido {#quick-start}

Verifica tu cadena de herramientas con un programa de 15 líneas antes de comenzar cualquiera de los itinerarios siguientes:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Elegir un itinerario {#picking-a-track}

| Si quieres aprender…                                          | Empieza por                                                                    |
|---------------------------------------------------------------|--------------------------------------------------------------------------------|
| El lenguaje de principio a fin mediante un proyecto pequeño   | **[Herramienta CLI tipada](/es/docs/tutorials/cli-tool)**                      |
| Pruebas unitarias, `@test_case`, pruebas de propiedades y *benchmarks* | **[Guía práctica de pruebas](/es/docs/tutorials/testing-walkthrough)**         |
| Tipos de refinamiento y verificación formal                   | **[Tipos de refinamiento](/es/docs/tutorials/refinement-types)**               |
| Concordancia de patrones, `match`, patrones activos           | **[Concordancia de patrones](/es/docs/tutorials/pattern-matching)**            |
| Protocolos y programación genérica similar a *traits*         | **[Protocolos](/es/docs/tutorials/protocols)**                                 |
| Inyección de contextos (DI)                                   | **[Sistema de contextos](/es/docs/tutorials/context-system)**                  |
| Tiempo de ejecución asíncrono, `nursery`, `select`            | **[Canalización asíncrona](/es/docs/tutorials/async-pipeline)**                |
| Modelo de memoria y el sistema de referencias de tres niveles | **[Seguridad de memoria](/es/docs/tutorials/memory-safety)**                   |
| Construir un programa no trivial (analizador sintáctico, ML)  | **[Analizador sintáctico](/es/docs/tutorials/parser)** / **[Red neuronal pequeña](/es/docs/tutorials/small-nn)** |

## Para principiantes {#for-beginners}

### [Construir una herramienta CLI tipada](/es/docs/tutorials/cli-tool) — 30 min {#build-a-typed-cli-tool-30-min}

Construye `wordcount`, un contador por línea de comandos de líneas, palabras y bytes con
opciones (*flags*), formatos de salida texto/JSON/CSV, pruebas unitarias y un *benchmark*.

- **Enseña**: `Result`, propagación de errores con `?`, argumentos de línea de comandos
  (`core.base.env`), E/S de archivos (`core.io.fs`, `Path`), cadenas con formato,
  pruebas unitarias en `tests/` y `@bench`.
- **Asume**: ninguno.
- **Véase también**: [cookbook/cli-tool](/es/docs/cookbook/cli-tool),
  [cookbook/file-io](/es/docs/cookbook/file-io),
  [language/error-handling](/es/docs/language/error-handling).

### [Guía práctica de pruebas](/es/docs/tutorials/testing-walkthrough) — 30 min {#testing-walkthrough-30-min}

Construye una pequeña biblioteca de utilidades de texto y haz crecer su suite desde un único
`@test` pasando por tablas de `@test_case`, reducción (*shrinking*) con `@property` y
bloqueo de regresiones, formatos de CI y líneas base de `@bench`.

- **Enseña**: `@test`, `@test_case`, `@property`, reducción
  integrada, `pbt-regressions.json`, `--interp` frente a `--aot`, salida JUnit /
  SARIF / TAP y líneas base de `verum bench`.
- **Asume**: ninguno.
- **Véase también**: [tooling/testing](/es/docs/tooling/testing),
  [tooling/property-testing](/es/docs/tooling/property-testing),
  [guides/testing-best-practices](/es/docs/guides/testing-best-practices).

### [Concordancia de patrones](/es/docs/tutorials/pattern-matching) — 30 min {#pattern-matching-30-min}

Recorre todas las formas de concordancia de patrones escribiendo un diminuto intérprete
de Scheme: análisis léxico, análisis sintáctico y evaluación.

- **Enseña**: `match`, patrones de registro, desestructuración de variantes,
  guardas (`if` / `where`), patrones `or` y `and`, pruebas de tipo con `is`.
- **Asume**: ninguno.
- **Véase también**: [language/patterns](/es/docs/language/patterns),
  [language/active-patterns](/es/docs/language/active-patterns),
  [language/destructuring](/es/docs/language/destructuring).

## Para teoría de tipos {#for-type-theory}

### [Tipos de refinamiento](/es/docs/tutorials/refinement-types) — 45 min {#refinement-types-45-min}

Implementa un búfer circular cuyas invariantes — no vacío, acotado, ordenado —
son comprobadas por el solucionador SMT en tiempo de compilación, no en tiempo de ejecución.

- **Enseña**: `Int { self > 0 }`, `ensures`, `old(x)`, `@verify(formal)`,
  `invariant` / `decreases` en bucles.
- **Asume**: familiaridad básica con `match`.
- **Véase también**: [language/refinement-types](/es/docs/language/refinement-types),
  [verification/smt-routing](/es/docs/verification/smt-routing),
  [cookbook/refinements](/es/docs/cookbook/refinements).

### [Protocolos](/es/docs/tutorials/protocols) — 45 min {#protocols-45-min}

Construye un pequeño marco de serialización: define un protocolo `Serialize`,
impleméntalo para tipos centrales y derívalo para tipos de usuario.

- **Enseña**: `type X is protocol { ... }`, `implement ... for ...`,
  tipos asociados, cotas genéricas, extensión de protocolos mediante `extends`,
  `@derive`.
- **Asume**: genéricos.
- **Véase también**: [language/protocols](/es/docs/language/protocols),
  [language/generics](/es/docs/language/generics),
  [cookbook/write-a-derive](/es/docs/cookbook/write-a-derive).

## Para aplicaciones {#for-applications}

### [Construir un servicio HTTP verificado](/es/docs/tutorials/http-service) — 60 min {#build-a-verified-http-service-60-min}

Un pequeño acortador de URL con rutas tipadas mediante refinamientos, almacenamiento
inyectado por contexto y concurrencia estructurada.

- **Enseña**: enrutamiento, refinamientos, `nursery`, trabajadores acotados por
  `Semaphore`, pruebas con simulacros provistos, `@verify(formal)` con invariantes
  de bucle.
- **Asume**: tutorial de CLI (para la estructura del proyecto).
- **Véase también**: [cookbook/http-server](/es/docs/cookbook/http-server),
  [language/async-concurrency](/es/docs/language/async-concurrency).

### [Construir un servicio HTTP/3 verificado](/es/docs/tutorials/h3-service) — 75 min {#build-a-verified-http-3-service-75-min}

Construye `tickr`, un servicio HTTP/3 de transmisión de eventos sobre QUIC y TLS 1.3
con temas tipados mediante refinamientos y *fan-out* acotado por `nursery`.

- **Enseña**: configuración de certificados TLS 1.3, `H3Server`, escuchas QUIC,
  temas de suscripción tipados mediante refinamientos, transmisión de *Server-Sent Events*
  y observabilidad.
- **Asume**: tutorial de servicio HTTP o receta de servidor HTTP/3.
- **Véase también**: [cookbook/h3-server](/es/docs/cookbook/h3-server),
  [cookbook/refinements](/es/docs/cookbook/refinements).

### [Sistema de contextos](/es/docs/tutorials/context-system) — 30 min {#context-system-30-min}

Toma una función existente y refactorízala progresivamente desde
estado global implícito hasta `using [...]` totalmente explícito.

- **Enseña**: `context`, `provide`, contextos condicionales
  (`if cfg.feature`), contextos nombrados o con alias, contextos negativos para
  demostraciones de pureza.
- **Asume**: tutorial de CLI.
- **Véase también**: [language/context-system](/es/docs/language/context-system),
  [`stdlib/context`](/es/docs/stdlib/context).

## Para bibliotecas {#for-libraries}

### [Escribir un analizador sintáctico desde cero](/es/docs/tutorials/parser) — 45 min {#write-a-parser-from-scratch-45-min}

Análisis sintáctico al estilo de combinadores para un pequeño DSL aritmético.

- **Enseña**: tipos de función, éxito/fallo basado en `Maybe`,
  composición de combinadores, AST recursivo con `Heap<T>`, pruebas
  basadas en propiedades.
- **Asume**: genéricos, patrones.
- **Véase también**: [cookbook/regex](/es/docs/cookbook/regex),
  [language/functions](/es/docs/language/functions).

## Para sistemas {#for-systems}

### [Una estructura de datos verificada](/es/docs/tutorials/verified-data-structure) — 60 min {#a-verified-data-structure-60-min}

Implementa una lista ordenada y demuestra la invariante de ordenamiento con
`@verify(formal)`.

- **Enseña**: reflexión de refinamientos, invariantes, predicados reflejados,
  invariantes de bucle, `decreases` para terminación.
- **Asume**: tutorial de tipos de refinamiento.
- **Véase también**: [language/refinement-types](/es/docs/language/refinement-types),
  [language/proof-dsl](/es/docs/language/proof-dsl),
  [cookbook/calc-proofs](/es/docs/cookbook/calc-proofs).

### [Seguridad de memoria](/es/docs/tutorials/memory-safety) — 45 min {#memory-safety-45-min}

Construye una estructura de datos autorreferencial (una lista doblemente enlazada) tres
veces: con `&T` (Nivel 0 predeterminado), con `&checked T` donde el análisis
de escape lo admita y con `&unsafe T` donde escribes tú mismo la obligación
de demostración.

- **Enseña**: el modelo de referencias de tres niveles, CBGR, etiquetas generacionales,
  `ThinRef` / `FatRef`, mutabilidad interior segura mediante `Cell` / `RefCell`,
  análisis de escape y cuándo el Nivel 1 es automático.
- **Asume**: ninguno (pero el modelo de propiedad es denso).
- **Véase también**: [language/memory-model](/es/docs/language/memory-model),
  [language/references](/es/docs/language/references),
  [language/cbgr](/es/docs/language/cbgr),
  [cookbook/arenas](/es/docs/cookbook/arenas).

## Para concurrencia {#for-concurrency}

### [Una canalización asíncrona con contrapresión](/es/docs/tutorials/async-pipeline) — 55 min {#an-async-pipeline-with-backpressure-55-min}

*Fan-out* y *fan-in* con canales acotados, lógica de reintento y apagado
ordenado ante una señal de terminación.

- **Enseña**: canales, `select`, `Semaphore`, patrón supervisor,
  manejo de señales, contratos de etapa con tipos de refinamiento, cancelación
  estructurada y manejadores de tiempo límite en `nursery`.
- **Asume**: tutorial del sistema de contextos.
- **Véase también**: [language/async-concurrency](/es/docs/language/async-concurrency),
  [cookbook/channels](/es/docs/cookbook/channels),
  [cookbook/scheduler](/es/docs/cookbook/scheduler),
  [cookbook/resilience](/es/docs/cookbook/resilience).

## Para ML / cálculo numérico {#for-ml-numerics}

### [Entrenar una red neuronal pequeña](/es/docs/tutorials/small-nn) — 45 min {#train-a-small-neural-net-45-min}

Clasificador MNIST usando `math.nn` con diferenciación automática.

- **Enseña**: tensores, formas estáticas, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, bucle de entrenamiento y verificación de formas mediante
  tipos dependientes.
- **Asume**: los tipos de refinamiento son útiles pero no obligatorios.
- **Véase también**: [`stdlib/math`](/es/docs/stdlib/math),
  [cookbook/shape-safe](/es/docs/cookbook/shape-safe).

## ¿Qué sigue después de los tutoriales? {#what-s-next-after-tutorials}

- **[Recetas](/es/docs/cookbook)** — recetas breves y focalizadas para tareas
  comunes.
- **[Referencia del lenguaje](/es/docs/language/overview)** — descripciones
  normativas de cada característica.
- **[Biblioteca estándar](/es/docs/stdlib/overview)** — el catálogo completo
  de API.
- **[Arquitectura](/es/docs/architecture/overview)** — cómo encajan entre sí el
  compilador, VBC, los niveles de ejecución y los backends SMT.

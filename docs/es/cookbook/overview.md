---
sidebar_position: 1
title: Recetario
description: Recetas orientadas a tareas — código real para tareas habituales en Verum.
slug: "/es/docs/cookbook"
locale: "es"
canonicalId: "cookbook/overview"
canonicalSha256: "b39c5fb2afb69063"
---

# Recetario {#cookbook}

Recetas breves y enfocadas para lo que realmente haces en el día a día.
Cada receta es autocontenida: cópiala en tu proyecto como punto de
partida.

¿Buscas proyectos guiados más extensos? Consulta **[Tutoriales](/es/docs/tutorials)**.

## Entrada de datos {#getting-data-in}

- **[Leer un archivo línea por línea](/es/docs/cookbook/file-io)** — `BufReader`,
  variantes asíncronas, escritura segura.
- **[Analizar JSON en registros tipados](/es/docs/cookbook/json)** —
  literales JSON validados en tiempo de compilación, `@derive(Deserialize)`,
  `json#"""..."""` interpolado y acceso dinámico con `Data`.
- **[Validar en las fronteras](/es/docs/cookbook/validation)** — tipos de
  refinamiento en los bordes del sistema; respuestas de error tipadas.
- **[Expresiones regulares](/es/docs/cookbook/regex)** — literales
  `rx#"..."` validados en tiempo de compilación, grupos de captura y
  anclaje.

## Comunicación con el exterior {#talking-to-the-world}

- **[Cliente HTTP](/es/docs/cookbook/http-client)** — respuestas tipadas,
  reintentos, configuración TLS.
- **[Servidor HTTP](/es/docs/cookbook/http-server)** — servidor tipado
  mínimo con enrutamiento, inyección de dependencias basada en contextos y
  simulacros para pruebas.
- **[Sockets TCP](/es/docs/cookbook/tcp)** — servidor de eco,
  delimitación de tramas y gestión de semicierre.
- **[Consultas DNS](/es/docs/cookbook/dns)** — registros A/AAAA, SRV, MX
  y tiempos de espera.

## Ejecución de código {#running-code}

- **[Fundamentos asíncronos](/es/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, cancelación.
- **[Canales](/es/docs/cookbook/channels)** — MPSC, difusión y un solo
  uso con contrapresión.
- **[Generadores](/es/docs/cookbook/generators)** — iteradores síncronos
  `fn*` y asíncronos `async fn*`.
- **[Concurrencia estructurada con `nursery`](/es/docs/cookbook/nursery)** —
  obtención en paralelo, paralelismo acotado y semántica de cancelación.
- **[Resiliencia](/es/docs/cookbook/resilience)** — reintentos,
  disyuntores y políticas de supervisión.
- **[Planificador](/es/docs/cookbook/scheduler)** — intervalos,
  disparadores estilo cron y colas de prioridad.

## Colecciones y estado {#collections-state}

- **[Modismos de colecciones](/es/docs/cookbook/collections)** —
  agrupación, conteo, ordenación y patrones con `Map.entry`.
- **[Mutabilidad interior](/es/docs/cookbook/interior-mutability)** —
  árbol de decisión entre `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Compartir estado entre tareas](/es/docs/cookbook/shared-state)** —
  `Shared<Mutex<T>>`, cómo evitar interbloqueos y alternativas atómicas.
- **[Propiedad compartida](/es/docs/cookbook/shared-ownership)** —
  semántica de `Shared<T>` y ruptura de ciclos con `Weak<T>`.

## Tipos que demuestran propiedades {#types-that-prove-things}

- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** —
  positivos / distintos de cero / en rango, colecciones indexadas por
  longitud, texto validado por patrón y refinamientos entre parámetros.
- **[Tensores con forma segura](/es/docs/cookbook/shape-safe)** —
  `Tensor<T, Shape>` con comprobación de formas de matmul / conv en
  tiempo de compilación.
- **[Pruebas `calc`](/es/docs/cookbook/calc-proofs)** — razonamiento
  ecuacional dentro del cuerpo de una función.
- **[Añadir `@verify(formal)`](/es/docs/cookbook/adding-verification)** —
  promover comprobaciones en tiempo de ejecución a invariantes
  demostrados mediante SMT.
- **[Predicados reflejados](/es/docs/cookbook/logic-functions)** — ampliar
  el vocabulario del solucionador de forma sólida.
- **[Depuración de fallos SMT](/es/docs/cookbook/smt-debug)** —
  diagnósticos de contraejemplos, tiempos de espera y escalado de
  estrategias.

## Memoria {#memory}

- **[Referencias en la práctica](/es/docs/cookbook/references)** — cuándo
  usar `&T` frente a `&checked T` frente a `&unsafe T`.
- **[Arenas](/es/docs/cookbook/arenas)** — `GenerationalArena<T>`,
  liberación en bloque y árboles de analizadores sintácticos.

## Metaprogramación {#metaprogramming}

- **[Escribir un `@derive(...)`](/es/docs/cookbook/write-a-derive)** —
  recorrido completo de `@derive(DisplayAll)`. (El paso
  `verum expand-macros` que muestra no está implementado; el recorrido
  sigue siendo correcto respecto a lo que genera la derivación.)

## Sistemas {#systems}

- **[Herramienta CLI](/es/docs/cookbook/cli-tool)** — análisis de
  argumentos, subcomandos, archivos de configuración, errores en color y
  códigos de salida.
- **[TUI con el bucle Elm](/es/docs/cookbook/tui)** — marco de terminal
  de 7 capas, escenas y gestión de eventos.
- **[FFI](/es/docs/cookbook/ffi)** — invocación de bibliotecas C,
  contratos de frontera y transferencia de propiedad.

## Véase también {#see-also}

- **[Tutoriales](/es/docs/tutorials)** — desarrollos completos de extremo
  a extremo para un acortador de URL, combinador de analizadores
  sintácticos, estructura de datos verificada, canalización ETL y
  clasificador MNIST.
- **[Guías](/es/docs/guides/best-practices)** — preguntas frecuentes,
  rendimiento, seguridad y resolución de problemas.

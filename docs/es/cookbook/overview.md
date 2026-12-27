---
sidebar_position: 1
title: Recetario
description: Recetas orientadas a tareas — código real para tareas habituales en Verum.
slug: "/es/docs/cookbook"
locale: "es"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Recetario {#cookbook}

Recetas breves y enfocadas para lo que realmente haces en el día a día.
Cada receta es autocontenida: cópiala en tu proyecto como punto de
partida.

¿Buscas proyectos guiados más extensos? Consulta **[Tutoriales](/es/docs/tutorials)**.

## Inicio rápido {#quick-start}

Cada receta del recetario es autocontenida y ejecutable con `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Entrada de datos {#getting-data-in}

- **[Leer un archivo línea por línea](/es/docs/cookbook/file-io)** — `BufReader`,
  variantes asíncronas, escritura segura.
- **[Analizar y validar JSON](/es/docs/cookbook/json)** — análisis estricto
  en tiempo de ejecución hacia `JsonValue`, decodificación explícita de
  registros tipados, gestión de errores y JSON Lines.
- **[Validar en las fronteras](/es/docs/cookbook/validation)** — tipos de
  refinamiento en los bordes del sistema; respuestas de error tipadas.
- **[Expresiones regulares](/es/docs/cookbook/regex)** — compilación de
  patrones con `Regex.new`, extracción de coincidencias y capturas, reemplazo
  y división.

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
- **[Cliente QUIC](/es/docs/cookbook/quic-client)** — anuncio del cliente
  QUIC y parámetros de transporte.
- **[Servidor QUIC](/es/docs/cookbook/quic-server)** — parámetros de
  transporte del servidor QUIC y API de escucha.
- **[Cliente HTTP/3](/es/docs/cookbook/h3-client)** — configuración de
  `H3Client`, solicitudes y respuestas sobre QUIC.
- **[Servidor HTTP/3](/es/docs/cookbook/h3-server)** — punto final UDP con
  callback o manejador HTTP/3 asíncrono.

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
- **[Planificador](/es/docs/cookbook/scheduler)** — bucles con
  `TimerInterval` e `Interval`, temporizadores con fluctuación (*jitter*),
  planificaciones `CronExpr` y montículos de plazos límite.

## Colecciones y estado {#collections-state}

- **[Modismos de colecciones](/es/docs/cookbook/collections)** —
  agrupación, conteo, ordenación y patrones con `Map.entry`.
- **[Mutabilidad interior](/es/docs/cookbook/interior-mutability)** —
  árbol de decisión entre `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Compartir estado entre tareas](/es/docs/cookbook/shared-state)** —
  `Shared<T>`, atómicos, `Mutex<T>`, `RwLock<T>` y actores basados en canales.
- **[Propiedad compartida](/es/docs/cookbook/shared-ownership)** —
  semántica de `Shared<T>` y ruptura de ciclos con `Weak<T>`.

## Tipos que demuestran propiedades {#types-that-prove-things}

- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** —
  positivos / distintos de cero / en rango, colecciones indexadas por
  longitud, texto validado por patrón y refinamientos entre parámetros.
- **[Arreglos con forma segura](/es/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` con comprobación de dimensiones en tiempo
  de compilación y `DynTensor<T>` con forma en tiempo de ejecución.
- **[Pruebas `calc`](/es/docs/cookbook/calc-proofs)** — razonamiento
  ecuacional dentro del cuerpo de una función.
- **[Añadir `@verify(formal)`](/es/docs/cookbook/adding-verification)** —
  promover comprobaciones en tiempo de ejecución a invariantes
  demostrados mediante SMT.
- **[Predicados aptos para reflexión](/es/docs/cookbook/logic-functions)** —
  escribir funciones puras que el verificador despliega automáticamente.
- **[Depuración de fallos SMT](/es/docs/cookbook/smt-debug)** —
  diagnósticos de contraejemplos, tiempos de espera y escalado de
  estrategias.
- **[Razonamiento OWL 2](/es/docs/cookbook/owl2-reasoning)** —
  clasificación de ontologías, comprobación de consistencia, `count_o` y
  ida y vuelta en Functional-Style Syntax.

## Memoria {#memory}

- **[Referencias en la práctica](/es/docs/cookbook/references)** — cuándo
  usar `&T` frente a `&checked T` frente a `&unsafe T`.
- **[Arenas](/es/docs/cookbook/arenas)** — `GenerationalArena`,
  instantáneas y reinicio en bloque, `MemStackAllocator` y contextos de
  asignación con ámbito.

## Metaprogramación {#metaprogramming}

- **[Escribir un `@derive(...)`](/es/docs/cookbook/write-a-derive)** —
  recorrido completo de `@derive(DisplayAll)` y `@derive(Getters)`.

## Sistemas {#systems}

- **[Herramienta CLI](/es/docs/cookbook/cli-tool)** — aplicaciones y
  subcomandos `core.cli`, archivos de configuración TOML, cadenas de errores,
  códigos de salida e indicadores giratorios (*spinners*).
- **[TUI con el bucle Elm](/es/docs/cookbook/tui)** — marco de terminal
  de 7 capas, escenas y gestión de eventos.
- **[FFI](/es/docs/cookbook/ffi)** — invocación de bibliotecas C,
  contratos de frontera y transferencia de propiedad.
- **[Scripting de shell](/es/docs/cookbook/shell-scripting)** — escapado
  con seguridad de tipos, concurrencia estructurada y DSL de comandos
  tipados.

## Pruebas y linting {#testing-linting}

- **[Recetas de pruebas](/es/docs/cookbook/testing-recipes)** — pruebas
  `@property`, `@test_case`, contextos simulados, `catch_unwind` y líneas
  base de benchmarks.
- **[Recetas del linter](/es/docs/cookbook/linter-recipes)** — líneas base,
  hooks pre-commit, puertas exclusivas de PR y reglas AST personalizadas.

## Véase también {#see-also}

- **[Tutoriales](/es/docs/tutorials)** — desarrollos completos de extremo
  a extremo para un acortador de URL, combinador de analizadores
  sintácticos, estructura de datos verificada, canalización ETL y
  clasificador MNIST.
- **[Guías](/es/docs/guides/best-practices)** — preguntas frecuentes,
  rendimiento, seguridad y resolución de problemas.

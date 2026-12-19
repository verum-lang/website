---
sidebar_position: 1
title: Descripción general de la arquitectura
description: "La arquitectura por capas del compilador de Verum — VBC-first, SMT enrutado por capacidades y la distinción entre los dos sentidos de «nivel»."
locale: "es"
canonicalId: "architecture/overview"
canonicalSha256: "c847fcc92a982bea"
slug: "/es/docs/architecture/overview"
---

# Descripción general de la arquitectura {#architecture-overview}

Verum es un compilador **centrado en VBC** (*VBC-first*): todo programa se reduce a Verum Bytecode (VBC), y el VBC se interpreta o se compila a código nativo mediante LLVM. Una ruta independiente de MLIR emite binarios de GPU para código `@device(gpu)`, y tanto LLVM como MLIR disponen además de un punto de entrada JIT (`execute_llvm_jit`, `run_mlir_jit` en `verum_compiler::pipeline`).

**«Nivel» (*tier*) significa dos cosas distintas en esta base de código, y confundirlas es el error de lectura más común en esta página.** Los niveles de EJECUCIÓN son el intérprete y el compilador AOT. Los niveles de CBGR (referencias generacionales basadas en capacidades) son las tres clases de referencia — `&T` (comprobada en tiempo de ejecución), `&checked T` y `&unsafe T` (ambas sin coste) — y son lo que nombra `CbgrTier::Tier0/1/2` en `verum_vbc`. El compilador es un workspace de Rust organizado en cinco capas, más una delgada Capa 1.5 de definiciones compartidas de tipos de protocolo para romper lo que de otro modo sería una dependencia circular entre el sistema de tipos y el backend SMT.

## Rutas de lectura {#reading-paths}

Según el motivo de su visita:

- **¿Solo quiere usar Verum?** Omita esta sección. Vaya a
  [language/overview](/es/docs/language/overview).
- **¿Siente curiosidad por los detalles internos?** Lea esta página, luego
  [tubería de compilación](/es/docs/architecture/compilation-pipeline)
  y después [bytecode VBC](/es/docs/architecture/vbc-bytecode).
- **¿Va a contribuir al compilador?** Lea esta página, luego
  [mapa de crates](/es/docs/architecture/crate-map)
  y después el crate cuya área vaya a modificar.
- **¿Está depurando un problema del compilador?** Localice el crate probable en el
  [mapa de crates](/es/docs/architecture/crate-map) y siga su columna `Key files`.
- **¿Está escribiendo una herramienta (fuzzer, linter, traductor)?** Lea
  [bytecode VBC](/es/docs/architecture/vbc-bytecode) — VBC es la representación
  intermedia estable.

## El panorama general {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Código fuente (.vr)"]]

    subgraph L0["Capa 0 — Base"]
        L0A[verum_common · verum_error]
    end

    subgraph L1["Capa 1 — Análisis sintáctico"]
        L1A["verum_lexer (logos) → verum_fast_parser"]
        L1B["verum_ast · verum_syntax<br/>árbol rojo-verde sin pérdidas"]
    end

    subgraph L15["Capa 1.5 — Tipos de protocolo compartidos"]
        L15A["verum_protocol_types<br/>definiciones de tipos compartidas (sin lógica)"]
    end

    subgraph L2["Capa 2 — Sistema de tipos + verificación"]
        L2A["verum_types<br/>inferencia · unificación · refinamiento · cúbico"]
        L2B["verum_cbgr<br/>suite de análisis de referencias (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>capa SMT enrutada por capacidades"]
        L2D["verum_verification<br/>VCGen · Hoare · tácticas"]
        L2E["verum_modules<br/>resolvedor · coherencia · cargador paralelo"]
        L2F["verum_kernel<br/>verificador confiable de estilo LCF"]
        L2G["verum_core<br/>IR tipada de la tubería"]
    end

    subgraph L3["Capa 3 — Ejecución (VBC-first)"]
        L3A["verum_vbc<br/>bytecode · intérprete · codegen"]
        L3B["verum_codegen<br/>LLVM (CPU) · MLIR (GPU)"]
    end

    subgraph L4["Capa 4 — Orquestación y herramientas"]
        L4A["verum_compiler<br/>tubería · derives · higiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>espacio de trabajo de Studio · herramientas de agente"]
        L4D["verum_stdlib_precompiler<br/>archivo stdlib en tiempo de compilación"]
    end

    OUT[["Resultado ejecutable / interpretado"]]

    SRC --> L0 --> L1 --> L15 --> L2
    L2 -- "IR tipada" --> L3
    L3 --> L4 --> OUT
```

## Crates principales de un vistazo {#key-crates-at-a-glance}

| Crate | Función |
|-------|---------|
| `verum_common`         | Primitivas de tipos semánticos (`List`, `Text`, `Map`, …) y constantes de disposición compartidas. |
| `verum_fast_parser`    | Analizador sintáctico principal por descenso recursivo — directo al AST. |
| `verum_ast`            | Definiciones de nodos del AST. |
| `verum_syntax`         | Árbol rojo-verde sin pérdidas para el formateador y el IDE. |
| `verum_protocol_types` | Definiciones compartidas de tipos de protocolo / GAT / predicados CBGR (sin lógica). |
| `verum_types`          | Inferencia, unificación, refinamiento, cúbico, dependiente, exhaustividad. |
| `verum_cbgr`           | Suite de análisis de niveles de referencia (escape, NLL, Polonius, points-to, aliasing SMT, …). |
| `verum_smt`            | Capa SMT enrutada por capacidades — ejecutor de portafolio con validación cruzada entre adaptadores de solucionadores. |
| `verum_verification`   | Lógica de Hoare, VCGen, evaluador de tácticas, verificador dependiente, reproducción de certificados. |
| `verum_kernel`         | Núcleo confiable de estilo LCF — único miembro de la base de cómputo confiable (TCB). |
| `verum_core`           | IR tipada de la tubería — el contrato estable entre el AST y el núcleo. |
| `verum_modules`        | Resolución de módulos, coherencia, cargador paralelo, resolvedor de cogs. |
| `verum_vbc`            | Bytecode, intérprete (Nivel 0), generación de código VBC, monomorfización, formato de archivo. |
| `verum_codegen`        | Backends LLVM (CPU) + MLIR (GPU). |
| `verum_compiler`       | Orquestación de fases, derives, higiene, stdlib embebida, compilador incremental. |
| `verum_lsp`            | Servidor LSP 3.17. |
| `verum_dap`            | Servidor del protocolo de adaptador de depuración (DAP). |
| `verum_workbench`      | Anfitrión de Studio, análisis compartido de proyectos y operaciones revisadas de agente. |
| `verum_cli`            | Interfaz de línea de comandos (binario `verum`). |

La tabla destaca los componentes principales. Entre los crates de soporte se incluyen:

- `verum_lexer` (en el diagrama anterior, no en la tabla) y
  `verum_stdlib_precompiler` (igualmente);
- `verum_error` y `verum_diagnostics` — tipos de error y de diagnóstico;
- `verum_parser` — el analizador sintáctico del IDE, sin pérdidas e incremental.
  **No** está en la ruta de compilación, que pasa por `verum_fast_parser`;
  `verum_lsp` es su consumidor;
- `verum_test_support`, `verum_integration_tests`, `cvc5-sys`;
- los siete crates de enlace LLVM / MLIR integrados en el árbol bajo `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — el proyecto no utiliza `inkwell`;
- los cinco crates ejecutores bajo `vcs/`: `vtest`, `vbench`, `vfuzz`,
  `isabelle_graph_import`, `meta_engines`.

Consulte **[mapa de crates](/es/docs/architecture/crate-map)** para ver cada crate
con sus archivos clave y puntos de entrada.

## Resumen de la tubería {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · análisis sintáctico"]
    P2["2 · registro meta"]
    P3["3 · expansión"]
    P3A["3a · contratos (SMT)"]
    P4["4 · semántica + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contexto"]
    P5["5 · codegen VBC"]
    P6["6 · monomorfización"]
    P7["7 · ejecución<br/>intérprete Nivel 0 · AOT Nivel 1"]
    P75["7.5 · enlazado (solo AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **no** forma parte de la tubería principal — existe únicamente para dar servicio
al verificador SMT y a pases avanzados de optimización. Detalle completo de fases:
**[tubería de compilación](/es/docs/architecture/compilation-pipeline)**.

## Qué está implementado hoy {#what-s-implemented-today}

### Listo para producción {#production-ready}

- Inferencia bidireccional de tipos con estrechamiento sensible al flujo de datos.
- Tipos de refinamiento con descarga SMT. `@verify(...)` acepta 27
  grafías que se proyectan sobre TRES niveles — `runtime`, `static` y
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` y las tres variantes `coherent_*` colapsan todas en
  `proof`; la estrategia más fina que nombran se despacha aguas abajo mediante
  `VerifyStrategy`, no mediante el nivel. (`verum_verification::level`,
  `VerificationLevel::from_annotation`.)
- Tipos dependientes — Π, Σ, tipos de camino, univalencia computacional.
- Normalizador cúbico con primitivas HoTT y HITs.
- Capa SMT enrutada por capacidades que clasifica obligaciones por firma de
  teoría y elige el mejor adaptador de solucionador; las obligaciones marcadas
  como de alta garantía pueden validarse de forma cruzada ejecutando varios adaptadores
  en paralelo.
- Bytecode VBC con tablas de códigos de operación primarios y extendidos e
  intérprete basado en tabla de despacho.
- Generación de código LLVM AOT con reducción CBGR consciente del nivel
  (`Ref` / `RefChecked` / `RefUnsafe`).
- Seguridad de memoria CBGR — una suite de análisis multimódulo (escape, NLL,
  Polonius, points-to, aliasing SMT, propiedad, tiempo de vida, concurrencia, …)
  que alimenta las decisiones de nivel por referencia.
- Sistema de módulos: siete visibilidades — `public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` y
  privado por defecto (`verum_ast::decl::Visibility`) — más coherencia
  (huérfano + solapamiento + especialización), clasificación de estrategias de ruptura de ciclos y
  carga en paralelo.
- Concurrencia estructurada: `async`, `await`, `spawn`, `nursery`,
  ejecutor de robo de trabajo (*work-stealing*).
- Tipos de recurso que el compilador cuenta: `type affine T` (como máximo una vez)
  y `type linear T` (exactamente una vez). La obligación de exactamente una vez se
  comprueba en cada `return` así como al final de un cuerpo; los parámetros propios
  de una función están exentos, porque un parámetro llega al ser movido hacia dentro
  y el final de su ámbito es donde se destruye.
- Atenuación de capacidades como tipos: `T with [Read, Write]` puede pasarse
  donde se requiere `T with [Read]`, y no a la inversa
  (`error<E411>`). Un `T` sin restricciones satisface cualquier restricción — no
  declara restricción alguna, por lo que pasarlo es en sí mismo una atenuación. NOTA:
  el término está sobrecargado en esta página: «SMT enrutado por capacidades» más abajo
  trata sobre la selección de solucionadores y no tiene relación con estas.
- Servidor LSP 3.17, servidor de depuración DAP, espacio de trabajo de Studio, REPL.
- Una CLI que cubre todo el ciclo de vida del proyecto (build, run, test,
  check, lint, fmt, audit, bench, doc, doctor, publish, …).

### Más reciente pero validado {#newer-but-validated}

- Ruta GPU MLIR (verum.tensor → linalg → gpu → PTX / HSACO / SPIR-V /
  Metal) activada mediante `@device(gpu)`.
- Archivos VBC portadores de pruebas con exportación a Coq / Lean / Dedukti / Metamath.
- Generación de diferenciación automática (VJP) para funciones `@differentiable`.
- Tipos coinductivos con análisis de productividad.

### Experimental {#experimental}

- Ruta de CPU a través de MLIR (LLVM sigue siendo el predeterminado para CPU).
- Reflexión avanzada de refinamientos con sugerencias de instanciación de cuantificadores.
- Extensiones de lógica de separación en `verum_verification`.

## Invariantes del sistema {#invariants-of-the-system}

Estos invariantes se cumplen en todas las rutas de código y todas las fases. Si
encuentra una excepción, es casi seguro un error:

### 1. VBC es la única representación intermedia {#1-vbc-is-the-single-intermediate}

Todo programa fuente se compila a VBC. Nada —ni el intérprete,
ni LLVM, ni el verificador— inspecciona el AST para producir salida.
Omitir VBC fragmentaría la semántica y es una dirección de diseño
estrictamente prohibida.

### 2. La verificación es monótona ascendente en la escalera {#2-verification-is-monotone-up-the-ladder}

Si una función supera `@verify(proof)`, supera todos los niveles más laxos
(`static`, `runtime`). Subir de nivel nunca hace que una función pase a ser
válida de repente —solo inválida— de modo que los llamadores puedan confiar en las
garantías más estrictas de sus funciones invocadas.

ESTA ES UNA PROPIEDAD DE DISEÑO, no comprobada automáticamente. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) no deriva `Ord`, y nada en la
tubería vuelve a ejecutar una función en un nivel más laxo para confirmar la
implicación. Se cumple porque los niveles están anidados por construcción —
los análisis más laxos son obligaciones estrictamente más débiles sobre las mismas
condiciones de verificación — y se rompería con un análisis que fuera más
laxo en NOMBRE mientras plantea una pregunta distinta. Léalo como un
invariante que las implementaciones deben preservar, no como uno que el compilador
imponga por ellas.

### 3. Las degradaciones CBGR son explícitas {#3-cbgr-demotions-are-explicit}

El compilador puede **promover** `&T` a `&checked T` silenciosamente (el análisis
de escape tuvo éxito). Nunca puede **degradar** silenciosamente — un `&unsafe T`
de nivel 2 siempre requiere un bloque `unsafe` a nivel de código fuente.

Verificado compilando `fn read(r: &unsafe Box) -> Int { r.n }` y
llamándola como `read(&unsafe b)`, lo cual es rechazado:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

— un rechazo que, tal como se imprime arriba, no lleva código de error, por lo que una puerta
que filtre por `error<E…>` puntúa este invariante con cero.

### 4. Los contextos se propagan; nunca son ambientales {#4-contexts-propagate-they-are-never-ambient}

La cláusula `using [...]` de una función tiene autoridad. Una función llamada no puede
adquirir un contexto que el llamador no proporcionó. Una tarea lanzada
hereda por defecto la pila de contextos del padre, pero el reenvío explícito
(`spawn using [...]`) descarta todo lo demás.

### 5. Sin asignación oculta {#5-no-hidden-allocation}

Use `Heap.new(value)` para un propietario único y `Shared.new(value)` para un
propietario con conteo de referencias. Las colecciones pueden reservar almacenamiento con
`with_capacity(n)`. Los pools de arena exponen su propia API de asignación.

### 6. La exhaustividad se comprueba donde puede decidirse {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Un `match` sobre una VARIANTE o un `Bool`, sin guarda en ninguna rama, debe
cubrir todos los casos; un caso faltante produce `error<E0601>`, no un pánico en tiempo de ejecución.
Los patrones activos son opacos — se requiere un comodín `_ => …` cuando
son las únicas alternativas.

QUÉ NO SE COMPRUEBA, y es deliberado más que una omisión:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // aceptado — una rama lleva guarda,
}                            // y Shade.Blue no se cubre en absoluto

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // aceptado — Int no tiene un conjunto finito
}                            // de constructores sobre el que ser exhaustivo
```

Una guarda hace que el análisis sea impreciso (el verificador no puede decidir si
`Red if n > 0` cubre `Red`), e `Int`, `Float` y `Text` no tienen un conjunto finito
de constructores que cubrir. Ambos casos continúan hacia lo que un `match`
haga en tiempo de ejecución cuando nada coincide, por lo que este invariante trata
sobre VARIANTES, no sobre cualquier `match`. Verificado compilando los tres
programas anteriores.

### 7. Los efectos son visibles en el tipo {#7-effects-are-visible-in-the-type}

`async fn`, `throws(E)`, `using [Logger, Database, ...]` — todos los
efectos aparecen en el tipo de función. Un punto de llamada puede saber exactamente
qué hace una función sin abrir su cuerpo. El sistema de tipos
se niega a ocultarlos. (Los efectos integrados como `print` / `assert` /
`panic` no necesitan una cláusula `using`; los contextos definidos por el usuario de
`core/context/standard.vr` — Logger, Database, Clock, Metrics,
RateLimiter — sí.)

### 8. Una obligación de recurso se cuenta, no se sugiere {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` es como máximo una vez y `type linear T` es exactamente una vez,
y ambos los decide el compilador en lugar de un linter. Descartar un valor
`linear` —llegar al final de una función, o a un `return`, conservándolo aún—
produce `error<E303>`. Los parámetros propios de una función están exentos:
un parámetro llegó al ser movido hacia dentro y el final de su ámbito es donde se
destruye, por lo que exigir que vuelva a moverse haría de
`fn close(h: Handle) { }` —el consumidor canónico— lo único que un tipo
`linear` no podría tener.

Consumir un valor en CADA rama de un `match` es correcto y se acepta,
porque se ejecuta exactamente una rama. Consumirlo en una rama y usarlo después
del `match` se rechaza, porque una ejecución alcanza ambos puntos.

Verificado compilando tres programas: una variable local `linear` descartada produce
`error<E303>: linear value 'h' must be consumed exactly once`; el `match` de
confirmación o reversión sobre un valor `affine` compila limpio; y la atenuación
más un argumento sin restricciones (abajo) compilan limpio.

### 9. Una capacidad puede cederse, nunca adquirirse {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` puede pasarse donde se requiere `T with [Read]`.
Lo inverso produce `error<E411>`, indicando lo que el valor porta y lo que se
requería. Un `T` sin restricciones satisface cualquier restricción — no declara
restricción alguna, es decir, derechos plenos, por lo que pasarlo es en sí mismo una atenuación.

Una capacidad restringe lo que puede HACERSE con un valor; no cambia lo que el
valor ES, por lo que un registro restringido sigue siendo un registro y sus campos
son accesibles — `fn narrow(s: Store with [Read]) -> Int { s.n }`
compila, y tanto `wide` (pasando `[Read, Write]`) como `plain` (pasando
un `Store` sin restricciones) la llaman sin objeción.

## Flujo de datos entre capas {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr fuente"]
    RG["Árbol rojo-verde<br/>sintaxis sin pérdidas"]
    AST["Árbol de sintaxis abstracta"]
    NR["AST con nombres resueltos"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST expandido"]
    VBC["Módulos VBC"]
    OUT["Ejecutable / archivo .cog"]
    LSP[["LSP · renombrar · formatear ·<br/>ediciones estructuradas"]]
    CBGR[["Análisis CBGR<br/>(paralelo)"]]
    MONO[["monomorfización<br/>(paralelo)"]]
    T0[["Intérprete: interpretación de VBC"]]
    T1[["AOT: LLVM IR → nativo · MLIR → GPU"]]

    SRC -- "lex + parse (L1)" --> RG
    RG -- "extracción de AST" --> AST
    RG -.-> LSP
    AST -- "resolución + módulos" --> NR
    NR -- "inferencia de tipos" --> TA
    TA -.-> CBGR
    TA -- "refinamiento + SMT" --> VA
    VA -- "expansión de macros<br/>+ higiene" --> EA
    EA -.-> MONO
    EA -- "reducción a VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Cada flecha es una fase del compilador implementada en el crate
correspondiente. Las flechas discontinuas son **pases en paralelo** que alimentan
la reducción principal.

## Decisiones clave de diseño (y por qué) {#key-design-decisions-and-why}

### ¿Por qué VBC como IR estable? {#why-vbc-as-the-stable-ir}

Un bytecode estable ofrece:
- Una **única reducción** desde el código fuente hasta la ejecución; sin bifurcación entre
  rutas interpretadas y compiladas.
- Una **superficie de herramientas** para inspectores, desensambladores, fuzzers y
  cachés entre cogs.
- **Distribución portadora de pruebas** — los cogs se distribuyen como archivos `.cog`
  que contienen VBC más certificados de prueba opcionales; los validadores pueden
  volver a comprobarlos sin reanalizar el código fuente Verum.

### ¿Por qué SMT enrutado por capacidades? {#why-capability-routed-smt}

Distintas implementaciones de solucionadores tienen distintas fortalezas — unas
destacan en aritmética lineal y fragmentos libres de cuantificadores,
otras en cadenas, vectores de bits con interpretación, búsqueda de modelos
finitos o combinaciones específicas de teorías. El enrutador de capacidades
clasifica cada obligación por su firma de teoría y la despacha al adaptador
más adecuado para ella. El ejecutor de portafolio también puede realizar
validación cruzada ejecutando varios adaptadores en paralelo para obligaciones de
alta garantía. La interfaz es agnóstica respecto al solucionador, por lo que los
adaptadores pueden intercambiarse sin tocar la tubería de verificación.

### ¿Por qué tres niveles CBGR? {#why-three-cbgr-tiers}

Un único nivel fuerza una disyuntiva: o pagar la comprobación por desreferencia
(tiempos de vida al estilo Rust + comprobaciones en tiempo de ejecución) o apoyarse en el programador
(punteros crudos). Tres niveles permiten al compilador promover automáticamente
donde es seguro, pedir al programador donde no puede demostrar la seguridad y
cobrar por la seguridad únicamente donde realmente hace falta.

### ¿Por qué un orquestador unificado de fases `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Las fases tienen dependencias no triviales — CBGR necesita tipos pero también
tipos estrechados a partir de guardas; la expansión de macros puede producir tipos nuevos
que reinician la inferencia. Un único orquestador con un DAG declarativo de fases
es más fácil de razonar que implementaciones de fases repartidas por crate.

## Documentos en esta sección {#documents-in-this-section}

- **[Tubería de compilación](/es/docs/architecture/compilation-pipeline)**
  — fases 0 a 7.5 en detalle.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)** — mapa de códigos de operación,
  formato de módulo, intérprete.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — intérprete
  Nivel 0 frente a AOT Nivel 1, ruta dual de GPU, planificador asíncrono.
- **[Detalles internos de CBGR](/es/docs/architecture/cbgr-internals)** — disposición de
  encabezado, bits de capacidad, códigos de operación de nivel VBC, dialecto MLIR.
- **[Generación de código](/es/docs/architecture/codegen)** — backends LLVM (CPU) y MLIR
  (GPU).
- **[Integración SMT](/es/docs/architecture/smt-integration)** — cómo se conectan los adaptadores de solucionadores.
- **[Tubería de verificación](/es/docs/architecture/verification-pipeline)**
  — detalles internos de los solucionadores de la Fase 3a + Fase 4.
- **[Compilación incremental](/es/docs/architecture/incremental-compilation)**
  — huellas digitales y estrategia de caché.
- **[Entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**
  — memoria unificada por tarea / capacidades / recuperación / concurrencia.
- **[Mapa de crates](/es/docs/architecture/crate-map)** — cada crate con un
  resumen de una línea.

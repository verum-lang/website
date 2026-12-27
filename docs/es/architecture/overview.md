---
sidebar_position: 1
title: Visión general de la arquitectura
description: "La arquitectura por capas del compilador de Verum: VBC como representación principal, SMT enrutado por capacidades y la distinción entre los dos sentidos de «nivel»."
locale: "es"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/es/docs/architecture/overview"
---

# Visión general de la arquitectura {#architecture-overview}

Verum es un compilador centrado en **VBC** (*VBC-first*): todo programa se reduce a Verum Bytecode (VBC), y VBC se ejecuta mediante **dos niveles de ejecución de producción**: el **intérprete de VBC de Nivel 0** o el **código nativo LLVM AOT de Nivel 1**. Una ruta complementaria **MLIR AOT** compila de forma anticipada los kernels `@device(gpu)` en binarios de GPU incrustados en el ejecutable final. Existen puntos de entrada JIT experimentales (`execute_llvm_jit` y `run_mlir_jit` en `verum_compiler::pipeline`, habilitados mediante `CompilationMode::Jit` y `CompilationMode::MlirJit`) para desarrollo interactivo y recarga en caliente (*hot-reload*), pero JIT no es un nivel de ejecución de producción.

**«Nivel» (*tier*) significa dos cosas distintas en esta base de código, y confundirlas es el error de lectura más habitual de esta página.** Los niveles de ejecución son Nivel 0 (intérprete de VBC) y Nivel 1 (compilador nativo LLVM AOT). Los niveles de CBGR (referencias generacionales basadas en capacidades) son las tres clases de referencia —`&T` (comprobada en tiempo de ejecución), `&checked T` y `&unsafe T` (sin sobrecarga de comprobación al desreferenciar bajo AOT)—, y son lo que nombra `CbgrTier::Tier0/1/2` en `verum_vbc`. El compilador es un espacio de trabajo (*workspace*) de Rust de 43 miembros organizado en cinco capas, más una capa delgada 1.5 de definiciones compartidas de tipos de protocolo para romper lo que de otro modo sería una dependencia circular entre el sistema de tipos y el backend SMT.

## Inicio rápido {#quick-start}

Ejecuta un breve programa autónomo que recorre toda la pila del compilador —analizador léxico, analizador sintáctico, comprobador de tipos de refinamiento, comprobación de préstamos CBGR y ejecución en VBC—:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Rutas de lectura {#reading-paths}

Según el motivo de tu consulta:

- **¿Solo quieres usar Verum?** Salta esta sección. Ve a
  [lenguaje / visión general](/es/docs/language/overview).
- **¿Tienes curiosidad por los aspectos internos?** Lee esta página, luego
  [pipeline de compilación](/es/docs/architecture/compilation-pipeline)
  y después [bytecode VBC](/es/docs/architecture/vbc-bytecode).
- **¿Vas a contribuir al compilador?** Lee esta página, luego el
  [mapa de crates](/es/docs/architecture/crate-map)
  y después el crate del área en la que vayas a trabajar.
- **¿Estás depurando un problema del compilador?** Localiza el crate probable en el
  [mapa de crates](/es/docs/architecture/crate-map) y sigue su columna `Key files`.
- **¿Estás escribiendo una herramienta (fuzzer, linter, traductor)?** Lee
  [bytecode VBC](/es/docs/architecture/vbc-bytecode): VBC es la representación
  intermedia estable.

## Panorama general {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Código fuente (.vr)"]]

    subgraph L0["Capa 0 — Fundamentos"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Capa 1 — Análisis sintáctico"]
        L1A["Ruta de compilación: verum_lexer (escáner nativo) → verum_fast_parser → verum_ast"]
        L1B["Ruta de IDE: verum_parser · verum_syntax (árbol rojo-verde sin pérdidas)"]
    end

    subgraph L15["Capa 1.5 — Tipos de protocolo compartidos"]
        L15A["verum_protocol_types<br/>definiciones de tipos compartidas (sin lógica)"]
    end

    subgraph L2["Capa 2 — Sistema de tipos + verificación"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>suite de análisis de referencias (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>capa SMT enrutada por capacidades"]
        L2D["verum_verification<br/>VCGen · Hoare · tácticas"]
        L2E["verum_modules<br/>resolvedor · coherencia · cargador paralelo"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>verificadores portables verum-native/1 · núcleo confiable LCF"]
        L2G["verum_core<br/>IR tipada del pipeline"]
    end

    subgraph L3["Capa 3 — Ejecución (VBC-first)"]
        L3A["verum_vbc<br/>bytecode · intérprete de Nivel 0 · codegen"]
        L3B["verum_codegen<br/>LLVM AOT Nivel 1 (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Capa 4 — Orquestación y herramientas"]
        L4A["verum_compiler<br/>pipeline · derives · higiene"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>espacio de trabajo Studio · herramientas de agente"]
        L4D["verum_stdlib_precompiler<br/>archivo de biblioteca estándar en tiempo de compilación"]
    end

    OUT[["Ejecutable / resultado interpretado"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "IR tipada" --> L3
    L3 --> L4 --> OUT
```

## Crates principales de un vistazo {#key-crates-at-a-glance}

| Crate | Rol |
|-------|-----|
| `verum_common`         | Primitivas de tipos semánticos (`List`, `Text`, `Map`, …) y constantes de disposición compartidas. |
| `verum_fast_parser`    | Analizador sintáctico principal por descenso recursivo: directo a AST en la ruta de compilación. |
| `verum_ast`            | Definiciones de nodos AST y registro de metafunciones. |
| `verum_syntax`         | Árbol rojo-verde sin pérdidas para el formateador y el IDE (no está en la ruta de compilación). |
| `verum_protocol_types` | Definiciones compartidas de tipos de protocolo / GAT / predicados CBGR (sin lógica). |
| `verum_types`          | Inferencia, unificación, refinamiento, cúbico, dependiente, exhaustividad y propiedades computacionales. |
| `verum_cbgr`           | Suite de análisis de niveles de referencia (escape, NLL, Polonius, points-to, alias SMT, …). |
| `verum_smt`            | Capa SMT enrutada por capacidades: ejecutor en portafolio con validación cruzada entre adaptadores de solucionadores. |
| `verum_verification`   | Lógica de Hoare, VCGen, evaluador de tácticas, verificador dependiente, reproducción de certificados. |
| `verum_proof`          | Verificadores de certificados portables e independientes `#![forbid(unsafe_code)]` `verum-native/1` de sustitución dual + NbE. |
| `verum_kernel`         | Núcleo confiable de pruebas de estilo LCF que envuelve `verum_proof`, además de metaverificador, axiomas y exportadores de demostradores. |
| `verum_source_proof`   | Elaboración de pruebas desde fuente fuera de proceso y trabajador de reproducción acotada (`verum-source-replay`). |
| `verum_core`           | IR tipada del pipeline: el contrato estable entre el AST y el núcleo. |
| `verum_modules`        | Resolución de módulos, coherencia, cargador paralelo, resolvedor de cogs. |
| `verum_vbc`            | Bytecode, intérprete (Nivel 0), generación de código VBC, monomorfización, formato de archivo. |
| `verum_codegen`        | Backends LLVM AOT (CPU, Nivel 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orquestación de fases, derives, higiene, biblioteca estándar incrustada, compilador incremental. |
| `verum_lsp`            | Servidor LSP 3.17. |
| `verum_dap`            | Servidor Debug Adapter Protocol. |
| `verum_workbench`      | Anfitrión de Verum Studio, análisis compartido de proyectos y operaciones de agente revisadas. |
| `verum_cli`            | Interfaz de línea de comandos (binario `verum`). |

La tabla destaca los componentes principales. Los crates auxiliares incluyen:

- `verum_lexer`, `verum_ast_derive` y `verum_stdlib_precompiler`;
- `verum_error` y `verum_diagnostics`: tipos de error y diagnóstico;
- `verum_parser`: el analizador incremental y sin pérdidas para IDE consumido por
  `verum_lsp`, `vtest` y las pruebas de integración (no está en la ruta de
  compilación, que pasa directamente por `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- los siete crates internos de enlaces LLVM / MLIR bajo `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`): el proyecto no usa `inkwell` ni `melior`;
- dos crates internos de enlaces a solucionadores SMT (`cvc5-sys`, `z3-src`)
  detrás de `verum_smt`;
- los cinco crates ejecutores bajo `vcs/`: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Consulta el **[mapa de crates](/es/docs/architecture/crate-map)** para ver el
mapa completo de crates del workspace con sus archivos clave y puntos de entrada.

## Resumen del pipeline {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · análisis sintáctico (verum_fast_parser)"]
    P2["2 · registro meta"]
    P3["3 · expansión"]
    P3A["3a · contratos (SMT)"]
    P4["4 · semántica + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · contexto"]
    P5["5 · generación de código VBC"]
    P6["6 · monomorfización"]
    P7["7 · ejecución<br/>intérprete Nivel 0 · AOT Nivel 1"]
    P75["7.5 · enlazado (solo AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **no** forma parte del pipeline principal: solo existe para servir al verificador
SMT y a pases avanzados de optimización. Detalle completo de fases:
**[pipeline de compilación](/es/docs/architecture/compilation-pipeline)**.

## Madurez de las capacidades {#capability-maturity}

### Producción {#production}

- Inferencia de tipos bidireccional con estrechamiento sensible al flujo de datos (*dataflow-sensitive narrowing*).
- Tipos de refinamiento con descarga SMT. `@verify(...)` acepta 27
  grafías que se proyectan sobre tres niveles: `runtime`, `static` y
  `proof`. `formal`, `thorough`, `certified`, `fast`, `synthesize`,
  `complexity_typed` y las tres variantes `coherent_*` colapsan todas a
  `proof`; la estrategia más fina que nombran se despacha aguas abajo mediante
  `VerifyStrategy`, no por el nivel (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Tipos dependientes: Π, Σ, tipos de camino (*path types*), univalencia computacional.
- Normalizador cúbico con primitivas HoTT y HITs.
- Capa SMT enrutada por capacidades que clasifica las obligaciones por signatura
  de teoría y selecciona el mejor adaptador de solucionador; las obligaciones
  marcadas como de alto aseguramiento pueden validarse de forma cruzada
  ejecutando varios adaptadores en paralelo.
- Bytecode VBC con un intérprete de Nivel 0 basado en tabla de despacho.
- Generación de código LLVM AOT de Nivel 1 con reducción CBGR consciente del nivel
  (`Ref` / `RefChecked` / `RefUnsafe`) y módulos intrínsecos directos en LLVM IR / `.ll`
  sin adaptadores C/C++ escritos por el proyecto.
- Seguridad de memoria CBGR: una suite de análisis multimódulo (escape, NLL,
  Polonius, points-to, alias SMT, propiedad, tiempo de vida, concurrencia, …)
  que alimenta las decisiones de nivel por referencia.
- Sistema de módulos: siete visibilidades —`public`, `public(cog)`,
  `public(super)`, `public(in path)`, `internal`, `protected` y
  privada por defecto (`verum_ast::decl::Visibility`)—, además de coherencia
  (huérfano + solapamiento + especialización), clasificación de estrategias para
  romper ciclos y carga en paralelo.
- Concurrencia estructurada: `async`, `await`, `spawn`, `nursery`,
  ejecutor por robo de trabajo (*work-stealing*).
- Tipos de recursos que el compilador contabiliza: `type affine T` (como máximo una vez)
  y `type linear T` (exactamente una vez). La obligación de exactamente una vez se
  comprueba en cada `return` así como al final del cuerpo; los propios parámetros
  de una función están exentos, porque un parámetro llega por movimiento de entrada
  y el fin de su ámbito es donde se destruye.
- Atenuación de capacidades como tipos: `T with [Read, Write]` puede pasarse
  donde se requiere `T with [Read]`, y no a la inversa
  (`error<E411>`). Un `T` sin restricciones satisface cualquier restricción: no
  declara restricción alguna, por lo que pasarlo es en sí mismo una atenuación. Nótese
  que la palabra «capacidad» (*capability*) es distinta de «SMT enrutado por
  capacidades» (*capability-routed SMT*), que se refiere al enrutamiento por teorías
  del solucionador SMT.
- Servidor LSP 3.17, servidor de depuración DAP, espacio de trabajo de Verum Studio, REPL.
- Una CLI que cubre todo el ciclo de vida del proyecto (`build`, `run`, `test`,
  `check`, `lint`, `fmt`, `audit`, `bench`, `doc`, `doctor`, `publish`, …).

### Validado {#validated}

- Ruta MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX / HSACO /
  SPIR-V / Metal) activada mediante `@device(gpu)`.
- Archivos VBC portadores de pruebas con reproducción de sustitución dual +
  NbE `verum-native/1` (`verum_proof`). `verum export` admite `typed-ir` y
  `owl2-fs` y rechaza a prueba de fallos la exportación de teoremas a asistentes
  de demostración externos (código de salida `106`), mientras que
  `verum audit --kernel-soundness` y `--external-prover-replay` exportan el
  catálogo abstracto de 38 reglas de solidez del núcleo para Lean, Coq, Isabelle
  (fragmento estructural) y Agda (inventario).
- Generación de diferenciación automática (VJP) para funciones `@differentiable`.
- Tipos coinductivos con análisis de productividad.

### Experimental {#experimental}

- Modos experimentales de ejecución JIT (`CompilationMode::Jit` mediante LLVM
  `ExecutionEngine` y `CompilationMode::MlirJit` mediante MLIR
  `ExecutionEngine`) para flujos interactivos de recarga en caliente: no son
  niveles de ejecución de producción.
- Ruta de CPU a través de MLIR (LLVM sigue siendo el backend de CPU de producción).
- Reflexión de refinamientos avanzada con sugerencias de instanciación de cuantificadores.
- Extensiones de lógica de separación en `verum_verification`.

## Invariantes del sistema {#invariants-of-the-system}

Estos invariantes se cumplen en todas las rutas de código y en todas las fases. Si
encuentras una excepción, es casi seguro que se trata de un error:

### 1. VBC es la única representación intermedia {#1-vbc-is-the-single-intermediate}

Todo programa fuente se compila a VBC. Ni el intérprete de Nivel 0 ni el
backend LLVM AOT de Nivel 1 consumen el AST sin procesar directamente para
ejecutar un programa. Omitir VBC fragmentaría la semántica entre niveles y es una
dirección de diseño prohibida.

### 2. La verificación es monótona en sentido ascendente {#2-verification-is-monotone-up-the-ladder}

Si una función supera `@verify(proof)`, supera todos los niveles más laxos
(`static`, `runtime`). Subir un nivel nunca hace que una función pase a ser
válida de repente —solo inválida—, de modo que quienes llaman pueden confiar en las
garantías más estrictas de las funciones invocadas.

Esta es una propiedad de diseño, no una recomprobación en tiempo de ejecución. `VerificationLevel`
(`Runtime`, `Static`, `Proof`) no deriva `Ord`, y nada en el
pipeline vuelve a ejecutar una función en un nivel más laxo para confirmar la
implicación. Se cumple porque los niveles están anidados por construcción —los
análisis más laxos son obligaciones estrictamente más débiles sobre las mismas
condiciones de verificación— y todo pase de verificación preserva esa
monotonicidad.

### 3. Las degradaciones de CBGR son explícitas {#3-cbgr-demotions-are-explicit}

El compilador puede **promover** `&T` a `&checked T` de forma silenciosa cuando
el análisis de escape tiene éxito. Nunca puede **degradar** de forma silenciosa: un
`&unsafe T` de Nivel 2 siempre requiere un bloque `unsafe` en el código fuente.

Compilar `fn read(r: &unsafe Cell) -> Int { r.n }` y llamarla como
`read(&unsafe c)` fuera de un bloque `unsafe` se rechaza:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Los contextos se propagan; nunca son ambientales {#4-contexts-propagate-they-are-never-ambient}

La cláusula `using [...]` de una función es autoritativa. Una función invocada no puede
adquirir un contexto que quien la llama no haya proporcionado. Una tarea lanzada con `spawn`
hereda por defecto la pila de contextos del padre, mientras que el reenvío explícito
(`spawn using [...]`) descarta todo lo demás.

### 5. Sin asignaciones ocultas {#5-no-hidden-allocation}

Usa `Heap.new(value)` para un propietario único y `Shared.new(value)` para un
propietario con conteo de referencias. Las colecciones pueden reservar almacenamiento con
`with_capacity(n)`. Los pools de arena exponen su propia API de asignación.

### 6. La exhaustividad se comprueba donde puede decidirse {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Un `match` sobre un tipo variante o un `Bool`, sin guarda en ninguna rama,
debe cubrir todos los casos; un caso faltante produce `error<E0601>`, no un
pánico en tiempo de ejecución. Los patrones activos son opacos: se requiere una rama
comodín `_ => …` cuando son las únicas alternativas.

Lo que deliberadamente no se comprueba respecto a la exhaustividad:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // aceptado: una rama lleva una guarda,
}                            // y Shade.Blue no está cubierto en absoluto

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // aceptado: Int no tiene un conjunto finito
}                            // de constructores sobre el que ser exhaustivo
```

Una guarda vuelve imprecisa la cobertura estática (el comprobador no puede decidir en
general si `Red if n > 0` cubre `Red`), e `Int`, `Float` y `Text`
no tienen un conjunto finito de constructores que enumerar. La comprobación de
exhaustividad se aplica específicamente a expresiones `match` sin guardas sobre tipos suma
finitos y `Bool`.

### 7. Las propiedades computacionales y los contextos son visibles en el tipo {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum separa dos mecanismos ortogonales y expone ambos en cada
signatura de función:

- **Sistema de contextos (inyección de dependencias en tiempo de ejecución)**:
  declarado con `context`, instalado con `provide` y solicitado mediante
  `using [Logger, Database, ...]`. Los contextos de la biblioteca estándar en
  `core/context/standard.vr` (`Logger`, `Database`, `Auth`, `Config`,
  `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, más el `Random`
  reexportado desde `core/context/random.vr`) y los contextos definidos por el
  usuario nunca son ambientales; cada
  punto de llamada ve en la signatura toda dependencia en tiempo de ejecución requerida.
- **Propiedades computacionales (seguimiento de efectos secundarios en tiempo de compilación)**:
  `Pure`, `IO`, `Async`, `Fallible` y `Mutates` se rastrean en tiempo de
  compilación sin sobrecarga en tiempo de ejecución (`verum_types/src/computational_properties.rs`)
  y afloran en signaturas como `async fn` y `throws(E)`.

Las primitivas integradas como `print`, `assert` y `panic` no
requieren una cláusula `using [...]`, mientras que los contextos definidos por el usuario y
los de la biblioteca estándar siempre la requieren.

### 8. La obligación de un recurso se contabiliza, no se sugiere {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` es como máximo una vez y `type linear T` es exactamente una vez,
y ambos son exigidos por el compilador en lugar de por un linter. Descartar un
valor `linear` —llegar al final de una función o a un `return` conservando
aún uno— produce `error<E303>: linear value '...' must be consumed exactly once`.
Los propios parámetros de una función están exentos: un parámetro llegó por movimiento
de entrada y el fin de su ámbito es donde se destruye, lo que permite consumidores
canónicos como `fn close(h: Handle) { }`.

Consumir un valor en cada rama de un `match` se acepta porque exactamente
una rama se ejecuta; consumirlo en una rama y volver a usarlo después del
`match` se rechaza.

### 9. Una capacidad puede cederse, nunca adquirirse {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` puede pasarse donde se requiere `T with [Read]`.
Lo inverso produce `error<E411>`, indicando lo que porta el valor y lo que se
requería. Un `T` sin restricciones satisface cualquier restricción: no declara
restricción alguna, es decir, posee plenos derechos, por lo que pasarlo es en sí mismo una atenuación.

Una capacidad restringe lo que puede hacerse con un valor; no cambia
lo que es el valor, de modo que un registro restringido sigue siendo un registro y sus
campos permanecen accesibles: `fn narrow(s: Store with [Read]) -> Int { s.n }`
compila, y quienes llamen pasando ya sea `Store with [Read, Write]` o un
`Store` sin restricciones lo satisfacen limpiamente.

## Flujo de datos entre capas {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr fuente"]
    RG["Árbol rojo-verde<br/>sintaxis sin pérdidas (verum_parser · verum_syntax)"]
    AST["Árbol de sintaxis abstracta<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST con nombres resueltos"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["AST expandido"]
    VBC["Módulos VBC"]
    OUT["Ejecutable / archivo .cog"]
    LSP[["verum_lsp · renombrado · formateo ·<br/>ediciones estructuradas"]]
    CBGR[["Análisis CBGR<br/>(paralelo)"]]
    MONO[["monomorfización<br/>(paralela)"]]
    T0[["Nivel 0: intérprete VBC"]]
    T1[["Nivel 1 AOT: LLVM IR → nativo · MLIR → GPU"]]

    SRC -- "análisis directo a AST (ruta de compilación)" --> AST
    SRC -. "análisis incremental sin pérdidas (ruta de IDE)" .-> RG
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

La ruta de compilación analiza el código fuente `.vr` directamente a AST mediante
`verum_lexer` y `verum_fast_parser` sin asignar un árbol rojo-verde.
El árbol rojo-verde sin pérdidas (`verum_parser` / `verum_syntax`) se ejecuta en una
rama de IDE separada dedicada a `verum_lsp`, formateo y
operaciones incrementales del editor. Las flechas discontinuas dentro del pipeline de
compilación marcan pases paralelos que alimentan la reducción (*lowering*).

## Decisiones clave de diseño (y sus motivos) {#key-design-decisions-and-why}

### ¿Por qué VBC como IR estable? {#why-vbc-as-the-stable-ir}

Un bytecode estable proporciona:
- Una **única reducción** desde el código fuente hasta la ejecución; sin bifurcación entre
  rutas interpretadas y compiladas.
- Una **superficie de herramientas** para inspectores, desensambladores, fuzzers y
  cachés entre cogs.
- **Distribución portadora de pruebas**: los cogs se distribuyen como archivos `.cog`
  que contienen VBC más certificados de prueba opcionales; los validadores pueden
  recomprobarlos sin volver a analizar el código fuente de Verum.

### ¿Por qué SMT enrutado por capacidades? {#why-capability-routed-smt}

Las distintas implementaciones de solucionadores tienen fortalezas diferentes: algunas
son más sólidas en aritmética lineal y fragmentos libres de cuantificadores,
otras en cadenas, vectores de bits con interpretación, búsqueda de modelos finitos
o combinaciones específicas de teorías. El enrutador de capacidades clasifica cada
obligación según su signatura de teoría y la despacha al adaptador mejor preparado
para ella. El ejecutor en portafolio también puede realizar validación cruzada
ejecutando varios adaptadores en paralelo para obligaciones de alto aseguramiento.
La interfaz es agnóstica al solucionador, de modo que los adaptadores pueden sustituirse
sin tocar el pipeline de verificación.

### ¿Por qué tres niveles de CBGR? {#why-three-cbgr-tiers}

Un único nivel obliga a un compromiso: o bien pagar la comprobación por desreferencia
en todas partes, o bien trasladar la seguridad manual de tiempos de vida a punteros sin
procesar. Tres niveles permiten que el compilador promueva automáticamente allí donde
el análisis de escape demuestra seguridad, mantenga comprobaciones generacionales en tiempo
de ejecución por defecto cuando las referencias escapan y cobre por la seguridad solo
donde es necesaria.

### ¿Por qué un orquestador unificado de fases en `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Las fases tienen dependencias no triviales: CBGR necesita tipos, pero también
tipos estrechados procedentes de guardas; la expansión de macros puede producir tipos nuevos
que reinician la inferencia. Un único orquestador con un DAG declarativo de fases es
más fácil de razonar que implementaciones de fases repartidas por crate.

## Documentos de esta sección {#documents-in-this-section}

- **[Pipeline de compilación](/es/docs/architecture/compilation-pipeline)**:
  fases 0 a 7.5 en detalle.
- **[Bytecode VBC](/es/docs/architecture/vbc-bytecode)**: mapa de opcodes,
  formato de módulo, intérprete.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)**: intérprete
  de Nivel 0 frente a AOT de Nivel 1, ruta dual de GPU, planificador asíncrono.
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)**: disposición
  de cabecera, bits de capacidad, opcodes de nivel VBC, dialecto MLIR.
- **[Generación de código](/es/docs/architecture/codegen)**: backends LLVM AOT (CPU)
  y MLIR AOT (GPU).
- **[Contratos de intrínsecos y ABI](/es/docs/architecture/intrinsic-and-abi-contracts)**:
  autoridad de despacho de intrínsecos VBC, reducción sin adaptadores en C, contratos de
  referencias devueltas y búferes de bytes FFI.
- **[Arquitectura de anillos de la stdlib](/es/docs/architecture/stdlib-ring-architecture)**:
  anillos en capas de la biblioteca estándar `core/` y límites de dependencias.
- **[Arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**:
  límites de sistema operativo en AOT de Nivel 1 y reglas de auditoría de enlazado.
- **[Núcleo confiable](/es/docs/architecture/trusted-kernel)**:
  `verum_proof`, `verum_kernel` y límites de TCB.
- **[Integración SMT](/es/docs/architecture/smt-integration)**: cómo se conectan los adaptadores de solucionadores.
- **[Pipeline de verificación](/es/docs/architecture/verification-pipeline)**:
  aspectos internos del solucionador en Fase 3a + Fase 4.
- **[Compilación incremental](/es/docs/architecture/incremental-compilation)**:
  huellas digitales y estrategia de caché.
- **[Entorno de ejecución (θ+)](/es/docs/architecture/execution-environment)**:
  memoria unificada por tarea / capacidades / recuperación / concurrencia.
- **[Mapa de crates](/es/docs/architecture/crate-map)**: los 43 crates del workspace
  con archivos clave y orden de compilación.

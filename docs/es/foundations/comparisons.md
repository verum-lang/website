---
sidebar_position: 4
title: Comparaciones
description: "Cómo se posiciona Verum frente a Rust, OCaml, Swift, Idris, Dafny y F*."
locale: "es"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/es/docs/foundations/comparisons"
---

# Cómo se compara Verum {#how-verum-compares}

Un posicionamiento frente a los lenguajes de los que Verum toma ideas y
cuyos usuarios tienen más probabilidades de sentirse atraídos por Verum. Las posturas son honestas:
cuando un lenguaje competidor es la elección adecuada para una tarea, esta página
lo dice abiertamente.

## Inicio rápido {#quick-start}

Vea la combinación distintiva de Verum — tipos semánticos, restricciones de refinamiento e inyección de dependencias explícita con `using [...]` — ejecutándose en un programa breve:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Selector rápido: qué lenguaje para cada carga de trabajo {#which-language-for-which-workload}

| Carga de trabajo | Mejor opción | Por qué |
|---|---|---|
| Servicios de sistemas verificados, API, analizadores sintácticos, motores de BD/criptografía sin anotaciones de tiempos de vida | **Verum** | LLVM AOT nativo + seguridad CBGR + refinamientos de primera clase, contextos y verificación SMT gradual |
| Código de tiempo real estricto / núcleo que requiere un ecosistema maduro con *borrow checker* hoy | **Rust** | Ecosistema `crates.io` maduro y cadena de herramientas de *borrow checker* probada en producción |
| Aplicaciones para plataformas Apple y marcos de interfaz | **Swift** | Integración nativa con Cocoa/SwiftUI y herramientas del SDK de Apple |
| Matemática pura verificada por máquina y demostración interactiva de teoremas como prioridad | **Lean 4 / Idris 2 / F\*** | Ecosistemas dedicados de asistentes de demostración y bibliotecas de tácticas |
| Enseñanza o verificación autónoma de algoritmos sin E/S nativa de sistemas | **Dafny** | Lenguaje ligero orientado a la verificación que compila a entornos gestionados |

## Tabla resumen {#tl-dr-table}

| Característica / Aspecto             | Verum                 | Rust            | Swift                 | OCaml             | Haskell                       | Idris 2        | Dafny           | F\*               |
|--------------------------------------|-----------------------|-----------------|-----------------------|-------------------|-------------------------------|----------------|-----------------|-------------------|
| Tipos de refinamiento                | de primera clase      | no              | no                    | no                | mediante TH/LH                | no             | sí              | sí                |
| Tipos dependientes                   | Σ/Π; caminos†         | const generics  | no                    | GADT              | kinds promovidos / familias de tipos | sí      | limitado        | sí                |
| Basado en SMT                        | sí (enrutado)         | mediante kani   | no                    | no                | LH (externo)                  | no             | sí              | sí                |
| Propiedad / préstamo                 | tres niveles + CBGR   | borrow-ck       | ARC                   | no                | no                            | lineal opc.    | GC              | F\*→C             |
| Tiempos de vida en firmas            | no                    | sí              | no                    | no                | no                            | no             | no              | no                |
| Efectos secundarios / dependencias en la firma | contextos (`using`) + `throws` + propiedades computacionales inferidas (sin efectos algebraicos) | no* | throws | efectos (OCaml 5) | IO / tipos de efectos | efectos | especificaciones | efectos |
| Asincronía de primera clase          | sí                    | sí              | sí                    | sí (OCaml 5)      | IO                            | no             | no              | no                |
| Concurrencia estructurada (nursery)  | integrada             | crate tokio     | grupos de tareas      | lwt / eio         | stm                           | no             | no              | no                |
| Atenuación basada en capacidades     | integrada             | no              | no                    | no                | no                            | no             | no              | no                |
| Nombres de stdlib semánticamente honestos | sí               | `Vec`, etc.     | `Array`, etc.         | `list` / `array`  | `[]`                          | `List`         | `seq`, etc.     | `list`            |
| Palabras clave reservadas            | 3 principales (54 no enlazables en posición de enlace)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Literales etiquetados (`sql#`, `rx#`) | más de 40 integrados§ | no             | no                    | no                | TH                            | no             | no              | no                |
| Valor por defecto sin costo para seguridad | Nivel 1 automático | debug_assert   | elisión de ARC        | —                 | —                             | lineal opc.    | —               | —                 |
| Binario nativo mediante LLVM         | sí                    | sí              | sí                    | sí (flambda)      | GHC→LLVM                      | backend LLVM   | —               | extracción→C      |
| Certificados de prueba               | sí (estrategia cert)  | no              | no                    | no                | LH (externo)                  | sí             | no              | sí                |
| HoTT cúbica / caminos                | fragmento CoreTerm†   | no              | no                    | no                | no                            | no             | no              | no                |

\* Rust señala la asincronía mediante `async fn` y la pureza mediante `const fn`, pero
no tiene una anotación de *efecto* de primera clase que cubra E/S, estado, etc.

† El `CoreTerm` más amplio de Verum representa operaciones cúbicas y de caminos. El cálculo
mínimo `.vproof` soporta Π/Σ y su fragmento de tipo identidad; no
verifica derivaciones cúbicas arbitrarias. La elaboración de código fuente, la exportación de pruebas y la
cobertura de ejecución deben evaluarse por separado. Consulte la
[referencia de la frontera del núcleo](../architecture/trusted-kernel.md).

‡ Solo 3 palabras clave (`let`, `fn`, `is`) son reservadas principales en todas partes,
pero el analizador rechaza 54 tokens de palabras clave en posiciones de enlace de variables. Véase
[Referencia de palabras clave](/es/docs/reference/keywords).

§ La tabla viva de literales compuestos (`LiteralKind::Composite`) asigna 70 grafías de
etiquetas a 43 tipos de destino distintos, de los cuales 16 tienen actualmente
declaraciones en `core/`; véase la advertencia bajo
[Verum frente a Rust](#verum-vs-rust).

---

## Verum frente a Rust {#verum-vs-rust}

**ADN compartido**: enfoque en sistemas, tipado fuerte, sin pausas de GC, propiedad,
abstracciones de costo cero, generación de código LLVM.

### En qué se diferencia Verum {#where-verum-differs}

**Los tipos de refinamiento son de primera clase.** `Int { self > 0 }` es un tipo,
no un newtype verificado en tiempo de ejecución. Los equivalentes más cercanos en Rust son
`typed-builder`, `assert!` en tiempo de ejecución o herramientas externas como
[`kani`](https://model-checking.github.io/kani/) y
[`creusot`](https://github.com/creusot-rs/creusot).

**Tipos dependientes.** `type SizedVec is n: Int, data: [Int; n];` expresa
«longitud `n`, carga útil de exactamente `n` valores `Int`» — el compilador puede demostrar
que los accesos por índice son seguros. Rust tiene genéricos constantes con restricciones
importantes (sin tipos de retorno dependientes, sin interacción con refinamientos).

**Verificación respaldada por SMT como fase del compilador.** Verum integra un
backend SMT como una fase de compilación de primera clase; `@verify(formal)` forma parte
de la gramática, no es un gancho para herramientas externas. (La implementación
despacha las obligaciones a adaptadores de solucionadores detrás de un enrutador
de capacidades). En Rust, la verificación basada en SMT vive en herramientas
externas que vuelven a analizar el código fuente.

**Referencias de tres niveles.** Verum tiene `&T` (gestionada, verificada por CBGR,
presupuesto de diseño `< 15 ns`), `&checked T` (demostrada por el compilador, 0 ns), `&unsafe T`
(demostrada por el programador, 0 ns). Rust tiene `&T` (verificada por el borrow checker, 0 ns) y
`unsafe` (demostrada por el programador). El nivel único de Rust es más restrictivo
a nivel de código fuente — CBGR (referencias generacionales basadas en capacidades) admite patrones que el borrow checker de Rust
rechaza. El nivel único de Rust también es más simple.

**Sin tiempos de vida en las firmas.** El contador generacional de CBGR absorbe la mayor parte
de lo que codifican los tiempos de vida. `fn head<T>(xs: &List<T>) -> &T` — sin `'a`.
Esto simplifica las firmas y hace que el código genérico de orden superior sea
sustancialmente más fácil de escribir. El costo: la comprobación en tiempo de ejecución de CBGR (Nivel 0).

**Nombres de biblioteca estándar semánticamente honestos.** `List`, `Text`, `Map` —
no `Vec`, `String`, `HashMap`. Consulte
[Honestidad semántica](/es/docs/foundations/semantic-honesty).

**Macros con prefijo `@`, sin sufijo `!`.** `@derive(Clone)` reemplaza a
`#[derive(Clone)]`. `print("x")` es una función ordinaria. `f"{x}"`
es un literal, no una macro. Consulte
[Metaprogramación](/es/docs/language/meta/overview).

**Contextos explícitos.** `using [Database, Logger]` reemplaza el estado
ambiental, las variables locales de hilo y los globales `once_cell`. Consulte
[Sistema de contextos](/es/docs/language/context-system).

**Tipos de capacidad.** `Database with [Read]` es un subtipo de
`Database` — una función que solo necesita acceso de lectura no puede realizar
escrituras, demostrado a nivel de tipos. Sin equivalente en Rust.

**Literales etiquetados integrados en el lenguaje, no añadidos a la fuerza.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
son analizados léxicamente y tipados por el propio compilador; los equivalentes más cercanos en Rust
son macros externas y validación impulsada por `proc-macro`, por crate.

:::warning{title="La mayoría aún no produce un valor utilizable"}

En la ruta viva `LiteralKind::Composite`, el compilador reconoce 70
grafías de etiquetas que corresponden a 43 tipos distintos, y **16 de esos tipos existen
en `core/` — 27 no**. `d#"2026-04-17"` se tipa como `DateTime` y
`url#"..."` se tipa como `Uri`, ninguno de los cuales declara `core/`, por lo que no
se puede llamar nada sobre ellos; `sql#"..."` se tipa como `SqlQuery`, igualmente ausente.
Entre las etiquetas con tipos de respaldo, `sh#"..."` (`sh`/`shell`/`bash`) se reduce
directamente a `ShellCommand.new(...)` con escape de argumentos, mientras que la mayoría
de las demás etiquetas aún almacenan texto simple en tiempo de ejecución — con consecuencias
documentadas en [cookbook/regex](/es/docs/cookbook/regex).

Tres de las cinco formas nombradas en este párrafo están en ese grupo
de tipos ausentes. Compruebe cualquiera de ellas de la misma manera — la respuesta es toda la prueba:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

El primero no imprime nada y el segundo imprime una declaración. El recuento
anterior es real y el análisis léxico es real; el valor tipado al final del proceso,
en su mayor parte, no lo es.
:::

### Cuándo Rust es la elección adecuada {#when-rust-is-the-right-call}

- Necesita el ecosistema de crates.io hoy.
- Trabaja en sistemas embebidos `no_std` donde Rust tiene una propuesta madura.
- Su equipo ya domina Rust y el proyecto no se beneficiará
  significativamente de los tipos de refinamiento.
- Desea un sistema de tipos más simple que aun así detecte errores de propiedad.

---

## Verum frente a Swift {#verum-vs-swift}

**ADN compartido**: conteo de referencias al estilo ARC disponible (`Shared<T>`),
cláusulas `throws` en funciones, coincidencia de patrones, protocolos.

### En qué se diferencia Verum {#where-verum-differs-1}

- **Referencias de tres niveles frente a ARC uniforme.** El Nivel 0 de Verum es CBGR
  (no ARC); `Shared<T>` existe pero es opcional.
- **Tipos de refinamiento.** Swift no tiene ninguno.
- **Abstracción de tipos y dependencia.** `some P` en Swift oculta un tipo
  concreto preservando su identidad; `any P` es un contenedor existencial
  cuyo tipo subyacente puede variar. Ninguno debe identificarse con las construcciones
  Π/Σ indexadas por valor de Verum. Son mecanismos diferentes, no una
  jerarquía de potencia. Consulte [tipos de protocolo opacos y en caja de Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Verificación SMT.** Swift no tiene ninguna.
- **Stdlib semánticamente honesta.** `Array`, `String`, `Dictionary` de Swift
  se acercan más a la honestidad operacional.
- **3 palabras clave reservadas principales.** Swift tiene más de 70; Verum reserva 3
  palabras clave principales (`let`, `fn`, `is`), mientras que 54 tokens de palabras clave
  no son enlazables en posición de enlace de variables (véase
  [Referencia de palabras clave](/es/docs/reference/keywords)).

### Cuándo Swift es la elección adecuada {#when-swift-is-the-right-call}

- Desarrollo para iOS / macOS.
- Desea la previsibilidad de ARC y el ecosistema de Apple.

---

## Verum frente a OCaml {#verum-vs-ocaml}

**ADN compartido**: estructura sintáctica de la familia ML, variantes con coincidencia de
patrones, inferencia de tipos, compilación rápida, expresividad funcional ante todo.

### En qué se diferencia Verum {#where-verum-differs-2}

- **Propiedad y referencias.** OCaml tiene un GC uniforme; Verum tiene
  tres niveles de referencia sin GC.
- **Tipos de refinamiento.** OCaml no tiene ninguno.
- **Tipos dependientes.** OCaml tiene GADT pero no tipos Σ/Π/de caminos.
- **Efectos algebraicos frente a contextos.** OCaml 5 tiene efectos algebraicos con manejadores reanudables
  y cambio de pila basado en fibras. Verum tiene **contextos basados en
  capacidades** (`using [...]`) además de `throws` explícito — una alternativa
  deliberadamente más ligera. Los contextos son despacho mediante tabla virtual sobre almacenamiento
  local de tarea (~5–30 ns); no soportan `resume`, pero tampoco
  pagan el costo de la operación de efecto en cada llamada. El compromiso
  se explica en detalle en
  [Lenguaje → Sistema de contextos → Lo que los contextos *no* son](/es/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Concurrencia.** Verum incluye concurrencia estructurada (`nursery`)
  y `select` de forma nativa; OCaml depende de las bibliotecas `eio` / `lwt`.
- **DSL de pruebas.** OCaml no tiene ninguno; Verum integra teoremas y tácticas.

### Cuándo OCaml es la elección adecuada {#when-ocaml-is-the-right-call}

- Necesita el ciclo de compilación a código nativo sumamente rápido por el que OCaml es famoso.
- Desea efectos algebraicos como primitivas de biblioteca.
- Su problema se descompone limpiamente sobre un GC; no necesita
  control granular de la memoria.

---

## Verum frente a Haskell {#verum-vs-haskell}

**ADN compartido**: sistema de tipos fuerte y expresivo; inclinación hacia la pureza
por defecto; clases de tipos (*protocolos* en Verum).

### En qué se diferencia Verum {#where-verum-differs-3}

- **Efectos y dependencias.** `IO` en Haskell representa acciones con
  secuenciación explícita; `using [...]` en Verum expone las capacidades de contexto
  requeridas. El acceso a dependencias y la composición de efectos son contratos
  diferentes. Una afirmación de igual poder expresivo requeriría una traducción
  definida que preserve comportamiento, efectos y manejadores; aquí no se establece
  ninguna. Consulte la [semántica de E/S de Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  y el [sistema de contextos de Verum](/es/docs/language/context-system).
- **Evaluación perezosa.** Haskell es perezoso por defecto. Verum es estricto; las
  estructuras de datos perezosas son opcionales.
- **Modelo de memoria.** Haskell tiene un GC. Verum tiene tres niveles de referencia.
- **SMT / verificación.** Haskell depende de LiquidHaskell (un
  complemento); Verum integra SMT como una fase de primera clase.
- **DSL de pruebas.** Haskell no tiene un lenguaje de pruebas integrado; Verum tiene
  teoremas y tácticas.
- **Programación a nivel de tipos.** `DataKinds` de GHC promueve tipos de datos adecuados
  a kinds, y las familias de tipos soportan funciones a nivel de tipos. Verum expone
  construcciones de función dependiente y par dependiente; su representación cúbica
  más amplia tiene los límites de fragmento descritos arriba. Estos hechos
  por sí solos no establecen contención entre los lenguajes completos. Consulte
  [promoción de tipos de datos de GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Cuándo Haskell es la elección adecuada {#when-haskell-is-the-right-call}

- Su equipo se desenvuelve con soltura en un entorno funcional perezoso.
- Desea el ecosistema existente de Hackage.

---

## Verum frente a Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Estos sistemas comparten tipos dependientes y la separación entre la construcción de pruebas
y la verificación de pruebas. Sus cálculos, modelos de ejecución y bibliotecas soportadas
difieren; una lista de verificación de características no es una clasificación de potencia matemática.

### La línea base real de Lean {#lean-s-actual-baseline}

Lean combina un lenguaje de programación con razonamiento formal. Su núcleo
verifica términos explícitos, y existen implementaciones independientes de verificadores en
Rust y Lean. Por lo tanto, múltiples verificadores son una técnica de ingeniería
compartida, no una ventaja exclusiva de Verum.
[Referencia del núcleo de Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean también soporta definiciones ejecutables `partial` y `unsafe` con
restricciones explícitas sobre su uso en pruebas. La recursión general en
código de aplicación no requiere que cada programa sea demostrado total.
[Referencia de recursión de Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Para cualquiera de los dos sistemas, aceptar una prueba y establecer que su enunciado
significa lo que el autor pretendía son comprobaciones separadas. Los axiomas importados y
la confianza en la evaluación nativa también pertenecen al perfil elegido.
[Validación de una prueba en Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### La dirección concreta de Verum {#verum-s-concrete-direction}

Verum aspira a conectar la programación de sistemas, la disciplina de memoria y referencias,
los contratos y los artefactos de prueba en una sola plataforma de lenguaje. Sus puntos de
extensión útiles son específicos:

| Mecanismo | Superficie actual | Límite requerido |
|---|---|---|
| Reproducción de términos de prueba | Certificados cerrados Π/Σ/tipo identidad | Indicar el cálculo exacto, el enunciado verificado y el puente de código fuente soportado |
| Múltiples estrategias de verificación | Verificación directa y NbE, además de política de manifiesto | Conservar dependencias compartidas y resultados incompletos |
| Inventarios de fundamentos | Clasificación de citas y comprobaciones de conflictos conocidos | La clasificación no construye una interpretación ni demuestra consistencia |
| Interoperabilidad de teorías | Exportación y atribución de marcos | Separar andamios de enunciados de derivaciones traducidas |
| Verificación de aplicaciones | Contratos, enrutamiento de solucionadores y herramientas de ejecución | Identificar la confianza en el solucionador y las obligaciones de preservación en ejecución |

La [referencia de la frontera del núcleo](../architecture/trusted-kernel.md) especifica
qué establecen esas interfaces. El [puente de código fuente](../verification/knowledge-systems.md#source-to-goal-boundary)
rechaza explícitamente formas del AST cuyos tipos y ámbitos no puede traducir
fielmente; esto es independiente de aceptar términos formales suministrados manualmente.
Su combinación es valiosa para la
[integración de sistemas de conocimiento](../verification/knowledge-systems.md):
suposiciones, evidencia y comportamiento ejecutable pueden mantenerse visibles juntos.
No establece mayor solidez, fundamentos más fuertes, rendimiento
superior ni paridad completa de características con otro demostrador.

### Elegir una herramienta {#choosing-a-tool}

Utilice el demostrador y las bibliotecas que ya formalizan las matemáticas de las que
depende su proyecto. Evalúe Verum cuando su integración como lenguaje de aplicación
y sus interfaces explícitas de verificación resuelvan un problema concreto de ingeniería;
compruebe el backend y el fragmento de prueba relevantes en su propia carga de trabajo.
Ninguna de las dos elecciones requiere tratar al otro sistema como un límite teórico.

---

## Verum frente a F\* {#verum-vs-f}

**ADN compartido**: tipos de refinamiento, verificación impulsada por SMT, enfoque en
verificación práctica.

### En qué se diferencia Verum {#where-verum-differs-4}

- **Interfaces de automatización.** Verum expone enrutamiento de solucionadores y modos de
  verificación. F\* combina automatización SMT con tácticas programables Meta-F\*;
  la selección de solucionadores por sí sola no clasifica su potencia de prueba. Compare los
  objetivos soportados, la evidencia retenida y los límites de confianza. Consulte
  [tácticas de F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Integración de sistemas.** Verum desarrolla su modelo de referencias de tres niveles
  dentro de la plataforma del lenguaje. F\* cuenta con varias rutas de extracción y
  facilidades de programación imperativa verificada, incluido Pulse para código
  concurrente. Sus garantías de memoria y concurrencia dependen del fragmento fuente
  y la ruta de extracción seleccionados, no simplemente del lenguaje de salida.
- **Representación cúbica.** El `CoreTerm` más amplio de Verum contiene operaciones
  cúbicas. Esta es una superficie de extensión concreta; no es una afirmación de que
  pruebas arbitrarias de HoTT cúbica sean aceptadas por su verificador mínimo ni
  traducidas a través de cada backend.
- **Herramientas.** Verum proporciona un LSP y herramientas interactivas. F\* soporta tanto
  Emacs como VS Code, incluido el desarrollo interactivo incremental. Evalúe
  el editor y el flujo de trabajo relevantes directamente. La
  [descripción oficial de F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  describe el soporte de editores, la extracción y Pulse.

### Cuándo F\* es la elección adecuada {#when-f-is-the-right-call}

- Está escribiendo código de sistemas orientado a Low\* (criptografía, pilas de
  red) y la biblioteca estándar y las pruebas existentes de F\* son fundamentales.
- Ya está profundamente integrado en el ecosistema de F\*.

---

## Verum frente a Dafny {#verum-vs-dafny}

**ADN compartido**: tipos de refinamiento, verificación impulsada por SMT,
verificación orientada al desarrollador.

### En qué se diferencia Verum {#where-verum-differs-5}

- **Integración en tiempo de ejecución.** Dafny utiliza su backend de compilación seleccionado;
  Verum desarrolla un entorno de ejecución con referencias de tres niveles. Compare contratos
  concretos de asignación y verificación para la carga de trabajo objetivo.
- **Colecciones.** Las secuencias, conjuntos y mapas de Dafny son tipos de valor
  matemáticos con semántica definida por el lenguaje. Sus representaciones compiladas no
  los reducen a meros envoltorios sobre colecciones del anfitrión. Las elecciones de nomenclatura
  de Verum son una preferencia de API, no una garantía matemática más fuerte.
- **Coinducción.** Dafny soporta tipos de datos coinductivos y lemas máximos.
  Esos mecanismos son distintos de los constructores cúbicos/de caminos en la
  representación más amplia de Verum; ninguno sustituye al otro.
- **Desarrollo de pruebas.** Dafny combina descarga SMT con lemas explícitos,
  inducción, aserciones, bloques `assert ... by` y pruebas `calc`. Los modos de
  verificación de Verum configuran la política de comprobación y la automatización; contar
  nombres de modos no mide la expresividad de las pruebas. Una comparación útil
  rastrea la estructura de la prueba, las suposiciones y la evidencia reproducible para las
  mismas obligaciones.

Estos mecanismos de Dafny se especifican en su
[manual de referencia](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Cuándo Dafny es la elección adecuada {#when-dafny-is-the-right-call}

- Necesita una integración estrecha con .NET o la JVM.
- Desea el conjunto de herramientas didácticas probado en batalla del lenguaje — el
  entorno interactivo en línea es excelente para la incorporación a la verificación.

---

## Verum frente a Zig {#verum-vs-zig}

**ADN compartido**: enfoque en sistemas, control explícito, comptime (`meta` en
Verum), sin asignaciones ocultas.

### En qué se diferencia Verum {#where-verum-differs-6}

- **Tipos.** Verum tiene tipos de refinamiento y dependientes; Zig no.
- **Verificación.** Verum tiene verificación SMT como fase del compilador;
  Zig depende de pruebas en tiempo de ejecución y `unreachable`.
- **Propiedad.** Zig no tiene ninguna; el programador gestiona los asignadores
  explícitamente. Verum tiene CBGR + tres niveles.
- **Asincronía.** Zig eliminó async en la versión 0.11; la asincronía de Verum
  prioriza la concurrencia estructurada.
- **Palabras clave reservadas.** Verum reserva 3 palabras clave principales (54 no enlazables
  en posición de enlace; véase
  [Referencia de palabras clave](/es/docs/reference/keywords)); Zig ~40.

### Cuándo Zig es la elección adecuada {#when-zig-is-the-right-call}

- Desea control manual de asignadores en cada frontera.
- Desea un lenguaje más pequeño que Verum.
- Necesita la historia de compatibilidad con C que ofrece Zig.

---

## Verum frente a Go / Java / Kotlin / Swift para servidores / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum no compite directamente. Estos lenguajes apuntan a prioridades
distintas — iteración rápida, entornos de ejecución gestionados, ecosistemas amplios,
herramientas industriales. Verum es más difícil de aprender y más lento de escribir
inicialmente.

La pregunta es si los invariantes con los que despliega justifican el
costo de aprendizaje. Un servicio CRUD que no está verificado no es
catastróficamente peor que un servicio CRUD que sí lo está. Un algoritmo de
consenso que no está verificado a veces *sí* lo es. Elija en consecuencia.

---

## Cuándo Verum es la elección adecuada {#when-verum-is-the-right-call}

- **Sistemas críticos para la seguridad**: núcleos, hipervisores, criptografía,
  consenso, procesadores de transacciones.
- **Implementaciones de protocolos** donde un error de índice por uno significa un CVE.
- **Sistemas financieros** donde la corrección prima sobre el tiempo de salida al mercado.
- **Proyectos de investigación** que necesitan rendimiento de compilación real *y*
  pruebas reales.
- **Canalizaciones de datos y ETL** donde los invariantes de forma son fundamentales
  (consulte [cookbook/shape-safe](/es/docs/cookbook/shape-safe)).
- **En cualquier lugar donde actualmente escriba** `// SAFETY: ...` **y desee que un
  solucionador lo compruebe.**

## Cuándo Verum es la elección equivocada {#when-verum-is-the-wrong-call}

- Necesita un crate / paquete que aún no existe en el ecosistema de Verum
  y el costo de portarlo es prohibitivo.
- El equipo no está preparado para razonar sobre tipos de refinamiento (pueden
  omitirse, pero eso elimina la mitad del valor).
- El presupuesto de corrección del dominio no justifica la inversión de
  aprendizaje (prototipos rápidos, scripts, herramientas de un solo uso).
- Necesita características de entorno de ejecución gestionado específicas de plataformas .NET / JVM / JS.

---

## Véase también {#see-also}

- **[Principios de ingeniería](/es/docs/foundations/principles)** — los diez
  principios de ingeniería que Verum hace cumplir.
- **[Honestidad semántica](/es/docs/foundations/semantic-honesty)** — la
  filosofía de nomenclatura que da forma a la stdlib.
- **[Verificación gradual](/es/docs/foundations/gradual-verification)** —
  la escalera de trece estrategias que distingue a Verum tanto de Rust
  como de Coq.
- **[Migración desde Rust / TypeScript / Go](/es/docs/migrating/from-rust)**
  — guías concretas de traducción.

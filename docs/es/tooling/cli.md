---
sidebar_position: 1
title: CLI
description: "Documentación de Verum: CLI."
locale: "es"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/es/docs/tooling/cli"
---

# `verum` — Interfaz de línea de comandos {#verum-command-line-interface}

El binario `verum` es autocontenido: compilador, intérprete, enlazador,
gestor de paquetes, servidor LSP y formateador en un único ejecutable.
Expone los siguientes subcomandos.

## Inicio rápido — de tarea a comando {#task-to-command}

| Objetivo | Comando |
|---|---|
| Crear un nuevo proyecto | `verum new my_app` (o `--template cli-app` / `web-api` / `library`) |
| Ejecutar rápido un único archivo `.vr` (intérprete Nivel 0) | `verum run --interp src/main.vr` |
| Comprobar tipos sin compilar un binario | `verum check` |
| Descargar refinamientos y contratos con SMT | `verum verify` (`--mode proof` por defecto) |
| Ejecutar pruebas unitarias y de propiedades bajo `tests/` | `verum test` (o `verum test --interp --filter <substr>`) |
| Compilar un binario nativo AOT optimizado (Nivel 1) | `verum build --release` |
| Formatear y analizar código con linter en CI | `verum fmt --check && verum lint --deny-warnings` |
| Iniciar el IDE visual Studio | `verum studio` |

### Objetivo CLI ejecutable {#runnable-cli-target}

Guarda este archivo como `src/main.vr` (o pásalo directamente a `verum run --interp`) para realizar una prueba rápida de `verum check`, `verum run --interp`, `verum build` y `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Ciclo de vida del proyecto {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Compilación, ejecución y pruebas {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` usa el intérprete de forma predeterminada. Al ejecutar
un proyecto con `verum run` o `verum run ./my-project`, se utiliza
`[codegen].tier` de su manifiesto, cuyo valor predeterminado es `"aot"`.
Pasa `--interp` o `--aot` para seleccionar el backend explícitamente;
`--tier interpret` y `--tier aot` son selectores con nombre equivalentes.
`--release` cambia los ajustes de compilación sin sobrescribir el backend
seleccionado. Consulta [modos de ejecución](/es/docs/architecture/runtime-tiers#selecting-the-execution-mode)
para conocer la precedencia y la configuración.

Un archivo interpretado de forma explícita selecciona su propio punto de
entrada, incluso cuando el compilador reutiliza bytecode en caché. Si
varios módulos de un proyecto declaran `main`, especifica el archivo que
contiene el que deseas ejecutar. Consulta
[puntos de entrada](/es/docs/getting-started/project-structure#entry-points).

### Invocación de scripts {#script-invocation}

Los **scripts de un solo archivo** usan una línea shebang `#!` o un bloque de
metadatos en línea `// /// script` para habilitar sentencias de nivel superior
sin un `fn main()` envolvente. La invocación directa `verum file.vr` (sin el
subcomando `run`) y la ejecución directa `./file.vr` requieren un shebang `#!`
en el byte 0 y utilizan el intérprete por defecto. Para compilar un script a
código nativo, usa `verum run --aot file.vr` (o configura `[profile] tier = 1`
en `// /// script`); el encabezado del script sigue habilitando el análisis en
modo script. Para expresiones rápidas y canalizaciones, usa
`verum -e '<code_or_expr>'` o redirige código por entrada estándar a `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # ejecución shebang a nivel de SO (primero chmod +x)
$ verum hello.vr                # invocación directa sin `run` (requiere #!)
$ verum -e '21 * 2'             # expresión en línea (imprime 42 automáticamente)
$ echo 'print(42);' | verum -   # script desde entrada estándar
```

Un archivo `.vr` sin shebang debe usar la forma explícita `verum run`: la
forma abreviada muestra un aviso accionable que remite a `verum run`. El
contrato completo, el esquema de frontmatter y la propagación de códigos de
salida se encuentran en **[Primeros pasos → Modo script](/es/docs/getting-started/script-mode)**.

#### Indicadores de permisos {#permission-flags}

Usa la forma explícita `verum run` para establecer indicadores de permisos
para un script. Estos indicadores amplían las declaraciones del frontmatter:

```bash
verum run --allow=<scope>[=<target>] script.vr  # agregar una única concesión
verum run --allow-all script.vr               # conjunto universal de concesiones
verum run --deny-all script.vr                # conjunto vacío de concesiones
```

`--allow` es repetible: `--allow=net=api.example.com:443
--allow=fs:read=./data` instala ambos. `--allow-all` y `--deny-all` son
mutuamente excluyentes y prevalecen sobre los indicadores `--allow`
repetidos.

Los argumentos posteriores al archivo en invocaciones directas `verum
script.vr ...` se pasan al script. Usa `verum run` cuando especifiques
indicadores del ejecutor.

Los indicadores explícitos de permisos instalan una política incluso sin
frontmatter. Los arreglos de permisos explícitamente vacíos y `--deny-all`
seleccionan concesiones vacías aplicadas; la omisión de tanto las
declaraciones como los indicadores mantiene la ejecución heredada sin
restricciones. El modo de permisos y las concesiones contribuyen a las
identidades de caché de VBC y AOT.

Las concesiones del sistema de archivos `fs:read` y `fs:write` se aplican por
separado con normalización léxica de rutas, las concesiones `env` controlan
lecturas, escrituras y la enumeración de `env.vars()`, y las concesiones `net`
admiten subdominios comodín `*.domain`. Los símbolos FFI sin clasificar fuera de
la tabla de límites del runtime siguen omitiendo la compuerta FFI, y estos
controles de tiempo de ejecución no sustituyen el aislamiento a nivel de sistema
operativo para código no confiable. Consulta
[Permisos de scripts y límites de aplicación](/es/docs/getting-started/script-mode#enforcement-limits).

`verum test` y `verum bench` conforman la superficie de pruebas orientada
al desarrollador: pruebas basadas en propiedades con reducción integrada
(*shrinking*), pruebas parametrizadas, reproducción determinista de
semillas, formatos de salida para CI (JUnit / TAP / SARIF) y benchmarks
con presupuesto de tiempo al estilo Criterion. Guía completa en
**[Herramientas → Pruebas](/es/docs/tooling/testing)**; inmersión en PBT en
**[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing)**.

## Compilación de la biblioteca estándar {#standard-library-compilation}

Para comprobar módulos individuales durante el desarrollo, pasa sus nombres
calificados de archivo-módulo. El compilador resuelve las importaciones
frente al árbol de fuentes completo seleccionado por el destino y realiza
la comprobación de tipos de los cuerpos de los módulos nombrados.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

De forma predeterminada, la comprobación usa la plataforma anfitriona. Usa
`--target` para seleccionar las declaraciones y cuerpos de función
habilitados por `@cfg` para una plataforma diferente. Por ejemplo, puedes
comprobar código fuente de Linux en macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Un módulo excluido por el destino falla la comprobación. Las
comprobaciones de código fuente no publican ningún archivo ni ejecutan
código de destino.

Para comprobar todos los módulos y producir el archivo y sus metadatos,
ejecuta la compilación completa.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` limita el número de trabajadores independientes de admisión
de código fuente. Usa `1` para admisión secuencial; omite la opción para
usar el valor predeterminado de paralelismo disponible del compilador. Se
rechazan los recuentos nulos y no enteros. El presupuesto de trabajadores
no paraleliza todas las fases de compilación. Cada trabajador posee su
propio estado de inferencia, mientras que las declaraciones se comparten a
través de una instantánea inmutable del proyecto. Los diagnósticos de
código fuente conservan su orden original y apuntan a archivos del árbol de
fuentes seleccionado. Cuando un método falla, el compilador continúa
comprobando los demás métodos activos de la misma implementación. Cada
diagnóstico apunta al método que lo causó.

Cuando varios módulos informan el mismo rango de código fuente relacionado,
el resumen de fallos enumera su archivo, línea, código de diagnóstico cuando
está disponible y el número de módulos afectados. Por ejemplo, varios
errores de acceso a campos pueden conducir a la misma declaración de
visibilidad. Cada error individual sigue identificando el uso que el
compilador rechazó.

Cualquier fallo de admisión de código fuente impide la publicación del
archivo. Una llamada de producción exitosa escribe el archivo, los
metadatos de tipos, el grafo de símbolos y su recibo de validación.
`--target`, cuando se proporciona, debe coincidir con el destino de
compilación del productor del archivo.

`Modules with unavailable operations` cuenta los módulos fuente distintos
donde el compilador encontró un intrínseco o una metafunción no
disponible. Un miembro del archivo puede contener varios módulos fuente. La
compilación puede publicar el archivo con un recuento distinto de cero.
Alcanzar una operación reportada provoca un pánico.

Con `--verbose`, `verum stdlib precompile` escribe una línea de informe en
la salida de error estándar tras la publicación. Elimina el prefijo
`[stdlib-unavailable] `, incluido el espacio final, y analiza el resto de
la línea como JSON. El campo `affected_modules` indica el recuento
anterior. Cada entrada en `operations` identifica el `module` fuente, el
desplazamiento en bytes `offset` basado en cero en su archivo fuente, la
`function` envolvente (o `<top-level>`) y la `operation`. Un arreglo vacío
significa que el compilador no encontró tales sitios en esta compilación.
Ejecuta el proyecto para comprobar las rutas de código que utiliza.

Al compilar la cadena de herramientas de Rust, establece
`VERUM_PRECOMPILE_THREADS` en el mismo recuento positivo de trabajadores
para controlar la compilación automática de la biblioteca estándar. Este
ajuste de planificación no convierte en válido un archivo obsoleto ni
desactiva ninguna comprobación semántica.

## Consultas de arquitectura e identidad de niveles {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # ¿qué puede hacer este código?
verum diff-tiers FILE [--json]        # ¿ambos niveles coinciden al respecto?
```

**`verum arch query`** responde a la pregunta orientada a máquinas de la
disciplina de inferencia primero de ATS-V-2: la superficie de capacidades
*inferida* del módulo (resuelta por filas y transitiva: el `Network` de un
auxiliar alcanza la superficie del módulo a través del grafo de llamadas, y
los destinatarios de llamada montados se resuelven entre límites de
módulos), el *anclaje* `@arch_module` si se declara alguno, y el juicio
bidireccional entre ambos: **escaladas** (el código excede el anclaje) y
**derechos muertos** (anclados, nunca ejercidos). Los resúmenes por
función llevan sus variables de fila abiertas (parámetros con nombre
portadores de capacidades), y las llamadas locales sin resolver se *sacan a
la superficie, nunca se adivinan*. `--json` emite el esquema de máquina de
solo anexión que los agentes de codificación consumen en el ciclo consultar
→ parchear → comparar; cada átomo lleva su procedencia (`computed`, o la
fuente de cita para anclajes externos y declaraciones `@max_shape` de
protocolo).

**`verum diff-tiers`** ejecuta el programa dos veces. Usa las mismas entradas y aísla las operaciones de escritura. El veredicto `identical` exige que se confirmen ambos modos de ejecución, que ambos procesos terminen con código `0` y que `stdout` coincida byte por byte. En caso contrario el comando indica `DIVERGENT` y devuelve el código `3`. El informe de `--json` muestra el motivo en `reason` y el modo efectivo de cada ejecución en `route`. Si la salida difiere, identifica la primera línea afectada y el desplazamiento en bytes.

## Manifiestos de forma de binarios {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # ¿qué afirma hacer este binario?
```

Cada binario AOT incrusta un **manifiesto de forma**: un bloque JSON
etiquetado con número mágico que transporta la versión del esquema, la
cadena de herramientas de compilación y la superficie de capacidades del
programa (anclada e inferida) tal como la juzgó el compilador.
`verum inspect` lo lee **sin el compilador** —desde cualquier binario
Verum, en cualquier lugar— de modo que un artefacto desplegado puede
responder «¿qué tienes permitido hacer?» años después de su compilación. Un
binario que no es de Verum se rechaza con un diagnóstico (salida 1), nunca
se adivina.

## Verificación y análisis {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` ejecuta dos motores cooperativos: una ruta rápida de escaneo
de texto (20 reglas: modismos de Rust, declaraciones de contexto faltantes,
rutas críticas de CBGR, …) y una ruta guiada por AST (reglas de tipos de
refinamiento y otras exclusivas de Verum cuya evidencia es estructural).
Consulta **[Referencia → Reglas de lint](/es/docs/reference/lint-rules)**
para consultar el conjunto integrado de reglas, **[Arquitectura → Motor de
lint](/es/docs/architecture/lint-engine)** para el diseño y **[Recetario →
Recetas del linter](/es/docs/cookbook/linter-recipes)** para recetas de
pre-commit / CI / migración.

Los modos de verificación corresponden a estrategias documentadas en
**[Verificación → Verificación gradual](/es/docs/verification/gradual-verification)**.

### Subcomandos de auditoría — `verum audit` {#audit-subcommands}

`verum audit` es la herramienta de frontera de confianza para todo el
proyecto. Expone **52 compuertas** (51 compuertas individuales organizadas en nueve bandas más el
agregador `--bundle`), junto con modificadores de compuerta (`--no-coord`, `--docker`, `--backend`
y `--strict`). Cada compuerta emite tanto salida legible por humanos
como JSON estructurado (en `target/audit-reports/*.json`); el JSON está
fijado con `schema_version` para su archivo. Para la formalización a nivel
de predicados, consulta
[Verificación → Compuertas de solidez](../verification/soundness-gates.md);
para el flujo de trabajo, consulta
[ATS-V → Protocolo de auditoría](../architecture-types/audit-protocol.md).

#### Banda de solidez del núcleo (13 compuertas) {#kernel-soundness-band-13-gates}

| Indicador | Verifica |
|-----------|----------|
| `--kernel-rules` | La lista de reglas de inferencia de la base confiable (una fila por regla con cita) |
| `--kernel-recheck` | Vuelve a comprobar cada teorema del proyecto frente a la base confiable |
| `--kernel-soundness` | Comprueba el inventario abstracto de reglas y emite archivos de esquema de Lean y Coq. El informe enumera las operaciones no soportadas y los juicios de modelo faltantes. La ejecución de herramientas externas y la correspondencia con Rust tienen evidencia separada. |
| `--trust-extension-report` | Enumera el estado del esquema de cada regla, referencia de marco no verificada, admisión explícita, rechazo ejecutable o juicio de modelo faltante. [Axiomas de marco](/es/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Ejecuta Lean, Coq e Isabelle sobre sus respectivas exportaciones. Lean y Coq comprueban los esquemas de reglas soportados. Isabelle cubre el fragmento estructural. Un resultado `SchemaElaborated` significa que la herramienta aceptó su esquema generado. `--backend` selecciona el demostrador y `--strict` exige que cada demostrador seleccionado esté disponible. [Verificación con demostradores externos](/es/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Ejecuta la batería canónica de certificados a través de Rust y el ejecutable de Lean y compara las decisiones de aceptación/rechazo para cada entrada. [Comprobador diferencial en Lean](/es/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | El manifiesto autoalojado en Verum de kernel_v0 frente al sistema de archivos |
| `--kernel-intrinsics` | Registro de intrínsecos del núcleo: cada entrada de despacho `kernel_*` |
| `--kernel-discharged-axioms` | Inventario de evidencia de intrínsecos; `structural_only`, cero descargas de pruebas, distinto de cero para obligaciones no verificadas |
| `--differential-kernel` | Compuerta de concordancia de N vías sobre la batería canónica de 24 certificados. Ejecuta cada certificado a través del registro de núcleos predeterminado — Ranura A (bidireccional + WHNF), Ranura B (Normalización por Evaluación con clausuras + cita indexada por niveles), Ranura C (verificador de metasolidez guiado por manifiesto)— y afirma aceptación/rechazo unánimes. Complementario a `--differential-lean-checker`: esa compuerta compara el núcleo de base confiable frente a una reimplementación independiente en Lean entre lenguajes; esta compuerta compara tres algoritmos estructuralmente distintos dentro del mismo proceso sobre la misma batería. Consulta [diferencial de tres núcleos](/es/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Fuzzing de mutación basado en propiedades sobre el elenco de semillas de la batería canónica. Cada iteración elige una semilla, muestrea una cadena de mutaciones (longitud 1–3 de una gramática de 11 variantes: elevaciones de universo, intercambios de subtérminos, reescrituras de dominio de ligador, inyecciones de aplicación, sustituciones de variables libres), la aplica y ejecuta el mutante a través del registro de núcleos predeterminado (Ranura A / B / C). Las discrepancias se reducen automáticamente a un caso mínimo de fallo mediante eliminación voraz de 1 elemento. El informe de auditoría contiene recuentos de aciertos por mutación + recuentos de aciertos por semilla + distribución de longitud de cadena para que el sesgo de muestreo sea observable cuando la compuerta pasa. Consulta [fuzzing de propiedades](/es/docs/architecture/property-fuzz). |
| `--reflection-tower` | Huellas declaradas y muestras finitas de reflexión; diagnósticos estructurales, no demostraciones de teoremas |
| `--codegen-attestation` | Estado de descarga del núcleo de generación de código por pasada |

#### Banda ATS-V (tipos arquitectónicos) (6 compuertas) {#ats-v-architectural-types-band-6-gates}

| Indicador | Verifica |
|-----------|----------|
| `--arch-discharges` | El catálogo de 46 antipatrones (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Densidad de anotaciones + informe de `Shape` faltantes |
| `--arch-corpus` | Inventario por ciclo de vida de cogs anotados |
| `--counterfactual` | Batería de escenarios no destructivos sobre `Shape` |
| `--adjunctions` | Detección de adjunciones arquitectónicas (4 pares canónicos) |
| `--yoneda` | Comprobador de equivalencia de Yoneda según la especificación ATS-V §20.7 |

#### Banda de marcos de referencia y citas (10 compuertas) {#framework-citation-band-10-gates}

| Indicador | Verifica |
|-----------|----------|
| `--framework-axioms` | cada marcador `@framework(name, "citation")`, agrupado |
| `--framework-conflicts` | pares de marcos conocidos como incompatibles |
| `--framework-soundness` | clasificación K-FwAx por axioma (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Inventario de fundamentos por cog |
| `--accessibility` | `enact` / `EpsilonOf` sin `@accessibility(λ)` |
| `--soundness-iou` | Enumera reglas sin resolver por categoría, distinguiendo admisiones explícitas, referencias no verificadas, operaciones no soportadas y comprobaciones nativas fuera del modelo. |
| `--dependent-theorems <axiom>` | recorrido del grafo de aplicaciones para impacto descendente |
| `--apply-graph` | Resolución de dependencias e inventario de teoremas no verificados; la resolución no demuestra aplicaciones |
| `--bridge-discharge` | Recorre las llamadas `apply kernel_*_strict(args)` en cuerpos de prueba y reproduce las llamadas con argumentos literales mediante `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | admisiones de marcadores de puente + sus pagarés de cita |

#### Banda de higiene y coherencia (7 compuertas) {#hygiene-coherence-band-7-gates}

| Indicador | Verifica |
|-----------|----------|
| `--hygiene` | clasificación de formas superficiales autorreferenciales (informe de factorización) |
| `--hygiene-strict` | rechaza `self` sin calificar en funciones libres (compuerta de CI) |
| `--coord` | coordenada MSFS `(Framework, ν, τ)` por teorema (modo solo de coordenadas, omitiendo la auditoría de dependencias) |
| `--coord-consistency` | compuerta de supremo de coordenadas citadas por teorema |
| `--coherent` | estado α-cert ⟺ ε-cert de `@verify(coherent*)` por teorema |
| `--epsilon` | cada marcador `@enact(epsilon = …)` agrupado por primitiva ε |
| `--proof-honesty` | clasificación de forma del cuerpo de prueba por teorema |

#### Banda de formato cruzado y exportación (3 compuertas) {#cross-format-export-band-3-gates}

| Indicador | Verifica |
|-----------|----------|
| `--round-trip` | estado de ida y vuelta 108.T por teorema (Decidable / SemiDecidable / Undecidable) |
| `--cross-format` | matriz de cobertura de formato cruzado (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | clausura de subclases OWL 2 + violaciones de ciclos / disyunción |

#### Banda de mecanización y cobertura (6 compuertas) {#mechanisation-coverage-band-6-gates}

| Indicador | Verifica |
|-----------|----------|
| `--htt-roadmap` | estado de cobertura de mecanización de Lurie HTT |
| `--ar-roadmap` | estado de cobertura de mecanización de Adámek-Rosický |
| `--manifest-coverage` | Audita cada campo de manifiesto de `verum.toml` e informa su estado de conexión en el compilador (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Audita la cobertura de seguridad multinivel (Multi-Level Security) en fuentes `.vr` (fronteras `@declassify`, funciones y parámetros clasificados, y consumidores de contexto sumidero) |
| `--verify-ladder` | enumeración de la escalera de estrategias de verificación por cog |
| `--ladder-monotonicity` | comprobación de monotonicidad del ordinal ν en la escalera de verificación |

#### Banda de herramientas (2 compuertas) {#tooling-band-2-gates}

| Indicador | Verifica |
|-----------|----------|
| `--proof-term-library` | inventario de ejemplos canónicos de términos de prueba |
| `--signatures` | auditoría de firmas de ida y vuelta en formato cruzado |

#### Indicadores modificadores de compuerta {#gate-modifier-flags}

Estos indicadores modifican un modo de auditoría específico en lugar de actuar como compuertas de auditoría independientes:

| Indicador | Modifica | Efecto |
|-----------|----------|--------|
| `--no-coord` | `verum audit` sin argumentos | Omite la pasada por defecto de coordenadas por teorema que `verum audit` sin argumentos ejecuta junto con la auditoría de dependencias; se ignora cuando se establece cualquier indicador de compuerta específico. |
| `--docker` | `--cross-format-roundtrip` | Ejecuta herramientas de prueba externas dentro de imágenes de contenedor en lugar de binarios del `PATH` del anfitrión (equivalente a `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Selecciona qué backends de demostrador invocar (repetible; predeterminado `all`). |
| `--strict` | `--external-prover-replay` | Hace fallar la compuerta ante demostradores no disponibles además de ante errores graves. |

#### Banda de biblioteca estándar precompilada y registro (4 compuertas) {#precompiled-stdlib-registry-band-4-gates}

| Indicador | Verifica |
|-----------|----------|
| `--stdlib-layers` | clasificación en capas de ejecución / prueba / meta sobre el archivo integrado de la biblioteca estándar |
| `--proof-archive` | decodifica la tabla `theorems` del archivo integrado y vuelve a comprobar cada recibo de descarga |
| `--cross-format-roundtrip` | exportación por teorema a Coq / Lean 4 y comprobación de ida y vuelta con herramientas externas |
| `--attribute-registry` | exporta cada atributo reconocido por el compilador junto con sus objetivos y aridad |

#### Banda de despachadores específicos de dominio {#domain-specific-dispatcher-band}

Los despachadores especializados enrutan formas específicas de predicados a través de la infraestructura existente del enrutador de capacidades (sin nueva superficie FFI) y producen resultados estructurados que se asignan a veredictos de verificación. Estos despachadores se ejecutan automáticamente en lugar de hacerlo detrás de un indicador CLI independiente de `verum audit` (no existe una opción `--count-o-dispatch` en `verum audit`):

| Despachador | Rutas |
|-------------|-------|
| `verum_smt::count_o_dispatch` | Predicados OWL 2 `count_o_unbounded` dentro de contextos acotados por refinamiento → Búsqueda de Modelos Finitos SMT (consulta [Verificación → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Agregador (1 compuerta) {#aggregator-1-gate}

| Indicador | Verifica |
|-----------|----------|
| `--bundle` | Agrega las auditorías configuradas; un resumen no es un certificado de cada teorema del corpus |

`--format plain` (predeterminado) emite salida legible por humanos.
`--format json` emite un esquema estable analizable por máquinas adecuado
para paneles de CI y archivado en `audit-reports/*.json`. Cada subcomando
puede pasarse individualmente (p. ej. `verum audit --framework-axioms`);
inspecciona el informe del paquete para ver las compuertas realmente
incluidas.

Las compuertas de pruebas de intrínsecos, reflexión y grafo de
aplicaciones informan la evidencia estructural por separado del estado de
la prueba. Devuelven un código distinto de cero cuando quedan obligaciones
sin verificar. Ni un diagnóstico positivo ni una entrada bibliográfica
proporcionan un término de prueba nativo. Consulta
[Auditoría de honestidad de pruebas](../verification/proof-honesty.md).

### Perfilado y presupuestos de verificación — `verum verify` {#verification-profiling--budgets}

El valor por defecto es `--mode proof`. `thorough` y `certified` seleccionan sus respectivas estrategias. Para un archivo, `compare`, `cubical` y `dependent` también activan la vía de demostración. El modo `runtime` del proyecto comprueba los archivos sin demostrar los contratos. Consulta los informes por archivo y los códigos de salida en la [guía de verificación](../verification/cli-workflow.md).

| Indicador | Propósito |
|-----------|-----------|
| `--profile` | Muestra el tiempo dedicado al análisis, a la preparación de las pruebas y a la verificación. |
| `--profile-obligation` | Activa `--profile` y muestra hasta diez de las comprobaciones más lentas, incluidas las fallidas. |
| `--budget DURATION` | Establece el presupuesto del proyecto (`120s`, `2m`, `1h` o un número de segundos). Si se indica `FILE`, la CLI avisa de que el presupuesto no se aplicará. Al verificar un proyecto con `--mode runtime` sin comparación, la CLI emite texto plano e ignora `--budget` y `--export`. |
| `--export PATH` | Activa `--profile` y guarda un informe JSON. Para un solo archivo, usa `verum verify src/main.vr --export report.json`. Los informes de proyecto indican el resultado de cada archivo en `files[].status`. La estrategia de prueba figura en `mode`, salvo cuando `mode` vale `compare`. En ese caso figura en `comparison_strategy`. |
| `--distributed-cache URL` | Caché de pruebas compartida S3 / Redis (p. ej. `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Selecciona un perfil de proyecto de `[verify.profiles]` en `verum.toml`. |
| `--diff GIT_REF` | La lista de cambios de `--diff` no garantiza que solo se verifiquen esos archivos. Indica una ruta concreta para aislar la comprobación. |
| `--dump-smt DIR` | Vuelca cada consulta SMT-LIB a `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Envía un archivo `.smt2` sin procesar al solucionador configurado; imprime `sat/unsat/unknown`. Ignora el argumento `FILE`. |
| `--solver-protocol` | Registra cada envío/recepción del solucionador en stderr, con prefijo `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` o `VERUM_LSP_MODE` emite un diagnóstico JSON por línea. Se mantienen `--export` y los códigos de salida habituales. |
| `--interactive-tactic` | Abre la misma sesión de proyecto que `--interactive`. Omite `FILE`. |
| `--smt-proof-preference FORMAT` | Valida el formato (`verum-native` por defecto, `canonical` o `alethe`). No escribe un certificado. |
| `--closure-cache` | En proyectos, `--closure-cache` solicita el almacenamiento de resultados de teoremas en caché. `--closure-cache-root PATH` también elige el directorio. Compara las mismas [entradas](../tooling/incremental-cache.md) y comprueba los aciertos de caché antes de atribuirle una mejora de tiempo. |
| `--closure-cache-root PATH` | Elige el directorio de caché de teoremas del proyecto e implica `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) ejecuta por separado el despachador de estrategias del proyecto. En `theorems[].verdict`, `open` y `timeout` indican un fallo. `dispatch_pending` es un fallo con `thorough` y `certified` y un aviso en los demás casos. Solo `closed` indica que se cerró la obligación. Cada teorema pendiente cuenta una vez para `pending_strict` si alguna estrategia declarada es `thorough` o `certified`. En `totals`, `dispatch_pending` incluye `pending_strict`. Un valor positivo de `hard_failures` devuelve `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Formato de salida para `--ladder`. JSON adecuado para consumo de CI / IDE. |

Equivalentes de manifiesto en `[verify]`: `total_budget`,
`slow_threshold`, `distributed_cache`, `cache_dir`, `cache_max_size`,
`cache_ttl`, `profile_slow_functions`, `profile_threshold`,
`profiles.<name>.*`. Los indicadores de CLI siempre anulan al manifiesto.

## Catálogo de tácticas {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Expone el catálogo canónico de 15 combinadores + 12 leyes algebraicas. Lo
utilizan el autocompletado del IDE, el generador de documentación y la
fijación de formas en CI. Guía completa en
**[Herramientas → Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)**.

## Redacción de pruebas {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Sugerencias ordenadas de tácticas de siguiente paso para un estado de
prueba enfocado. Impulsa los paneles emergentes de LSP / REPL. Guía
completa en **[Herramientas → Redacción de pruebas](/es/docs/tooling/proof-drafting)**.

## Reparación de pruebas {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Donde `<K>` es uno de: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Motor estructurado de sugerencias de reparación para fallos tipados de
prueba / núcleo. Guía completa en
**[Herramientas → Reparación de pruebas](/es/docs/tooling/proof-repair)**.

## Caché incremental por hash de clausura {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Superficie de inspección / control para la caché por hash de clausura por
teorema (`target/.verum_cache/closure-hashes/`). El indicador `verum verify
--closure-cache` es el lector/escritor de producción; este subcomando es
para inspección ad hoc + scripts de CI. Guía completa en
**[Herramientas → Caché incremental](/es/docs/tooling/incremental-cache)**.

## Importación de teoremas de sistemas externos {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Lee un archivo fuente de Coq / Lean 4 / Mizar / Isabelle y emite un
esqueleto `.vr` de Verum con una declaración admitida con `proof by axiom;`
por cada teorema importado, atribuida de vuelta a la fuente mediante
`@framework(<system>, "<source>:<line>")`. Ten en cuenta que `verum export`
actualmente rechaza destinos de prueba externos (`coq`, `lean`, `dedukti`,
`agda`, `metamath`); consulta **[Herramientas → Importación de sistemas externos](/es/docs/tooling/foreign-import)**
para conocer el flujo de trabajo completo y la salvedad sobre esqueletos con `axiom`.

## Protocolo de tácticas con LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Proponente de pruebas con LLM de tipo LCF y fallo cerrado. Un LLM puede
proponer secuencias de tácticas para un objetivo enfocado, pero el núcleo
vuelve a comprobar cada paso antes de confirmarlo; cualquier rechazo
descarta la propuesta. Cada invocación se captura en una pista de
auditoría de solo anexión indexada por identificador de modelo + hash del
prompt + hash de la completación, de modo que la prueba sea reproducible a
partir del registro. Guía completa en **[Herramientas → Protocolo de
tácticas con LLM](/es/docs/tooling/llm-tactic)**.

## REPL de pruebas {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Controlador por lotes no interactivo para la máquina de estados del REPL
de pruebas. Aplica tácticas, navega con `undo` / `redo`, solicita pistas y
emite el árbol de prueba como Graphviz DOT: todo desde el shell, con
retroalimentación de nivel de núcleo en cada paso. Salida distinta de cero
ante cualquier rechazo del núcleo (compatible con CI). Guía completa en
**[Herramientas → REPL de pruebas](/es/docs/tooling/proof-repl)**.

## Registro de distribución de cogs {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Estos comandos mantienen un catálogo local de manifiestos de verificación
JSON. `publish` y `verify` recalculan el hash de la cadena a partir de las
cadenas hash almacenadas en la envolvente. No calculan el hash de los
archivos fuente ni de las salidas de compilación, no autentican
atestaciones ni establecen reproducibilidad.

Para un nombre y versión existentes, un hash de cadena registrado diferente
es rechazado. El mismo hash de cadena se acepta como una operación nula,
dejando el manifiesto almacenado sin cambios incluso si la descripción, las
etiquetas o las atestaciones enviadas difieren. `consensus` compara los
hashes de cadena registrados entre raíces del sistema de archivos.

Consulta el [registro local de manifiestos de
cogs](/es/docs/tooling/cog-registry) para ver estos comandos y sus
límites. La publicación de archivos de código fuente utiliza el flujo de
trabajo separado de [paquetes de cogs](/es/docs/tooling/cog-packages).

## Reproducción de certificados SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Inspección de certificados SMT e informes de adaptadores. El adaptador
solo de núcleo comprueba la integridad y la estructura; no establece
validez lógica ni elimina a los solucionadores de la base de computación
confiable. Los adaptadores externos de reproducción de inferencias no están
soportados. Ambos comandos de reproducción emiten sus informes y
fallan cuando falta autoridad de prueba, incluidas las comprobaciones
cruzadas sin `--require-consensus`. Consulta [Inspección de certificados
SMT](/es/docs/tooling/cert-replay) para conocer el significado de los
resultados y sus límites.

## Benchmarking continuo {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Superficie de comparación directa frente a Coq / Lean4 / Isabelle / Agda
en nueve métricas canónicas (LOC del núcleo, velocidad de compilación,
pico de memoria, cobertura de exportación de formato cruzado, cobertura de
biblioteca de tácticas, diversificación de confianza, aceptación de
tácticas con LLM, etc.). La salida en Markdown destaca la celda líder de
cada métrica. Guía completa en **[Herramientas → Benchmarking
continuo](/es/docs/tooling/benchmarking)**.

## Documentación automática de artículos {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Recorre cada declaración `theorem`, `lemma`, `corollary` y `axiom`
en el proyecto (o solo declaraciones `public` cuando se pasa `--public`)
y renderiza Markdown / LaTeX / HTML directamente desde el corpus. Elimina
el problema de fuentes duplicadas (`paper.tex` + corpus de Verum): el
corpus ES el borrador del artículo. Guía completa en
**[Herramientas → Generador automático de artículos](/es/docs/tooling/auto-paper)**.

## Perfilado — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

El primer comando mide el tiempo de una comprobación del cog actual. El
segundo comprueba un archivo y guarda el mismo informe que imprime. El
último restringe el modelo de costos estático a la función nombrada. Un
informe de proyecto califica los nombres de funciones con sus módulos para
que dos funciones con el mismo nombre sigan siendo distinguibles.

Usa los tiempos del compilador para investigar comprobaciones lentas. Usa
el modelo CBGR para inspeccionar referencias y elegir qué someter a
benchmark. La ejecución en tiempo de ejecución y la verificación de
pruebas tienen sus propias mediciones.

## Documentación y diagnósticos {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # p. ej. verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # backends de verificación
verum smt-stats [--json] [--reset]     # telemetría de enrutamiento de la última sesión
```

`verum explain` toma el código exactamente como lo imprime el diagnóstico:
el `E400` en `error<E400>: type mismatch`. La `E` inicial es opcional, por
lo que `verum explain 400` también funciona. Los códigos se dividen en
bandas según lo que falló:

| Banda | Significado | Ejemplo |
|-------|-------------|---------|
| `E0xx` | análisis sintáctico | `E001` token inesperado |
| `E1xx` | resolución de nombres | `E100` variable no definida, `E102` aridad incorrecta |
| `E2xx` | módulos | `E201` importación circular |
| `E3xx` | memoria y tiempos de vida | `E305` valor no inicializado, `E310` uso después de movimiento |
| `E4xx` | tipos | `E400` discordancia de tipos, `E404` miembro desconocido, tipo sin resolver o implementación de protocolo faltante |
| `E5xx` | verificación | `E502` predicado de refinamiento falso |
| `E6xx` | contextos | `E600` contexto no proporcionado |
| `E8xx` | FFI | `E800` convención de llamada externa |
| `E9xx` | interno | `E900` error interno del compilador |

Ejecuta `verum explain E404` para ver cómo corregir un campo de registro y
cómo asignar un tipo de elemento a una lista vacía. Para un campo de
registro mal escrito, el diagnóstico apunta a la etiqueta. El compilador
considera los campos visibles en el tipo seleccionado y omite la edición
sugerida cuando varios nombres son igualmente cercanos.

Cuando ejecutas un borrador desde la entrada estándar con
`--stdin-filepath`, el diagnóstico muestra el texto que comprobó el
compilador. El archivo en disco permanece sin cambios. Si una ubicación
pudiera referirse a varias revisiones diferentes en la misma sesión, el
compilador imprime la ubicación sin un fragmento de código fuente.

Una comprobación de proyecto fallida imprime un único resumen. Dos errores
en líneas distintas siguen teniendo ubicaciones separadas, incluso cuando
sus mensajes coinciden.

Un mensaje como `source dependencies changed while loading` nombra una
declaración cuya comprobación de tipos anterior dependía de un registro
de módulos diferente. Busca la búsqueda, el alias de módulo o el catálogo
modificado en el mensaje. Una declaración en conflicto significa que se
presentaron dos definiciones bajo un mismo nombre calificado. Las declaraciones
invocables en conflicto informan ambas ubicaciones físicas `file:line:column`
tanto en `--interp` (Nivel 0) como en `--aot` (Nivel 1), tanto en la salida de
diagnóstico legible (`pretty`) como en la estructurada (`--format json`),
citando el nombre invocable en conflicto una sola vez sin exponer
identificadores internos de función. El compilador rechaza reutilizar
cualquiera de los resultados inconsistentes. Si esto ocurre en un proyecto
limpio, incluye las importaciones, el destino, la versión de la CLI y el
diagnóstico exacto en el informe de error.

Conserva los ceros iniciales. `verum explain E0801` explica un fallo al
especializar código genérico para una compilación nativa. Comprueba el
primer mensaje para ver el tipo concreto y cualquier protocolo requerido.
Si informa de un rango de bytecode inválido, recompila la biblioteca
afectada con el compilador actual. `E801` hace referencia a una
discordancia de ABI, y `E613` identifica un requisito de contexto no
declarado.

Si la compilación nativa falla al comprobar un tipo en tiempo de ejecución
o al liberar (*drop*) un valor, el mensaje puede identificar una función,
una instrucción VBC y un registro. El índice de instrucción comienza en
cero dentro de esa función. Por ejemplo, `IsType` comprueba la identidad
de un valor en tiempo de ejecución. Una identidad faltante significa que el
compilador no pudo determinar cómo realizar esa comprobación en el
destino. Incluye el mensaje completo y el destino en tu informe. Usa la
ubicación fuente para navegar cuando haya una disponible.

Para una retrollamada (*callback*) tipada, `CallClosureTyped` identifica el
sitio de llamada y el registro que contiene la retrollamada. Si el
compilador seleccionó una función específica para esa llamada, el mensaje
también puede nombrarla como el productor. Una firma sin resolver significa
que el compilador no pudo establecer el tipo completo de la retrollamada
para código nativo. Incluye la declaración de la retrollamada y los tipos
usados en el sitio de llamada al informar este error.

## Informes de fallos {#crash-reports}

La cadena de herramientas captura los pánicos y las señales fatales en
informes estructurados bajo `~/.verum/crashes/`. Consulta
**[Herramientas → Diagnósticos de fallos](/es/docs/tooling/diagnostics)**
para el flujo de trabajo completo; los comandos son:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Interactivo {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (alias `verum playground`) utiliza por defecto `--host 127.0.0.1`
y `--port 0` (puerto efímero). Para alojarlo en un nodo remoto, en una red
LAN/VPN o detrás de un proxy inverso HTTPS, configura `--host`
(`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`) y un `--token` precompartido opcional
(`VERUM_STUDIO_TOKEN`, al menos 24 caracteres imprimibles sin espacios). La
autenticación mediante token Bearer es siempre obligatoria; termina TLS mediante
un proxy inverso HTTPS, WireGuard/Tailscale o reenvío de puertos SSH cuando
escuches fuera de loopback. Consulta
**[Verum Studio — Alojamiento local y en nodo remoto](./studio.md#local-and-remote-node-hosting)**.

## Empaquetado {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Precompilación y reproducibilidad de cogs (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` compila el árbol de fuentes de un cog local (desde
`--cog-dir` o el `Verum.toml` del directorio actual) en un archivo `.vbca`
en `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`, salvo
que se anule con `--out`.

`verum cog reproduce` verifica que un archivo `.vbca` de referencia sea
idéntico byte a byte a la precompilación local de su código fuente. Opera
en tres modos: un árbol de fuentes local (`--source-dir` +
`--reference-vbca`), un tarball de fuentes local (`--source-tar` +
`--reference-vbca`) o una especificación de registro remoto
(`<name>@<version> [--registry URL]`). Pasa `--keep-workdir` para conservar
el directorio temporal de compilación una vez finalizada la comparación.

## Espacio de trabajo {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Sistema de tipos arquitectónicos (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Estos comandos proporcionan superficies estructuradas legibles por
máquinas para agentes de codificación junto con una salida CLI amigable
para humanos (diseño para doble audiencia):

| Subcomando | Qué expone |
|---|---|
| `query`   | «¿Qué puede hacer el código en esta ruta?» — la superficie de capacidades inferida (resuelta por filas, transitiva), el anclaje `@arch_module` y el juicio entre ambos. `--json` es el contrato de máquina de solo anexión. |
| `explain` | Información estructurada de tipos arquitectónicos para un cog: `Shape` + violaciones de antipatrones + sugerencias. |
| `catalog` | El catálogo de antipatrones con códigos estables `ATS-V-AP-NNN`. 46 entradas (`ATS-V-AP-001`..`ATS-V-AP-046`). Equivalente a `verum audit --arch-discharges` filtrado a la tabla del catálogo. |
| `check`   | Invariantes de ATS-V sobre un archivo `.vr`: lo analiza sintácticamente, recorre cada declaración de módulo, lee `@arch_module(...)`, ejecuta el catálogo e informa las violaciones. Un módulo sin la anotación pasa de forma vacua. |

Para el inventario de reglas de inferencia del núcleo, usa
`verum audit --kernel-rules`. Para el catálogo en sí, consulta
**[Arquitectura como Tipos → Descripción general de antipatrones](/es/docs/architecture-types/anti-patterns)**.

## Primitivas cúbicas / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Inventario de las primitivas tipadas cúbicas / HoTT (`Path` / `Refl` /
`J` / `Transp` / `Coe` / `Hcomp` / `Comp` / `Glue` / `Equiv` /
`Univalence` + 7 más), el registro de reglas de cómputo y el validador de
fórmulas de cara. Base arquitectónica para la teoría de tipos cúbica
neutral respecto al fundamento en Verum. Consulta
**[Herramientas → Cúbica](/es/docs/tooling/cubical)**.

## Importación de bases de conocimiento (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Inversa de `verum export`. Lee un formato externo de base de
conocimiento y emite un archivo `.vr` con los atributos tipados
correspondientes. Soporta OWL 2 Functional-Style Syntax;
realiza ida y vuelta con `verum export --to owl2-fs`.

Para la importación de teoremas de Coq / Lean4 / Mizar / Isabelle,
consulta `verum foreign-import` más arriba.

## Extracción de programas (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Recorre el proyecto en busca de declaraciones marcadas con `@extract` /
`@extract_witness` / `@extract_contract`, despacha cada una al pipeline de
extracción de programas en el `ExtractTarget` del atributo y emite
archivos por destino en `<output>/<decl>.{vr,ml,lean,v}`. El directorio de
salida predeterminado es `extracted/`. Consulta
**[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**.

## Verificación de términos de prueba {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` vuelve a verificar un certificado JSON `.vproof`
(`{ term, claimed_type, metadata }`) mediante el comprobador nativo
portátil (`proof_checker`). Sale con código 0 si y solo si el término tiene
el tipo reclamado. El comprobador implementa 17 reglas de tipado y
conversión (`T-Var`..`T-Conv`, más `T-Data`, `T-Construct`, `T-Induct` y
`T-Let`, cubriendo Π, Σ, Id, inductivos de primer orden y definiciones
locales transparentes con polimorfismo de universos). Pasa `--meta-mode`
(equivalente a `--meta-lift 1`) o `--meta-lift N` para volver a comprobar
el certificado con cada `Universe(n)` desplazado a `Universe(n + N)`.

`elaborate-proof` recorre cada `theorem`, `lemma` y `corollary` en
`<FILE>` y emite un archivo `<theorem-name>.vproof` por cada declaración
elaborada en `<output-dir>` (predeterminado: `<source-dir>/elaborated/`).
La salida es consumible por `check-proof`. Sin `--allow-empty`, una
ejecución donde se omiten todas las declaraciones y se producen cero
certificados termina con código distinto de cero.

## Caché en modo script (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # mostrar raíz de caché
verum cache list                 # entradas por hash
verum cache show <ENTRY>         # detalle de entrada
verum cache gc [--max-size BYTES]  # expulsar LRU hasta estar por debajo del tamaño
verum cache clear                # borrar todo
```

La caché de VBC del modo script reside en `~/.verum/script-cache/`. Su
clave incluye los bytes del código fuente, el resumen de contenido del
ejecutable, la identidad de la biblioteca estándar, la versión del
compilador y los indicadores de ejecución. La búsqueda en caché también
valida las dependencias de código fuente registradas. Cambiar los bytes
del compilador invalida las entradas incluso si la versión, el tamaño del
archivo y la marca de tiempo permanecen iguales; copiar un ejecutable
idéntico conserva su identidad. El ejecutable debe permanecer sin cambios
mientras se ejecuta. Si no se puede leer su identidad de contenido, la
ejecución del script informa un error en lugar de reutilizar una clave
basada únicamente en la versión.

`gc` expulsa las entradas accedidas menos recientemente hasta quedar por
debajo de un presupuesto; `clear` elimina todo.

## Salud y diagnósticos (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Inspección del estado de salud de la instalación de Verum. Verifica que el
directorio de inicio sea escribible, inspecciona la caché de scripts y el
almacén de contenido, analiza cualquier `verum.lock` en el directorio de
trabajo actual y sondea la superficie de gramática de permisos. `--json`
emite NDJSON para scripting; `--strict` sale con código distinto de cero
tanto ante advertencias como ante fallos.

Para informes de fallos por pánico o señales fatales, consulta la familia
[`verum diagnose`](#crash-reports) más arriba.

## Inspección de archivos VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Para un único módulo `.vbc`, el comando predeterminado lee la cabecera
fija e informa el número mágico, la versión, los desplazamientos de
sección, los hashes y la compatibilidad con esta cadena de herramientas.
Usa `--raw` para una línea de campos `key=value`. La comprobación de
cabecera no valida los cuerpos de las funciones.

Para un archivo `.vbca`, elige una consulta. Cada consulta lee los módulos
en el orden del archivo y soporta tanto miembros comprimidos como sin
comprimir.

- `--dump-fn` imprime los bytes y las instrucciones decodificadas de cada
  función cuyo nombre contiene la subcadena. Una declaración sin bytecode
  se marca como `EMPTY BODY`.
- `--string` busca un ID de cadena numérico en cada módulo. Los IDs son
  locales a un módulo. Al leer un ID de método desde un desensamblado,
  usa la fila correspondiente al módulo que contiene esa función.
- `--find-strings` busca una subcadena sensible a mayúsculas y minúsculas
  en cada tabla de cadenas, incluidos literales y mensajes de
  diagnóstico. El informe JSON contiene `is_stdlib`, `module_count`,
  `modules_scanned`, `string_count`, `match_count` y un arreglo `matches`.
  Cada coincidencia tiene `module`, `id` y `text`. Una búsqueda exitosa sin
  coincidencias devuelve un arreglo vacío en `matches`.
  El campo `archive_blake3` contiene el hash de todos los bytes del archivo, incluida la compresión. Compáralo con el valor de `archive=` en el comprobante de compilación de la biblioteca estándar.

Las consultas de cadenas validan todo el bytecode. `--dump-fn` comprueba
los hashes de los miembros y decodifica solo los cuerpos de las funciones
coincidentes. Una comprobación fallida hace que el comando termine con un
error. Comprueba el estado de salida antes de usar cualquier fila ya
impresa. El informe JSON se escribe solo después de completar el escaneo.

## Hooks de Git (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Gestiona los hooks de git para el proyecto actual. El subcomando `install`
conecta `verum lint --since HEAD --severity error` + `verum fmt --check`
en `.git/hooks/pre-commit`. Cada hook generado lleva un marcador de
cabecera para que `uninstall` solo toque archivos que nosotros hayamos
escrito, y `status` informa si hay un hook instalado y si es uno de los
nuestros.

## Completaciones de shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Emite un script de completación de shell para el shell indicado.
Colócalo en la ruta de completaciones del shell (p. ej.
`~/.zsh/completions/_verum`) para habilitar el autocompletado con tabulador
para cada subcomando e indicador de `verum`.

## Servicios {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` sirve el Agent Protocol orientado a máquinas sobre
stdio mediante JSON-RPC con entramado `Content-Length` (`stdout` emite
únicamente tramas del protocolo).

## Configuración {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # comprobación tipográfica de verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # alias

verum clean [--all]
verum version [--verbose]
```

`config show` resuelve `verum.toml` + anulaciones de CLI e imprime la
configuración efectiva: la fuente de verdad de «qué se compila realmente».
Consulta **[Referencia → verum.toml](/es/docs/reference/verum-toml)** para
ver el esquema del manifiesto.

`typed-ir` exporta un AST tipado con versión para un archivo fuente.
`owl2-fs` exporta la ontología del proyecto; su archivo complementario
opcional de procedencia registra la atribución en lugar de la
certificación de teoremas.

Los formatos de prueba externos `lean`, `coq`, `dedukti`, `agda` y
`metamath` son reconocidos pero rechazados antes de crear o reemplazar
archivos: sus exportadores no preservan el enunciado y la prueba fuente
exactos. `export-proofs` tiene las mismas restricciones. Consulta
**[Verificación → Exportación de pruebas](/es/docs/verification/proof-export)**
para conocer la ruta separada de certificación nativa.

## Indicadores globales y de compilación compartidos {#global-and-shared-compilation-flags}

```
--verbose / -v          # salida detallada (global)
--quiet / -q            # suprimir salida no esencial (global)
--color auto|always|never
--tier interpret|aot|check  # anular nivel de ejecución
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # anulación de manifiesto / característica del lenguaje
-D <lint>               # denegar lint (`verum build`)
-W <lint>               # advertir sobre lint (`verum build`)
-A <lint>               # permitir lint (`verum build`)
-F <lint>               # prohibir lint (`verum build`)
```

`--tier`, `--cbgr` y `-Z` se aceptan en los subcomandos de compilación y
configuración (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`,
`doc`, `repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`,
`-A` y `-F` controlan los niveles de lint en `verum build`.

## Variables de entorno {#environment-variables}

```
VERUM_HOME=~/.verum               # raíz de la cadena de herramientas
VERUM_LOG=debug                   # nivel de registro
VERUM_REGISTRY_TOKEN=...          # token portador para publicar paquetes
```

Las estadísticas de enrutamiento SMT se habilitan mediante `verum build --smt-stats` o
`[verify].enable_telemetry` / `[verify].persist_stats` en `verum.toml`
(persistiendo en `.verum/state/smt-stats.json`), en lugar de mediante una variable
de entorno.

`verum package publish` lee `VERUM_REGISTRY_TOKEN` antes que su archivo de
credenciales. Consulta [Paquetes de
cogs](/es/docs/tooling/cog-packages#publishing) para conocer los
requisitos de autenticación y publicación.

## Archivos de configuración {#configuration-files}

- **`verum.toml`** — manifiesto del proyecto (consulta [verum.toml](/es/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — caché precompilada del núcleo de la biblioteca estándar.
- **`target/.verum-check-cache/v1.bin`** — caché incremental de comprobación de tipos.
- **`target/aot-object-cache/`** — caché de archivos objeto AOT.
- **`target/.verum_cache/closure-hashes/`** — caché de verificación de hashes de clausura.
- **`.verum/verify-cache`** — caché persistente de verificación SMT.

## Véase también {#see-also}

- **[Sistema de compilación](/es/docs/tooling/build-system)** — cómo las
  invocaciones alimentan el pipeline.
- **[Paquetes de cogs](/es/docs/tooling/cog-packages)** — flujos de
  `verum package`.
- **[Referencia → Comandos de la CLI](/es/docs/reference/cli-commands)** —
  referencia completa por comando con todos los indicadores.

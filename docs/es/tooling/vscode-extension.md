---
sidebar_position: 7
title: Extensión de VS Code
description: "Soporte del lenguaje Verum para Visual Studio Code: sintaxis, LSP, sugerencias integradas, depurador y panel de perfilado."
locale: "es"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/es/docs/tooling/vscode-extension"
---

# Extensión de VS Code {#vs-code-extension}

La extensión **Verum for VS Code** es la integración principal de IDE
para Verum. Es un envoltorio ligero de VS Code en torno a `verum lsp` y
`verum dap`; el trabajo pesado (análisis sintáctico, comprobación de tipos,
validación de refinamientos, análisis CBGR —referencias generacionales basadas en
capacidades— y verificación respaldada por SMT) ocurre en el binario `verum`. La
extensión aporta la superficie del editor: resaltado, fragmentos (snippets),
comandos, sugerencias integradas (inlay hints), acciones de código, el panel de
perfilado y la integración de depuración.

## Inicio rápido {#quick-start}

Crea un único archivo `.vr` en tu espacio de trabajo de VS Code para confirmar el resaltado, los tipos al pasar el cursor, las sugerencias integradas y la depuración con `verum run` / `verum dap` de extremo a extremo:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Instalación {#install}

### Desde el Marketplace {#from-the-marketplace}

Instala [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) desde Marketplace o ejecuta el siguiente comando en la terminal. Necesitas VS Code 1.150 o posterior.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Desde un archivo `.vsix` {#from-a-vsix-file}

En la vista Extensiones, abre el menú **…**, elige **Instalar desde VSIX…** y selecciona el archivo `verum-vscode-<version>.vsix` que descargaste.

La extensión requiere el binario `verum` en `$PATH` (o configurar
`verum.lsp.serverPath` con una ruta absoluta). Instale la cadena de herramientas
según [Instalación](/es/docs/getting-started/installation).

## Qué incluye {#what-ships-inside}

| Componente | Qué hace | Impulsado por |
|------------|----------|---------------|
| **Gramática TextMate** | Resaltado de sintaxis sin conexión completo respecto a la [especificación EBNF](../reference/grammar-ebnf.md): palabras clave, predicados de refinamiento, cadenas multilínea sin escape, literales etiquetados, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Resaltado semántico** | Adiciones impulsadas por LSP sobre TextMate: tipos de refinamiento frente a tipos regulares, niveles de referencia CBGR, identificadores de prueba, proveedores y consumidores de contextos. | `verum lsp` → `textDocument/semanticTokens` |
| **Fragmentos (snippets)** | Plantillas basadas en prefijos para `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, formas de refinamiento, literales etiquetados y bloques de prueba. | `snippets/verum.json` |
| **Diagnósticos** | Diagnósticos del compilador con versión para búferes abiertos; los resultados explícitos de refinamiento en el cursor tienen un estado de prueba independiente. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Acciones de código** | Promover `&T` → `&checked T`, insertar alternativa de comprobación en tiempo de ejecución, debilitar refinamiento y convertir a tipo sigma. | `textDocument/codeAction` |
| **Sugerencias integradas** | Tipos de refinamiento inferidos, parámetros genéricos inferidos y sugerencias de nivel CBGR. | `textDocument/inlayHint` |
| **Panel de perfilado** | Vista web que muestra métricas de verificación, CBGR y compilación, además de navegación por puntos críticos. | Solicitud personalizada `verum/getProfile` |
| **Adaptador de depuración** | Iniciar, avanzar paso a paso y gestionar puntos de interrupción mediante `verum dap` hablando DAP por stdio. | `verum dap --transport stdio` |
| **Proveedor de tareas** | `build` / `run` / `test` / `check` conectados a `verum` con el detector de problemas `$verum`. | API de tareas de VS Code |
| **Enlaces en terminal** | `file.vr:42:10` en cualquier terminal se convierte en un enlace clicable. | API de enlaces de terminal de VS Code |

## Activación {#activation}

La extensión se activa ante cualquiera de estos eventos:

- Abrir un archivo `.vr` (`onLanguage:verum`).
- Iniciar o resolver una sesión de depuración de `type: verum` (`onDebugResolve:verum`).
- Ejecutar o resolver una tarea de Verum (`onTaskType:verum`).

Al activarse, la extensión inicia:

```
${verum.lsp.serverPath} lsp --transport stdio
```

y mantiene vivo al cliente durante todo el ciclo de vida de la ventana. El primer
archivo `.vr` que abra se analiza como un módulo. Las ediciones posteriores producen
un análisis con versión; los tipos importados y los contratos de todo el proyecto
requieren una comprobación del proyecto.

## Exploración de arquitectura {#explore-architecture}

Abra **Verum: Show Architecture** para inspeccionar las declaraciones, los
requisitos explícitos de contexto, las importaciones y los diagnósticos del
archivo activo. El árbol utiliza la misma respuesta `verum/documentSnapshot` que
[Verum Studio](./studio.md), sin un segundo analizador sintáctico en la
extensión. Al seleccionar un elemento, se navega hasta su rango en el código fuente.

Una instantánea debe coincidir con la URI, la versión y el hash de origen del
búfer abierto. Editar, cerrar o cambiar de documento limpia las entradas
obsoletas; las respuestas tardías no pueden restaurarlas. Esta es una vista a
nivel de código fuente de Arquitectura como Tipo, no una prueba del comportamiento
en tiempo de ejecución ni un análisis completo entre módulos. Actualice el
binario `verum` junto con la extensión para disponer de este protocolo.

Las acciones de refinamiento en el cursor son explícitas y requieren el código
fuente guardado. Los resultados y las ediciones sugeridas se comprueban frente a
la revisión del documento antes de mostrarse o aplicarse. Los cuatro resultados de
validación son **válido**, **inválido**, **desconocido** y **no aplicable**; una
lista de diagnósticos vacía nunca se etiqueta como verificada. Consulte
[resultados de verificación](./lsp.md#analysis-revisions-and-verification-outcomes)
para conocer el límite exacto.

## Comandos {#commands}

Todos los comandos se encuentran bajo la categoría **`Verum`** (Ctrl/Cmd-Shift-P):

| Comando | Atajo predeterminado | Efecto |
|---------|----------------------|--------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Ejecuta `verum run <file>` como tarea de VS Code (añadiendo `-- <args>` cuando `verum.run.defaultArgs` no está vacío). |
| `Verum: Run Test` | — | Ejecuta `verum test --filter <fn>` cuando el cursor está sobre una declaración `fn`, o `verum test` en todo el proyecto (`verum test` descubre pruebas del proyecto y no recibe ningún argumento posicional `<file>`). |
| `Verum: Show Architecture` | — | Enfoca la vista del explorador `Verum Architecture` respaldada por `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Muestra el informe del análisis de escape CBGR para el sigilo `&` en el cursor enviando `editor.action.showHover` (el globo flotante muestra nivel, mutabilidad, veredicto de escape y disponibilidad de promoción). Emitido por la acción de código LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Solicita `verum/promoteToChecked` para actualizar `&T` → `&checked T` con un comentario de prueba. |
| `Verum: Show Quick Fixes` | — | Dispara acciones de corrección rápida del editor (incluidas alternativas de comprobación en tiempo de ejecución cuando la promoción del análisis de escape no está disponible). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Solicita `verum/inferRefinement` para el símbolo en el cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Solicita `verum/validateRefinement` para una validación explícita puntual del refinamiento en la posición del cursor. |
| `Verum: Profile Current File` | — | Solicita `verum/getProfile` para el archivo activo y rellena el panel de perfilado. |
| `Verum: Open Profile Dashboard` | — | Enfoca la vista web del explorador `Verum Profile`. |
| `Verum: Show CBGR Performance Profile` | — | Muestra el desglose de CBGR del perfil del archivo activo. |
| `Verum: Show Verification Timing Availability` | — | Informa si hay datos de tiempos de verificación por función disponibles para el archivo activo. |
| `Verum: Show Type Hierarchy` | — | Abre la vista LSP de jerarquía de tipos para el símbolo en el cursor. |
| `Verum: Find All References` | — | Abre la vista LSP de referencias para el símbolo en el cursor. |
| `Verum: Show Implementations` | — | Abre la vista LSP de implementaciones para el símbolo en el cursor. |
| `Verum: Restart Language Server` | — | Detiene y reinicia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Registra el estado actual del servidor en el canal de salida *Verum Language Server*. |
| `Verum: Format Document` | `Cmd+Shift+F` | Delega en `editor.action.formatDocument` mediante el formateador LSP. |

La verificación de contratos a nivel de función completa (`verum.verifyFunction`) no
está expuesta por el servidor de lenguaje; utilice `verum verify` desde la CLI
para obligaciones de prueba de función completa.

Los métodos JSON-RPC `verum/*` admitidos que respaldan la inspección del
lenguaje se comparten con Verum Studio; el servidor los enruta mediante
`LspService.build(...).custom_method(...)`. La capa SMT está aislada detrás de un
hilo dedicado del sistema operativo `verum-smt-worker` para que los futuros de
los manejadores sean `Send`; consulte
[LSP → Métodos JSON-RPC `verum/*` personalizados: arquitectura](/es/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
para ver la ruta completa de llamadas.

## Configuración {#configuration}

La extensión lee los ajustes bajo `verum.*`. Los valores predeterminados coinciden
con las recomendaciones de [CLI](/es/docs/tooling/cli) y
[LSP](/es/docs/tooling/lsp).

### LSP {#lsp}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.lsp.enable` | `true` | Interruptor maestro para el servidor de lenguaje de Verum. |
| `verum.lsp.serverPath` | `"verum"` | Ruta al ejecutable CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (< 100 ms de límite) / `thorough` (< 1 s) / `complete` (usa el tiempo límite configurado). |
| `verum.lsp.enableRefinementValidation` | `true` | Habilita la validación explícita de refinamientos en el cursor; los diagnósticos estándar del compilador permanecen independientes. |
| `verum.lsp.showCounterexamples` | `true` | Adjunta valores testigo concretos a los errores de refinamiento. |
| `verum.lsp.showInlayHints` | `true` | Muestra en línea los tipos inferidos y sugerencias integradas LSP estándar. |
| `verum.lsp.diagnosticDelay` | `200` ms | Retardo de estabilización (`0`–`2000` ms) antes de actualizar la vista de arquitectura tras una edición. |
| `verum.lsp.smtTimeout` | `50` ms | Tiempo límite de verificación por obligación (`10`–`1000` ms) para la validación en vivo en el cursor, reenviado a `verum lsp` (el tiempo límite en compilación es independiente; véase `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Almacena en caché los resultados del cursor por contenido fuente, posición, modo y configuración. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL de las entradas en caché (`60`–`3600` s). El servidor intercambia en caliente capacidad/TTL ante `workspace/didChangeConfiguration`, sin reinicio. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacidad de la caché (`100`–`10000`). Al reducir el tamaño, se desalojan las entradas más antiguas. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Número máximo de pasos de traza de ejecución (`1`–`20`) adjuntos a un contraejemplo. |
| `verum.lsp.showBreakingFixes` | `true` | Incluye correcciones rápidas que pueden romper llamadores existentes. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` vuelca el tráfico LSP al canal de salida. |

:::note{title="Ajustes de la extensión frente a opciones de inicialización del servidor LSP"}
`verum lsp` acepta claves adicionales en el lado del servidor dentro de
`initializationOptions` y `workspace/didChangeConfiguration` del LSP — incluidas
`verificationEngine` (`"auto"` / `"fast"` / `"balanced"` / `"thorough"` /
`"disabled"`), `verificationTimeout` (que acepta `smtTimeout` como alias),
`lint.{enabled, profile, binary}` y `fmt.{enabled, binary}` (véase
[LSP → Configuración](/es/docs/tooling/lsp#configuration)). El esquema actual de
la extensión de VS Code declara `verum.lsp.smtTimeout` arriba y no declara los
ajustes `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` ni `verum.fmt.*`; dentro de VS Code esas perillas del lado del
servidor permanecen en los valores predeterminados de `verum lsp`
(`verificationEngine: "auto"`, `lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Habilita estimaciones detalladas de CBGR desde el servidor de lenguaje (objetivo `< 15 ns` por comprobación). |
| `verum.cbgr.showOptimizationHints` | `false` | Sugerencias integradas opcionales en cada referencia `&` que sugieren promoción a `&checked T`. Desactivado por defecto; el globo flotante ya muestra esta información bajo demanda. |

### Verificación {#verification}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.verification.showCostWarnings` | `true` | Advierte cuando una única obligación supera el umbral de lentitud. |
| `verum.verification.slowThresholdMs` | `5000` | Umbral de verificación lenta (`100`–`60000` ms). |

### Lentes de código, ejecución, formateo y depuración {#code-lens-run-formatting-and-debug}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.codeLens.enable` | `true` | Activa o desactiva todas las lentes de código. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" encima de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" encima de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Recuento de referencias encima de símbolos de nivel superior. |
| `verum.run.defaultArgs` | `[]` | Argumentos de línea de comandos predeterminados pasados tras `--` por `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Habilita el formateo a través del servidor de lenguaje de Verum (use `editor.formatOnSave` para formatear al guardar). |
| `verum.semanticHighlighting.enable` | `true` | Usar tokens semánticos LSP encima de TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC —Verum Bytecode—, soporte completo de pasos y puntos de interrupción) o `aot` (LLVM, soporte reducido). |
| `verum.debug.dapServerPath` | `""` | Sobrescribe la ruta del servidor DAP; si está vacía, recurre a `verum.lsp.serverPath`. |

Los cambios en la configuración se reenvían en vivo mediante
`workspace/didChangeConfiguration`; ninguno de ellos requiere reiniciar.

## Modelo de resaltado de sintaxis {#syntax-highlighting-model}

La gramática es **dirigida por la gramática formal**: cada palabra clave, forma
literal y estructura de atributo en la [especificación EBNF](../reference/grammar-ebnf.md)
tiene su patrón TextMate correspondiente. Puntos clave:

- **Palabras clave**. Los cuatro niveles —reservadas (`let` / `fn` / `is`),
  primarias (`type` / `where` / `using`), flujo de control, asincronía, prueba y
  modificadores de propiedad (`ref` / `move`)— se reconocen exhaustivamente.
  Las declaraciones al estilo de Rust `struct` / `enum` / `trait` y las macros
  con `!` **no** forman parte de la sintaxis de Verum y no se resaltan como
  palabras clave de Verum.
- **Cadenas**. Comillas triples `"""..."""` (siempre sin escape y siempre
  multilínea), cadenas de bytes `b"..."`, interpoladas `f"..."` / `f"""..."""`
  (con ámbito interno para especificaciones de formato `{expr:format}`) y
  literales de carácter `'x'`.
- **Literales etiquetados**. `sql#"""..."""` y sus ~40 variantes con etiqueta de
  formato (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`,
  `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …) con ámbitos
  embebidos específicos de cada lenguaje cuando corresponde, además de interpolación
  `${expr}`.
- **Predicados de refinamiento**. La forma `{ self > 0 && self <= 100 }` después
  de una referencia de tipo se detecta heurísticamente y recibe el ámbito
  `meta.refinement.verum`, con `self` resaltado como variable del lenguaje.
- **Atributos**. `@derive(A, B)` resalta cada elemento derivado;
  `@verify(formal)` valida frente a las 13 estrategias de la gramática;
  `@name(args)` recibe ámbitos genéricos de parámetro y valor.
- **Sin `#[...]`**. Verum usa `@` exclusivamente; no existen atributos con
  almohadilla al estilo de Rust.
- **Sin macros `name!`**. Verum no tiene sintaxis de macros con signo de
  exclamación: todas las construcciones en tiempo de compilación usan `@`
  (`@derive`, `@const`, `@cfg`, `@sql_query` o `@my_macro` definido por el usuario).

## Hoja de referencia de fragmentos (snippets) {#snippets-cheatsheet}

Los prefijos más comunes:

| Prefijo | Se expande a |
|---------|--------------|
| `fn` | Definición de función |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Función con frontera de error tipada |
| `fn-using` | Función con cláusula `using [Context]` |
| `type` | Alias de tipo |
| `type-refined` | Tipo de refinamiento (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Tipo registro / tipo suma |
| `type-newtype` | Envoltorio opaco (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Formas `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Importaciones de módulos |
| `match-maybe` / `match-result` | Coincidencia de patrones sobre `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Bloques de manejo de errores |
| `defer` / `errdefer` | Limpieza ligada al ámbito |
| `async-fn` / `spawn` / `nursery` / `select` | Asincronía / concurrencia estructurada |
| `ref-checked` / `ref-unsafe` | Sigilos de nivel CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Construcciones de prueba |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Plantillas de literales etiquetados |
| `fstring` / `fstring-multi` / `raw-string` | Formas de literales de cadena |

## Depuración {#debugging}

La extensión incluye un tipo de configuración de depuración de VS Code `verum`.
Pulse F5 dentro de cualquier archivo `.vr` para iniciar la configuración
predeterminada:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` ejecuta el programa a través del intérprete de VBC con
soporte completo de DAP (avanzar entrando, avanzar saltando, puntos de
interrupción e inspección de variables). `tier: "aot"` enlaza código nativo y
expone un conjunto reducido de puntos de interrupción. La paleta de configuración
inicial ofrece tres plantillas: *Debug Current File*, *Debug with Arguments* y
*Debug (Stop on Entry)*.

## Tareas {#tasks}

La extensión registra un tipo de tarea `verum`. En `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

El detector de problemas `$verum` coincide con cabeceras de diagnóstico entre
corchetes de la forma `(error|warning|info)[A-Z\d+]: …` seguidas de
`--> file.vr:L:C`. Dado que la CLI actual de Verum formatea los códigos de
diagnóstico entre ángulos (por ejemplo `error<E400>: …`), la coincidencia de
salida de tareas solo captura líneas entre corchetes; use los diagnósticos LSP en
vivo en el panel Problemas o los enlaces clicables de terminal de la extensión
(`file.vr:L:C`) para saltar directamente a los errores de la CLI.

## Solución de problemas {#troubleshooting}

### La barra de estado muestra `Verum: Error` {#status-bar-shows-verum-error}

El servidor LSP no pudo iniciarse. Revise el canal de salida *Verum Language Server*
para ver el stderr real. Causas más probables:

- `verum` no está en `$PATH`: corrija `verum.lsp.serverPath`.
- La versión de `verum` es demasiado antigua para la gramática de su archivo:
  vuelva a descargar el binario desde [GitHub Releases](https://github.com/verum-lang/verum/releases)
  y reemplace `/usr/local/bin/verum`.
- La VPN corporativa reescribe certificados: no guarda relación; el LSP usa stdio.

### La validación de refinamientos en el cursor devuelve `unknown` u omite refinamientos complejos {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Cuando la validación en vivo en el cursor devuelva `unknown` para un refinamiento
complejo, suba `verum.lsp.validationMode` de `"quick"` (< 100 ms) a
`"thorough"` (< 1 s) o `"complete"`, y aumente `verum.lsp.smtTimeout`
(predeterminado `50` ms, hasta `1000` ms). En clientes LSP personalizados que
configuren `verificationEngine` directamente, tenga en cuenta que `"fast"` usa
un presupuesto reducido y `"disabled"` desactiva las consultas de trabajadores
(devolviendo siempre `unknown`). Para presupuestos completos del solucionador,
ejecute `verum verify` desde la CLI. Consulte
[Verificación / Enrutamiento SMT](/es/docs/verification/smt-routing).

### Las obligaciones de `@verify(formal)` agotan el tiempo de espera al escribir {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` tiene como valor predeterminado `quick` (presupuesto
≤ 100 ms). Para archivos activos en los que esté demostrando propiedades, súbalo
a `thorough`: acepta un techo de 1 s y reintenta con una táctica distinta. Para
presupuestos completos del solucionador, verifique en tiempo de compilación con
`verum check` en lugar de hacerlo al escribir.

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` solicita al compilador actualizar una
referencia CBGR al nivel de coste cero. Si el análisis de escape no puede
demostrar que la referencia es local a la pila, la promoción se rechaza. Use
`Verum: Show Quick Fixes` en su lugar para insertar una alternativa de
comprobación en tiempo de ejecución cuando haya una disponible para esa referencia.

## Véase también {#see-also}

- **[LSP](/es/docs/tooling/lsp)**: el conjunto de funciones a nivel de protocolo
  que expone la extensión.
- **[CLI](/es/docs/tooling/cli)**: los comandos invocados por las acciones de
  tarea, ejecución, prueba y depuración.
- **[Instalación](/es/docs/getting-started/installation)**: cómo instalar el
  binario `verum` que controla la extensión.
- **[Verum Studio](/es/docs/tooling/studio)**: espacio de trabajo gráfico que
  utiliza el servicio de lenguaje compartido.

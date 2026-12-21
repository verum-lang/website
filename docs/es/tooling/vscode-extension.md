---
sidebar_position: 7
title: Extensión de VS Code
description: "Soporte del lenguaje Verum para Visual Studio Code: sintaxis, LSP, sugerencias integradas, depurador y panel de perfilado."
locale: "es"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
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
- Abrir un espacio de trabajo que contenga `verum.toml` o cualquier archivo `.vr`.
- Iniciar una sesión de depuración de `type: verum`.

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
| `Verum: Run Current File` | `Cmd+Shift+R` | Ejecuta `verum run <file>` en una terminal del editor. |
| `Verum: Run Test` | — | Ejecuta `verum test <file> --filter <fn>` en la posición del cursor. |
| `Verum: Verify Function Contracts` | — | La verificación de contratos a nivel de función completa no está expuesta por el servidor de lenguaje; utilice el flujo de pruebas del compilador. |
| `Verum: Show Escape Analysis` | — | Muestra el informe del análisis de escape CBGR para el sigilo `&` en el cursor. Redirige a `editor.action.showHover`; el globo flotante ya contiene el Markdown estructurado (nivel, mutabilidad, veredicto de escape y disponibilidad de promoción). Emitido por la acción de código LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Solicita al servidor actualizar `&T` → `&checked T` con un comentario de prueba. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Envuelve en una alternativa en tiempo de ejecución cuando falla el análisis de escape. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Solicita al servidor una sugerencia de refinamiento para el símbolo en el cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Validación SMT puntual del refinamiento en la posición del cursor. |
| `Verum: Profile Current File` | — | Ejecuta el perfilado; los resultados rellenan el panel. |
| `Verum: Open Profile Dashboard` | — | Enfoca la vista web del panel del explorador. |
| `Verum: Restart Language Server` | — | Detiene y vuelve a iniciar `verum lsp`. |
| `Verum: Show Language Server Status` | — | Estado actual y recuento de fallos. |
| `Verum: Format Document` | `Cmd+Shift+F` | Delega en el formateador LSP. |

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
| `verum.lsp.enable` | `true` | Interruptor maestro. |
| `verum.lsp.serverPath` | `"verum"` | Ruta al binario `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (límite de 100 ms) / `thorough` (1 s) / `complete` (tiempo límite configurado). |
| `verum.lsp.enableRefinementValidation` | `true` | Habilita la validación explícita de refinamientos en el cursor; los diagnósticos estándar del compilador permanecen independientes. |
| `verum.lsp.showCounterexamples` | `true` | Adjunta valores testigo concretos a los errores de refinamiento. |
| `verum.lsp.showInlayHints` | `true` | Muestra en línea los tipos inferidos y los niveles CBGR. |
| `verum.lsp.diagnosticDelay` | `200` ms | Retardo de estabilización (debounce) para actualizar la vista de arquitectura tras una edición. |
| `verum.lsp.verificationEngine` | `"auto"` | Modo de verificación independiente del solucionador (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Los motores de verificación subyacentes son detalles internos del compilador. |
| `verum.lsp.verificationTimeout` | `50` ms | Tiempo límite de verificación por obligación para la validación en vivo en el cursor (el tiempo límite en compilación es independiente; véase `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Almacena en caché los resultados del cursor por contenido fuente, posición, modo y configuración. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL de las entradas en caché. El servidor intercambia en caliente capacidad/TTL ante `workspace/didChangeConfiguration`, sin reinicio. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacidad de la caché. Al reducir el tamaño, se desalojan las entradas más antiguas. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Número máximo de pasos de traza de ejecución adjuntos a un contraejemplo. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` vuelca el tráfico LSP al canal de salida. |

### CBGR {#cbgr}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Habilita el perfilado CBGR por desreferencia (objetivo `< 15 ns` por comprobación). |
| `verum.cbgr.showOptimizationHints` | `false` | Sugerencias integradas opcionales en cada referencia `&` — insignias compactas (`0ns` si es promovible, `~1.5ns` para CBGR de Nivel 0, nada en `&checked` / `&unsafe`). Se omiten en posiciones de tipo (`fn f(p: &T)`). Desactivado por defecto; el globo flotante ya muestra esta información bajo demanda. |

### Verificación {#verification}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.verification.showCostWarnings` | `true` | Advierte cuando una única obligación supera el umbral de lentitud. |
| `verum.verification.slowThresholdMs` | `5000` | Umbral de verificación lenta. |

### Integración de lint y formateo {#lint-and-formatting-integration}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.lint.enabled` | `true` | Ejecuta `verum lint` al publicar diagnósticos para búferes guardados. |
| `verum.lint.profile` | `null` | `--profile NAME` opcional reenviado a `verum lint`. |
| `verum.lint.binary` | `null` | Ruta al binario `verum` utilizado para el análisis lint (`null` se resuelve desde `PATH`). |
| `verum.fmt.enabled` | `true` | Usa `verum fmt` como fuente de verdad para `textDocument/formatting` (`false` recurre al formateador integrado del LSP). |
| `verum.fmt.binary` | `null` | Ruta al binario `verum` utilizado para el formateo (`null` se resuelve desde `PATH`). |

### Lentes de código, formateo y depuración {#code-lens-formatting-debug}

| Ajuste | Valor predeterminado | Significado |
|--------|----------------------|-------------|
| `verum.codeLens.enable` | `true` | Activa o desactiva todas las lentes de código. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" encima de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" encima de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Recuento de referencias encima de cada símbolo de nivel superior. |
| `verum.formatting.enable` | `true` | Formatear al guardar. |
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
  primarias (`type` / `where` / `using`), flujo de control, asincronía y prueba—
  se reconocen exhaustivamente. Las palabras al estilo de Rust `struct` /
  `enum` / `trait` / `impl` / `ref` / `move` / `drop` **no** forman parte de la
  sintaxis de Verum y no se resaltan.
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
| `sql` / `rx` / `json` / `html` / `url` / `date` | Plantillas de literales etiquetados |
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

El detector de problemas `$verum` analiza las salidas `error[V####]: …` /
`--> file.vr:L:C` y las muestra como diagnósticos en el panel Problemas.

## Solución de problemas {#troubleshooting}

### La barra de estado muestra `Verum: Error` {#status-bar-shows-verum-error}

El servidor LSP no pudo iniciarse. Revise el canal de salida *Verum Language Server*
para ver el stderr real. Causas más probables:

- `verum` no está en `$PATH`: corrija `verum.lsp.serverPath`.
- La versión de `verum` es demasiado antigua para la gramática de su archivo:
  vuelva a descargar el binario desde [GitHub Releases](https://github.com/verum-lang/verum/releases)
  y reemplace `/usr/local/bin/verum`.
- La VPN corporativa reescribe certificados: no guarda relación; el LSP usa stdio.

### `verum.lsp.verificationEngine` configurado como `fast` o `disabled` omite refinamientos complejos {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Es lo esperado: `fast` emplea un presupuesto de verificación reducido para
mantener baja la latencia interactiva, mientras que `disabled` desactiva las
consultas de refinamiento en el cursor (devolviendo `unknown`). Use `auto` o
`balanced` para la comprobación habitual de refinamientos, o `thorough` cuando
demuestre activamente obligaciones más complejas. Consulte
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
`Verum: Add Runtime Check (Result<T, E>)` en su lugar, que envuelve la
desreferencia en un resultado falible.

## Véase también {#see-also}

- **[LSP](/es/docs/tooling/lsp)**: el conjunto de funciones a nivel de protocolo
  que expone la extensión.
- **[CLI](/es/docs/tooling/cli)**: los comandos invocados por las acciones de
  tarea, ejecución, prueba y depuración.
- **[Instalación](/es/docs/getting-started/installation)**: cómo instalar el
  binario `verum` que controla la extensión.
- **[Verum Studio](/es/docs/tooling/studio)**: espacio de trabajo gráfico que
  utiliza el servicio de lenguaje compartido.

---
sidebar_position: 4
title: LSP
description: "Language Server Protocol 3.17 — diagnósticos, autocompletado, información al pasar el cursor, contraejemplos de refinamiento y sugerencias de CBGR."
locale: "es"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/es/docs/tooling/lsp"
---

# Servidor de lenguaje {#language-server}

`verum lsp` ejecuta un servidor de **Language Server Protocol 3.17** sobre
stdin/stdout por defecto, y también admite `--transport socket --port <PORT>`
(TCP en `127.0.0.1`) y `--transport pipe` (socket de dominio Unix
`/tmp/verum-lsp.sock` o canalización con nombre de Windows `\\.\pipe\verum-lsp`). Todos los editores principales pueden conectarse. El servidor comparte su
infraestructura de indexación con
[Studio](/es/docs/tooling/studio) y el REPL.

## Inicio rápido {#quick-start}

Abre este archivo autocontenido en cualquier editor compatible con LSP para inspeccionar signaturas de refinamiento al pasar el cursor, niveles de préstamo CBGR y diagnósticos en vivo de `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Verifique su configuración de LSP en 60 segundos {#verify-lsp-in-60-seconds}

1. **Confirme que el binario del servidor arranca:** ejecute `verum lsp --help` y verifique que su editor apunte al mismo ejecutable `verum` en `PATH` (utilice `verum doctor` para comprobar la disponibilidad de los metadatos de la biblioteca estándar).
2. **Compruebe el modo de transporte:** la mayoría de los editores lanzan `verum lsp` sobre stdio; para depuración remota o inspección manual, pase `--transport socket --port 9257` o `--transport pipe`.
3. **Inspeccione el ámbito del análisis en vivo:** pase el cursor sobre un símbolo del preludio (`List`, `Maybe`) o sobre una importación `mount core.*`. Si los diagnósticos informan de metadatos de la biblioteca estándar ausentes en un host independiente, verifique que el artefacto `.core_metadata` integrado en el binario de lanzamiento esté intacto.
4. **Haga coincidir el modo script frente al modo módulo:** los archivos sin encabezado `#!` ni `// /// script` usan sintaxis de módulo por defecto; abra los scripts de nivel superior con `languageId: "verum-script"` o añada un encabezado de script.
5. **Confirme las comprobaciones de todo el proyecto:** el LSP comprueba los búferes abiertos y las declaraciones de dependencias referenciadas para ofrecer respuesta de baja latencia; ejecute `verum check` o `verum verify` desde la CLI para la compilación completa del proyecto y la aceptación de contratos.

## Características {#features}

### Diagnósticos {#diagnostics}

Los documentos abiertos se analizan sintácticamente y se comprueban sus tipos frente a una generación de código fuente
del proyecto capturada. El servicio comparte la resolución de módulos candidatos, visibilidad de exportación,
resolución de importaciones y preparación de declaraciones con el compilador. Por lo tanto, los tipos del proyecto,
funciones, alias y reexportaciones alimentan los diagnósticos, el autocompletado de nombres importados,
la información al pasar el cursor y la navegación de definiciones desde el mismo registro de fuentes.

Los archivos fuente que comienzan con `#!` (tolerantes a BOM UTF-8) o con un
bloque de encabezado en línea `// /// script` se analizan como scripts. Sus
sentencias de nivel superior utilizan el ámbito de script del compilador, y los
diagnósticos conservan las posiciones originales del código fuente. Cuando un
bloque de encabezado `// /// script` ... `// ///` declara dependencias locales
`path` —ya sea en forma de matriz de tablas
(`dependencies = [{ name = "helper", path = "./helper" }]`) o en forma de tabla
(`[dependencies]` / `helper = { path = "./helper" }`)—, el servidor de lenguaje
extrae y resuelve esos módulos locales automáticamente para diagnósticos,
información al pasar el cursor, autocompletado e ir a definición sin requerir
un `verum.toml`. Los archivos sin cabecera de script utilizan la sintaxis de
módulos por defecto. Los clientes pueden abrir explícitamente una entrada con
`languageId: "verum-script"` para permitir sentencias de nivel superior, o
`"verum"` para preservar las declaraciones de código fuente. El modo pertenece
a ese documento, participa en la revisión del proyecto y sobrevive a las
ediciones incrementales. No autoriza la sintaxis de script en archivos
importados. Para cambiar el modo, cierre y vuelva a abrir el documento con el
identificador de lenguaje correspondiente. Studio expone esta política
compartida en sus opciones de ejecución.

Un manifiesto `Verum.toml` o `verum.toml` proporciona el nombre del cog y las dependencias de ruta
locales, y selecciona `src/` como raíz de fuentes cuando ese directorio existe.
Sin un manifiesto, el directorio del espacio de trabajo permanece como raíz de fuentes. Los búferes abiertos
anulan el contenido capturado en disco. Los cambios en el contenido efectivo de las dependencias recomprueban los consumidores abiertos,
incluidos los consumidores cuya versión de documento no haya cambiado. Abrir o cerrar
una fuente guardada sin cambios reutiliza el análisis de los demás documentos. Cerrar una
dependencia editada en la disposición de fuentes restaura su contenido en disco e invalida a los
consumidores cuando ese contenido difiere. Cerrar un archivo nunca guardado elimina sus
declaraciones de la generación. La reutilización se basa en los datos reales del módulo leídos por el
comprobador, incluidas búsquedas fallidas y alias. Las ediciones no relacionadas pueden conservar una
comprobación completada mientras avanzan su recibo de generación de proyecto. Las reexportaciones,
los cambios de declaración observados y las importaciones recién resolubles invalidan esa reutilización;
un escaneo del catálogo depende de forma conservadora del catálogo completo. Las notificaciones de observador de archivos y las solicitudes de análisis también
detectan fuentes y manifiestos modificados en disco.

Las entradas abiertas dentro del proyecto pero fuera de su raíz de fuentes configurada también
participan en el análisis. Su pertenencia de módulo relativa al proyecto y los
bytes exactos de su búfer entran en la misma generación de fuentes; el servicio no necesita
guardarlas primero ni buscar directorios adicionales. Estas entradas participan
mientras están abiertas. Las importaciones, los tipos y la navegación usan el mismo registro que las fuentes
regulares del proyecto. Dos archivos fuente que reclamen el mismo módulo se rechazan como
ambiguos; ninguno de los dos archivos anula al otro. El modo de script explícito no
elude esta regla ni permite que una entrada reemplace un módulo de biblioteca instalado.
La pertenencia del módulo se preserva cuando el espacio de nombres del proyecto está configurado. Los módulos
locales y de dependencias con el mismo sufijo mantienen identidades distintas; una
solicitud relativa ambigua debe cualificarse en lugar de seleccionar uno por
orden de registro.

Cada conjunto de diagnósticos publicado incluye su versión de documento; las solicitudes de instantánea
también devuelven un hash de generación de proyecto derivado de las fuentes efectivas, la configuración
del proyecto y la identidad de las bibliotecas. Las versiones de documento y las encarnaciones de reapertura
siguen siendo guardias de publicación separados. Las generaciones de diagnóstico obsoletas no pueden reemplazar
los resultados actuales. `verum/getProfile` informa las comprobaciones de proyecto completadas en
`compilationMetrics.projectChecks`, de modo que la reutilización de documentos sin cambios es observable. Las posiciones usan columnas UTF-16 de LSP, incluidos caracteres fuera del
BMP y finales de línea CRLF. Sin una raíz de espacio de trabajo, el análisis permanece
local al módulo.

La CLI de lanzamiento suministra sus metadatos de tipos integrados de la biblioteca estándar a este
servicio. Las importaciones de biblioteca usan la proyección de exportación de módulos y el comprobador de tipos del
compilador, incluida la propiedad de declaración, visibilidad pública, constantes y valores
estáticos. Las instantáneas incluyen `library_metadata.sha256`; la identidad del artefacto también
participa en el hash de generación del proyecto. Los símbolos de biblioteca sin texto fuente
proporcionan información de tipos sin una ubicación de navegación inventada.

Los hosts independientes pueden suministrar el artefacto `.core_metadata` coincidente de la versión.
Sin él, `analysis_scope` informa análisis con *builtins*. Los cogs binarios instalados desde el
registro no son cargados por el servicio del editor. La inicialización de protocolos generales (*blanket*) únicamente
desde código fuente sigue siendo responsabilidad del compilador. Una lista vacía de diagnósticos cubre los
cuerpos de módulos abiertos y las declaraciones de dependencias
disponibles, no cada cuerpo de dependencia ni los contratos de todo el proyecto. Utilice el comprobador de
proyectos de la CLI para la aceptación de compilación. El análisis estático opcional (*lint*) en disco se ejecuta solo cuando el origen
guardado coincide con el búfer; la validación de refinamientos en el cursor es una solicitud separada.

Los rangos de diagnóstico pertenecen al archivo y revisión de código fuente que los produjeron.
Los errores descubiertos al importar una dependencia se publican para esa dependencia,
incluidos los archivos cerrados; las respuestas de extracción de diagnósticos (*diagnostic pull*) los incluyen como informes de documento
relacionados. Las instantáneas de documento los exponen en `dependency_diagnostics`, con la
URI de origen y SHA-256, por separado de los diagnósticos para el búfer actual.
Las columnas Unicode usan coordenadas UTF-16 de LSP.

Las solicitudes `verum/documentSnapshot` y `verum/projectSnapshot` exponen estas
mismas declaraciones, enlaces resueltos, hashes de fuente, revisión de proyecto e incidencias de
captura a Studio, la vista Architecture de VS Code y herramientas de agentes revisadas. La captura
de fuentes está acotada a 4,096 archivos, 512 KiB por archivo y 64 MiB en total; exceder un
límite informa análisis no disponible en lugar de conservar una generación anterior.
Pueden suministrarse directorios explícitos de bibliotecas fuente mediante el mapa de inicio
`initializationOptions.libraryRoots` de nombre de cog a raíz de fuentes absoluta.
La selección personalizada de características de compilación, los `mount` relativos a archivo y la carga de archivos binarios
siguen siendo responsabilidades de compilación del compilador.

### Árbol sintáctico sin pérdidas del IDE {#lossless-ide-syntax-tree}

Los documentos abiertos se analizan mediante la canalización de árbol sintáctico
incremental sin pérdidas (`LosslessParser` / `EventBasedParser` con `AstSink`),
preservando el texto fuente literal de ida y vuelta junto con el AST semántico
utilizado para diagnósticos, navegación y refactorización.

Las declaraciones de protocolo en todas sus grafías superficiales —`protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` y
`unsafe type ... is protocol`— delegan directamente en la gramática canónica del
compilador en lugar de un analizador reducido separado. Tanto el árbol sintáctico
concreto sin pérdidas como el portador canónico de protocolo `TypeDecl` reducido
conservan la identidad exacta de `FileId`, intervalos exactos a nivel de byte,
atributos externos precedentes contiguos (como `@cfg` y `@deprecated`),
modificadores de visibilidad (incluido `public(in ...)` restringido), parámetros
genéricos, restricciones `extends`, cláusulas `where` y `where meta`, tipos y
constantes asociados, y firmas de métodos de contexto. Cuando se ejecuta la
recuperación sintáctica dentro de una declaración de protocolo mal formada, cada
diagnóstico recuperado del analizador se emite en el intervalo exacto del token
infractor.

### Navegación de código {#code-navigation}

- **Ir a definición / declaración / definición de tipo / implementación.**
- **Buscar referencias** — incluidas las expediciones de métodos de protocolo.
  Para una función montada (`mount`), el servidor sigue la declaración a través de archivos
  abiertos, incluidas llamadas mediante un alias de importación. Un enlace local con el
  mismo nombre pertenece a una declaración diferente.
- **Símbolos del documento** — árbol plegable de elementos de nivel superior.
- **Símbolos del espacio de trabajo** — búsqueda difusa a través de cogs.
- **Resaltado y enlaces de documento** — resaltado del mismo símbolo y enlaces
  clicables de `mount`.
- **Rangos de selección y plegado** — expansión/contracción de selección
  consciente de la sintaxis y plegado de código.
- **Jerarquía de llamadas** — quién llama a esta función y a quién llama ella.
- **Jerarquía de tipos** — quién implementa este protocolo y quién extiende aquel otro.
- **Lentes de código y valores de depuración en línea** — puntos de entrada
  ejecutables e inspección de valores del depurador.

### Edición {#editing}

- **Autocompletado** — sensible al contexto, métodos de protocolo tras `.`,
  completado de patrones en `match`, elementos de módulo tras `mount`.
  Los argumentos de atributos con un conjunto finito de valores permitidos emiten fragmentos de selección LSP:
  escribir `@inline(` ofrece `always | never | hint | release` en línea; `@repr(` ofrece `C | packed | transparent | cache_optimal`; `@optimize(` ofrece `none | size | speed | balanced`; `@device(` ofrece `cpu | gpu`.
- **Ayuda de signatura** — sugerencias de argumentos en vivo mientras escribe una llamada.
- **Información al pasar el cursor (*hover*)** — tipo completo, refinamientos, contratos, atributos, comentarios
  de documentación y propiedades **efectivas** calculadas (p. ej., «promovido a
  `&checked`»).
- **Sugerencias integradas (*inlay hints*)**:
  - Tipos inferidos en enlaces `let`.
  - Nivel de CBGR (`&T` → `&checked T` tras promoción).
  - Bits de capacidad (`Database with [Read]`).
  - Cláusulas de contexto `using [...]` (cuando son implícitas).
  - Predicados de refinamiento (cuando se infieren).
- **Renombrar** — consciente de símbolos, respeta la visibilidad.
  Para funciones montadas, abra los archivos importadores antes de renombrar la
  declaración. Si el grafo del proyecto identifica un importador cerrado, el
  servidor rechaza el renombrado para evitar una edición parcial. También rechaza
  ediciones ambiguas y cambios que sobrescribirían un alias de importación local.
- **Acciones de código**:
  - Autoimportación.
  - Derivar métodos de protocolo faltantes.
  - Añadir anotación `@verify(...)`.
  - Dividir / fusionar ramas de `match`.
  - Promover a `&checked` donde la demostración tenga éxito.
  - Convertir `if let` a `match`.
  - Expandir macros en línea.
  - «Extraer función» con propagación automática de `using [...]`.

### Formateo {#formatting}

- **Formateo de archivo completo, de rango y al escribir** (activado con `}`,
  `;`, `\n` y `>` para tuberías `|>`) mediante `verum fmt` (con respaldo
  integrado en el LSP cuando `fmt.enabled` es `false`).
- Configurable mediante `[fmt]` (o `[format]`) en `verum.toml` o `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refactorización {#refactoring}

- **Extraer función / variable.**
- **Integrar en línea (*inline*) función / variable.**
- **Convertir forma de refinamiento** — en línea ↔ nivel de tipo ↔
  cláusula `requires` simple.
- **Elevar / hundir (*lift / sink*)** — mover un enlace hacia arriba o abajo en la estructura de bloques.
- **Desazucarar** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Tokens semánticos {#semantic-tokens}

Resaltado de sintaxis de grano fino basado en análisis estático:

- Distingue variables **sin usar** / mutadas / movidas.
- Colorea de forma distinta las **referencias portadoras de capacidades**.
- Indica rutas de código **verificadas** frente a no verificadas.
- Tono diferente para funciones **puras** frente a funciones que usan contextos o producen efectos secundarios.

## Configuración {#configuration}

El servidor respeta cada parámetro de configuración que el cliente envía mediante
`initializationOptions` (al iniciar) **y** mediante
`workspace/didChangeConfiguration` (en vivo, sin reiniciar). Los objetos
anidados `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
enviados mediante `workspace/didChangeConfiguration` se aplanan sobre las mismas
claves `LspConfig` que se muestran a continuación.

### Claves de `initializationOptions` {#initializationoptions-keys}

| Clave | Tipo | Valor por defecto | Propósito |
|-------|------|-------------------|-----------|
| `enableRefinementValidation` | bool | `true` | Interruptor maestro para diagnósticos de refinamiento. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Plazo por llamada: 100 ms, 1 s o el `verificationTimeout` configurado. |
| `showCounterexamples` | bool | `true` | Incluir contraejemplos concretos en los diagnósticos. |
| `maxCounterexampleTraces` | int | `5` | Límite de pasos de traza de ejecución en un contraejemplo. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Estrategia de verificación independiente del solucionador para la validación de refinamientos en el cursor (`"disabled"` desactiva las consultas del trabajador y devuelve `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Tiempo límite de verificación por consulta para la validación en vivo en el cursor (también admite el alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Almacenar en caché las consultas de verificación para que los refinamientos sin cambios no se reejecuten. |
| `cacheTtlSeconds` | int | `300` | Tiempo de vida (TTL) de entrada en caché. |
| `cacheMaxEntries` | int | `1000` | Capacidad de la caché. Al reducirse, se expulsan las entradas más antiguas. |
| `cbgrEnableProfiling` | bool | `false` | Activar la instrumentación de perfilado en tiempo de ejecución de CBGR. |
| `cbgrShowOptimizationHints` | bool | `false` | Sugerencias integradas opcionales de CBGR (insignias `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Publicar diagnósticos cuando una función tarda en verificarse. |
| `verificationSlowThresholdMs` | int | `5000` | Umbral por encima del cual una función cuenta como «lenta». |
| `lint.enabled` | bool | `true` | Ejecutar `verum lint` en documentos guardados durante la publicación de diagnósticos (alias plano: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | `--profile NAME` opcional reenviado a `verum lint` (alias plano: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Ruta explícita al binario `verum` para análisis lint (`null` usa `PATH`; alias plano: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Enrutar `textDocument/formatting` a través de `verum fmt` (`false` recurre al formateador integrado del LSP; alias plano: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Ruta explícita al binario `verum` para formateo (`null` usa `PATH`; alias plano: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Mapa de inicio opcional de nombre de cog a directorio raíz de fuentes absoluto para bibliotecas fuente. |

El servidor aplica estas claves una vez en el momento de `initialize` y las reaplica
cada vez que recibe `workspace/didChangeConfiguration`. La caché
se redimensiona en el sitio (`resize`): las entradas activas sobreviven cuando la nueva capacidad
lo permite. Tenga en cuenta que `verum_lsp` lee su configuración desde
`initializationOptions` y `workspace/didChangeConfiguration` de LSP, no desde
una sección `[lsp]` en `verum.toml`.

### Anulaciones en el lado del editor (VS Code) {#editor-side-overrides-vs-code}

La extensión de VS Code aporta estos ajustes `verum.*` en `settings.json`
y reenvía sus claves orientadas al servidor al iniciar y ante cambios de
configuración en vivo:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Esquema de VS Code frente a opciones completas de inicialización del LSP"}
`verum.lsp.smtTimeout` se reenvía como `smtTimeout` (que `verum lsp` acepta
junto con `verificationTimeout`). Las claves adicionales del lado del servidor
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` y
`libraryRoots` son aceptadas directamente por `verum lsp` mediante
`initializationOptions` de LSP (por ejemplo, en Neovim o clientes LSP
personalizados) en lugar de declararse como ajustes en el manifiesto de la
extensión de VS Code.
:::

### Métodos JSON-RPC personalizados `verum/*` — arquitectura {#custom-verum-json-rpc-methods-architecture}

Los métodos `verum/*` soportados se listan en [Extensiones LSP personalizadas](#custom-lsp-extensions). Su ruta de llamada es:

1. El cliente envía `verum/validateRefinement` (o similar) sobre el
   transporte stdio / TCP / pipe.
2. El enrutador LSP despacha al método asíncrono `handle_*` correspondiente,
   registrado mediante la cadena estándar de métodos personalizados.
3. Los manejadores de refinamiento capturan el documento abierto y analizan ese código fuente exacto.
   La validación envía trabajo SMT a un hilo dedicado `verum-smt-worker`. Una respuesta
   se rechaza si el documento fue modificado, cerrado o reabierto durante el análisis.
4. El hilo trabajador posee exclusivamente el contexto del adaptador del solucionador; devuelve
   `SmtCheckResult` mediante un `tokio.sync.oneshot`. Solo tipos `Send`
   cruzan la frontera de `await`.
5. `getEscapeAnalysis` y `getProfile` no tocan la capa SMT: se ejecutan directamente en
   el contexto asíncrono del manejador.

Superficies complementarias en el lado del cliente:

- `verum.showEscapeAnalysis` (comando de VS Code) reposiciona el cursor
  e invoca `editor.action.showHover`: la ventana emergente ya
  contiene el markdown completo de CBGR que devolvió el servidor.
- Las correcciones rápidas / promoción a `&checked` también están disponibles mediante el
  estándar `textDocument/codeAction`, que el LSP ya enruta.
- Los comandos CLI `verum profile` / `verum verify --profile` siguen siendo
  los puntos de entrada no interactivos.

## Integración con editores {#editor-integration}

### VS Code {#vs-code}

Instala [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) desde Marketplace o ejecuta el siguiente comando en la terminal. Necesitas VS Code 1.150 o posterior.

```bash
code --install-extension MaximSereda.verum-vscode
```

Características exclusivas de la extensión de VS Code:

- Explorador de contraejemplos en línea.
- Lente de código (*code lens*) «Ejecutar prueba en el cursor».
- Validación explícita de refinamiento en el cursor con resultados inconcluyentes diferenciados.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### IDEs de JetBrains {#jetbrains-ides}

Instale el complemento **Verum** desde el mercado de extensiones. Registra un
cliente LSP nativo y expone las correcciones rápidas específicas de Verum en el
menú de intenciones de IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / cualquier editor compatible con LSP {#kate-sublime-any-lsp-capable-editor}

Configuración LSP genérica: comando `verum lsp`, marcador de raíz `verum.toml`,
tipo de archivo `.vr`.

## Extensiones LSP personalizadas {#custom-lsp-extensions}

Más allá del estándar LSP 3.17, el servidor de Verum enruta estos métodos JSON-RPC:

| Método                       | Propósito                                                                                                   |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Devuelve el texto fuente incrustado de la biblioteca estándar para una URI de módulo `core.*` (usado para ir a la definición dentro de stdlib). |
| `verum/validateRefinement`   | Valida el refinamiento en una posición del cursor; devuelve `{ status, valid, diagnostics, performance_ms }` con contraejemplos y ediciones de corrección rápida. |
| `verum/promoteToChecked`     | Actualiza `&T` → `&checked T` con comentario de prueba; devuelve los `TextEdit` a aplicar.                  |
| `verum/inferRefinement`      | Infiere el tipo de refinamiento más estricto para un símbolo a partir de sus usos; devuelve `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | Informe de análisis de escape de CBGR para el sigilo de referencia bajo el cursor; devuelve `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Devuelve el resumen en caché de compilación / perfilado de CBGR por documento utilizado por la vista web del panel. |
| `verum/documentSnapshot`     | Devuelve `verum-document-analysis/1` para un documento abierto (hash de fuente, versión, diagnósticos, declaraciones, contextos, `mount`s, diagnósticos de dependencias). |
| `verum/documentEvidence`     | Devuelve evidencia estructurada de verificación y análisis para una instantánea de documento abierto.       |
| `verum/projectSnapshot`      | Devuelve `verum-project-analysis/1` a través de documentos abiertos y dependencias fuente (`coverage: "open-documents-and-source-dependencies"`), incluida la topología de importaciones y metadatos de bibliotecas. |
| `verum/checkSnapshot`        | Comprueba un documento abierto (ruta en caliente) o un borrador fuente alternativo transitorio restaurando el búfer abierto al retornar. |

Estos métodos se registran mediante la cadena de métodos personalizados del
servicio LSP. La sesión del adaptador SMT que impulsa los métodos de refinamiento
se ejecuta en un hilo del sistema operativo dedicado (`verum-smt-worker`),
aislado del entorno de ejecución asíncrono, de modo que los futuros que cruzan el
límite `Send` nunca capturan tipos de enlace del adaptador que no sean `Send`.

## Revisiones de análisis y resultados de verificación {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` acepta `{ textDocument: { uri }, version }` y devuelve
`verum-document-analysis/1`: el hash de fuente exacto, versión, diagnósticos del compilador,
rangos de declaración, requisitos de contexto y `mount`s. Una versión discordante se
rechaza con `ContentModified`. `verum/documentEvidence` inspecciona evidencia
estructurada de una instantánea de documento abierto, y `verum/checkSnapshot`
comprueba el búfer abierto en caliente o un borrador fuente transitorio
restaurando el búfer abierto al salir. `verum/projectSnapshot` devuelve
`verum-project-analysis/1` a través de documentos abiertos y dependencias fuente
con `coverage: "open-documents-and-source-dependencies"`; no es una prueba de
todo el proyecto. [Studio](./studio.md) y la [extensión de VS Code](./vscode-extension.md)
consumen estas proyecciones compartidas.

Los métodos de refinamiento utilizan campos en `snake_case`: `text_document`, `include_proof`,
`inferred_type` y `performance_ms`. El documento debe estar abierto en la sesión LSP.
`verum/validateRefinement` informa uno de:

| Estado | Significado |
|--------|-------------|
| `valid` | La obligación de refinamiento seleccionada fue descargada. |
| `invalid` | Se encontró un contraejemplo para esa obligación. |
| `unknown` | La validación estaba desactivada, no era soportada por el trabajador seleccionado, agotó el tiempo límite o resultó inconcluyente. |
| `not_applicable` | No se encontró ninguna obligación de refinamiento soportada en el cursor. |

El campo de compatibilidad `valid` es verdadero únicamente para el estado `valid`. Una obligación
ausente, un resultado faltante o un agotamiento de tiempo nunca debe presentarse como una demostración.
Las cachés de validación están ligadas al contenido del código fuente, la posición del cursor, el modo y la
configuración. Los resultados inconcluyentes no se almacenan en caché. Configurar
`verificationEngine` como `"disabled"` produce `unknown` en lugar de afirmar
validez. Esta operación en el cursor no establece la corrección de toda la función ni de todo el proyecto;
utilice los comandos de verificación para esas obligaciones.

## Rendimiento {#performance}

El servidor de lenguaje combina tres mecanismos incrementales para mantener la
edición ágil en espacios de trabajo grandes:

- **Huellas de interfaz de declaración frente a cuerpo**: cada módulo calcula un
  hash insensible a intervalos de sus declaraciones exportadas por separado de
  los cuerpos de las funciones. Las ediciones que afectan solo al cuerpo en una
  dependencia reutilizan los resultados de comprobación de tipos en caché para
  consumidores sin cambios y actualizan los intervalos de definición en el sitio
  sin volver a comprobar tipos de módulos dependientes; los cambios de firma o
  exportación vuelven a comprobar los consumidores afectados.
- **Trabajador de verificación diferido**: el hilo dedicado en segundo plano
  para verificación se inicia de forma diferida en la primera solicitud de
  validación de refinamientos en lugar de durante el arranque del servidor, lo
  que mantiene bajo el tiempo de arranque en frío en la edición habitual. Las
  consultas de refinamiento respetan los plazos por llamada y reutilizan los
  resultados en caché ante código fuente y configuración idénticos; un plazo
  vencido nunca cuenta como una verificación exitosa.
- **`CoreMetadataIndex` `VRMETA2` fragmentado**: los metadatos de tipos de la
  biblioteca estándar se cargan desde un archivo complementario `VRMETA2`
  fragmentado que decodifica inicialmente solo el directorio de módulos (sin
  copia para metadatos incrustados de lanzamiento) y decodifica fragmentos
  individuales de módulos de stdlib bajo demanda a medida que las importaciones
  los referencian.

## Registro y diagnósticos {#logging-and-diagnostics}

Dado que `stdout` y `stderr` transportan el flujo JSON-RPC de LSP en modo stdio,
`verum lsp` añade los registros de traza del servidor a `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

También puede establecer el nivel de traza LSP del editor en `"verbose"` para
inspeccionar los mensajes JSON-RPC, tiempos de solicitud, tasas de acierto de
caché y decisiones del trabajador de verificación directamente en el panel de
salida de su editor.

## Robustez frente a entradas adversas {#robustness-against-adversarial-input}

El LSP se ejecuta en el proceso del editor o como un subproceso de servidor de larga
duración; un pánico en cualquier manejador de solicitudes mata la conexión del servidor de lenguaje
y fuerza un reinicio manual. El LSP de Verum mantiene un contrato estricto de
**cero pánicos ante cualquier entrada**: cada punto de entrada que ingiere
texto de documento arbitrario y una posición del cursor debe terminar
sin fallar, incluso con:

- **Cursores UTF-8 multibyte** — acentos combinados (`U+0301`),
  puntos de código del plano suplementario de 4 bytes (`U+1F980`), identificadores
  CJK (`测试`, `函数`), letras griegas / cirílicas / hebreas / árabes en posición
  de identificador o comentario.  La posición del cursor transportada por LSP
  puede caer dentro de una secuencia multibyte (redondeo de columnas UTF-16 ↔ UTF-8);
  el servidor ajusta al límite de carácter anterior más cercano
  en lugar de entrar en pánico al rebanar (*slice*).
- **Delimitadores desbalanceados** (p. ej. `((((((`, `}}}}}}`,
  intercalados `({[<({[<({[<`).
- **Tokens truncados** — cada palabra clave y forma estructural cortada
  a mitad de palabra.
- **Entradas estructurales patológicas** — genéricos anidados a 256 niveles de profundidad,
  `match` de 1000 ramas, cadena de métodos de 1000 pasos, 256 atributos `@inline`
  apilados, documentos de una sola línea de 64 KB o de 100 000 líneas en blanco.
- **Secuencias de escape mal formadas** en literales de cadena y carácter,
  incluidas formas sin terminar.
- **Bytes NUL** en mitad del código fuente.

Las primitivas de texto seguras para UTF-8 del servidor residen en
`verum_common::text_utf8` y se comparten entre LSP, REPL,
diagnósticos y el desensamblador de bytecode:

- `clamp_to_char_boundary(text, byte_offset)` — redondea un desplazamiento en bytes
  HACIA ABAJO hasta el límite de carácter anterior más cercano.
- `safe_prefix(text, byte_offset)` — reemplazo seguro para UTF-8 de `&text[..n]`.
- `truncate_chars(text, max_chars)` — truncamiento por conteo de caracteres
  (para fragmentos de vista previa en diagnósticos).
- `find_word_bounds(text, byte_offset, is_word_char)` — devuelve
  los límites de bytes de inicio/fin de palabra en límites de carácter; usado por
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Las primitivas no realizan asignaciones en la ruta crítica, solo usan la biblioteca estándar
(`is_char_boundary` / `char_indices`), y se ejecutan en
`O(longitud-del-prefijo)` — la misma cota que el código ad hoc defectuoso
que reemplazan.

## Véase también {#see-also}

- **[CLI](/es/docs/tooling/cli)** — subcomando `verum lsp`.
- **[Studio](/es/docs/tooling/studio)** — espacio de trabajo gráfico que utiliza el mismo servicio de lenguaje.
- **[REPL](/es/docs/tooling/repl)** — modo interactivo orientado a líneas.
- **[Instalación](/es/docs/getting-started/installation)** — configuración del
  editor.

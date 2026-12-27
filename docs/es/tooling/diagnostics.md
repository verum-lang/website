---
sidebar_position: 8
title: Diagnóstico de fallos
description: "Cómo la cadena de herramientas de Verum captura los pánicos y las señales fatales, y cómo inspeccionar los informes de fallo estructurados que genera."
locale: "es"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/es/docs/tooling/diagnostics"
---

# Diagnóstico de fallos {#crash-diagnostics}

El binario `verum` instala un informador de fallos (*crash reporter*) al iniciar el proceso. Cada
pánico y cada señal fatal (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` en Unix; `SetUnhandledExceptionFilter` en Windows) genera
un informe estructurado en disco con:

- el comando ejecutado por el usuario, su directorio de trabajo actual (`cwd`) y una vista filtrada del
  entorno del proceso (con las claves que parecen secretos censuradas);
- la identidad de compilación congelada: versión de `verum`, SHA de Git,
  perfil de compilación, tripleta de destino y `rustc --version`;
- la fase del compilador en la que ocurrió el fallo, mediante un
  **rastro de migas de pan** (*breadcrumb trail*) RAII mantenido por el pipeline;
- una traza de pila (*backtrace*) de Rust, que se resuelve a `archivo:línea` cuando el binario
  se distribuye con tablas de líneas DWARF (véase [perfiles](#debug-info-profile)).

Los metadatos de compilación provienen del ejecutable que instala el informador. La
CLI de `verum` y su comando `lsp` utilizan la misma identidad integrada, incluyendo
la revisión de Git y el estado modificado (*dirty*), las tripletas de destino y de host de compilación, la versión del compilador,
el perfil de compilación y la marca de tiempo. Un archivo fuente sin metadatos de Git informa
`unknown` para la revisión y el estado modificado.

Los informes se almacenan en `~/.verum/crashes/` como un par coincidente `.log` (para lectura humana)
y `.json` (con versión de esquema). El informador conserva los últimos 50
por defecto y rota los más antiguos eliminándolos.

El subcomando `verum diagnose` es la interfaz orientada al usuario para el
almacén de informes: listar, mostrar, sanear, empaquetar y enviar.

## Inicio rápido {#quick-start}

Construya un `PanicReport` estructurado con `Location` y metadatos de hilo desde
`core.diagnostics` e inspeccione su contexto formateado `file:line:column`:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Estructura de los informes {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← legible por humanos
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← estructurado (esquema v1)
```

Los nombres de archivo se ordenan cronológicamente (fecha ISO-8601 con `-` en lugar de
`:` para portabilidad entre sistemas de archivos).

### Ejemplo de `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Ejemplo de `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Migas de pan (*breadcrumbs*) {#breadcrumbs}

El pipeline instrumenta sus fases principales con migas de pan RAII: el
rastro de nombres de fase y detalles por fase que preceden al fallo.
Fases típicas:

| Fase | Cuándo |
|------|--------|
| `compiler.run_native_compilation` | Controlador de compilación AOT |
| `compiler.phase.stdlib_loading` | Biblioteca estándar integrada |
| `compiler.phase.project_modules` | Módulos hermanos |
| `compiler.phase.load_source` / `.parse` | Front-end |
| `compiler.phase.type_check` | Inferencia de tipos |
| `compiler.phase.verify` | Refinamiento / SMT |
| `compiler.phase.cbgr_analysis` | Análisis de niveles de CBGR |
| `compiler.phase.ffi_validation` | Comprobaciones de frontera FFI |
| `compiler.phase.rayon_fence` | Espera de trabajadores de rayon antes de LLVM |
| `compiler.phase.generate_native` | Generación de código LLVM |
| `compiler.codegen.vbc_to_llvm` | Descenso interno de VBC → LLVM |
| `compiler.phase.interpret` | Nivel 0 (intérprete de VBC) |

El código de terceros que integra `verum_compiler` / `verum_vbc` puede
registrar sus propias migas de pan adquiriendo un guardia de ámbito desde
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API del crate de Rust del compilador). El
guardia se desapila automáticamente al salir del ámbito, por lo que una miga de pan
no puede sobrevivir al trabajo que la rodea.

El rastro está acotado (64 entradas) y se refleja en una
instantánea entre hilos para que el manejador de señales pueda incluirlo incluso
cuando el TLS del hilo afectado es inaccesible.

## Datos sensibles {#sensitive-data}

El informador es conservador respecto a lo que captura:

- `argv`, `cwd` y los detalles de las migas de pan se **conservan literalmente**
  en el informe en disco. Están destinados al desarrollador que ejecutó
  la compilación; el informe es local y no se sube automáticamente.
- Las variables de entorno se filtran. Solo sobreviven `VERUM_*`, `RUST*`,
  `CARGO*` y una lista blanca seleccionada (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*`, etc.). Cualquier variable cuyo nombre
  contenga `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` o `PASSPHRASE` se
  reemplaza por `<redacted>` incluso si el nombre en sí está en la lista blanca.

Al compartir un informe externamente, utilice `--scrub-paths` para reemplazar
`$HOME` por `~` y el nombre de usuario actual por `<user>` en la
salida emitida. Los originales en disco no se modifican.

## El comando `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Lista los informes recientes en `~/.verum/crashes/`, primero los más nuevos, con un
resumen de una línea para cada uno (tipo, mensaje, compilación, última fase conocida).

```bash
verum diagnose list                # últimos 20
verum diagnose list --limit 50     # ampliar la ventana
```

### `show` {#show}

Imprime el informe completo en la salida estándar (`stdout`). Por defecto muestra el más reciente.

```bash
verum diagnose show                                # .log más reciente
verum diagnose show path/to/report.log
verum diagnose show --json                         # formato estructurado
verum diagnose show --scrub-paths                  # salida segura para compartir
```

### `bundle` {#bundle}

Empaqueta los informes recientes (tanto el `.log` como el `.json`) en un único
`.tar.gz` adecuado para adjuntar a una incidencia. Un archivo README dentro del
archivo comprimido explica dónde subirlo.

```bash
verum diagnose bundle                              # últimos 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # sanear cada archivo del paquete
```

`--scrub-paths` reescribe cada archivo empaquetado; los originales en
`~/.verum/crashes` permanecen intactos.

### `submit` {#submit}

Abre una nueva incidencia en GitHub a través de la CLI `gh`. Las rutas siempre se sanean
antes de subirlas; se imprime la ruta del `.tar.gz` para que el usuario lo adjunte
manualmente (la CLI `gh` no acepta adjuntos al crear una
incidencia).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # imprime la invocación de gh
```

Requiere `gh auth login`.

### `env` {#env}

Imprime la instantánea del entorno de compilación/host que el informador capturó
al instalarse — útil para diagnosticar preguntas del tipo «qué `verum` estoy ejecutando»
sin necesidad de que ocurra un fallo.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Elimina todos los informes en `~/.verum/crashes/`.

```bash
verum diagnose clean          # solicita confirmación
verum diagnose clean --yes    # sin confirmación interactiva
```

## Perfil de información de depuración {#debug-info-profile}

El perfil principal `[profile.release]` permanece sin símbolos (*stripped*) por tamaño de binario y
estabilidad en tiempo de ejecución (mantener DWARF en *release* reintroduce una condición de carrera
de registro de pasadas de LLVM en macOS; véase la nota siguiente). Un perfil dedicado
conserva las tablas de líneas para que las trazas de pila de los informes de fallo se resuelvan a
`archivo:línea`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Esto produce `target/release-debug-tables/verum` más un paquete externo
`.dSYM` (macOS) o `.dwp` (Linux) junto al binario. El tamaño principal del
binario no cambia; los datos adicionales residen en el paquete, que
el crate `backtrace` consulta automáticamente al resolver los marcos de pila.

Distribuya la compilación con `debug-tables` a los usuarios que estén clasificando un error
reportado; mantenga la compilación `release` principal en las rutas de producción. **No**
incorpore `debug = "line-tables-only"` en `[profile.release]`: las
pasadas adicionales del emisor DWARF amplían la superficie de inicialización perezosa que compite con
las rutas de activación de los trabajadores de rayon, reintroduciendo una tasa de ~70 % de SIGSEGV en el
paso de generación de código `phase_generate_native`.

## Encadenamiento de su propio *hook* de pánico {#chaining-your-own-panic-hook}

`crash.install` se encadena al *hook* que estuviera configurado antes que él. Si
necesita métricas de pánico personalizadas además del informe de fallo,
instale primero su propio *hook* y luego llame a
`verum_error.crash.install(...)` — el informador de fallos delegará
en el *hook* instalado previamente antes de realizar su propio trabajo.

La CLI de Verum en sí **no** instala el `PanicLogger` estándar
de `verum_error.panic_handler` por defecto. Las pruebas de rendimiento mostraron que
el *hook* adicional desestabilizaba de forma medible las compilaciones *release* en la
ruta de carrera de generación de código; el informe estructurado producido por el informador de
fallos ya contiene todo lo que `PanicLogger` registraría,
además del rastro de migas de pan y la instantánea del entorno.

## Advertencias sobre seguridad de señales {#signal-safety-caveats}

El informador es seguro para señales asíncronas bajo el mejor esfuerzo (*best-effort*), no estrictamente. Sus características:

- se instala en una pila de señales alternativa (`sigaltstack`) para que un desbordamiento
  de pila siga alcanzando al manejador;
- crea previamente el directorio de informes en el momento de la instalación;
- utiliza el crate `backtrace` para capturar marcos desde la ruta de señal
  (decisión pragmática: no es estrictamente seguro para señales, pero funciona en la práctica para
  herramientas de desarrollo);
- vuelve a lanzar la señal original tras escribir el informe para que el
  núcleo del sistema siga generando un volcado de memoria (*core dump*) si `ulimit -c` lo permite.

Un fallo grave puede dejar envenenado el asignador global; en ese caso,
la escritura del JSON puede fallar y solo sobrevive el breve aviso en stderr.
Ese aviso aún incluye el ID del informe para que una ejecución posterior pueda
correlacionar ambos eventos.

## Configuración {#configuration}

Todo lo anterior está controlado por
`verum_error.crash.CrashReporterConfig`:

| Campo | Valor por defecto | Qué controla |
|-------|-------------------|--------------|
| `app_name` | `"verum"` | Cadena de marca literal que aparece en cinco lugares: la cabecera del registro `=== {Titlecased} crash report ===` (la primera letra se convierte automáticamente a mayúscula inicial), la línea `Build: {app_name} {ver} (...)` del informe legible, el campo `app_name` del bloque `environment` del sobre JSON, el prefijo en stderr `{app_name}: internal compiler error...`, y la sugerencia `` run `{app_name} diagnose bundle` `` mostrada tras un fallo. Quienes integren el compilador sobrescriben esto para cambiar la marca en todas las superficies desde un único lugar. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Reflejado en `EnvSnapshot.verum_version` (se mantiene bajo ese nombre por estabilidad del esquema) y mostrado en la línea `Build` del informe legible. |
| `build` | `BuildIdentity::default()` | Perfil, destino, host de compilación, versión del compilador, revisión de Git, estado modificado y marca de tiempo del ejecutable integrador. Los campos no especificados indican `not supplied`; la CLI pasa su propia identidad integrada. |
| `report_dir` | `None` | Sin definir significa `default_report_dir()`: `~/.verum/crashes/` cuando `HOME` (o `USERPROFILE`) se resuelve, y `$TMPDIR/verum-crashes` cuando no lo hace — un contenedor de CI sin interfaz (*headless*) utiliza la segunda opción. Se crea en el momento de la instalación para que el manejador de señales no tenga que hacerlo. |
| `retention` | `50` | Los informes más antiguos se rotan tras cada escritura exitosa: el rotador elimina primero los más antiguos por `mtime`. |
| `capture_backtrace` | `true` | También fuerza `RUST_BACKTRACE=1` para que el simbolizador capture marcos incluso si el usuario no ha definido la variable de entorno. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` en una pila de señales alternativa mediante `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Establézcalo en `false` si un proceso anfitrión gestiona su propio manejador. |
| `redact_sensitive_env` | `true` | Cuando es `true`, las variables de entorno cuyo nombre coincide con `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (subcadena sin distinción de mayúsculas/minúsculas) se muestran como `<redacted>` incluso cuando superan la lista de permitidas. Establézcalo en `false` solo en entornos de desarrollo donde necesite el entorno sin filtrar. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Se muestra literalmente bajo la línea «Please file an issue at:» al producirse un fallo. Los integradores apuntan esto a su propio sistema de seguimiento. |

Las herramientas derivadas que integren el compilador deben instalarse con un
`app_name` + `issue_tracker_url` apropiados para ellas, de modo que sus superficies
de fallo dirijan a los usuarios al sistema de seguimiento de errores correcto. El valor `app_name` fluye
a través de todas las superficies de presentación orientadas al usuario —cabecera del registro, línea de compilación,
sobre JSON, marca en stderr, sugerencia de `diagnose bundle`—, por lo que una única
sobrescritura adapta la marca de todo el informador sin tocar ningún código de
renderizado:

En la práctica, un integrador construye un `CrashReporterConfig`,
establece `app_name` e `issue_tracker_url` a sus propios identificadores, proporciona
su `BuildIdentity` integrado a través de `build` y llama a
`verum_error.crash.install(cfg)`. La biblioteca de manejo de errores no deriva
la identidad de la aplicación de su propia compilación ni de variables de entorno en
tiempo de ejecución.

La cabecera pone en mayúscula inicial la primera letra, por lo que `myapp` se muestra como
`Myapp`. El valor en minúsculas de `app_name` se utiliza literalmente en el
prefijo de stderr y en la sugerencia de `diagnose bundle`, siguiendo la
convención de consola de nombres de herramientas en minúsculas.

## Opciones de configuración de renderizado {#render-configuration-knobs}

Los integradores que controlan `verum_diagnostics::Renderer` directamente
regulan la forma de la salida mediante `RenderConfig`. Cada campo documentado
es respetado por el consumidor (sin defensas inertes):

| Campo                | Valor por defecto | Qué controla                                           |
|----------------------|-------------------|--------------------------------------------------------|
| `colors`             | `true`  | Códigos de escape ANSI alrededor de la severidad / tramos (*spans*). |
| `context_lines`      | `2`     | Líneas mostradas por encima y por debajo de cada línea etiquetada. |
| `show_line_numbers`  | `true`  | Cuando es `false`, el margen izquierdo se rellena con espacios del mismo ancho para que la alineación de la barra vertical permanezca coherente para analizadores posteriores. |
| `max_line_width`     | `120`   | Limita el renderizado de líneas de código fuente. Las líneas más largas que el límite se muestran con un sufijo de puntos suspensivos (recorte por conteo de caracteres seguro para UTF-8). `0` desactiva el truncamiento. Acota el tamaño del diagnóstico en cargas de trabajo con código minificado. |
| `show_source`        | `true`  | Interruptor maestro del bloque de fragmento de archivo. |
| `show_suggestions`   | `true`  | Activa o desactiva las sugerencias de corrección en línea. |
| `show_doc_urls`      | `true`  | Activa o desactiva los pies de página con URL `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Glifos de dibujo de cajas + flechas frente a alternativa ASCII. |
| `terminal_width`     | `80`    | Espejo de lectura mediante `Renderer::terminal_width()`. El renderizador en sí no realiza ajuste de línea suave (*soft-wrap*) (los terminales ya lo hacen); el valor se expone para que compositores externos (servidores LSP que empaquetan en JSON-RPC, formateadores de CI) puedan consultar la configuración establecida. |
| `relative_paths`     | `false` | Cuando es `true`, la cabecera del fragmento de archivo elimina el prefijo del `cwd` de las rutas absolutas. Recurre a la ruta original ante cualquier fallo (error de consulta de `cwd`, distinto punto de montaje del sistema de archivos, o ruta que no es hija del `cwd`). |

## Véase también {#see-also}

- **[Referencia → Comandos CLI — `verum diagnose`](/es/docs/reference/cli-commands#verum-diagnose)** — referencia completa de indicadores.
- **[Guías → Solución de problemas](/es/docs/guides/troubleshooting)** — recetas de errores comunes.
- **[Comunidad → Contribuir](/es/docs/community/contributing)** — cómo reportar un error del compilador.

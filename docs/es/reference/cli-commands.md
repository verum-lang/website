---
sidebar_position: 5
title: Comandos de la CLI
description: "Documentación de Verum: Comandos de la CLI."
locale: "es"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/es/docs/reference/cli-commands"
---

# Comandos de la CLI {#cli-commands}

Referencia completa del comando `verum`. Para una introducción orientada al uso, consulte
**[Herramientas → CLI](/es/docs/tooling/cli)**.

## Proyecto {#project}

### `verum new <name>` {#verum-new}

Crea un nuevo proyecto de Verum.

Opciones:
- `-p, --profile <application|systems|research>` — perfil de lenguaje que controla las características disponibles.
- `-t, --template <binary|library|web-api|cli-app>` — plantilla de proyecto a generar (predeterminado `binary`).
- `--lib` — crea un proyecto de biblioteca (abreviatura de `--template library`).
- `--vcs <git|none>` — sistema de control de versiones a inicializar (predeterminado `git`).
- `--path <DIR>` — crea el proyecto en un directorio personalizado en lugar de `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Inicializa un proyecto de Verum en el directorio actual.

Opciones:
- `-p, --profile <application|systems|research>` (obligatorio) — perfil de lenguaje que controla las características disponibles.
- `-t, --template <binary|library|web-api|cli-app>` — plantilla de proyecto a generar (predeterminado `binary`).
- `--lib` — crea un proyecto de biblioteca (abreviatura de `--template library`).
- `--force` — sobrescribe un `verum.toml` existente.
- `--name <NAME>` — anula el nombre del proyecto (predeterminado: nombre del directorio actual).

### `verum deps add <name>` {#verum-deps-add}

Agrega una dependencia. Opciones:
- `--version <version>` — fija la versión.
- `--dev` — dependencia exclusiva de desarrollo.
- `--build` — dependencia exclusiva de compilación.

### `verum deps remove <name>` {#verum-deps-remove}

Elimina una dependencia.

Opciones: `--dev`, `--build` — elimina de la sección de desarrollo o compilación.

### `verum deps update [<package>]` {#verum-deps-update}

Actualiza dependencias (todas o una específica).

### `verum deps list` {#verum-deps-list}

Opciones:
- `--tree` — muestra en formato de árbol.

## Compilación y ejecución {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` compila un proyecto o un archivo `.vr` individual. Omite `PATH` para compilar el proyecto actual.

Opciones:
- `--profile <NAME>` — nombre del perfil de compilación.
- `--refs <managed|checked|mixed>` — modo de seguridad de referencias (`managed`, `checked` o `mixed`).
- `--release` — selecciona el mismo perfil que `--profile release`. El perfil predeterminado de los proyectos es `dev`.
- `--target <triple>` — compilación cruzada (*cross-compile*).
- `--target-cpu <CPU>` — Selecciona el modelo de CPU de destino. Para una placa AVR, elige el modelo del microcontrolador instalado, por ejemplo `atmega328p`.
- `--target-features <FEATURES>` — Separa las funciones por comas sin espacios y añade `+` o `-` para activarlas o desactivarlas. Usa `=` si el valor empieza por un signo menos. Estas dos opciones sustituyen `[llvm].target_cpu` y `[llvm].target_features` de forma independiente.
- `--features <list>` — habilita características (*features*).
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — trabajos en paralelo.
- `--timings` — informe de tiempos por fase.
- `--verify <strategy>` — anula la estrategia de verificación
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — imprime la telemetría de enrutamiento de verificación tras la compilación.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Genera un archivo objeto reubicable (`.o`) sin enlazar. Es incompatible con `--emit-asm`, `--emit-llvm`, `--emit-bc` y `--emit-vbc`.
- `--emit-asm` — Genera código ensamblador (`.s`) para el destino elegido sin enlazar.
- `-o <FILE>` / `--output <FILE>` — Especifica el archivo de salida solo con `--emit-obj` o `--emit-asm`. Usa una ruta distinta de la de entrada. Las rutas relativas parten del directorio desde el que ejecutas el comando.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — subsistema PE de Windows (`console` por defecto o `gui`; se ignora en destinos que no sean Windows).
- `--keep-temps` — conserva los artefactos intermedios.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Para exigir documentación de la API pública y detectar incoherencias antes de generar código, compile el proyecto o un archivo `.vr` con estas opciones.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Código | Regla de compilación | Por defecto | Cómo corregirlo |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Añada una descripción `///` antes de la declaración pública. |
| `DOC002` | `doc_integrity` | `-W` | Un enlace como `[Type](#Type)` debe señalar una sola declaración visible del mismo módulo. |
| `DOC003` | `doc_integrity` | `-W` | Después de `@param`, indique el nombre declarado del parámetro y su descripción en la misma línea. Use una sola entrada por parámetro. |
| `DOC004` | `missing_param_docs` | `-A` | Añada `@param value descripción` para cada parámetro con nombre. Use el nombre de la firma. |
| `DOC005` | `doc_integrity` | `-W` | Corrija la sintaxis del bloque `verum,check`. El analizador omite los ejemplos `verum` ordinarios. |
| `DOC006` | `doc_integrity` | `-W` | Asigne a cada declaración pública un ancla única en la documentación. |

`-A` desactiva la regla, `-W` emite un aviso y `-D` y `-F` detienen la compilación si hay infracciones. Prevalece la opción más estricta. `-D warnings` convierte los avisos en errores sin activar las reglas con `-A`.

### `verum run [FILE]` {#verum-run-file}

Ejecuta un archivo `.vr` individual (intérprete por defecto), un directorio de
proyecto (`[codegen].tier`, por defecto `aot`) o `-` para ejecutar un script
desde la entrada estándar.

Opciones:
- `-e, --eval <EXPR>` — evalúa código o una expresión de Verum en memoria (las
  expresiones puras se imprimen automáticamente; los scripts con múltiples
  sentencias se ejecutan tal cual).
- `--interp` — ejecuta mediante el intérprete VBC Tier 0 (anula el nivel del proyecto).
- `--aot` — compila a binario nativo con LLVM AOT y ejecuta; mutuamente excluyente con `--interp`.
- `--tier <interpret|aot>` — selector explícito del nivel de ejecución que anula `[codegen].tier`.
- `-r, --release` — aplica los ajustes de `release` sin cambiar el nivel de ejecución seleccionado. El valor explícito de `[profile].opt-level` en el script tiene prioridad.
- `--timings` — muestra en `stderr` el modo de ejecución efectivo y la duración, incluso si se usa la caché. Con AOT la medición termina antes de iniciar el programa nativo.
  Vuelve a ejecutar `verum run --interp --timings .` en la raíz del proyecto. `ProjectCachedVbc`
  indica que el intérprete reutilizó el bytecode de la caché. `ProjectInterpreter` indica que Verum
  volvió a compilar el proyecto.
  En la máquina virtual, `stderr` también muestra `Baseline JIT` seguido de JSON, incluso con bytecode en caché. `policy` indica el permiso, `code_bytes` cuenta los bytes generados y `returned` cuenta los retornos lógicos a la máquina virtual, incluidas las salidas normales de bucles.
- `--allow <SCOPE>` (repetible) — concede un permiso de script (`<kind>[=<targets>]`,
  p. ej. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — concede todos los tipos de permisos de script sin restricciones; mutuamente excluyente con `--deny-all`.
- `--deny-all` — revoca todos los permisos del script, incluidos los del frontmatter; mutuamente excluyente con `--allow-all`.
- `--stdin-filepath PATH` — resuelve la entrada estándar (`-`) interpretada como este archivo de proyecto
  sin escribirlo en disco, incluidas sus importaciones del proyecto.
- `--stdin-mode source|script` — política de análisis sintáctico para esa entrada por stdin. `source`
  conserva las declaraciones de módulo y encabezados de script; `script` también permite sentencias sueltas
  de nivel superior. Requiere `--stdin-filepath`; omitir el modo conserva el comportamiento predeterminado
  de scripting por stdin de la CLI. Los archivos importados conservan su modo declarado en el código fuente.
- Los argumentos posteriores a `--` se reenvían al programa.
- `--runtime-report FILE` — escribe errores de CBGR acotados, mediciones de despacho de métodos VBC
  y resultados de tareas asíncronas; requiere `--interp` y un archivo fuente, stdin (`-`) o expresión
  (`-e`), no una ejecución de proyecto. La salida debe ser un archivo nuevo; se rechazan los archivos
  existentes y enlaces simbólicos.
- `--runtime-run-id ID` — identidad de invocación opcional para `--runtime-report`;
  en caso contrario se genera un UUID. Acepta de 1 a 128 letras ASCII, dígitos, `-`, `_` o `.`.

El informe de ejecución identifica por separado los bytes de código fuente enviados y el código
fuente preparado por la CLI. Para `-e`, el código fuente enviado es la sentencia `print` generada.
Un rechazo del compilador deja las observaciones no disponibles; terminar el proceso puede
dejar un informe incompleto. Los consumidores deben comprobar el esquema, la identidad de ejecución y el hash
del código fuente antes de utilizarlo. Consulte [observaciones en tiempo de ejecución de Studio](../tooling/studio.md#inspect-runtime-diagnostics)
para conocer los límites de captura y la navegación por el código fuente. Las observaciones en tiempo de ejecución no demuestran
la seguridad de memoria para rutas no ejecutadas.

### `verum check [PATH]` {#verum-check-path}

Solo comprobación de tipos.

Opciones:
- `--workspace` — comprueba cada miembro del espacio de trabajo (*workspace*).
- `--parse-only` — se detiene explícitamente tras la comprobación sintáctica.
- `--script` — permite sentencias de nivel superior en el archivo de entrada seleccionado; no puede
  usarse para un proyecto ni con `--workspace`.

La comprobación ordinaria realiza el análisis de tipos. Los comentarios del ejecutor de pruebas como `@skip`,
`@test: parser` o `@expect` no alteran la comprobación del compilador.

Las comprobaciones limpias de proyecto (`0` errores) se almacenan en caché en disco en
`target/.verum-check-cache/v1.bin` (`CheckCache`), indexadas mediante una huella BLAKE3 del
proyecto que cubre la identidad del binario del compilador, la identidad resuelta de la biblioteca
estándar y sus anulaciones, las opciones de destino/cfg/verificación/lenguaje, los bytes del
manifiesto y cada entrada ordenada `(module_path, physical_path, content_blake3)` en los cogs del
proyecto y de dependencias por ruta local. Las ejecuciones fallidas nunca se almacenan en caché;
las ejecuciones limpias con advertencias reproducen los diagnósticos serializados exactos en los
aciertos en caliente. Establezca `VERUM_NO_CHECK_CACHE=1` para omitir la caché.

### `verum test` {#verum-test}

Descubre funciones `@test`, `@property` y `@test_case` en `tests/` y `core-tests/`
y las ejecuta sobre el archivo precompilado embebido de la biblioteca estándar
del binario (`runtime.vbca` y `runtime.core_metadata`), sin requerir un
directorio fuente `core/` adyacente. El nivel se controla mediante `--interp` / `--aot` (predeterminado:
AOT; las pruebas basadas en propiedades siempre pasan por el intérprete independientemente del parámetro
— consulte **[Herramientas → Pruebas de propiedades](/es/docs/tooling/property-testing)**).

Solo se busca también en `../core-tests/` si el paquete se llama `core` y está en un directorio `core/` que contiene `mod.vr`.

Filtrado:
- `--filter <STR>` — coincidencia por subcadena en el nombre de la prueba.
- `--exact` — exige coincidencia exacta en lugar de subcadena.
- `--skip <PATTERN>` — excluye las pruebas cuyo nombre contiene `PATTERN`; repetible.
- `--include-ignored` — ejecuta todas las pruebas, incluidas las marcadas con `@ignore`.
- `--ignored` — ejecuta ÚNICAMENTE las pruebas marcadas con `@ignore`.
- `--list` — imprime las pruebas descubiertas y sale sin ejecutarlas.

Nivel:
- `--interp` — intérprete de Nivel 0. Si se seleccionan varios archivos de pruebas, Verum normalmente inicia un proceso por archivo.
- `--aot` — binario nativo de Nivel 1 por prueba (predeterminado).
- `--tier interpret|aot` — lo mismo, en formato largo.

Tiempo de ejecución:
- `--release`.
- `--nocapture` — no suprime stdout/stderr.
- `--test-threads <N>` — Las ejecuciones que usan el mismo directorio de estado comparten dos plazas entre `--interp` y `--aot`. Use `--test-threads 1` para ejecutar la suite en serie.
- `--coverage` — habilita la instrumentación de cobertura con contadores de entrada por función en los binarios de prueba AOT (sin exportación de perfiles a herramientas externas).

Salida:
- `--format pretty|terse|json|junit|tap|sarif` (predeterminado `pretty`).
  `json` es NDJSON (un evento por prueba más un resumen). `junit`, `tap`
  y `sarif` suprimen el preámbulo y emiten un único documento analizable
  para su ingesta en CI.

### `verum bench` {#verum-bench}

Descubre funciones `@bench` y mide el tiempo por función utilizando
muestreo dirigido por presupuesto de tiempo (convención Criterion).

Filtrado:
- `--filter <STR>`.

Nivel:
- `--interp` / `--aot` / `--tier interpret|aot` — predeterminado AOT.
  El intérprete se ejecuta en el propio proceso (no requiere `fn main()`); AOT sintetiza
  un binario controlador por cada función `@bench`.

Muestreo:
- `--warm-up-time <SECS>` (predeterminado `3.0`).
- `--measurement-time <SECS>` (predeterminado `5.0`).
- `--min-samples <N>` (predeterminado `10`).
- `--max-samples <N>` (predeterminado `100`).
- `--sample-size <N>` — número fijo de iteraciones (anula el presupuesto de tiempo).

Salida:
- `--format table|json|csv|markdown` (predeterminado `table`).
  Estadísticas reportadas: mediana, media, desviación estándar (`stddev`), MAD, intervalo de confianza bootstrap al 95 %,
  recuento de valores atípicos de Tukey 1,5×IQR.

Líneas base (*baselines*):
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — compara la ejecución actual frente a la línea base guardada.
- `--noise-threshold <PCT>` (predeterminado `2.0`) — porcentaje por debajo del cual
  una regresión se clasifica como ruido.

### `verum fmt` {#verum-fmt}

Opciones:
- `--check` — devuelve error si no está formateado (modo CI).
- `--stdin` — lee el código fuente desde la entrada estándar y escribe la salida formateada en stdout.
- `--stdin-filename <PATH>` — nombre de archivo usado para diagnósticos al leer desde `--stdin`.
- `--threads <N>` — número de hilos de trabajo para formateo de múltiples archivos.
- `--on-parse-error <MODE>` — comportamiento cuando un archivo falla al analizarse sintácticamente (`fallback`, `skip` o `error`; predeterminado `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

El conjunto de análisis estático de Verum. Configurable mediante el bloque `[lint]`
en `verum.toml`; consulte **[Referencia → Configuración de lint](/es/docs/reference/lint-configuration)**
para ver el esquema completo (severidad por regla, perfiles, anulaciones por archivo,
estratificación arquitectónica, convenciones de nomenclatura, además de bloques de políticas de refinamiento /
capacidades / contextos / nivel de CBGR / verificación exclusivos de Verum).

Opciones (que amplían `--fix` / `--deny-warnings`):

- `--fix` — aplica correcciones automáticas cuando están disponibles.
- `--deny-warnings` — cada advertencia se convierte en error (compuerta de CI).
- `--profile <NAME>` — aplica `[lint.profiles.<NAME>]`. Seleccionable
  también mediante la variable de entorno `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — imprime la documentación de la regla, ejemplos de
  infracciones y la corrección recomendada.
- `--open` — abre la página de documentación en línea de la regla en el
  navegador del sistema (requiere `--explain <RULE>`).
- `--inspect` — inspecciona las fuentes guardadas del espacio de trabajo y emite
  un informe JSON vinculado a la revisión con ediciones revisadas (mutuamente
  excluyente con las opciones estándar de lint).
- `--list-rules` — lista cada regla conocida junto con su categoría y severidad
  predeterminada.
- `--validate-config` — ejecuta solo el validador del cargador de configuración;
  sale con 0 / distinto de cero. Útil en hooks de `pre-commit`.
- `--since <GIT_REF>` — analiza solo los archivos modificados desde la referencia
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — informa en este nivel o superior
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (predeterminado) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — vuelve a ejecutar el linter ante cambios en archivos. Se ejecuta un escaneo inicial y luego
  el observador agrupa los eventos del sistema de archivos (300 ms) y vuelve a ejecutar la
  canalización. Las líneas de estado (`Watching for changes`, `change detected`)
  se envían a stderr.
- `--watch-clear` — como `--watch`, pero limpia la pantalla antes de
  cada reejecución (ANSI `2J` + inicio de cursor).
- `--threads <N>` — número de trabajadores `rayon` para la fase por archivo.
  `0` = secuencial (ayuda de depuración). Por defecto equivale al número de CPU lógicas.
- `--no-cache` — omite la caché de resúmenes por archivo en esta ejecución
  (también `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — vacía `target/lint-cache/` y sale. Idempotente.
- `--baseline <FILE>` — lee un conjunto de supresiones previamente registrado; los problemas en vivo
  que coincidan con una entrada se silencian (con una línea de recuento).
- `--write-baseline` — guarda una instantánea del conjunto de problemas de la ejecución actual en
  `.verum/lint-baseline.json` (o en la ruta pasada mediante `--baseline`)
  y sale con 0 sin importar la cantidad de problemas.
- `--no-baseline` — deshabilita la lectura de línea base incluso cuando existe
  un archivo en la ruta predeterminada.
- `--max-warnings <N>` — falla la ejecución si las advertencias superan `N`
  (sustituye a `--deny-warnings` cuando ambos están presentes; `N=0` es
  idéntico a `--deny-warnings`).
- `--new-only-since <GIT_REF>` — como `--since`, pero además
  filtra los problemas que ya estaban presentes en `<GIT_REF>` —
  muestra solo los problemas introducidos por la rama actual (mutuamente
  excluyente con `--since`).
- `--list-groups` — lista cada grupo de lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) y las reglas que contiene cada uno.

Las anulaciones de severidad por regla para `verum lint` se configuran en
`[lint.severity]` en `verum.toml` o con atributos `@allow` / `@warn` / `@deny`
en el código fuente; las opciones `-D` / `-W` / `-A` / `-F` se aplican a los
lints del compilador de `verum build` en lugar de a `verum lint`.

#### Orden de salida con `--format json` {#output-ordering-with-format-json}

Cuando `--format json` está activo Y ninguno de `--baseline` /
`--write-baseline` / `--fix` está establecido, `verum lint` se ejecuta en
**modo de flujo continuo (*streaming*)**: los diagnósticos de cada archivo se envían a stdout tan
pronto como termina la fase por archivo correspondiente. El orden es
no determinista (según finalización de los hilos trabajadores). La identidad estable en el esquema
es `(rule, file, line, column)`; los consumidores que requieran una lista ordenada
ordenan posteriormente por esas claves. Otros formatos (`pretty` /
`human` / `sarif` / `tap` / `gha`) y las rutas con línea base / `--fix` almacenan en búfer
en un único bloque con el orden establecido.

### `verum doc` {#verum-doc}

Ejecute el comando desde la raíz del proyecto. El generador lee el resumen del módulo en `//!` y las descripciones en `///` o `@doc` de `src/**/*.vr`. No lee archivos `.md` independientes.

- `--format <html|markdown|md|json>` — El índice de la API pública y las páginas de módulos se guardan en `target/doc`. El índice es `index.html` por defecto, `index.md` para ambas opciones de Markdown o `index.json` para JSON.
- `--document-private-items` — Incluye las declaraciones privadas y guarda el resultado por separado en `target/doc-private`. Publique solo el directorio de la API pública.
- `--open` — Abre el índice tras una generación correcta.
- `--no-deps` — Limita la exportación al proyecto actual, como ocurre por defecto.

Los problemas de documentación generan diagnósticos. Si falla el análisis sintáctico del código fuente, se conservan páginas parciales (`"partial": true` en JSON) y el código de salida es distinto de cero. El generador no comprueba los tipos ni ejecuta los ejemplos. Las anotaciones indican qué verificación se solicitó. El resultado de la prueba se obtiene por separado.

### `verum doc-render` {#verum-doc-render}

El generador automático de artículos de documentación — renderiza un corpus de
documentos `.vr` con referencias cruzadas (teoremas, citas) en un único
artefacto publicable. Subcomandos:

- `render` — renderiza el corpus como un único documento.
- `graph` — exporta el grafo de citas (citante → citado).
- `check-refs` — audita las referencias cruzadas rotas y **sale con código distinto de cero** ante
  cualquier cita suelta (apto para CI).

Opciones comunes: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Opciones:
- `--all` — limpia también las cachés, no solo `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Observa cambios en el código fuente y recompila un proyecto (`build`, `test`,
`run`) o vuelve a ejecutar un script `.vr` independiente. `COMMAND` toma por
defecto `build`. Los argumentos posteriores a `--` se reenvían al script observado.

Opciones:
- `--clear` — limpia la terminal antes de cada ejecución.
- `--aot` — compila y ejecuta el script observado con Tier 1 AOT en lugar del intérprete.

## Verificación {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Ejecuta la canalización de verificación formal sobre el archivo indicado (o todo el
proyecto, cuando se omite `FILE`). Consulte también
**[Verificación → Flujo de trabajo CLI](/es/docs/verification/cli-workflow)**.

**Estrategia**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Predeterminado `proof`**.
  (`runtime` ejecuta solo comprobaciones en tiempo de ejecución; `thorough` hace
  cumplir invariantes de bucle y medidas de terminación; `certified` vuelve a
  comprobar la formación en el núcleo de pruebas antes de SMT; `compare`
  contrasta el coste en tiempo de ejecución frente al de demostración; `cubical`
  y `dependent` habilitan canalizaciones de tácticas dedicadas.)
- `--solver <auto|portfolio|capability>` — predeterminado `auto`.
  Selecciona el modo de despacho de verificación (`auto`, `portfolio` en paralelo o
  enrutamiento `capability`). Los valores desconocidos devuelven un error con la lista de valores aceptados.
- `--timeout <SECONDS>` — tiempo límite base del solucionador (predeterminado `120`).
  Se aplican multiplicadores según la estrategia: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — formato de certificado de prueba preferido cuando
  la estrategia `Certified` exporta trazas de prueba (`verum-native | canonical |
  alethe`). Predeterminado `verum-native`. Solo afecta a la exportación de certificados; no
  cambia qué motor interno descarga una obligación.

**Alcance**:
- `--function <NAME>` — verifica una única función.
- `--diff <GIT_REF>` — verifica solo las funciones cuyo código fuente haya cambiado
  desde la referencia indicada (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideal para CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — aplica un perfil con nombre `[verify.profiles.<NAME>]`
  desde `verum.toml`. Las opciones de CLI siguen prevaleciendo sobre el perfil; el
  perfil prevalece sobre el bloque superior `[verify]`.

**Presupuesto y caché**:
- `--budget <DURATION>` — establece el presupuesto del proyecto (`120s`, `2m`, `1h` o un número de segundos). Si se indica `FILE`, la CLI avisa de que el presupuesto no se aplicará.
- `--cache` — llena y lee la caché de pruebas en disco (por defecto en
  `.verum/verify-cache`).
- `--closure-cache` — habilita la caché de verificación incremental por hash de
  clausura por teorema (raíz predeterminada `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — anula el directorio raíz de la caché de
  clausura (implica `--closure-cache`).
- `--distributed-cache <URL>` — anuncia una caché compartida, p. ej.
  `s3://bucket/path` o `redis://host/`. Conectada para reutilizar pruebas en CI
  entre ejecuciones.
- `--ladder` — enruta las obligaciones `@verify(strategy)` a través del
  despachador tipado de escalera de verificación y emite veredictos por teorema
  (`Closed`, `Open`, `DispatchPending`, `Timeout`).
  Cada teorema pendiente cuenta una vez para `pending_strict` si alguna estrategia declarada es `thorough` o `certified`. En `totals`, `dispatch_pending` incluye `pending_strict`. Un valor positivo de `hard_failures` devuelve `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — formato de salida para `--ladder` (predeterminado `plain`).

**Perfilado**:
- `--profile` — muestra el tiempo dedicado al análisis, a la preparación de las pruebas y a la verificación.
- `--profile-obligation` — activa `--profile` y muestra hasta diez de las comprobaciones más lentas, incluidas las fallidas.
- `--export <PATH>` — activa `--profile` y guarda un informe JSON. Para un solo archivo, usa `verum verify src/main.vr --export report.json`.
  Los informes de proyecto indican el resultado de cada archivo en `files[].status`. La estrategia de prueba figura en `mode`, salvo cuando `mode` vale `compare`. En ese caso figura en `comparison_strategy`. Al verificar un proyecto con `--mode runtime` sin comparación, la CLI emite texto plano e ignora `--budget` y `--export`.
  En cada teorema, consulta primero `status`. El valor `timeout` indica que se agotó el tiempo, `interrupted` que se interrumpió el solucionador e `inconclusive` que la comprobación no pudo decidir el objetivo. Si aparece `failed` y `counterexample` está vacío, consulta `diagnostic` para saber por qué quedó pendiente la demostración. Para reproducir el fallo hacen falta los valores del modelo.

**Depuración**:
- `--dump-smt <DIR>` — vuelca cada consulta SMT-LIB generada, un archivo por
  obligación (`<function>-<idx>.smt2`). El verificador sigue ejecutándose; el volcado es un
  efecto secundario. Reproduzca una consulta volcada con `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — omite el verificador, envía un archivo
  SMT-LIB 2 sin procesar al solucionador configurado e imprime
  `sat | unsat | unknown`. Incompatible con el argumento posicional `FILE`.
- `--solver-protocol` — registra cada envío/recepción del solucionador en stderr (con prefijo
  `[→]` / `[←]`). Útil para diagnosticar peculiaridades entre solucionadores.
- `--show-cost` — imprime el modelo de costo de obligaciones SMT.
- En un proyecto, `--compare-modes` compara la demostración con la comprobación simple.

**Interactivo / integración**:
- `--interactive` — avanza paso a paso por las obligaciones de una en una.
- `--interactive-tactic` — REPL de tácticas estilo Ltac2; imprime el objetivo y
  acepta tácticas una línea a la vez.
- `--lsp-mode` — emite diagnósticos como `Diagnostic`s JSON LSP delimitados por salto de línea
  en stdout (suprime el informe legible para humanos). Para integraciones IDE
  que canalizan `verum verify` mediante JSON-RPC.

### `verum analyze` {#verum-analyze}

Ejecuta un conjunto de análisis estáticos.

Opciones:
- `--escape` — análisis de escape de CBGR.
- `--context` — análisis de contexto de capacidades.
- `--refinement` — análisis de tipos de refinamiento.
- `--all` — los ejecuta todos.

### `verum audit` {#verum-audit}

Auditor multimodal de fronteras de confianza — un comando, múltiples auditorías
ortogonales habilitadas mediante opciones explícitas. El modo predeterminado (sin opciones) ejecuta
**avisos de dependencias** + **auditoría de coordenadas por teorema**.

Opciones (modos de auditoría específicos; elija uno):
- `--framework-axioms` — enumera cada marcador `@framework(name, "citation")`
  agrupado por marco (*framework*). Sale con código distinto de cero ante marcadores mal formados.
- `--kernel-rules` — imprime las 38 reglas de inferencia del núcleo implementadas
  por `verum_kernel` (enumeración de TCB orientada a auditores: 9 Estructurales,
  6 Cúbicas, 4 de Refinamiento, 3 de Cociente, 3 Inductivas, 2 SMT/Axioma,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  recomprueba artefactos de prueba, inspecciona la cobertura de solidez del
  núcleo e informa las extensiones de confianza registradas.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — reproduce los
  artefactos exportados frente a los demostradores externos configurados.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  compara veredictos de certificados entre implementaciones independientes de
  comprobadores.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  inspecciona la atestación de pasadas de generación de código, los niveles de
  la torre de reflexión, las descargas arquitectónicas ATS-V y las descargas de
  puentes entre marcos, o emite el paquete combinado de auditoría.
- `--dependent-theorems <AXIOM>` — lista cada teorema cuya prueba transitiva
  depende de `<AXIOM>`.
- `--epsilon` — cada marcador `@enact(epsilon = …)` agrupado por
  primitiva ε (dual de `--framework-axioms`).
- `--coord` — coordenada MSFS `(Framework, ν, τ)` por teorema
  (activada por defecto; `--no-coord` desactiva la pasada de coordenadas predeterminada de `audit` sin argumentos).
- `--accessibility` — marcadores `@enact` / `EpsilonOf` sin
  anotación `@accessibility(λ)` (comprobación de clausura Diakrisis Axi-4).
- `--hygiene` — comprobación de aviso que muestra cada forma superficial
  autorreferencial reconocida.
- `--hygiene-strict` — cumplimiento estricto que recorre cada cuerpo de función
  libre de nivel superior buscando `self` sin calificar; las funciones que no son
  métodos no pueden vincular `self` legalmente. Salida distinta de cero ante
  infracciones `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — auditoría de clasificación OWL 2 (clausura de subclases +
  infracciones de ciclos o disjunción).
- `--framework-conflicts` — pares de marcos conocidos por ser incompatibles
  (`uip ⊥ univalence`, etc.) — salida distinta de cero ante cualquier conflicto.
- `--round-trip` — estado de ida y vuelta 108.T por teorema
  (`Decidable` / `SemiDecidable` / `Undecidable`).
- `--coherent` — estado de correspondencia α-cert ⟺ ε-cert por teorema
  `@verify(coherent*)`.
- `--proof-honesty` — [inventario de cuerpos de prueba](../verification/proof-honesty.md).
  Informa formas de declaración, objetivos de aplicación única y diagnósticos de archivo.
  Use `--format json` para el informe legible por máquina. El comando sale
  con error si el análisis sintáctico o las comprobaciones de código fuente rechazan un archivo.
- `--framework-soundness` — clasificación K-FwAx por axioma
  (`sound` / `trivial-placeholder`). Refleja en tiempo de auditoría la compuerta
  del núcleo `SubsingletonRegime.ClosedPropositionOnly`.
- `--coord-consistency` — invariante de supremo (Fw, ν, τ) por teorema
  (`consistent` / `verify-lift` / `missing-framework`).
  Refleja en tiempo de auditoría la comprobación `check_coord_cite` del núcleo y sale
  con código distinto de cero ante cualquier infracción `missing-framework`.

Opciones comunes:
- `--details` — detalles completos por aviso.
- `--direct-only` — omite dependencias transitivas.
- `--no-coord` — desactiva la auditoría de coordenadas por teorema activada por defecto.
- `--format <plain|json>` — predeterminado `plain`. `json` ofrece una salida con esquema estable
  para cumplimiento en CI (p. ej., hacer fallar la compilación si un PR agrega una nueva
  dependencia de axioma de marco).

Cada modo de auditoría emite uno de:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
cuando se invoca con `--format json`.

Para detalles sobre auditorías individuales:
- [Auditoría de honestidad de pruebas](/es/docs/verification/proof-honesty)
- [Consistencia de coordenadas + solidez de marcos](/es/docs/verification/coord-consistency-audit)
- [Coordenada MSFS](/es/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnostica la cadena de herramientas de verificación — backends enlazados, matriz de capacidades
avanzadas (interpolación, síntesis, abducción) y activaciones de características
sugeridas. No modifica código del usuario.

Opciones: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Lee las estadísticas de enrutamiento de la sesión de verificación más reciente.

Opciones:
- `--json`.
- `--reset` — borra las estadísticas después de imprimirlas.

## Herramientas de prueba {#proof-tooling}

Los comandos del carril de pruebas operan sobre certificados verificables por el núcleo
(`.vproof`), scripts de tácticas y la caché de verificación. Todos ellos
aceptan las opciones globales `--verbose` / `--quiet` / `--color <auto|always|never>`,
omitidas en las listas por comando a continuación.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Elabora teoremas de un archivo fuente `.vr` en certificados `.vproof`
verificables por el núcleo.

Opciones:
- `--output-dir <DIR>` — directorio de salida para los archivos `.vproof` emitidos
  (predeterminado: `<source-dir>/elaborated/`).
- `--allow-empty` — sale con 0 incluso cuando se produjeron cero certificados
  (todos los teoremas omitidos). Sin esta opción una ejecución donde todo se omite es un
  error: un éxito vacío es indistinguible de una compuerta sin conectar
  y aparece como aprobado en CI.

### `verum check-proof <FILE>` {#verum-check-proof}

Vuelve a verificar un certificado de prueba `.vproof` a través del núcleo.

Opciones:
- `--meta-mode` — recomprobación por elevación de universo: vuelve a ejecutar el núcleo con cada
  `Universe(n)` interpretado como `Universe(n + 1)`, es decir, la prueba se
  reproduce en un universo estrictamente más fuerte. Un certificado cerrado debe
  aceptarse en elevación 0 si y solo si se acepta en cualquier elevación superior
  (acumulatividad de universos); una discrepancia indica o bien un
  error en la implementación de desplazamiento o una dependencia insólita de identidad de universo
  en la estructura de la prueba. Útil como verificación de sanidad antes de publicar.
- `--meta-lift <LIFT>` — nivel de elevación explícito (`--meta-mode` equivale a
  `--meta-lift 1`; `--meta-lift 0` es idéntico a la ejecución predeterminada).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Redacta sugerencias de obligaciones de prueba para un objetivo enfocado.

Opciones:
- `--theorem <THEOREM>` — nombre del teorema (usado para etiquetado de diagnósticos
  y atribución histórica).
- `--goal <GOAL>` — representación de la proposición del objetivo enfocado; canalice por
  stdin con `--goal -` para objetivos multilínea.
- `--lemma <NAME:::SIGNATURE>` — un lema en el ámbito (repetible).
- `--max <MAX>` — número máximo de sugerencias (predeterminado 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Sugiere reparaciones para una prueba fallida, clasificadas por tipo de fallo.

Opciones:
- `--kind <KIND>` — etiqueta del tipo de fallo.
- `--field <KEY=VALUE>` — campos estructurados por tipo (repetible);
  las claves requeridas difieren según el tipo, y una clave requerida faltante aparece
  como error `InvalidArgument` indicando el nombre de la clave.
- `--max <MAX>` (predeterminado 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL de pruebas en vivo con retroalimentación paso a paso de tácticas. Subcomandos:

- `batch` — ejecuta comandos de REPL de forma no interactiva, desde un archivo
  (`--commands`) y/o opciones `--cmd` repetidas, concatenados en orden de
  CLI.
- `tree` — aplica una secuencia de tácticas y emite el árbol de prueba resultante
  como Graphviz DOT (apto para `dot -Tsvg`); salida distinta de cero ante
  cualquier rechazo del núcleo.

### `verum tactic <COMMAND>` {#verum-tactic}

Superficie del catálogo de combinadores de tácticas. Subcomandos:

- `list` — cada combinador del catálogo canónico con un resumen semántico de una línea.
- `explain` — la documentación estructurada completa de un único combinador.
- `laws` — el inventario canónico de leyes algebraicas.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Proponente de tácticas basado en LLM estilo LCF con cierre seguro (*fail-closed*) — las propuestas solo se
admiten tras la comprobación del núcleo, nunca se confía en ellas directamente. Subcomandos:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Inspección de certificados SMT e informes de adaptadores. La inspección estructural no es
reproducción de pruebas lógicas; consulte [comportamiento soportado](/es/docs/tooling/cert-replay).
Subcomandos: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Caché de verificación incremental por hash de clausura. Subcomandos:

- `stat` — estadísticas resumidas: entradas, tamaño, tasa de aciertos.
- `list` — cada nombre de teorema almacenado en caché.
- `get` — un único registro (huella + veredicto).
- `clear` — elimina todas las entradas de la caché (idempotente).
- `decide` — sondea la caché: informa `Skip` / `Recheck` para la huella
  indicada.

### `verum cubical <COMMAND>` {#verum-cubical}

Catálogo de primitivas cúbicas / HoTT. Subcomandos:

- `primitives` — cada primitiva con un resumen semántico de una línea;
  `--category` filtra a una de `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — documentación estructurada completa para una única primitiva.
- `rules` — cada regla de cómputo / reducción.
- `face` — analiza sintácticamente + valida una fórmula de cara (p. ej. `i = 0 ∧ j = 1`).


## Perfilado {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Comprueba un archivo fuente o el `cog` actual e informa el trabajo realizado por el compilador.
Sin opciones de sección, el comando incluye todas las secciones disponibles.

| Opción | Evidencia en el informe |
| --- | --- |
| `--cpu`, `--compilation` | Tiempo de reloj transcurrido para la comprobación y las fases individuales del compilador que registraron tiempos. |
| `--memory` | Niveles de referencia registrados por el compilador y estimaciones de costo de CBGR por función a partir del código fuente. El informe JSON incluye los supuestos del modelo. |
| `--cache` | Cantidad de entradas retenidas en la caché de análisis CBGR del compilador. |
| `--all` | Las tres secciones a partir de una única comprobación. |
| `--functions a,b` | Filtra las estimaciones por función según el nombre exacto simple o calificado. Los tiempos del compilador y los recuentos por nivel cubren la comprobación completa. |
| `--hot-threshold PCT`, `--suggest` | Marca las funciones cuya sobrecarga modelada de CBGR alcanza el umbral. El valor predeterminado es cinco por ciento. |
| `--precision us`, `--precision ns` | Muestra el tiempo transcurrido en microsegundos o nanosegundos. |
| `--json`, `-o PATH` | Emite un documento JSON por stdout o escribe el informe en el archivo especificado. Las opciones se pueden combinar. |

El modo de proyecto comprueba las importaciones y las dependencias instaladas como parte de la comprobación ordinaria del proyecto. Un error de comprobación termina con código de fallo. Utilice un benchmark para medir la ejecución del programa.

## Documentación y diagnósticos {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Imprime la explicación extendida de un código de error (p. ej. `E0312`, o
`0312` sin el prefijo).

Opciones: `--no-color`.

### `verum info` {#verum-info}

Información del compilador.

Opciones:
- `--features` — características de compilación habilitadas.
- `--llvm` — versión y características de LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Inspecciona y exporta los informes de fallos capturados por el informador de fallos de `verum`
(pánicos y señales fatales, almacenados en
`~/.verum/crashes/`). Consulte
**[Herramientas → Diagnósticos de fallos](/es/docs/tooling/diagnostics)** para ver el
formato completo, la política de censura y las reglas de retención.

Todos los subcomandos leen desde `~/.verum/crashes/` a menos que
`VERUM_HOME` lo anule.

#### `verum diagnose list` {#verum-diagnose-list}

Lista los informes recientes, los más nuevos primero.

Opciones:
- `--limit <N>` (predeterminado 20) — limita la cantidad de entradas mostradas.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Imprime un único informe en stdout. Por defecto muestra el más reciente.

Opciones:
- `REPORT` — ruta a un archivo `.log` o `.json`.
- `--json` — imprime la forma estructurada en lugar del registro legible para humanos.
- `--scrub-paths` — reemplaza `$HOME` por `~` y el nombre de usuario actual
  por `<user>` en la salida impresa. El informe en disco
  no se modifica.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Empaqueta informes recientes (pares `.log` + `.json`) en un único archivo
`.tar.gz` apto para adjuntar a una incidencia.

Opciones:
- `-o, --output <path>` (predeterminado `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (predeterminado 5).
- `--scrub-paths` — sanea cada archivo incluido en el archivo comprimido.
  Los originales en `~/.verum/crashes/` permanecen intactos.

#### `verum diagnose submit` {#verum-diagnose-submit}

Abre una nueva incidencia en GitHub con los informes más recientes mediante la CLI
`gh`. Las rutas siempre se sanean antes de subirlas; se imprime la ruta del paquete
para que el usuario pueda adjuntarlo manualmente (la CLI `gh` no
acepta archivos adjuntos al crear la incidencia).

Opciones:
- `--repo <owner/name>` (predeterminado `verum-lang/verum`).
- `--recent <N>` (predeterminado 3).
- `--dry-run` — imprime el comando `gh` sin ejecutarlo.

Requiere `gh auth login`. Sale con un error claro si `gh` no está
instalado.

#### `verum diagnose env` {#verum-diagnose-env}

Imprime la instantánea del entorno de compilación/anfitrión que el informador capturó en
el momento de la instalación — versión de `verum`, SHA de git, perfil de compilación,
triple objetivo, `rustc --version`, SO, arquitectura, número de núcleos de CPU.

Opciones: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Elimina todos los informes del directorio de fallos.

Opciones:
- `--yes` — omite la confirmación.

## Servicios {#services}

### `verum lsp` {#verum-lsp}

Servidor de lenguaje.

Opciones:
- `--transport <stdio|socket>` (predeterminado `stdio`).
- `--port <N>` (obligatorio para `socket`).
- Anulaciones de características del lenguaje.

El cliente puede asignar `true` a `initializationOptions.verumStdlibSource`. Si el SDK incluye las fuentes correspondientes y el servidor anuncia `capabilities.experimental.verumStdlibSource`, Ir a la definición y la vista previa Peek pueden abrir un documento `verum-stdlib://<id>/core/…` de solo lectura. Solicite el texto con `verum/stdlibSource` y el URI exacto devuelto por el servidor.

### `verum dap` {#verum-dap}

Adaptador de depuración.

Opciones: misma forma que `lsp`.

## Interactivo {#interactive}

### `verum repl` {#verum-repl}

Opciones:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Abre el espacio de trabajo gráfico de forma local o en un nodo remoto de
desarrollo, compilación o GPU. `WORKSPACE` toma por defecto el directorio
actual (`.`).

Opciones:
- `--host <IP_OR_HOST>` — IP o nombre de host de interfaz en la que escuchar
  (predeterminado `127.0.0.1`; también `VERUM_STUDIO_HOST`). Use `0.0.0.0`, `::`
  o una IP concreta de LAN / WireGuard / Tailscale para alojamiento en nodo remoto.
- `--port <PORT>` — puerto TCP de escucha (`0` selecciona un puerto efímero disponible).
- `--public-origin <ORIGIN>` (repetible) — origen u orígenes públicos explícitos
  para alojamiento detrás de un proxy inverso (p. ej.
  `https://studio.node1.example.com`; también `VERUM_STUDIO_PUBLIC_ORIGIN`
  separado por comas). Fija las cabeceras `Host` y `Origin` permitidas.
- `--token <TOKEN>` — token de sesión Bearer precompartido opcional (`>= 24`
  caracteres imprimibles sin espacios; también `VERUM_STUDIO_TOKEN`). Cuando se omite, Studio genera un
  nuevo token CSPRNG de 256 bits al iniciar.
- `--codex <PATH>` / `--agy <PATH>` — selecciona ejecutables locales de la CLI de
  Codex o Antigravity.
- `--proof <PATH>` — selecciona el trabajador de pruebas de código fuente
  `verum-source-replay`.

Cuando se vincula a una dirección comodín (`0.0.0.0` o `::`) sin
`--public-origin`, Studio exige que el host y el puerto de `Origin` coincidan
con `Host`. Studio sirve HTTP en texto plano en su puerto de escucha; termina
TLS mediante un proxy inverso HTTPS, WireGuard/Tailscale o reenvío de puertos
SSH cuando expongas Studio fuera de loopback.

Consulte **[Verum Studio](/es/studio)** y **[Manual de referencia de Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Consulta y gestiona la caché persistente de VBC. Los scripts y los proyectos locales usan entradas
independientes en un mismo directorio, que por defecto es `$HOME/.verum/script-cache`. Cada
subcomando acepta `--root <DIR>` para seleccionar otro directorio.

El intérprete puede reutilizar el bytecode de un proyecto local sin dependencias externas ni
ajustes sobrescritos mediante variables de entorno si la verificación anterior terminó sin errores
ni advertencias. Antes de reutilizarlo, Verum comprueba que el manifiesto, la lista de archivos
fuente y su contenido no hayan cambiado.

Subcomandos:
- `path` — imprime el directorio raíz de caché resuelto.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — muestra las entradas en caché (`--limit 0` sin límite; `--json` emite NDJSON).
- `clear [-y|--yes]` — elimina todas las entradas de la caché (`--yes` omite la confirmación).
- `gc [--max-size BYTES] [--dry-run]` — expulsa las entradas accedidas menos recientemente hasta que el tamaño total sea como máximo `--max-size` (admite sufijos binarios `K`/`M`/`G`; predeterminado `256M`).
- `show <KEY>` — muestra los metadatos de una entrada mediante su clave hexadecimal BLAKE3 de 64 caracteres o cualquier prefijo único (al menos 4 caracteres hexadecimales).

### `verum serve --agent` {#verum-serve-agent}

Sirve el protocolo de agentes orientado a máquinas sobre stdio mediante JSON-RPC con
encuadre `Content-Length` (`stdout` emite únicamente tramas del protocolo).

### `verum hooks <COMMAND>` {#verum-hooks}

Gestiona los hooks de git propiedad de Verum para el repositorio actual.

Subcomandos:
- `install` — instala `.git/hooks/pre-commit` ejecutando `verum lint --since HEAD --severity error` y `verum fmt --check`.
- `uninstall` — elimina el hook pre-commit gestionado por Verum (rehúsa eliminar hooks no gestionados).
- `status` — informa si hay un hook instalado y si está gestionado por Verum.

## Diagnósticos, paridad y arquitectura {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Ejecuta una comprobación de estado de la instalación de la cadena de herramientas.

Opciones:
- `--json` — emite un objeto NDJSON por comprobación en lugar de salida legible para humanos.
- `--strict` — sale con código distinto de cero tanto ante advertencias como ante fallos.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Ejecuta el archivo `.vr` con el intérprete VBC y después con LLVM AOT. El código `3` indica un fallo, un modo de ejecución sin confirmar o una diferencia entre los bytes de `stdout`.

Opciones:
- `--json` — emite un informe de paridad legible por máquina.

### `verum inspect <BINARY>` {#verum-inspect}

Lee el manifiesto `Shape` de ATS-V incrustado en un binario AOT de Verum compilado sin
necesitar los archivos fuente.

Opciones:
- `--json` — imprime el JSON sin procesar del manifiesto.

### `verum arch <COMMAND>` {#verum-arch}

Operaciones del Sistema de Tipos Arquitectónicos ATS-V.

Subcomandos:
- `query` — inspecciona la superficie de capacidades transitiva inferida, la fijación `@arch_module` y el juicio bidireccional (`--json` emite el contrato legible por máquina).
- `explain` — muestra datos `Shape` estructurados, hallazgos de antipatrones y sugerencias para un `cog`.
- `catalog` — lista los códigos canónicos de antipatrones (`ATS-V-AP-NNN`).
- `check` — analiza sintácticamente un archivo `.vr`, extrae los atributos `@arch_module(...)`, ejecuta el catálogo de antipatrones e informa infracciones.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Ejecuta y compara conjuntos de pruebas comparativas de verificación formal entre sistemas de prueba.

Subcomandos:
- `run` — ejecuta el conjunto contra un único sistema y emite resultados sin procesar.
- `compare` — ejecuta en múltiples sistemas (`--system` filtra los objetivos) y emite una matriz de comparación.
- `metrics` — lista las métricas soportadas y sus direcciones `higher_is_better`.

## Empaquetado {#packaging}

### `verum package publish` {#verum-package-publish}

Publica en el registro.

Opciones:
- `--dry-run`.
- `--allow-dirty` — publica con cambios sin confirmar.

### `verum package search <query>` {#verum-package-search}

Opciones: `--limit <N>` (predeterminado 10).

### `verum package install <name>` {#verum-package-install}

Opciones: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Precompila un `cog` local en un archivo `.vbca` — la misma
canalización de registro global con la que se compila la propia biblioteca estándar, aplicada
a su `cog`. Lee `Verum.toml` para obtener el nombre y la versión del `cog`, recorre el
árbol de código fuente y escribe el archivo en la ruta canónica del registro
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Distribuir un
`cog` precompilado permite a los consumidores omitir la recompilación de su código fuente cuando su formato
y metadatos de declaración son compatibles con la cadena de herramientas consumidora.

Si el compilador informa visibilidad de campo archivada desconocida, identidad de cadena
ambigua o falta de autoridad de declaración invocable, recompile el `cog` declarante
con `verum cog precompile --cog-dir <DIR>` usando la cadena de herramientas actual. El
directorio fuente debe contener `Verum.toml`. Recompilar también regenera
las cachés de metadatos del compilador para el esquema actual. Editar las cabeceras de versión
no puede recuperar políticas de campos faltantes, ecuaciones de tipo fuente ni propiedad de
captura. Consulte [compatibilidad de archivos](/es/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Opciones:
- `--cog-dir <DIR>` — directorio del `cog` que contiene `Verum.toml` (predeterminado:
  directorio actual).
- `--out <FILE>` — anula la ruta de salida `.vbca`.
- `--target <TRIPLE>` — triple objetivo para el cual compilar (predeterminado: anfitrión).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Verifica que un `.vbca` distribuido por el registro sea **idéntico byte a byte** a una
precompilación local limpia de su código fuente — una comprobación de reproducibilidad y manipulación. Tres
modos:

- **Local:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Remoto:** `<name>@<version> [--registry <URL>]` — descarga tanto el
  tarball del código fuente como el archivo de referencia desde el registro, precompila
  localmente y compara byte a byte.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operaciones del registro de distribución de `cog`s.

Subcomandos: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Gestión del archivo `.vbca` de la biblioteca estándar y del código fuente del SDK local.
Los comandos habituales `verum build`, `verum run` y `verum test` utilizan
directamente el archivo precompilado embebido en el binario sin requerir un
árbol fuente `core/` adyacente; el árbol fuente del SDK local solo es necesario
para herramientas que recorren el código fuente (`verum audit`, ir a definición
en LSP, ejecución paso a paso en el depurador).

Subcomandos:
- `check` — comprueba los tipos de los módulos indicados de la biblioteca estándar frente a las declaraciones del destino seleccionado.
- `precompile` — precompila `core/` en un archivo `.vbca` (predeterminado `target/precompiled-stdlib/runtime.vbca`; anule el origen con `--stdlib-path`).
- `install` — instala el árbol fuente del SDK de la biblioteca estándar correspondiente en `~/.verum/sdk-<blake3-prefix>/core/` para herramientas que recorren el código fuente (`verum audit`, LSP, depurador).
- `verify` — recalcula el resumen blake3 del SDK en disco frente al prefijo de archivo incrustado del compilador en ejecución y sale con código distinto de cero si no coinciden.
- `list` — lista los árboles SDK de Verum instalados en `~/.verum/`, marcando el que coincide con el binario en ejecución.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Inspecciona la cabecera de un archivo `.vbc` / `.vbca` o su carga útil de código de bytes.

Opciones:
- `--raw` — emite una salida de una sola línea `key=value` para scripts.
- `--dump-fn <SUBSTRING>` — vuelca el código de bytes de cada función cuyo nombre contenga `<SUBSTRING>`.
- `--string <ID>` — resuelve un identificador de tabla de cadenas (como un selector de método `CallM`) a su nombre.

### `verum tree` {#verum-tree}

Árbol de dependencias.

Opciones:
- `--duplicates`.
- `--depth <N>`.

## Espacio de trabajo {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Ejecuta un comando en cada miembro del espacio de trabajo.

## Configuración {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` valida `verum.toml` tras aplicar las opciones de la CLI. Muestra el valor explícito de `debug_info` con los cambios introducidos por `-Z codegen.debug_info=<MODE>`. Si no se ha indicado ningún valor, usa `[profile.dev].debug` y muestra `line` para `true` y `none` para `false`. El campo JSON es `features.codegen.debug_info`.

Opciones:
- `--json` — salida legible por máquina (esquema estable entre versiones).
- `-Z key=val` — modifica un ajuste compatible de las funciones del lenguaje.
- `--tier interpret|aot` — previsualiza el efecto de anular el nivel.
- Se respetan todas las demás anulaciones de características del lenguaje (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …).

### `verum config validate` {#verum-config-validate}

Valida `verum.toml` sin compilar. Sale con 0 si es válido y distinto de cero
con diagnósticos ante valores inválidos (incluidas sugerencias «¿quiso decir...?»
para errores tipográficos en enumeraciones).

Opciones:
- `-Z key=val` y anulaciones de características del lenguaje — la validación se ejecuta
  sobre la configuración efectiva combinada, de modo que también se detectan combinaciones
  no soportadas provenientes de opciones de CLI.

## Exportación de pruebas {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Exporta una IR tipada versionada (`typed-ir`) para un único archivo fuente o
una ontología en sintaxis funcional OWL 2 (`owl2-fs`) para un proyecto. Los
destinos de asistentes de pruebas externos (`dedukti`, `coq`, `lean`, `agda`,
`metamath`) se reconocen y rechazan antes de crear o reemplazar archivos de
salida, porque la traducción exacta de pruebas que preserve los enunciados no
está disponible.

`verum export-proofs` es un alias de `verum export` con las mismas restricciones
de formato y el mismo rechazo de destinos de prueba — véase
[Exportación de pruebas](../verification/proof-export.md) y
[Flujo de trabajo CLI de verificación](../verification/cli-workflow.md).

Opciones:
- `--to <FORMAT>` — `typed-ir` (AST tipado versionado) u `owl2-fs` (ontología).
- `[FILE]` — archivo fuente obligatorio para `typed-ir`; no se utiliza con `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — ruta del archivo de salida (predeterminado:
  `<source>.vtir` para `typed-ir`, `certificates/owl2-fs/export.ofn` para `owl2-fs`).
- `--with-provenance` — emite un archivo adjunto de procedencia de ontología en
  `<output>.provenance.json` (registra la atribución de origen, no un teorema
  comprobado; no se utiliza con `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

La contraparte de entrada de `verum export` — extrae enunciados de teoremas
*desde* otro sistema de pruebas hacia Verum. Analiza sintácticamente un archivo fuente de
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` o
`hol`, y renderiza las declaraciones que encuentra.

Opciones:
- `--from <SYSTEM>` — el sistema de origen (véase la lista anterior).
- `--out <PATH>` — escribe la salida renderizada en un archivo en lugar de stdout.
- `--format <FORMAT>` — `skeleton` (predeterminado — emite código fuente `.vr`),
  `json` (carga útil estructurada para herramientas) o `summary` (lista legible
  para humanos).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importa un formato de base de conocimiento a tipos de Verum. El formato de
origen soportado es la sintaxis funcional **OWL 2** (`--from owl2-fs`, también
escrita `ofn`); el importador emite un archivo `.vr` (predeterminado
`<input>.vr`, anulable con `-o/--output`) que modela las clases y relaciones de
la ontología como declaraciones de Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Recorre los marcadores `@extract` / `@extract_witness` / `@extract_contract`
en todo el proyecto y emite archivos de programa por objetivo (Verum, OCaml,
Lean o Coq) en `<DIR>/<decl>.<ext>` (predeterminado `extracted/`).

Esto es extracción de *programas* (el contenido computacional de Curry-Howard),
distinta de `verum export`, que emite *certificados de prueba*
para demostradores externos.

Opciones:
- `[FILE]` — entrada `.vr` explícita opcional. Sin ella, se escanean todos los archivos
  `.vr` bajo el directorio del manifiesto.
- `--output <DIR>` — directorio de salida (predeterminado `extracted/`).

Comportamiento:
- Cada marcador emite un archivo por objetivo. Una declaración que lleve
  múltiples atributos `@extract(<target>)` produce un archivo por
  objetivo.
- La palabra clave `realize="<fn_name>"` en cualquier atributo `@extract*`
  omite la síntesis del cuerpo y emite un envoltorio ligero que
  delega en la función nativa nombrada — útil para vincular una
  superficie verificada a un intrínseco en tiempo de ejecución.

Consulte **[Verificación → Extracción de programas](/es/docs/verification/program-extraction)**
para ver la guía completa.

### `verum completions <SHELL>` {#verum-completions}

Genera scripts de autocompletado de shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shells: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Versión {#version}

### `verum version` {#verum-version}

Opciones: `--verbose`.

La salida detallada incluye la revisión de Git incrustada y el estado de suciedad (*dirty*), la marca de tiempo
de compilación en segundos Unix, la versión real del compilador Rust y el triple objetivo.
Estos son los mismos valores propiedad de la aplicación que se usan en los informes de fallos. Las compilaciones
desde código fuente sin Git informan `unknown` para la revisión y el estado de suciedad.

## Anulaciones de características del lenguaje {#language-feature-overrides}

Todos los comandos que compilan o comprueban código (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) aceptan el mismo conjunto de
anulaciones de características del lenguaje:

:::caution{title="verum verify no es uno de ellos"}
`verum verify` no acepta las opciones de anulación de características de compilación —
`verum verify --tier interpret file.vr` sale con `error: unexpected
argument '--tier' found`. En su lugar posee su propio eje de verificación (`--mode`,
`--solver`, `--timeout`, `--budget`); consulte
[Verificación → Flujo de trabajo CLI](../verification/cli-workflow.md).
:::

**Opciones de alto nivel:**

| Opción | Equivalente en `verum.toml` |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Vía de escape genérica:**

```
-Z <section>.<field>=<value>
```

Cualquier ruta punteada dentro del manifiesto (p. ej., `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Precedencia** (baja → alta): valores predeterminados < `verum.toml` < opciones de alto
nivel < anulaciones `-Z`.

Las claves `-Z` inválidas producen un error descriptivo que enumera todos los
prefijos válidos. Los errores tipográficos activan sugerencias «¿quiso decir...?».

## Variables de entorno {#environment-variables}

```
VERUM_HOME                  # raíz de la cadena de herramientas (predeterminado ~/.verum)
VERUM_LOG                   # nivel de registro (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # token portador para publicar paquetes
VERUM_NO_CHECK_CACHE        # establézcalo en 1 para omitir CheckCache persistente de verum check
VERUM_STUDIO_HOST           # --host predeterminado para verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # lista --public-origin separada por comas para proxies inversos de Studio
VERUM_STUDIO_TOKEN          # token de sesión precompartido de Studio (>= 24 caracteres)
```

La telemetría de enrutamiento SMT se configura mediante `verum build --smt-stats` o
`[verify].enable_telemetry` / `[verify].persist_stats` en `verum.toml`
en lugar de una variable de entorno.

`verum package publish` lee `VERUM_REGISTRY_TOKEN` antes que su archivo de
credenciales. Consulte [Paquetes Cog](/es/docs/tooling/cog-packages#publishing) para conocer la autenticación
y los requisitos de publicación.

## Véase también {#see-also}

- **[Herramientas → CLI](/es/docs/tooling/cli)** — resumen orientado al uso.
- **[Verificación → verificación gradual](/es/docs/verification/gradual-verification)** — estrategias de `--mode` en verify.
- **[Arquitectura → Integración SMT](/es/docs/architecture/smt-integration)** — detalles internos de `smt-info` / `smt-stats`.

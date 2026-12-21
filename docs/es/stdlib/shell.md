---
sidebar_position: 26
title: "core.shell — scripting de shell tipado"
description: "Framework de scripting de shell de Verum — literales etiquetados sh#\"...\", Pipeline / Transducer tipados, DSLs GitCmd / DockerCmd, descriptores de archivo gestionados por CBGR y contexto de shell tipado por permisos."
status: regression-only
slug: "/es/docs/stdlib/shell"
locale: "es"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — scripting de shell tipado {#core-shell-typed-shell-scripting}

`core.shell` es el framework de scripting de shell de Verum. Es el equivalente práctico de `bash` / `zsh` / `fish` más la disciplina tipada que Verum aporta a las tareas de sistema: cada comando es un `ShellResult` tipado, cada descriptor de archivo es un recurso gestionado por CBGR, cada permiso es una capacidad tipada y cada comando externo admite un `MockLayer` para pruebas.

El framework está orientado a scripts de nivel de shell (trabajo de reemplazo de `bash`) sin comprometer las garantías de verificación que distinguen a Verum como lenguaje de sistemas. Un script de 20 líneas con `core.shell` obtiene tipos de refinamiento, disciplina de capacidades y verificación formal opcional junto con la ergonomía habitual de un shell.

## 1. Superficie de importación única {#1-single-import-surface}

```verum
mount core.shell.*;
```

Tras esta única línea `mount`, el llamador tiene acceso a:

- `sh#"..."` — despacho de shell mediante literal etiquetado (a nivel de analizador sintáctico)
- `sh()` / `sh_check()` / `run()` — ejecutores a nivel de función
- `Executor` — ejecutor de comandos con soporte para tiempo límite, reintentos y cancelación
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — concurrencia
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — transmisión en flujo (*streaming*)
- `Pipeline<A,B>` — constructor tipado para tuberías fluidas
- `Transducer<A,B>` — operadores de flujo componibles
- `GitCmd` / `DockerCmd` — DSLs de comandos tipados
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — funciones integradas
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — recursos gestionados por CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — primitivas de inyección de dependencias
- `Escaper` / `ShellEscape` / `ShellRaw` — protocolo de escape
- `ShellResult` / `ShellError` — tipos de retorno y de error

## 2. Las tres funciones ejecutoras {#2-the-three-executor-functions}

| Función | Devuelve | Comportamiento |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Ejecuta texto de shell y captura stdout, stderr y el estado de salida. Un error de despacho produce un resultado con código de salida 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Ejecuta texto de shell y devuelve los errores de despacho al llamador. Un proceso hijo finalizado conserva su estado de salida. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Pasa un `List<Text>` de argumentos directamente al programa y captura su salida. |

Use `result.code()`, `result.stdout()` y `result.stderr()` para inspeccionar un proceso finalizado. Llamar a `result.ok()` convierte una salida no exitosa en `ShellError.NonZeroExit` con el comando, el estado y stderr.

### Reintento de un comando {#retrying-a-command}

`Executor.new().sh(&command).await` y `Executor.new().run(&program, args).await` devuelven el estado del proceso hijo finalizado, incluida una salida distinta de cero. Configure `with_retry(policy)` para tratar esa salida como un `ShellError.NonZeroExit`. El predicado recibe el error mientras haya otro intento disponible. El primer despacho cuenta para el límite. Un intento posterior exitoso devuelve su propia salida. Un reintento rechazado o agotado devuelve el último error.

`with_timeout(duration)` aplica un único plazo límite entre intentos y esperas (*backoff*). `with_cancel(token)` también acepta la cancelación por parte del llamador. Cualquiera de los dos puede interrumpir el retardo entre reintentos. Cuando se cancela un comando en ejecución, el ejecutor detiene el proceso hijo y devuelve `ShellError.Cancelled`.

Un llamador en otro módulo puede construir una variante de `ShellError` o vincular sus campos nombrados en un `match`. Cada variante identifica el comando asociado en un campo público `command: Text`.

| Variante | Otros campos públicos |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Expansión de rutas en el sistema de archivos (globbing) {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` devuelve valores `PathBuf` ordenados para coincidencias bajo un directorio base explícito. `glob`, `glob_files` y `glob_dirs` usan el directorio de trabajo del proceso y excluyen nombres que empiezan por un punto. `glob_with_hidden` permite al llamador incluirlos. `glob_files` selecciona archivos regulares y `glob_dirs` selecciona directorios. Un enlace puede coincidir con el tipo de su destino. El recorrido entra en directorios reales y omite descender por enlaces, incluidos enlaces a ancestros. Un patrón inválido devuelve `ShellError.SpawnFailed`.

`*` permanece dentro de un componente de ruta. Un `**` final puede consumir todo el resto de la ruta, incluidos los separadores. En `**/file`, el prefijo coincide con cero o más componentes completos de directorio. El patrón coincide con `file` y `src/file` y excluye `profile`. El comodín `?` coincide con un byte.

## 3. Despacho de shell mediante literal etiquetado {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` construye un valor `ShellCommand` sin ejecutarlo de inmediato; llama
a `.run().await` o `.run_check().await?` para ejecutarlo. Cada interpolación
`${expr}` se escapa automáticamente a través de `Escaper` / `ShellEscape` para
que los valores incrustados permanezcan como un único argumento seguro de shell.
Usa `$unsafe{expr}` dentro de un bloque `unsafe` solo cuando desees insertar
sintaxis de shell de confianza de forma deliberada.

## 4. Tuberías tipadas + transductores {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` devuelve un `Pipeline<Text, Text>` cuyas etapas de comando se unen
con tuberías de shell (`|`) y cuyas etapas de línea (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) se ejecutan en orden declarado
sobre la salida estándar capturada. Un `core.base.iterator.Transducer<A, B>`
transforma un reductor sobre `B` en un reductor sobre `A`. Cada llamada elige
su tipo de acumulador.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` consume la lista en orden de entrada. La transformación identidad pasa cada elemento al sumidero (`sink`). Devolver `ReduceResult.Reduced(acc)` detiene el proceso antes del siguiente elemento. Una lista vacía devuelve el acumulador inicial sin llamar al sumidero.

Pase `counter` como sumidero para contar elementos a partir de un entero inicial.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` libera el elemento y devuelve `ReduceResult.Continue(())`. Un reductor síncrono requiere una limpieza síncrona para su tipo de entrada.

Para un plegado con estado, pase la operación y el estado del llamador por separado a `transduce_stateful(inputs, operation, &mut state, initial, sink)`. La operación recibe el sumidero y el estado mutable una sola vez, antes del primer elemento. El reductor devuelto procesa los elementos en orden y se detiene ante `Reduced`. `StatefulTransducer.new(initial_state, operation)` los empareja para su almacenamiento. Use `let (mut state, operation) = stage.into_parts();` para recuperar ambos por valor e inspeccionar el estado tras el plegado. Si el acumulador contiene una referencia, su referente debe permanecer vivo mientras el resultado esté en uso.

## 5. DSLs de comandos tipados — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` y `DockerCmd` son TIPOS SUMA con variantes de registro, no constructores fluidos: se nombra el subcomando y se rellenan sus campos. Tampoco ejecutan directamente: `render()` produce el texto del comando citado y `sh` lo ejecuta. No existe `.run()` en ninguno de los dos tipos, ni tampoco constructores `GitCmd.log()` / `DockerCmd.build(..)`.

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // un CAMPO, no un paso `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

El valor del DSL reside en el RENDERIZADO: cada campo pasa por las reglas de entrecomillado del host (`render_for(flav)` selecciona un `ShellFlavour` diferente), por lo que un nombre de rama o una etiqueta que contenga un espacio o una comilla no puede escapar de su argumento. Cada campo de variante corresponde a una opción o operando tipado, de modo que los nombres mal escritos producen errores en tiempo de compilación.

## 6. Recursos gestionados por CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` y `SharedFd` son propietarios de sus
descriptores del sistema operativo y los liberan automáticamente al soltarse
(`close`, `unlink`, desbloqueo consultivo) sin ceremonia de `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // bloqueo exclusivo mantenido durante la vida útil de `lock`
    do_critical_work();
}  // el bloqueo se libera aquí automáticamente
```

## 7. Permisos de shell {#7-shell-permissions}

Un `PermissionSet` mantiene reglas separadas para lanzar programas, leer y escribir rutas, contactar hosts y acceder a variables de entorno. Construya una política con `PermissionSet.deny_all()` y habilite cada capacidad que necesite. Cada método `with_*` reemplaza la lista de permitidos de esa capacidad. Una lista vacía deniega todas las solicitudes para esa capacidad.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Pase la política a `ShellContext.with_permissions`. El ejecutor de comandos comprueba el programa antes de lanzarlo y devuelve `ShellError.PermissionDenied` cuando falla la comprobación. Las reglas de programa aceptan un comando exacto o su nombre base. Las reglas de entorno coinciden con el nombre completo de la variable.

Use `with_fs_read` y `with_fs_write` para reglas de ruta. Ambas comprobaciones comparan una ruta absoluta tras una normalización léxica. Un directorio literal cubre a sus descendientes. Los patrones glob como `/project/out/*.log` seleccionan rutas coincidentes. El sistema de archivos resuelve los enlaces simbólicos cuando el llamador usa la ruta.

Use `with_net` para hosts exactos, dominios con comodín y redes IPv4 o IPv6. Añada un puerto para restringir una regla, por ejemplo `*.example.invalid:443` o `[::1]:22`. Un llamador que pasa el puerto cero solicita una comprobación solo de host.

`core.shell.permissions.parse_frontmatter` lee directivas `// !@permission(...)`, comenzando con una política de denegación total y recopilando las concesiones listadas. Un script sin directiva recibe `PermissionSet.unrestricted()`. Para permisos de script aplicados por la CLI en Tier 0 y Tier 1 AOT, utiliza el bloque TOML `// /// script` con `permissions = [...]` y `verum run --allow` / `--deny-all` (consulta [Modo script](../getting-started/script-mode.md#frontmatter)).

## 8. `MockLayer` — scripts de shell comprobables mediante pruebas {#8-mocklayer-testable-shell-scripts}

La capa simulada (*mock layer*) se construye a partir de una lista de `MockResponse` y se entrega a un `ShellContext` mediante un constructor estático; no existe un constructor encadenable `.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` y `MockResponse.failure(pattern, stderr, code)` son los dos constructores. Un patrón coincide primero de forma exacta y luego por subcadena; `"*"` es un comodín general. `ShellContext.lenient_mock([..])` es lo mismo con `strict_no_match` desactivado, de modo que un comando sin coincidencia pasa a un shell real en lugar de lanzar un error.

:::caution{title="Aún no conectado al sistema de contextos"}
`provide ShellContext = ctx;` todavía no llega a `sh()` / `sh_check()`. Ambos resuelven su contexto llamando INTERNAMENTE a `ShellContext.default()` (`core/shell/exec.vr`), por lo que un contexto simulado proporcionado se construye y luego se ignora: el comando sigue lanzándose de verdad.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` indica lo mismo en su propio comentario y es una especificación `typecheck-pass` exactamente por esa razón: fija la superficie de construcción, que SÍ está disponible, y no afirma el despacho, que aún no lo está.

Hasta que esa conexión llegue, use la capa simulada a través de un `ShellContext` que pase explícitamente y lea los resultados de `ShellResult` — `.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Trabajos en segundo plano {#9-background-jobs}

Llame a `background(command)` o `background_with_grace(command, grace)` dentro de una tarea asíncrona en ejecución. El trabajo toma propiedad del texto del comando y devuelve un `JobHandle` de inmediato. Use `command()` para inspeccionar el comando enviado y `is_finished()` para comprobar su estado.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Tanto `wait()` como `kill()` consumen el identificador (*handle*) y devuelven un futuro `JobWait`. Espérelo con `await` para recibir `Result<ShellResult, ShellError>`. Una salida normal conserva el código de salida del proceso, incluido un código distinto de cero, junto con stdout y stderr. La cancelación surte efecto cuando se solicita. Un proceso en ejecución dispone del periodo de gracia especificado para terminar antes de que el entorno de ejecución fuerce su terminación y lo recolecte.

`parallel(commands).await` devuelve el resultado de cada comando en el orden de entrada. `parallel_bounded(commands, limit).await` mantiene hasta `limit` comandos en vuelo cuando el límite es positivo. Ambos conservan el estado de salida de cada proceso finalizado.

`fail_fast(commands).await` devuelve los resultados exitosos en el orden de entrada. Si un comando falla mientras uno anterior sigue en ejecución, el grupo cancela a sus pares y espera su limpieza antes de devolver el primer error observado. Una salida distinta de cero produce `ShellError.NonZeroExit` con el estado original y stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` ejecuta los comandos en un *nursery* y devuelve un resultado por entrada. Un comando que termina sin éxito aporta un `ShellError.NonZeroExit` en su posición. El *nursery* informa sus propios fallos de tarea mediante el `Result` exterior.

## 10. Transmisión en flujo — lectores de líneas acotados {#10-streaming-bounded-line-readers}

Llame a `core.shell.stream.stream_lines_bounded(&command, config).await` desde un `AsyncRuntime` activo. Inicia el comando de shell y devuelve `Result<LineStream, ShellError>`. El receptor produce líneas de stdout como UTF-8. Los saltos de línea se eliminan y una línea final puede terminar en EOF. Un UTF-8 inválido produce un `ShellError.SpawnFailed` con el comando.

`StreamConfig.default()` almacena en búfer hasta 256 líneas, lee hasta 8192 bytes cada vez y limita stdout total a 16 MiB incluidos los saltos de línea. Un búfer lleno hace esperar al productor. `StreamConfig.lossy(capacity)` descarta la línea más antigua del búfer cuando está lleno. `StreamConfig.sampled(capacity, interval)` conserva la primera línea y luego una línea cada `interval` posiciones. La capacidad y el intervalo deben ser positivos.

`stream.collect().await` drena un `LineStream` en `Result<List<Text>, ShellError>`. Espere `stream.job.wait()` para obtener el estado de salida del comando. El generador asíncrono `stream_lines(&command)` usa prelectura acotada y no tiene límite total de bytes.

### Observación de rutas {#watching-paths}

`core.shell.watch.watch(pattern)` sondea el directorio actual cada 200 ms. Use `watch_with(pattern, interval, filter)` para cambiar el intervalo o configurar un `WatchFilter`. El patrón glob principal y cualquier patrón de filtro coinciden con rutas relativas al directorio observado. Use `/` entre componentes en un glob.

`WatchFilter.default()` omite las rutas existentes y usa una ventana de antirrebote (*debounce*) de 100 ms. `with_initial(true)` informa las coincidencias existentes como `Created`. `with_pattern(pattern)` restringe aún más las coincidencias. `with_debounce(window)` publica los cambios netos en el primer escaneo al expirar la ventana o después. Un cambio que se revierte antes de ese escaneo no produce evento. Una ventana cero publica los cambios en el escaneo que los observa. El sondeo compara los tiempos de modificación con resolución de un segundo.

Inicie un observador dentro de un `AsyncRuntime` activo. En macOS, `watch_native(pattern)` usa kqueue para suscribirse a las rutas que coinciden al inicio. Un renombrado nativo transporta la ruta reportada por el sistema operativo. Las modificaciones nativas llevan `Maybe.None` para ambas marcas de tiempo. Las modificaciones por sondeo llevan `Maybe.Some` con las marcas de tiempo Unix anterior y actual.

Lea un evento con `handle.receiver.recv_fut().await`. Esperar `handle.job.kill()` solicita la cancelación y devuelve `ShellError.Cancelled` cuando el trabajador se detiene. El receptor de eventos se cierra cuando el trabajador finaliza. Espere `handle.job.wait()` para observar un error de registro o del sistema de archivos.

El backend nativo de Linux selecciona inotify y actualmente falla al compilar. En Windows, `watch_native` recurre al observador por sondeo, que utiliza `core.io.fs.read_dir` y `core.io.fs.metadata` respaldados por identificadores nativos de búsqueda de directorios y consultas de información de archivos de Windows.

## 11. Referencias cruzadas {#11-cross-references}

- [Manual de recetas → Herramienta CLI](../cookbook/cli-tool.md) — construcción de una aplicación CLI completa con `core.shell`.
- [Manual de recetas → Scripting de shell](../cookbook/shell-scripting.md) — recetas de `core.shell`.
- [Tutoriales → Herramienta CLI](../tutorials/cli-tool.md) — recorrido guiado.
- [Stdlib → io](./io.md) — la base de E/S de archivos.
- [Stdlib → context](./context.md) — el mecanismo de inyección de dependencias para `ShellContext`.
- [Lenguaje → sistema de contextos](../language/context-system.md) — la superficie subyacente del lenguaje.
- [Tipos de arquitectura → Capability](../architecture-types/primitives/capability.md) — la contraparte arquitectónica de `PermissionSet`.

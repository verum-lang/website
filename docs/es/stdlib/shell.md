---
sidebar_position: 26
title: "core.shell — scripting de shell tipado"
description: "Framework de scripting de shell tipado de Verum: literales sh#\"...\" ShellCommand, Executor con reintento/tiempo límite/cancelación, composición con Pipeline y Transducer, DSLs GitCmd/DockerCmd/KubectlCmd, descriptores y bloqueos gestionados por CBGR, funciones integradas puras, utilidades de texto, solicitudes interactivas, progreso, señales y auxiliares de scripts."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan para core.shell.escape (complete) y suites parciales en core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker y dsl.kubectl). Executor, jobs, stream y los restantes submódulos de ejecución e interacción permanecen sin verificar; el despacho de inyección de dependencias con ámbito de ShellContext está conectado en core.shell.exec, ShellCommand y Executor."
slug: "/es/docs/stdlib/shell"
locale: "es"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — scripting de shell tipado {#core-shell-typed-shell-scripting}

**Capa:** Ring 5 (`domain`) · **Montaje:** `mount core.shell.*;`

`core.shell` es el framework de scripting de shell de Verum. Combina la ergonomía
de shell (literales etiquetados `sh#"..."`, tuberías, globs, observadores de
archivos, solicitudes interactivas, señales y funciones integradas de archivos y
texto en proceso) con las garantías de un lenguaje de sistemas: interpolación de
comandos escapada automáticamente, valores tipados `ShellResult` / `ShellError`,
recursos del SO afines gestionados por CBGR (`ShellFd`, `TempFile`, `FileLock`),
políticas de capacidades (`PermissionSet`) y DSLs de comandos tipados para `git`,
`docker` y `kubectl`.

Elija `core.shell` para scripts de automatización, compilación, despliegue y
DevOps que orquestan procesos y archivos. Elija [`core.cli`](./cli.md) al
diseñar interfaces complejas de argumentos con banderas y subcomandos, y
[`core.script`](./script.md) al incrustar un intérprete de scripts en tiempo de
ejecución dentro de una aplicación anfitriona en Verum.

### Elegir una interfaz de shell {#choosing-a-shell-interface}

| Interfaz | Ejemplo | Ideal para |
|---|---|---|
| **Literal etiquetado `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Comandos concisos con escape automático contra inyección de shell |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Ejecución directa de procesos con cancelación explícita y comprobación del código de salida |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Pasos inestables de red o CI que requieren reintentos, espera exponencial y límites de tiempo |
| **`Pipeline` + transductores** | `pipeline(...).pipe(...).run()` | Comandos multietapa intercalados con transformaciones de líneas en proceso |
| **DSLs tipados (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Entradas refinadas (`GitUrl`, `DockerImage`, `KubeName`) que rechazan argumentos mal formados tempranamente |
| **Funciones integradas puras** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Operaciones portables de archivos y rutas sin lanzar binarios externos |

## Inicio rápido {#quick-start}

### Escape puro de comandos y utilidades de texto (ejecutable sin lanzar procesos) {#pure-shell-helpers}

Construya comandos entrecomillados de forma segura y filtre/deduplique líneas completamente en proceso sin lanzar ningún proceso externo:

```verum
mount core.shell.command.ShellCommand;
mount core.shell.escape.{ShellFlavour, shell_join_for};
mount core.shell.text_utils.{grep, sort_unique};

fn main() {
    let args: List<Text> = ["rg".clone(), "--fixed-strings".clone(), "hello world".clone()];
    let joined = shell_join_for(&args, ShellFlavour.Posix);
    assert_eq(joined, "rg --fixed-strings 'hello world'");

    let cmd = ShellCommand.new("echo ok".clone());
    assert_eq(*cmd.as_text(), "echo ok");

    let lines: List<Text> = ["ok:2".clone(), "skip".clone(), "ok:1".clone(), "ok:2".clone()];
    let matched = grep(&"ok:", &lines);
    let sorted = sort_unique(&matched);
    assert_eq(sorted.len(), 2);
    assert_eq(sorted[0], "ok:1");
    assert_eq(sorted[1], "ok:2");
}
```

### Ejecución de comandos externos y globs (`async`) {#async-shell-commands}

```verum
mount core.shell.*;

async fn main() -> Result<(), ShellError> {
    let status: ShellResult = git(GitCmd.Status { short: true, porcelain: true }).await?;
    let branch: ShellResult = status.ok()?;
    if !branch.is_empty() {
        print(f"Working tree changes:\n{branch.stdout()}");
    }

    let files = glob_files(&"src/**/*.vr")?;
    let count = f"{files.len()}";
    let cmd_res: ShellResult = sh#"echo Found ${count} Verum sources".run_check().await?;
    let summary: ShellResult = cmd_res.ok()?;
    print(f"{summary.text()}\n");
    Result.Ok(())
}
```

## Estructura de módulos {#module-layout}

`mount core.shell.*;` reexporta la superficie principal de la API de todos los
submódulos:

| Submódulo | Exportaciones principales |
| --- | --- |
| `core.shell.command` | `ShellCommand` (el tipo de valor de los literales `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (reexportados por `core.shell.*`); importe `ExitStatus` y `ShellLinesIter` directamente desde `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (además de `Reducer`, `ReduceResult`, `Transducer` y `StatefulTransducer` de `core.base.iterator`) |
| `core.shell.jobs` | `JobHandle`, `JobWait`, `background`, `background_with_grace`, `wait_all`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout` |
| `core.shell.stream` | `OverflowPolicy`, `StreamConfig`, `LineStream`, `stream_lines`, `stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`, `TempFile`, `FileLock`, `LockKind`, `SharedFd` |
| `core.shell.builtins` | `cp`, `mv`, `rm`, `rm_rf`, `mkdir`, `mkdir_p`, `cat`, `cat_bytes`, `write`, `write_str`, `append`, `path_exists`, `is_file`, `is_dir`, `which`, `command_exists`, `temp_dir`, `temp_file` |
| `core.shell.glob` | `glob`, `glob_with_hidden`, `glob_in`, `glob_files`, `glob_dirs` |
| `core.shell.watch` | `WatchEvent`, `WatchFilter`, `WatchHandle`, `watch`, `watch_with`, `watch_native` |
| `core.shell.interactive` | `input`, `input_opt`, `input_default`, `input_required`, `input_validated`, `password`, `confirm`, `confirm_default_yes`, `select`, `multi_select` |
| `core.shell.progress` | `Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop` |
| `core.shell.signal` | `SignalGuard`, `trap`, `on_interrupt`, `on_terminate`, `cleanup_on_exit`, `with_trap`, `with_interrupt_trap`, `with_signal_ignored` |
| `core.shell.text_utils` | `grep`, `grep_i`, `grep_v`, `grep_re`, `grep_capture`, `sed_replace`, `sed_replace_re`, `sed_each_line`, `awk_field`, `awk_field_sep`, `sort`, `uniq`, `sort_unique`, `Counts`, `wc`, `column_format`, `t_grep`, `t_sed` |
| `core.shell.verify` | `NonEmpty<T>`, `BoundedText`, `EnvName`, `EnvValue`, `SemVerRef`, `PortNumber`, `HostName`, `DeployConfig`, `S3Bucket` |
| `core.shell.script` | `args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main` |
| `core.shell.dsl.git` | `GitCmd`, `GitUrl`, `GitRefspec`, `GitBranch`, `ForceMode`, `GitLogFormat`, `git` |
| `core.shell.dsl.docker` | `DockerCmd`, `DockerImage`, `DockerTag`, `PortMapping`, `VolumeMount`, `docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`, `KubeResource`, `Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`, `KubeName`, `KubeNamespace`, `KubeOutput`, `kubectl` |

## Ejecución de comandos (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Funciones principales del ejecutor {#core-executor-functions}

Los despachadores estándar resuelven el `ShellContext` activo a partir de la pila de contexto con ámbito (`current_shell_context()`); sus contrapartes `*_in` aceptan un `&ShellContext` explícito sin modificar el estado ambiental:

| Función | Tipo de retorno | Comportamiento |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Ejecuta el texto del comando mediante `<shell> -c`; captura stdout, stderr y el estado de salida. Los errores de despacho producen un resultado sintetizado con código de salida `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Ejecuta el texto del comando mediante `<shell> -c`; expone los errores de despacho como `Result.Err`. Un proceso hijo terminado conserva su estado de salida (llame a `.ok()?` para rechazar salidas distintas de cero). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Ejecución directa pasando `args: List<Text>` sin interpretación del shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Ejecución cancelable en shell; envía `SIGTERM` y tras `grace: Duration` (`Duration.zero()` usa 5 s por defecto) envía `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Ejecución directa cancelable con ventana de gracia idéntica para la terminación. |

### `ShellResult` y `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` conserva los bytes sin procesar de stdout y stderr (la decodificación
UTF-8 es opcional): `.stdout()`, `.text()` (recortado), `.lines()`,
`.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`,
`.command_text()`, `.ok()` (convierte una salida distinta de cero en
`ShellError.NonZeroExit`) e `IntoIterator` sobre las líneas de stdout mediante
`ShellLinesIter` (que a su vez implementa tanto `Iterator` como `IntoIterator`).

Cada variante de `ShellError` expone un campo público `command: Text` (también
legible mediante `.command(&self) -> &Text`) e implementa `Display`, `Debug`,
`Clone`, `PartialEq`, `Eq` y `Send` (`NonZeroExit` compara `command`,
`status.code()` y `stderr`):

| Variante de `ShellError` | Campos públicos adicionales |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` y literales etiquetados `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` construye un `ShellCommand` con semántica de valor sin ejecutarlo de
inmediato. Cada interpolación `${expr}` se escapa automáticamente mediante
`ShellEscape` para que los datos interpolados se conviertan en un único token de
shell seguro; el empalme literal sin comillas requiere `$unsafe{expr}` dentro de
un bloque `unsafe`.

| Método en `ShellCommand` | Signatura | Comportamiento |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Envuelve texto de comando ya escapado |
| `as_text` | `fn(&self) -> &Text` | Toma prestado el texto de comando capturado para diagnósticos |
| `run` | `async fn(&self) -> ShellResult` | Ejecuta mediante `sh` bajo el `ShellContext` activo |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Ejecuta mediante `sh_in` bajo un `ShellContext` explícito |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Ejecuta mediante `sh_check` bajo el `ShellContext` activo |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Ejecuta mediante `sh_check_in` bajo un `ShellContext` explícito |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Ejecuta mediante `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Cancela tras `after` con una gracia de 5 s |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Generador asíncrono que produce líneas de stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` consciente de contrapresión |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Une como `self \| other` en una sola invocación del shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Añade `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Añade `> path` (quien llama debe escapar `path`) |

### `Executor` y reintentos (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` es un constructor inmutable (`new`, `with_timeout`, `with_retry`,
`with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`).
Llamar a `with_context(ctx: ShellContext)` vincula una anulación explícita de
`ShellContext` para que `Executor.sh` y `Executor.run` despachen a través de
`sh_with_cancel_in` / `run_with_cancel_in` sin consultar ni mutar la pila
ambiental; cuando se omite, `Executor` lee la pila de `ShellContext` activa. Sin
política de reintentos, `Executor.sh` y `Executor.run` devuelven el estado del
proceso hijo terminado, incluidas las salidas distintas de cero. Con
`with_retry(policy)`, las salidas distintas de cero se convierten en
`ShellError.NonZeroExit` y se pasan a `policy.retry_on` mientras queden intentos
(`max_attempts` incluye el intento inicial).

Constructores de `ShellRetryPolicy`: `simple(max)` (jitter completo exponencial
de 1 s–30 s, reintenta todo excepto `PermissionDenied`),
`on_exit_codes(max, codes)` (jitter de 500 ms–15 s) y
`custom(max, backoff, retry_on)`.

`with_timeout(duration)` aplica un único plazo límite total entre intentos y
esperas de retroceso; `with_cancel(token)` compone la cancelación externa con el
plazo límite. Cualquiera de los dos interrumpe la espera de reintento y termina un
proceso hijo activo con `ShellError.Cancelled`.

## Escape de shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` previene la inyección de comandos en cuatro dialectos de shell:

| Tipo / Función | Superficie | Función |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` en Linux/macOS, `Cmd` en Windows) | Selecciona las reglas de entrecomillado del shell de destino |
| `ShellEscape` | Protocolo con `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Implementaciones integradas: `Text`, `Int`, `Bool`, `&T`, `List<T>` (unida con espacios), `Maybe<T>` (`""` en `None`), `ShellRaw`. | Restricción requerida para `${expr}` en `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Excepción literal sin entrecomillar que respalda `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Entrecomillado puro de una sola pasada por dialecto |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Une tokens entrecomillados con espacios |
| `validate_sh` | `fn(s: &Text) -> Bool` | Comprueba comillas simples/dobles equilibradas y barra invertida final |

## Tuberías tipadas y transductores (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` devuelve un `Pipeline<Text, Text>` (`len(&self) -> Int` informa el conteo de etapas) que ejecuta etapas `Command`
intercaladas con etapas de línea (`with_map`, `with_filter`, `with_take`,
`with_drop`, `with_transducer`) en el orden exacto de declaración. Las etapas
`Command` contiguas se unen mediante tuberías de shell; las etapas de línea se
ejecutan en su posición declarada y transmiten su salida transformada por flujo
a la entrada stdin de cualquier comando posterior con manejo de contrapresión
sin bloqueos, manejo de salida anticipada (tubería rota) y soporte de
cancelación. Las tuberías compuestas solo por comandos se ejecutan directamente y
conservan literalmente el código de salida, stderr y los bytes sin procesar.

Ejecute las tuberías con `run()`, `run_in(&ctx)`,
`run_with_cancel(&token, grace)` o
`run_with_cancel_in(&ctx, &token, grace)`, conservando los límites de permisos
y entorno del `ShellContext` activo o explícito en todas las etapas.

`core.shell.transducer` proporciona factorías orientadas a shell sobre
`core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Categoría | Exportaciones |
| --- | --- |
| Operadores sin estado | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Operadores con estado | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Composición | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Sumideros | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Controladores | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` consume `xs` en orden y se detiene de inmediato cuando una
etapa o sumidero devuelve `ReduceResult.Reduced(acc)`. Para pliegues con estado,
empareje `StatefulTransducer.new(initial_state, operation)` con
`let (mut state, operation) = stage.into_parts();` y pase `operation` y
`&mut state` a `transduce_stateful`.

## DSLs de comandos tipados (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Los tres DSL modelan comandos como tipos suma algebraicos con átomos de
refinamiento validados (`parse(Text) -> Result<T, ShellError>`), un renderizador
con entrecomillado `.render() -> Text` / `.render_for(ShellFlavour) -> Text` y
un ejecutor asíncrono de primera clase (`git`, `docker`, `kubectl`) que
renderiza y despacha mediante `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Átomos y enumeraciones validadas:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Variantes de `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Ejecutor:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{GitCmd, GitLogFormat, git};

let log = git(GitCmd.Log {
    format:    GitLogFormat.Oneline,
    max_count: Maybe.Some(20),
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
}).await?.ok()?;
```

### `core.shell.dsl.docker` {#core-shell-dsl-docker}

- **Átomos y auxiliares validados:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Variantes de `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Ejecutor:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{DockerCmd, DockerImage, docker};
mount core.io.path.PathBuf;

let img = docker(DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],
}).await?.ok()?;
```

### `core.shell.dsl.kubectl` {#core-shell-dsl-kubectl}

`KubectlCmd<R: KubeResource>` parametriza comandos mediante un tipo marcador que
implementa `KubeResource`:

| Tipo marcador | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Átomos y enumeraciones validadas:** `KubeName.parse` (etiqueta DNS-1123, ≤ 63 caracteres), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Variantes de `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Llamar a `render` sobre `Logs` o `Exec` para un marcador de recurso donde `supports_logs()` / `supports_exec()` sea `false` provoca un pánico.
- **Ejecutor:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Funciones integradas puras y utilidades del sistema de archivos (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Operaciones integradas de archivos y PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Las implementaciones en Verum puro sobre `core.io.fs` y `core.base.env` evitan
lanzar subprocesos y exponen errores uniformes `Result<..., ShellError>`:

| Grupo | Funciones |
| --- | --- |
| Copiar / mover / borrar | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (recurre a copia+borrado entre volúmenes), `rm(path)`, `rm_rf(path)` (tiene éxito si la ruta ya no existe) |
| Directorios | `mkdir(path)`, `mkdir_p(path)` |
| Leer / escribir | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Consultas y PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (comprueba `.exe`/`.cmd`/`.bat` en Windows), `command_exists(&program)` |
| Auxiliares temporales | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Expansión de rutas con glob (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` devuelve valores `PathBuf` ordenados
lexicográficamente bajo un directorio base explícito. `glob`, `glob_files`,
`glob_dirs` y `glob_with_hidden` operan desde el directorio de trabajo del
proceso. `*` permanece dentro de un único componente de ruta, `**` atraviesa
separadores, `?` coincide con un byte distinto del separador y `[abc]`/`[!abc]`
coinciden con clases de caracteres. El recorrido entra en directorios reales y
omite el descenso por enlaces simbólicos; los patrones inválidos devuelven
`ShellError.SpawnFailed`.

### Observación de rutas (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` sondea el directorio actual cada 200 ms;
`watch_with(pattern, interval, filter)` configura el intervalo y `WatchFilter`
(`default()` omite coincidencias iniciales con un rebote de 100 ms;
`with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` tiene cuatro
variantes: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`,
`Deleted { path }` y `Renamed { path }` (todas exponen `.path()`).

Inicie los observadores dentro de un `AsyncRuntime` activo, lea eventos mediante
`handle.receiver.recv_fut().await` o `handle.for_each(f).await`, y deténgalos
mediante `handle.job.kill().await`. En macOS, `watch_native(pattern)` usa
`kqueue` (suscribiéndose a las rutas coincidentes iniciales; `Modified` porta
marcas de tiempo `Maybe.None`). En Linux, la compilación nativa de inotify falla
actualmente; en Windows, `watch_native` recurre al sondeo periódico.

## Utilidades puras de texto (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Alternativas puras en proceso frente al lanzamiento de `grep`, `sed`, `awk`,
`sort`, `uniq` y `wc`:

| Función / Tipo | Signatura | Comportamiento |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Filtro de líneas por subcadena exacta, insensible a mayúsculas o invertido |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filtro de líneas por expresión regular / extracción de la primera coincidencia por línea coincidente |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Reemplazo literal o por expresión regular (admite retroreferencias `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Reemplazo literal por línea |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Extracción de campo indexada desde 0 por espacios en blanco o separador explícito (`""` si falta) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Ordenación lexicográfica y deduplicación consecutiva |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implementa `Clone`, `PartialEq`, `Eq`, `Debug`) | Conteo de líneas, palabras y bytes |
| `column_format` | `(&List<List<Text>>) -> Text` | Formateador tabular alineado con espacios de ancho automático |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Envoltorios de transductor compatibles con `Pipeline` |

## Recursos gestionados por CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` y `FileLock` son tipos `affine` que liberan
automáticamente los manejadores del sistema operativo al destruirse; `SharedFd`
proporciona compartición por conteo de referencias entre tareas asíncronas.

| Tipo | API principal | Comportamiento al destruir (`Drop`) |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Cierra el descriptor `File` subyacente |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Cierra el manejador y desenlaza el archivo salvo que se persista |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Libera el bloqueo consultivo de archivo completo y cierra el archivo |
| `SharedFd` | `new(ShellFd)`, `clone(&self) -> SharedFd` inherente (no el protocolo `Clone`), `as_raw()`, `is_unique()` | Cierra el descriptor cuando se descarta el último clon |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // el bloqueo consultivo se libera automáticamente aquí
```

## Contexto, permisos y `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, pila de DI con ámbito y auxiliares libres (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` encapsula directorio de trabajo, anulaciones aditivas de entorno,
dialecto de shell, binario de shell, `PermissionSet`, `MockLayer` opcional,
`verbose` y `dry_run`:

- **Constructores:** `ShellContext.default()`, `ShellContext.for_tests()` (simulación vacía estricta + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Constructores encadenables:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Auxiliares de resolución:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Auxiliares libres:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — cada uno lee el `ShellContext` activo mediante `current_shell_context()` y deriva una copia actualizada sin mutar el estado global del proceso.

`core.shell.context` mantiene una pila `ShellContext` con ámbito segura entre hilos y protegida por `Mutex` consultada por `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (cuando no se establece `.with_context(...)`) y `cwd` / `cd` / `set_env`:

| Función / Tipo | Signatura | Comportamiento |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Devuelve un clon de instantánea del `ShellContext` superior, recurriendo a `ShellContext.default()` cuando la pila está vacía |
| `push_shell_context` | `fn(ctx: ShellContext)` | Apila `ctx` como el `ShellContext` activo |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Desapila y devuelve el `ShellContext` apilado más recientemente, si hay alguno |
| `set_shell_context` | `fn(ctx: ShellContext)` | Reemplaza el `ShellContext` activo en la cima de la pila (o lo apila cuando la pila está vacía) |
| `reset_shell_context` | `fn()` | Limpia todos los marcos instalados, restaurando `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Guarda RAII que apila `ctx` al entrar y lo desapila automáticamente en `Drop` (o antes mediante `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Ejecuta `body` dentro de `ShellContextGuard.enter(ctx)`, restaurando el contexto anterior al retornar o desenrollar |

Para tareas asíncronas concurrentes que requieran aislamiento por tarea sin tocar la pila ambiental de todo el proceso, pase `&ctx` explícitamente usando `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` o `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Instalación RAII con ámbito sobre la pila ShellContext activa:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // el ShellContext anterior se restaura aquí

    // Contexto explícito por llamada (aislado por tarea, sin mutación de la pila ambiental):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Auxiliar síncrono con ámbito:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Permisos de shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` porta listas de permitidos opcionales independientes (`run`,
`fs_read`, `fs_write`, `net`, `env`) junto al tipo suma `PermissionKind` (`Run`,
`FsRead`, `FsWrite`, `Net`, `Env`). Comience con `PermissionSet.deny_all()` y
habilite capacidades mediante `with_run`, `with_fs_read`, `with_fs_write`,
`with_net` y `with_env`, o utilice `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` coincide con una ruta exacta de programa o su nombre base.
- `check_fs_read` / `check_fs_write` comparan rutas absolutas normalizadas
  léxicamente frente a directorios literales (cubriendo descendientes) o patrones
  glob.
- `check_net(host, port)` coincide con hosts exactos, dominios comodín
  (`*.example.invalid:443`) y CIDR IPv4/IPv6 (`[::1]:22`); el puerto `0`
  solicita una comprobación solo de host.
- `check_env` coincide con nombres completos de variables.
- `parse_frontmatter(source)` analiza directivas `// !@permission(...)` sobre
  una línea base `deny_all()` (o devuelve `unrestricted()` cuando no hay ninguna
  directiva presente).

### `MockLayer` — scripts de shell verificables {#8-mocklayer-testable-shell-scripts}

Construya un contexto simulado a partir de una lista de valores `MockResponse`
usando `MockResponse.success(pattern, stdout)` y
`MockResponse.failure(pattern, stderr, code)`:

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, MockResponse,
    sh_check, sh_check_in, ShellError,
};

async fn test_deploy_commands() -> Result<(), ShellError> {
    let ctx = ShellContext.mock([
        MockResponse.success("git status", "On branch main\nnothing to commit\n"),
        MockResponse.success("docker ps", ""),
    ]);

    // Despacho con contexto explícito (sin crear subprocesos):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // O instalar en la pila ambiental con ámbito para que los auxiliares anidados hereden el mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` es estricto (`strict_no_match = true`, lanzando
`ShellError.SpawnFailed` ante comandos sin coincidencia);
`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` deja pasar si
no hay coincidencia. La coincidencia comprueba primero el comando exacto, luego
contención de subcadena y después el comodín `"*"`. Al controlar un `MockLayer`
directamente en pruebas unitarias mediante `mock.dispatch(&cmd)`,
`mock.recorded_calls()` devuelve el registro de comandos despachados.

## Trabajos en segundo plano y transmisión en flujo (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Trabajos en segundo plano (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Llame a `background(command)` o `background_with_grace(command, grace)` dentro de
una tarea asíncrona activa para obtener un `JobHandle` (`command()`,
`is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Tanto `wait()` como
`kill()` consumen el manejador; esperar a `JobWait` devuelve
`Result<ShellResult, ShellError>`.

| Orquestador | Signatura | Semántica |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Espera a todos los manejadores en orden de entrada |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Ejecuta todos los comandos concurrentemente; los errores no abortan a los hermanos |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Limita los comandos concurrentes cuando `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Cancela los pares al primer error o salida distinta de cero; espera la limpieza antes de devolver el primer error |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Ejecución estructurada en vivero (*nursery*); las salidas distintas de cero se asignan a `NonZeroExit` por elemento |

### Transmisión acotada de líneas (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` devuelve un `LineStream`
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, métodos
`collect()` y `for_each(f)`). `StreamConfig` mantiene sus campos privados; `StreamConfig.default()` establece `buffer = 256`,
`on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB`; los preajustes `StreamConfig.lossy(cap)` (`DropOldest`) y
`StreamConfig.sampled(cap, interval)` (`Sample(interval)`), junto con
`OverflowPolicy.DropNewest` y
`OverflowPolicy.Coalesce(fn(Text, Text) -> Text)`, controlan la contrapresión.
`stream_lines(&command)` envuelve esto como un generador asíncrono con
`max_memory = 0`.

## Solicitudes interactivas, progreso y señales (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Solicitudes interactivas (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Muestra un aviso y lee una línea (`input_opt` devuelve `Maybe.None` en EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Devuelve `default` ante entrada vacía |
| `input_required` | `(&Text) -> Text` | Vuelve a solicitar hasta obtener una entrada no vacía |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Vuelve a solicitar imprimiendo `× <msg>` hasta que el validador devuelva `Result.Ok` |
| `password` | `(&Text) -> Text` | Lee una línea de contraseña (las capas intermedias de desactivación de eco de plataforma son actualmente operaciones sin efecto, por lo que la entrada sigue haciendo eco hasta conectar los intrínsecos de eco de terminal) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (por defecto `false`) o `[Y/n]` (por defecto `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Selección en menú numerado (visualización basada en 1; `multi_select` devuelve índices basados en 0) |

### Barras de progreso e indicadores giratorios (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implementa `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Muestra el tiempo transcurrido y el ETA mediante retorno de carro.
- `Spinner` (`@must_consume`, implementa `Drop`): `Spinner.start(label)` lanza una animación asíncrona en el tiempo de ejecución actual usando `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` devuelve un `Future` que cancela la tarea, limpia la línea e imprime el mensaje final.

### Manejadores de señales (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Elemento | Signatura | Comportamiento |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala un manejador de señal de proceso sin entorno capturado |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Instala un manejador para `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Registra `handler` en `Int`, `Term` y `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Instalación con ámbito y restauración RAII mediante `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body` y luego restablece la disposición |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Restaura la disposición anterior del SO en `release()` o `Drop` |

Pasar una señal no capturable (`Signal.Kill` o `Signal.Stop`) a `trap` o `SignalGuard.install` devuelve `Result.Err(SignalError.Uncatchable(sig))` sin modificar las disposiciones de señales del proceso.

## Configuración de scripts con tipos de refinamiento (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` proporciona átomos de configuración analizados que rechazan
entradas inválidas con `ShellError.SpawnFailed`:

| Tipo | Contrato de validación | Accesores |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — exige al menos un elemento | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — comprueba `min <= len <= max`; implementa `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — coincide con `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — rechaza bytes NUL (`\0`) incrustados | `as_text()` |
| `SemVerRef` | `parse(s)` — cadena de versión semántica | `as_text()` |
| `PortNumber` | `parse(n)` — entero en `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nombre de host RFC-1123, ≤ 253 caracteres | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 caracteres en minúscula/dígito/punto/guion, sin `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — combina `KubeName`, `SemVerRef`, `KubeNamespace`, ruta `.yaml`/`.yml` y `timeout: PortNumber` | Campos públicos (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Auxiliares de scripts (`core.shell.script`) {#script}

Utilidades integrales para scripts de shell independientes `#!/usr/bin/env verum`:

| Función | Signatura | Comportamiento |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Devuelve los argumentos CLI suministrados por el usuario (excluyendo `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Devuelve el `n`-ésimo argumento de usuario (indexado desde 0) |
| `args_count` | `fn() -> Int` | Conteo de argumentos de usuario |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Termina inmediatamente con `code`, `0` o `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Imprime `msg` en stderr y termina con `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Analiza la cabecera `// !@permission(...)` en un `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Lee `path` y llama a `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Sale con `0` ante `Result.Ok(())`, o imprime `error: ...` en stderr y sale con `1` ante `Result.Err` |

```verum
mount core.shell.script.{arg, die, script_main};
mount core.shell.{sh_check, ShellError};

async fn run_task() -> Result<(), ShellError> {
    let target = match arg(0) {
        Maybe.Some(t) => t,
        Maybe.None => die(&"usage: deploy.vr <environment>", 2),
    };
    let out = sh_check(&f"echo Deploying to {target}").await?;
    print(f"{out.stdout()}");
    Result.Ok(())
}

async fn main() {
    script_main(run_task().await).await;
}
```

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` y `default_flavour` cubiertos; los métodos de iteración de caracteres de `Escaper` se prueban a nivel de lenguaje) |
| `core.shell.command` | **partial** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **partial** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **partial** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **partial** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **partial** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **unverified** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **unverified** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **partial** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **unverified** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **partial** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **partial** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **partial** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **partial** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **partial** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **partial** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **partial** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **partial** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **partial** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **partial** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **partial** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **partial** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`, `interactive` | **unverified** | Sin directorio de suite independiente todavía |

## Véase también {#see-also}

- [Recetario: scripting de shell](../cookbook/shell-scripting.md) — recetas prácticas con `core.shell`.
- [Recetario: construcción de una herramienta CLI](../cookbook/cli-tool.md) — combinación de `core.cli` y `core.shell`.
- [Modo script](../getting-started/script-mode.md) — scripts independientes, shebangs y aislamiento CLI con `--allow`.
- [`core.cli`](./cli.md) — análisis declarativo y verificación de argumentos CLI.
- [`core.script`](./script.md) — incrustación de scripts Verum dentro de un programa anfitrión en Verum.
- [`core.io`](./io.md) — primitivas subyacentes de archivos y procesos.
- [`core.context`](./context.md) — sustrato de inyección de dependencias para `ShellContext`.

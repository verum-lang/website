---
title: "Scripting de shell"
description: "Scripts de shell con calidad de producción, escape seguro por tipos, concurrencia estructurada, DSL de comandos tipados y verificación."
locale: "es"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/es/docs/cookbook/shell-scripting"
---

# Scripting de shell {#shell-scripting}

El marco de scripting de shell de Verum (`core/shell/`) reemplaza los scripts
improvisados en `bash` o estilo `zx` por un entorno de ejecución totalmente
tipado y verificable que escala desde comandos puntuales de una línea hasta
demonios de larga duración. Todo lo que sigue asume una única importación:

```verum
mount core.shell.*;
```

Esto pone en ámbito el ejecutor (`run`, `sh`, `Executor`), los auxiliares de
concurrencia estructurada (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`), flujo continuo
(`stream_lines`), DSL de comandos tipados (`git`, `docker`, `kubectl`),
funciones integradas (`cp`, `which`, `mkdir_p`), entradas interactivas
(`input`, `confirm`, `password`), indicadores de progreso (`Progress`,
`Spinner`) y los auxiliares de configuración con tipos de refinamiento.

Para la referencia completa de la API, consulta
[stdlib → shell](../stdlib/shell.md).

## Inicio rápido {#quick-start}

Escapa argumentos no confiables de forma segura para shells POSIX con `Escaper.posix` y
valida la sintaxis del comando con `validate_sh`:

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## Cómo elegir una API de ejecución de shell {#choosing-a-shell-api}

| Necesidad | API | ¿Autoescapado? | Notas |
|---|---|---|---|
| Comando rápido con variables interpoladas | `sh#"cmd ${arg}".run_check().await?` | Sí (`ShellEscape`) | Opción predeterminada; falla si el código de salida es distinto de cero |
| Inspeccionar el código de salida sin fallar si es distinto de cero | `sh#"cmd ${arg}".run().await` | Sí (`ShellEscape`) | Devuelve `ShellResult` directamente con `code()`, `success()`, `text()`, `stderr()` |
| Transmitir `stdout` grande línea a línea | `stream_lines(cmd)` | Sí | Memoria constante para seguimiento de registros (*logs*) o tuberías grandes |
| Argumentos programáticos, variables de entorno, tiempos límite, reintentos | `Executor` / `Pipeline` | Sí (lista `argv`) | Ideal para bibliotecas reutilizables y canalizaciones estructuradas |
| Constructores tipados de subcomandos | `core.shell.dsl.{git, docker, kubectl}` | Sí | Banderas tipadas y salidas estructuradas para herramientas CLI habituales |

## Despacho por literal etiquetado con autoescape {#tagged-literal-dispatch-with-auto-escape}

La primitiva fundamental es el literal etiquetado `sh#"..."`. Cada `${expr}`
dentro del literal pasa automáticamente por el protocolo `ShellEscape`, de modo
que los datos del usuario no pueden escapar de su forma entrecomillada:

`sh#"..."` construye un valor `ShellCommand` — autoescapado, pero aún no
ejecutado. Ejecutarlo es un paso explícito y separado (`.run()` o
`.run_check()`, ambos `async`), leyendo el `ShellContext` activo local al hilo
(`core.shell.context.current_shell_context()`, o pasa un contexto explícito con
`.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // seguro — incluso si user_input es "'; rm -rf /"
    Result.Ok(())
}
```

Cuando realmente necesites empalmar texto de shell sin escapar (poco común y
peligroso), usa `$unsafe{...}` dentro de un bloque `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Recetas rápidas {#quick-recipes}

### Ejecutar un comando y capturar su salida {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, recortado
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Encadenar tuberías a través de varios comandos {#pipe-through-several-commands}

`Text` no tiene un método `parse`: la conversión es un protocolo `from_str`
llamado **sobre el tipo de destino**, no encadenado desde la cadena de origen:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### Analizar salida JSON en un valor tipado {#parse-json-output-into-a-typed-value}

No existe una facilidad general para «analizar texto JSON como tipo `T`». El
único protocolo tipado de JSON a valor en la biblioteca estándar
(`JsonDeserialize<T>`) pertenece al extractor de cuerpos de petición HTTP de
Weft: está ligado a comprobaciones de `Content-Type` y códigos de estado HTTP,
no disponible para texto arbitrario. Lo que está disponible de forma general es
`core.encoding.json.parse`, que devuelve un árbol `JsonValue` no tipado que
recorres manualmente:

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

Si tu programa necesita registros `Pod` completos en lugar de un recuento,
amplía la rama `match` anterior campo a campo (`JsonValue.JsonString` para
`name`, `JsonValue.JsonBool` para `ready`); hoy no existe un `derive` que lo
haga por ti fuera de la ruta de manejadores de Weft.

### Ejecutar comandos en paralelo {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Transmitir salida de larga duración en flujo {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Para productores muy rápidos, usa la variante acotada con política explícita de
desbordamiento:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Cancelación con periodo de gracia {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

El ejecutor envía primero `SIGTERM`, espera hasta `5s` a una salida ordenada y
luego escala a `SIGKILL`, siguiendo las convenciones estándar de apagado en
Unix.

### Reintentos con retroceso exponencial {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## DSL de comandos tipados {#typed-command-dsls}

Para herramientas invocadas con frecuencia, prefiere los tipos de comandos
algebraicos frente a `sh#` libre. Cada DSL ofrece átomos de argumentos con
tipos de refinamiento y un método `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Las URL y los *refspecs* no válidos se rechazan al construirlos:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — refinamiento violado
```

### Docker {#docker}

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl {#kubectl}

El DSL de `kubectl` está parametrizado por un tipo marcador `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), que aporta el
sustantivo del recurso y los indicadores de capacidad (`supports_logs()`,
`supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Al renderizar `KubectlCmd.Logs` o `KubectlCmd.Exec`, `render()` comprueba
`R.supports_logs()` y `R.supports_exec()` en tiempo de ejecución y entra en
pánico si se invoca sobre un recurso que no admite esa operación (por ejemplo,
`KubectlCmd<ConfigMap>.Logs`).

## Funciones integradas (sin crear subprocesos) {#built-ins-no-spawning}

Implementaciones en Verum puro de operaciones habituales de archivos. Más
rápidas que lanzar `cp`/`rm`/`which` en cada llamada, e idénticamente portables
entre plataformas:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Configuraciones con tipos de refinamiento {#refinement-typed-configurations}

`core/shell/verify.vr` proporciona átomos de refinamiento reutilizables. Los
constructores devuelven `Err` ante entradas inválidas. `NonEmpty.from_list`
acepta una lista con propiedad e informa `ShellError.SpawnFailed` ante una
entrada vacía. Para una entrada no vacía, `first()` toma prestado su primer
elemento e `into_list()` devuelve los elementos en su orden original.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` también comprueba el nombre del servicio, la versión, el
espacio de nombres, la extensión del manifiesto y el tiempo de espera.

## Entradas interactivas {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Indicadores de progreso {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

Inicia el *spinner* desde una tarea en el entorno de ejecución activo. Una
descarga puede conservar el manejador devuelto hasta su evento de finalización.
Devuelve el futuro de parada al planificador para imprimir el recuento final de
bytes después de detenerse la animación. Liberar el manejador cancela la
animación y limpia la línea.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Permisos (cabecera) {#permissions-frontmatter}

Para scripts independientes de Verum ejecutados con `verum` o `verum run`,
declara los permisos exigidos en tiempo de ejecución dentro de un bloque de
metadatos TOML `// /// script` (y amplíalos o anúlalos con `--allow`,
`--allow-all` o `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Consulta [Modo script — Aislamiento de scripts con permisos](../getting-started/script-mode.md#frontmatter)
para conocer la gramática completa de permisos de la CLI en Tier 0 y Tier 1 AOT.

A nivel de biblioteca, `core.shell.permissions.parse_frontmatter` y
`bootstrap_from_file` también analizan directivas `// !@permission(...)` en un
`PermissionSet` / `ShellContext` que puedes comprobar directamente (`check_run`,
`check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## `ShellContext` con ámbito y pruebas con mocks {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` gestiona una pila segura entre hilos de valores
`ShellContext` (directorio de trabajo, anulaciones aditivas de entorno, dialecto
de shell, permisos y `MockLayer`) leída automáticamente por `sh`, `sh_check`,
`run`, `sh_with_cancel`, `run_with_cancel` y los literales `sh#"..."`:

- **Ámbito síncrono**: `with_shell_context(ctx, || { ... })` apila `ctx`, ejecuta
  la clausura y restaura el contexto anterior al retornar o desenrollar.
- **Guarda RAII (ideal para `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  apila `ctx` y lo desapila automáticamente cuando `_guard` se descarta (o antes
  mediante `guard.release()`). Lee la instantánea activa en cualquier momento con
  `current_shell_context()`.
- **Despachadores explícitos por llamada**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` y `ShellCommand.{run_in, run_check_in}` se ejecutan bajo
  un `&ShellContext` explícito sin tocar la pila ambiental — ideal para tareas
  concurrentes en un `nursery`.
- **`Executor` vinculado**: `Executor.new().with_context(ctx)` adjunta un
  `ShellContext` directamente al pipeline de tiempo límite, reintento y
  cancelación de un ejecutor.

Construye respuestas simuladas `ShellContext.mock([...])` para probar la lógica
de shell de forma hermética sin lanzar procesos reales:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Contexto ambiental con ámbito mediante guarda RAII (intercepta sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Despacho explícito por llamada (cero mutación ambiental):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor vinculado a un contexto simulado:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Usa `ShellContext.for_tests()` para obtener una capa simulada vacía estricta
emparejada con `PermissionSet.deny_all()`, y `cd(&path)` / `set_env(&key, &val)`
para derivar contextos modificados a partir de `current_shell_context()`.
Consulta [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
para ver el orden de precedencia de coincidencia (exacta → subcadena → comodín
`"*"`) y `recorded_calls()`.

## Véase también {#see-also}

- [stdlib → shell](../stdlib/shell.md) — referencia completa de la API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementación
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — cobertura de comprobación de tipos

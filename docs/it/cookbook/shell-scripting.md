---
title: Scripting di shell
description: Script di shell pronti per la produzione con escape type-safe, concorrenza strutturata, DSL di comando tipizzati e verifica.
locale: "it"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/it/docs/cookbook/shell-scripting"
---

# Scripting di shell {#shell-scripting}

Il framework di scripting di shell di Verum (`core/shell/`) sostituisce
gli script ad-hoc in stile `bash` o `zx` con un runtime completamente
tipizzato e verificabile che scala da one-liner usa-e-getta a demoni a
lunga esecuzione. Tutto ciò che segue presuppone un unico import:

```verum
mount core.shell.*;
```

Questo porta nello scope l'esecutore (`run`, `sh`, `Executor`), gli helper
di concorrenza strutturata (`background`, `parallel`, `parallel_bounded`,
`fail_fast`, `fanout`), lo streaming (`stream_lines`), i DSL di comando
tipizzati (`git`, `docker`, `kubectl`), le funzioni integrate (`cp`, `which`,
`mkdir_p`), i prompt interattivi (`input`, `confirm`, `password`), gli
indicatori di avanzamento (`Progress`, `Spinner`) e gli helper di
configurazione basati sui tipi di raffinamento.

Per il riferimento completo delle API vedi
[stdlib → shell](../stdlib/shell.md).

## Avvio rapido {#quick-start}

Esegui l'escape sicuro di argomenti non fidati per le shell POSIX con
`Escaper.posix` e valida la sintassi del comando con `validate_sh`:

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

## Scegliere un'API per l'esecuzione shell {#choosing-a-shell-api}

| Esigenza | API | Auto-escape? | Note |
|---|---|---|---|
| Comando rapido con variabili interpolate | `sh#"cmd ${arg}".run_check().await?` | Sì (`ShellEscape`) | Scelta predefinita; fallisce su codice di uscita diverso da zero |
| Ispezionare il codice di uscita senza fallire se diverso da zero | `sh#"cmd ${arg}".run().await` | Sì (`ShellEscape`) | Restituisce direttamente `ShellResult` con `code()`, `success()`, `text()`, `stderr()` |
| Streaming riga per riga di stdout voluminosi | `stream_lines(cmd)` | Sì | Memoria costante per il tailing di log o pipe di grandi dimensioni |
| Argomenti, variabili d'ambiente, timeout e retry programmatici | `Executor` / `Pipeline` | Sì (lista argv) | Ideale per librerie riutilizzabili e pipeline strutturate |
| Builder di sottocomandi tipizzati | `core.shell.dsl.{git, docker, kubectl}` | Sì | Flag tipizzati e output strutturati per gli strumenti CLI più comuni |

## Dispatch di letterali etichettati con auto-escape {#tagged-literal-dispatch-with-auto-escape}

La primitiva fondamentale è il letterale etichettato `sh#"..."`. Ogni
`${expr}` all'interno del letterale viene passato automaticamente
attraverso il protocollo `ShellEscape`, così i dati dell'utente non possono
uscire dalla propria forma quotata:

`sh#"..."` costruisce un valore `ShellCommand` — sottoposto ad auto-escape,
ma non ancora eseguito. Eseguirlo è un passo separato ed esplicito
(`.run()` o `.run_check()`, entrambi `async`), leggendo il `ShellContext`
thread-local attivo (`core.shell.context.current_shell_context()`, oppure
passando un contesto esplicito con `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // sicuro — anche se user_input è "'; rm -rf /"
    Result.Ok(())
}
```

Quando vuoi davvero inserire testo di shell senza escape (caso raro e
pericoloso), usa `$unsafe{...}` dentro un blocco `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Ricette rapide {#quick-recipes}

### Eseguire un comando e catturarne l'output {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, con whitespace rimossi agli estremi
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Concatenare più comandi in pipeline {#pipe-through-several-commands}

`Text` non ha un metodo `parse` — la conversione è un protocollo `from_str`
chiamato **sul tipo di destinazione**, non concatenato sulla stringa sorgente:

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

### Analizzare l'output JSON in un valore tipizzato {#parse-json-output-into-a-typed-value}

Non esiste una funzionalità generale per «analizzare testo JSON come tipo
`T`». L'unico protocollo nella stdlib da JSON tipizzato a valore
(`JsonDeserialize<T>`) appartiene all'estrattore del corpo delle richieste
HTTP di Weft — è collegato ai controlli `Content-Type` e ai codici di stato
HTTP, non è disponibile per testo arbitrario. Ciò che è disponibile in
generale è `core.encoding.json.parse`, che restituisce un albero
`JsonValue` non tipizzato da attraversare manualmente:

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

Se il tuo programma ha bisogno di record `Pod` completi anziché di un
conteggio, estendi il ramo `match` qui sopra campo per campo
(`JsonValue.JsonString` per `name`, `JsonValue.JsonBool` per `ready`); oggi
non esiste alcun `@derive` che lo faccia automaticamente al di fuori del
percorso degli handler Weft.

### Eseguire comandi in parallelo {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Streaming di output a lunga esecuzione {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Per produttori molto veloci, usa la variante limitata con politica di
overflow esplicita:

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

### Cancellazione con periodo di grazia {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

L'esecutore invia prima `SIGTERM`, attende fino a `5s` un'uscita ordinata,
poi passa a `SIGKILL` — seguendo le convenzioni standard di arresto Unix.

### Retry con backoff esponenziale {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## DSL di comando tipizzati {#typed-command-dsls}

Per strumenti invocati di frequente, preferisci i tipi di comando algebrici
rispetto a `sh#` in forma libera. Ciascun DSL fornisce atomi di argomento
con tipi di raffinamento e un metodo `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

URL e refspec non validi vengono rifiutati alla costruzione:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — raffinamento violato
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

Il DSL kubectl è parametrizzato su un tipo marcatore `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), che fornisce
il nome della risorsa e i flag di capability (`supports_logs()`,
`supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Quando renderizza `KubectlCmd.Logs` o `KubectlCmd.Exec`, `render()` verifica
`R.supports_logs()` e `R.supports_exec()` a runtime e va in panic se invocato
su una risorsa che non supporta tale operazione (ad esempio,
`KubectlCmd<ConfigMap>.Logs`).

## Funzioni integrate (senza spawning) {#built-ins-no-spawning}

Implementazioni in puro Verum delle operazioni più comuni sui file. Più
veloci rispetto allo spawn di `cp`/`rm`/`which` a ogni chiamata, e
identicamente portabili su tutte le piattaforme:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Configurazioni con tipi di raffinamento {#refinement-typed-configurations}

`core/shell/verify.vr` fornisce atomi di raffinamento riutilizzabili. I
costruttori restituiscono `Err` su input non validi. `NonEmpty.from_list`
accetta una lista posseduta e segnala `ShellError.SpawnFailed` per un
input vuoto. Per un input non vuoto, `first()` prende in prestito il primo
elemento e `into_list()` restituisce gli elementi nel loro ordine originale.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` controlla inoltre il nome del servizio, la versione,
il namespace, l'estensione del manifest e il timeout.

## Prompt interattivi {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Indicatori di avanzamento {#progress-indicators}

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

Avvia lo spinner da un task sul runtime attivo. Un download può conservare
l'handle restituito fino al suo evento di completamento. Restituisci il
future di arresto allo scheduler per stampare il conteggio finale dei byte
dopo che l'animazione si è fermata. Il drop dell'handle cancella
l'animazione e pulisce la riga.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Permessi (frontmatter) {#permissions-frontmatter}

Per script Verum autonomi eseguiti tramite `verum` o `verum run`, dichiara
le concessioni di capability applicate in un blocco di metadati TOML
`// /// script` (e sostituiscile o estendile con `--allow`, `--allow-all`
o `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Vedi [Modalità script — Isolare gli script in sandbox con i permessi](../getting-started/script-mode.md#frontmatter)
per la grammatica completa dei permessi da CLI tra Livello 0 e Livello 1 AOT.

A livello di libreria, `core.shell.permissions.parse_frontmatter` e
`bootstrap_from_file` analizzano anche le direttive `// !@permission(...)`
in un `PermissionSet` / `ShellContext` che puoi ispezionare direttamente
(`check_run`, `check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## `ShellContext` con ambito e test con mock {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` gestisce uno stack thread-safe di valori `ShellContext`
(directory di lavoro, override additivi dell'ambiente, dialetto di shell,
permessi e `MockLayer`) letto automaticamente da `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel` e dai letterali `sh#"..."`:

- **Ambito sincrono**: `with_shell_context(ctx, || { ... })` inserisce `ctx`,
  esegue la closure e ripristina il contesto precedente al ritorno o all'unwind.
- **Guardia RAII (ideale per `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  inserisce `ctx` e lo rimuove automaticamente al drop di `_guard` (o prima
  tramite `guard.release()`). Leggi lo snapshot attivo in qualsiasi momento con
  `current_shell_context()`.
- **Dispatcher espliciti per chiamata**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` e `ShellCommand.{run_in, run_check_in}` vengono eseguiti
  sotto un `&ShellContext` esplicito senza toccare lo stack ambientale — ideale
  per task concorrenti in una `nursery`.
- **`Executor` associato**: `Executor.new().with_context(ctx)` allega un
  `ShellContext` direttamente alla pipeline di timeout, retry e cancellazione
  di un esecutore.

Costruisci risposte predefinite `ShellContext.mock([...])` per testare in
modo ermetico la logica di shell senza avviare processi reali:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Contesto ambientale con ambito tramite guardia RAII (intercetta sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Dispatch esplicito per chiamata (zero mutazioni ambientali):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor associato a un contesto mock:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Usa `ShellContext.for_tests()` per un livello mock vuoto rigoroso abbinato a
`PermissionSet.deny_all()`, e `cd(&path)` / `set_env(&key, &val)` per derivare
contesti modificati da `current_shell_context()`. Vedi
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
per l'ordine di precedenza del matching (esatto → sottostringa → carattere jolly
`"*"`) e `recorded_calls()`.

## Vedi anche {#see-also}

- [stdlib → shell](../stdlib/shell.md) — riferimento completo delle API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementazione
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — copertura dei controlli di tipo

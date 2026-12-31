---
sidebar_position: 26
title: "core.shell — scripting di shell tipizzato"
description: "Il framework di scripting di shell tipizzato di Verum — letterali ShellCommand sh#\"...\", Executor con retry/timeout/cancellazione, composizione Pipeline e Transducer, DSL GitCmd/DockerCmd/KubectlCmd, descrittori di file e lock gestiti da CBGR, funzioni integrate pure, utilità di testo, prompt, avanzamento, segnali e helper per script."
status: partial
status_detail: "I test di conformità dell'interprete passano per core.shell.escape (complete) e suite parziali in core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker e dsl.kubectl). Executor, jobs, stream e i restanti sottomoduli runtime/interattivi restano non verificati; il dispatch DI con ambito di ShellContext è collegato in core.shell.exec, ShellCommand ed Executor."
slug: "/it/docs/stdlib/shell"
locale: "it"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — scripting di shell tipizzato {#core-shell-typed-shell-scripting}

**Livello:** Ring 5 (`domain`) · **Mount:** `mount core.shell.*;`

`core.shell` è il framework di scripting di shell di Verum. Abbina l'ergonomia di shell (letterali etichettati `sh#"..."`, pipeline, glob, watcher di file, prompt, segnali e funzioni integrate in-process su file e testo) alle garanzie di un linguaggio di sistema: interpolazione dei comandi con escape automatico, valori tipizzati `ShellResult` / `ShellError`, risorse del sistema operativo affini gestite da CBGR (`ShellFd`, `TempFile`, `FileLock`), policy di capability (`PermissionSet`) e DSL tipizzati per `git`, `docker` e `kubectl`.

Scegli `core.shell` per script di automazione, compilazione, distribuzione e DevOps che orchestrano processi e file. Scegli [`core.cli`](./cli.md) quando progetti interfacce complesse per flag e sottocomandi da riga di comando, e [`core.script`](./script.md) quando incorpori un interprete di script a runtime all'interno di un'applicazione host Verum.

### Scegliere un'interfaccia shell {#choosing-a-shell-interface}

| Interfaccia | Esempio | Ideale per |
|---|---|---|
| **Letterale taggato `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Comandi concisi con escape automatico contro shell injection |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Esecuzione diretta di processi con cancellazione esplicita e controlli sullo stato di uscita |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Passaggi di rete/CI instabili che richiedono retry, backoff e timeout |
| **`Pipeline` + trasduttori** | `pipeline(...).pipe(...).run()` | Comandi multi-stadio intercalati e trasformazioni di riga in-process |
| **DSL tipizzati (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Input raffinati (`GitUrl`, `DockerImage`, `KubeName`) che rifiutano subito argomenti malformati |
| **Funzioni integrate pure** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Operazioni multipiattaforma su file/percorsi senza avviare binari esterni |

## Avvio rapido {#quick-start}

### Escape puro dei comandi e utilità di testo (eseguibile senza avviare processi) {#pure-shell-helpers}

Costruisci comandi quotati in sicurezza e filtra/deduplica le righe interamente in-process, senza avviare alcun processo esterno:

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

### Esecuzione di comandi esterni e glob (`async`) {#async-shell-commands}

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

## Struttura dei moduli {#module-layout}

`mount core.shell.*;` riesporta la superficie API principale da tutti i sottomoduli:

| Sottomodulo | Esportazioni principali |
| --- | --- |
| `core.shell.command` | `ShellCommand` (il tipo valore dei letterali `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (riesportati da `core.shell.*`); monta `ExitStatus` e `ShellLinesIter` direttamente da `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (oltre a `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` da `core.base.iterator`) |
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

## Esecuzione dei comandi (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Funzioni principali dell'esecutore {#core-executor-functions}

I dispatcher standard risolvono il `ShellContext` attivo dallo stack dei contesti con ambito (`current_shell_context()`); le relative controparti `*_in` accettano un `&ShellContext` esplicito senza modificare lo stato ambientale:

| Funzione | Tipo di ritorno | Comportamento |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Esegue il testo del comando tramite `<shell> -c`; cattura stdout, stderr e stato di uscita. Gli errori di dispatch producono un risultato sintetico con codice di uscita `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Esegue il testo del comando tramite `<shell> -c`; fa emergere gli errori di dispatch come `Result.Err`. Un processo figlio completato conserva il proprio stato di uscita (chiama `.ok()?` per rifiutare uscite diverse da zero). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Esecuzione diretta passando `args: List<Text>` senza interpretazione della shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Esecuzione di shell annullabile; invia `SIGTERM` e dopo `grace: Duration` (`Duration.zero()` usa il valore predefinito di 5 s) invia `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Esecuzione diretta annullabile con identica terminazione a finestra di grazia. |

### `ShellResult` e `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` preserva i byte grezzi di stdout e stderr (la decodifica UTF-8 è opt-in): `.stdout()`, `.text()` (senza spazi iniziali/finali), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (converte un'uscita diversa da zero in `ShellError.NonZeroExit`) e `IntoIterator` sulle righe di stdout tramite `ShellLinesIter` (che implementa a sua volta sia `Iterator` sia `IntoIterator`).

Ogni variante di `ShellError` espone un campo pubblico `command: Text` (leggibile anche tramite `.command(&self) -> &Text`) e implementa `Display`, `Debug`, `Clone`, `PartialEq`, `Eq` e `Send` (`NonZeroExit` confronta `command`, `status.code()` e `stderr`):

| Variante `ShellError` | Altri campi pubblici |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` e letterali etichettati `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` costruisce un `ShellCommand` con semantica di valore senza eseguirlo immediatamente. Ogni interpolazione `${expr}` viene sottoposta automaticamente a escape tramite `ShellEscape` affinché i dati interpolati diventino un singolo token di shell sicuro; l'inserimento grezzo senza quoting richiede `$unsafe{expr}` all'interno di un blocco `unsafe`.

| Metodo su `ShellCommand` | Firma | Comportamento |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Incapsula testo di comando già sottoposto a escape |
| `as_text` | `fn(&self) -> &Text` | Prende in prestito il testo del comando catturato per la diagnostica |
| `run` | `async fn(&self) -> ShellResult` | Esegue tramite `sh` sotto il `ShellContext` attivo |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Esegue tramite `sh_in` sotto un `ShellContext` esplicito |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Esegue tramite `sh_check` sotto il `ShellContext` attivo |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Esegue tramite `sh_check_in` sotto un `ShellContext` esplicito |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Esegue tramite `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Annulla dopo `after` con finestra di grazia di 5 s |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Generatore asincrono che emette le righe di stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` sensibile alla backpressure |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Unisce come `self \| other` in una singola invocazione di shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Accoda `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Accoda `> path` (il chiamante deve eseguire l'escape di `path`) |

### `Executor` e tentativi ripetuti (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` è un builder immutabile (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). Chiamare `with_context(ctx: ShellContext)` associa un override esplicito di `ShellContext` in modo che `Executor.sh` ed `Executor.run` effettuino il dispatch tramite `sh_with_cancel_in` / `run_with_cancel_in` senza consultare o mutare lo stack ambientale; quando è omesso, `Executor` legge lo stack `ShellContext` attivo. Senza una policy di retry, `Executor.sh` ed `Executor.run` restituiscono lo stato del processo figlio completato incluse le uscite diverse da zero. Con `with_retry(policy)`, le uscite diverse da zero vengono convertite in `ShellError.NonZeroExit` e passate a `policy.retry_on` finché restano tentativi (`max_attempts` include il tentativo iniziale).

Costruttori di `ShellRetryPolicy`: `simple(max)` (jitter completo esponenziale 1 s–30 s, riprova tutto tranne `PermissionDenied`), `on_exit_codes(max, codes)` (jitter 500 ms–15 s) e `custom(max, backoff, retry_on)`.

`with_timeout(duration)` impone un'unica scadenza complessiva tra tentativi e ritardi di backoff; `with_cancel(token)` compone la cancellazione esterna con la scadenza. Entrambi interrompono l'attesa del retry e terminano il processo figlio attivo con `ShellError.Cancelled`.

## Escape di shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` previene l'injection di shell in quattro dialetti di shell:

| Tipo / Funzione | Superficie | Ruolo |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` su Linux/macOS, `Cmd` su Windows) | Seleziona le regole di quoting della shell target |
| `ShellEscape` | Protocollo con `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Impl integrate: `Text`, `Int`, `Bool`, `&T`, `List<T>` (unite da spazi), `Maybe<T>` (`""` su `None`), `ShellRaw`. | Vincolo richiesto per `${expr}` in `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Opt-out letterale senza quoting alla base di `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Quoting puro a singolo passaggio per dialetto |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Unisce i token quotati con spazi |
| `validate_sh` | `fn(s: &Text) -> Bool` | Verifica virgolette singole/doppie bilanciate e backslash finale |

## Pipeline tipizzate e trasduttori (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` restituisce una `Pipeline<Text, Text>` (`len(&self) -> Int` riporta il numero di stadi) che esegue stadi `Command` e stadi di riga (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) intercalati nell'esatto ordine di dichiarazione. Gli stadi `Command` contigui si uniscono con pipe di shell; gli stadi di riga vengono eseguiti nella posizione dichiarata e inviano in streaming il loro output trasformato nello stdin di qualsiasi comando successivo con gestione non bloccante della contropressione, gestione dell'uscita anticipata (broken pipe) e supporto alla cancellazione. Le pipeline composte solo da comandi vengono eseguite direttamente e preservano invariati stato di uscita, stderr e byte grezzi.

Esegui le pipeline con `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` o `run_with_cancel_in(&ctx, &token, grace)` — preservando i permessi del `ShellContext` attivo o esplicito e i confini dell'ambiente in ogni stadio.

`core.shell.transducer` fornisce factory orientate alla shell su `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Categoria | Esportazioni |
| --- | --- |
| Operatori senza stato | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Operatori con stato | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Composizione | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Sink | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Driver | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` consuma `xs` in ordine e si arresta immediatamente quando uno stadio o un sink restituisce `ReduceResult.Reduced(acc)`. Per le fold con stato, abbina `StatefulTransducer.new(initial_state, operation)` con `let (mut state, operation) = stage.into_parts();` e passa `operation` e `&mut state` a `transduce_stateful`.

## DSL tipizzati per comandi (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Tutti e tre i DSL modellano i comandi come tipi somma algebrici con atomi di raffinamento validati (`parse(Text) -> Result<T, ShellError>`), un renderer con quoting `.render() -> Text` / `.render_for(ShellFlavour) -> Text` e un esecutore asincrono di prima classe (`git`, `docker`, `kubectl`) che renderizza ed esegue il dispatch tramite `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Atomi validati ed enum:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Varianti di `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Esecutore:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Atomi validati ed helper:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Varianti di `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Esecutore:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` parametrizza i comandi tramite un tipo marcatore che implementa `KubeResource`:

| Tipo marcatore | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Atomi validati ed enum:** `KubeName.parse` (etichetta DNS-1123, ≤ 63 caratteri), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Varianti di `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Chiamare `render` su `Logs` o `Exec` per un marcatore di risorsa in cui `supports_logs()` / `supports_exec()` è `false` va in panic.
- **Esecutore:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Funzioni integrate pure e utilità del filesystem (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Operazioni integrate su file e PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Implementazioni in puro Verum su `core.io.fs` e `core.base.env` evitano di avviare sottoprocessi e fanno emergere errori uniformi `Result<..., ShellError>`:

| Gruppo | Funzioni |
| --- | --- |
| Copia / spostamento / eliminazione | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (ripiega su copia+eliminazione tra volumi diversi), `rm(path)`, `rm_rf(path)` (riesce se il percorso è già assente) |
| Directory | `mkdir(path)`, `mkdir_p(path)` |
| Lettura / scrittura | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Interrogazioni e PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (controlla `.exe`/`.cmd`/`.bat` su Windows), `command_exists(&program)` |
| Helper temporanei | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Globbing del filesystem (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` restituisce valori `PathBuf` ordinati lessicograficamente sotto una directory di base esplicita. `glob`, `glob_files`, `glob_dirs` e `glob_with_hidden` operano dalla directory di lavoro del processo. `*` rimane entro un singolo componente di percorso, `**` attraversa i separatori, `?` corrisponde a un byte diverso dal separatore e `[abc]`/`[!abc]` corrispondono a classi di caratteri. L'attraversamento entra nelle directory reali e salta la discesa attraverso i collegamenti simbolici; i pattern non validi restituiscono `ShellError.SpawnFailed`.

### Monitoraggio dei percorsi (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` esegue il polling della directory corrente ogni 200 ms; `watch_with(pattern, interval, filter)` configura l'intervallo e `WatchFilter` (`default()` salta le corrispondenze iniziali con debounce di 100 ms; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` ha quattro varianti: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (tutte espongono `.path()`).

Avvia i watcher all'interno di un `AsyncRuntime` attivo, leggi gli eventi tramite `handle.receiver.recv_fut().await` oppure `handle.for_each(f).await` e arrestali tramite `handle.job.kill().await`. Su macOS, `watch_native(pattern)` usa `kqueue` (sottoscrivendosi ai percorsi corrispondenti all'avvio; `Modified` trasporta timestamp `Maybe.None`). Su Linux la compilazione nativa con inotify attualmente fallisce; su Windows `watch_native` ripiega sul polling.

## Utilità di testo pure (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Alternative pure in-process all'avvio di `grep`, `sed`, `awk`, `sort`, `uniq` e `wc`:

| Funzione / Tipo | Firma | Comportamento |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Filtro di righe per sottostringa esatta, insensibile alle maiuscole o invertito |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filtro di righe regex / estrazione della prima corrispondenza per riga corrispondente |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Sostituzione letterale o regex (supporta i back-reference `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Sostituzione letterale per ciascuna riga |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Estrazione di campi con indice base 0 per spazi bianchi o separatore esplicito (`""` se assente) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Ordinamento lessicografico e deduplicazione consecutiva |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implementa `Clone`, `PartialEq`, `Eq`, `Debug`) | Conteggio di righe, parole e byte |
| `column_format` | `(&List<List<Text>>) -> Text` | Formattatore tabellare con spaziatura automatica alla larghezza |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Wrapper trasduttori compatibili con le pipeline |

## Risorse gestite da CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` e `FileLock` sono tipi `affine` che rilasciano automaticamente gli handle del sistema operativo al drop; `SharedFd` fornisce la condivisione con conteggio dei riferimenti tra task asincroni.

| Tipo | API chiave | Comportamento al drop |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Chiude il descrittore `File` sottostante |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Chiude l'handle ed elimina il file salvo `persist()` |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Rilascia il lock consultivo sull'intero file e chiude il file |
| `SharedFd` | `new(ShellFd)`, metodo inerente `clone(&self) -> SharedFd` (non il protocollo `Clone`), `as_raw()`, `is_unique()` | Chiude il descrittore quando viene rilasciato l'ultimo clone |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // lock consultivo rilasciato automaticamente qui
```

## Contesto, permessi e `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, stack DI con ambito ed helper liberi (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` incapsula directory di lavoro, override additivi dell'ambiente, dialetto di shell, binario della shell, `PermissionSet`, `MockLayer` opzionale, `verbose` e `dry_run`:

- **Costruttori:** `ShellContext.default()`, `ShellContext.for_tests()` (mock vuoto rigoroso + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Builder concatenabili:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Helper di risoluzione:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Helper liberi:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — ciascuno legge il `ShellContext` attivo tramite `current_shell_context()` e ne deriva una copia aggiornata senza mutare lo stato globale del processo.

`core.shell.context` mantiene uno stack `ShellContext` con ambito protetto da `Mutex` e thread-safe, consultato da `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (quando `.with_context(...)` non è impostato) e `cwd` / `cd` / `set_env`:

| Funzione / Tipo | Firma | Comportamento |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Restituisce un clone snapshot del `ShellContext` in cima allo stack, ripiegando su `ShellContext.default()` quando lo stack è vuoto |
| `push_shell_context` | `fn(ctx: ShellContext)` | Inserisce `ctx` come `ShellContext` attivo |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Estrae e restituisce il `ShellContext` inserito più di recente, se presente |
| `set_shell_context` | `fn(ctx: ShellContext)` | Sostituisce il `ShellContext` attivo in cima allo stack (o lo inserisce quando lo stack è vuoto) |
| `reset_shell_context` | `fn()` | Cancella tutti i frame installati, ripristinando `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Guardia RAII che inserisce `ctx` all'ingresso e lo estrae automaticamente su `Drop` (o anticipatamente tramite `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Esegue `body` dentro `ShellContextGuard.enter(ctx)`, ripristinando il contesto precedente al ritorno o all'unwind |

Per task asincroni concorrenti che richiedono isolamento per singolo task senza toccare lo stack ambientale dell'intero processo, passa `&ctx` esplicitamente usando `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` oppure `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Installazione RAII con ambito sullo stack attivo di ShellContext:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // contesto ShellContext precedente ripristinato qui

    // Contesto esplicito per chiamata (isolato per task, nessuna mutazione dello stack ambientale):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Helper sincrono con ambito:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Permessi di shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` trasporta allowlist opzionali indipendenti (`run`, `fs_read`, `fs_write`, `net`, `env`) insieme al tipo somma `PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Parti da `PermissionSet.deny_all()` e abilita le capability tramite `with_run`, `with_fs_read`, `with_fs_write`, `with_net` e `with_env`, oppure usa `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` confronta un percorso esatto di programma o il suo basename.
- `check_fs_read` / `check_fs_write` confrontano percorsi assoluti normalizzati lessicalmente con directory letterali (coprendo i discendenti) o pattern glob.
- `check_net(host, port)` confronta host esatti, domini con caratteri jolly (`*.example.invalid:443`) e CIDR IPv4/IPv6 (`[::1]:22`); la porta `0` richiede un controllo sul solo host.
- `check_env` confronta nomi completi di variabili.
- `parse_frontmatter(source)` analizza le direttive `// !@permission(...)` su una base `deny_all()` (oppure restituisce `unrestricted()` quando non è presente alcuna direttiva).

### `MockLayer` — script di shell testabili {#8-mocklayer-testable-shell-scripts}

Costruisci un contesto mock da una lista di valori `MockResponse` usando `MockResponse.success(pattern, stdout)` e `MockResponse.failure(pattern, stderr, code)`:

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

    // Dispatch esplicito del contesto (nessun sottoprocesso avviato):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Oppure installalo sullo stack ambientale con ambito così gli helper annidati ereditano il mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` è rigoroso (`strict_no_match = true`, solleva `ShellError.SpawnFailed` sui comandi senza corrispondenza); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` prosegue in caso di mancata corrispondenza. Il matching verifica prima il comando esatto, poi il contenimento di sottostringa e infine il carattere jolly `"*"`. Quando si pilota un `MockLayer` direttamente nei test unitari tramite `mock.dispatch(&cmd)`, `mock.recorded_calls()` restituisce il registro dei comandi inviati.

## Job in background e streaming (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Job in background (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Chiama `background(command)` o `background_with_grace(command, grace)` all'interno di un task asincrono attivo per ottenere un `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Sia `wait()` sia `kill()` consumano l'handle; attendere `JobWait` restituisce `Result<ShellResult, ShellError>`.

| Orchestratore | Firma | Semantica |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Attende tutti gli handle nell'ordine di ingresso |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Esegue tutti i comandi concorrentemente; gli errori non interrompono i pari |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Limita i comandi concorrenti quando `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Annulla i pari al primo errore o uscita diversa da zero; attende la pulizia prima di restituire il primo errore |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Esecuzione strutturata in nursery; le uscite diverse da zero mappano su `NonZeroExit` per singolo elemento |

### Streaming limitato di righe (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` restituisce un `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, metodi `collect()` e `for_each(f)`). `StreamConfig` mantiene i propri campi privati; `StreamConfig.default()` imposta `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`; i preset `StreamConfig.lossy(cap)` (`DropOldest`) e `StreamConfig.sampled(cap, interval)` (`Sample(interval)`) più `OverflowPolicy.DropNewest` e `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` controllano la backpressure. `stream_lines(&command)` avvolge tutto ciò come generatore asincrono con `max_memory = 0`.

## Prompt interattivi, avanzamento e segnali (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Prompt interattivi (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Stampa il prompt e legge una riga (`input_opt` restituisce `Maybe.None` su EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Restituisce `default` su input vuoto |
| `input_required` | `(&Text) -> Text` | Ripete il prompt finché l'input non è vuoto |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Ripete il prompt stampando `× <msg>` finché il validatore non restituisce `Result.Ok` |
| `password` | `(&Text) -> Text` | Legge una riga di password (gli shim di disabilitazione dell'eco della piattaforma sono attualmente no-op, quindi l'input continua a essere mostrato finché non verranno collegati gli intrinseci per l'eco del terminale) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (predefinito `false`) o `[Y/n]` (predefinito `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Selezione da menu numerato (visualizzazione a base 1; `multi_select` restituisce indici a base 0) |

### Barre di avanzamento e spinner (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implementa `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Renderizza il tempo trascorso e l'ETA tramite ritorno carrello.
- `Spinner` (`@must_consume`, implementa `Drop`): `Spinner.start(label)` avvia un'animazione asincrona sul runtime corrente usando `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` restituisce una `Future` che annulla il task, cancella la riga e stampa il messaggio finale.

### Trap dei segnali (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Elemento | Firma | Comportamento |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installa un gestore di segnale di processo privo di ambiente |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Installa un gestore per `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Registra `handler` su `Int`, `Term` e `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Installazione con ambito delimitato e ripristino RAII tramite `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body`, quindi ripristina la disposizione |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Ripristina la precedente disposizione del sistema operativo a `release()` o `Drop` |

Passare un segnale non intercettabile (`Signal.Kill` o `Signal.Stop`) a `trap` o `SignalGuard.install` restituisce `Result.Err(SignalError.Uncatchable(sig))` senza modificare le disposizioni dei segnali di processo.

## Configurazione di script con tipi di raffinamento (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` fornisce atomi di configurazione analizzati che rifiutano gli input non validi con `ShellError.SpawnFailed`:

| Tipo | Contratto di convalida | Accessor |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — richiede almeno un elemento | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — verifica `min <= len <= max`; implementa `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — corrisponde a `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — rifiuta byte NUL (`\0`) incorporati | `as_text()` |
| `SemVerRef` | `parse(s)` — stringa di versione semantica | `as_text()` |
| `PortNumber` | `parse(n)` — intero in `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nome host RFC-1123, ≤ 253 caratteri | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 caratteri minuscoli/cifre/punti/trattini, nessun `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — combina `KubeName`, `SemVerRef`, `KubeNamespace`, percorso `.yaml`/`.yml` e `timeout: PortNumber` | Campi pubblici (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Helper per script (`core.shell.script`) {#script}

Utilità complete per script autonomi `#!/usr/bin/env verum`:

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Restituisce gli argomenti CLI forniti dall'utente (escluso `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Restituisce l'`n`-esimo argomento utente (indice a base 0) |
| `args_count` | `fn() -> Int` | Conteggio degli argomenti utente |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Termina immediatamente con `code`, `0` o `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Stampa `msg` su stderr ed esce con `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Analizza il frontmatter `// !@permission(...)` in un `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Legge `path` e invoca `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Esce con `0` su `Result.Ok(())`, oppure stampa `error: ...` su stderr ed esce con `1` su `Result.Err` |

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

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` e `default_flavour` coperti; metodi di iterazione sui caratteri di `Escaper` testati a livello di linguaggio) |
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
| `exec`, `interactive` | **unverified** | Nessuna directory di suite autonoma al momento |

## Vedi anche {#see-also}

- [Cookbook: scripting di shell](../cookbook/shell-scripting.md) — ricette pratiche per `core.shell`.
- [Cookbook: costruire uno strumento CLI](../cookbook/cli-tool.md) — combinare `core.cli` e `core.shell`.
- [Modalità script](../getting-started/script-mode.md) — script autonomi, shebang e sandboxing CLI `--allow`.
- [`core.cli`](./cli.md) — parsing dichiarativo degli argomenti CLI e verifica.
- [`core.script`](./script.md) — incorporare script Verum in un programma host Verum.
- [`core.io`](./io.md) — primitive sottostanti per file e processi.
- [`core.context`](./context.md) — substrato di iniezione delle dipendenze per `ShellContext`.

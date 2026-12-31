---
sidebar_position: 26
title: "core.shell — Typisiertes Shell-Scripting"
description: "Verums typisiertes Shell-Scripting-Framework — sh#\"...\"-ShellCommand-Literale, Executor mit Retry/Timeout/Abbruch, Pipeline- und Transducer-Komposition, GitCmd-/DockerCmd-/KubectlCmd-DSLs, CBGR-verwaltete FDs und Locks, reine Built-ins, Text-Hilfsprogramme, Prompts, Fortschritt, Signale und Skript-Helfer."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core.shell.escape (complete) und partielle Suiten in core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker und dsl.kubectl). Executor, jobs, stream und die übrigen Laufzeit- sowie interaktiven Submodule bleiben unverifiziert; bereichsgebundene ShellContext-DI-Verteilung ist in core.shell.exec, ShellCommand und Executor verdrahtet."
slug: "/de/docs/stdlib/shell"
locale: "de"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — Typisiertes Shell-Scripting {#core-shell-typed-shell-scripting}

**Schicht:** Ring 5 (`domain`) · **Mount:** `mount core.shell.*;`

`core.shell` ist Verums Shell-Scripting-Framework. Es verbindet Shell-Ergonomie
(`sh#"..."`-Tagged-Literals, Pipelines, Globs, File-Watcher, Prompts, Signale
und prozessinterne Datei-/Text-Built-ins) mit den Garantien einer
Systemsprache: automatisch maskierte Befehlsinterpolation, typisierte
`ShellResult`- / `ShellError`-Werte, affine CBGR-verwaltete
Betriebssystemressourcen (`ShellFd`, `TempFile`, `FileLock`),
Capability-Richtlinien (`PermissionSet`) sowie typisierte Befehls-DSLs für
`git`, `docker` und `kubectl`.

Wählen Sie `core.shell` für Automatisierungs-, Build-, Deployment- und
DevOps-Skripte, die Prozesse und Dateien orchestrieren. Wählen Sie
[`core.cli`](./cli.md) beim Entwurf komplexer Flag-/Unterbefehl-Schnittstellen
und [`core.script`](./script.md), wenn Sie einen Laufzeit-Skriptinterpreter in
eine Verum-Host-Anwendung einbetten.

### Auswahl einer Shell-Schnittstelle {#choosing-a-shell-interface}

| Schnittstelle | Beispiel | Am besten geeignet für |
|---|---|---|
| **`sh#"..."` getaggtes Literal** | `sh#"rg ${pat} src".run_check().await?` | Prägnante Befehle mit automatischer Shell-Injection-Maskierung |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Direkte Prozessausführung mit explizitem Abbruch und Exit-Status-Prüfung |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Instabile Netzwerk-/CI-Schritte, die Retries, Backoff und Timeouts benötigen |
| **`Pipeline` + Transducer** | `pipeline(...).pipe(...).run()` | Verzahnte mehrstufige Befehle und prozessinterne Zeilentransformationen |
| **Typisierte DSLs (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Verfeinerte Eingaben (`GitUrl`, `DockerImage`, `KubeName`), die fehlerhafte Argumente früh ablehnen |
| **Reine Built-ins** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Plattformübergreifende Datei-/Pfad-Schritte ohne Start externer Binärdateien |

## Schnellstart {#quick-start}

### Reines Befehls-Escaping und Text-Hilfsprogramme (ohne Prozessstart ausführbar) {#pure-shell-helpers}

Erstellen Sie sicher gequotete Befehle und filtern bzw. deduplizieren Sie Zeilen vollständig prozessintern, ohne externe Prozesse zu starten:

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

### Externe Befehle und Globs ausführen (`async`) {#async-shell-commands}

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

## Modulaufbau {#module-layout}

`mount core.shell.*;` re-exportiert die primäre API-Oberfläche aus allen
Untermodulen:

| Untermodul | Primäre Exporte |
| --- | --- |
| `core.shell.command` | `ShellCommand` (der Werttyp von `sh#"..."`-Literalen) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (re-exportiert von `core.shell.*`); binden Sie `ExitStatus` und `ShellLinesIter` direkt aus `core.shell.result` ein |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (sowie `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` aus `core.base.iterator`) |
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

## Befehlsausführung (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Zentrale Ausführungsfunktionen {#core-executor-functions}

Die Standard-Dispatcher lösen den aktiven `ShellContext` vom
bereichsgebundenen Kontext-Stack (`current_shell_context()`) auf; ihre
`*_in`-Pendants nehmen ein explizites `&ShellContext` entgegen, ohne den
Umgebungszustand zu verändern:

| Funktion | Rückgabetyp | Verhalten |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Führt Befehlstext über `<shell> -c` aus; erfasst stdout, stderr und Exit-Status. Dispatch-Fehler erzeugen ein synthetisches Ergebnis mit Exit-Code `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Führt Befehlstext über `<shell> -c` aus; reicht Dispatch-Fehler als `Result.Err` durch. Ein beendeter Kindprozess behält seinen Exit-Status (rufen Sie `.ok()?` auf, um Exit-Codes ungleich null abzulehnen). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Direktes `exec`, übergibt `args: List<Text>` ohne Shell-Interpretation. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Abbrechbare Shell-Ausführung; sendet `SIGTERM` und nach `grace: Duration` (`Duration.zero()` nutzt 5 s Standard) `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Abbrechbares direktes `exec` mit identischem Schonfrist-Fenster bis zur Terminierung. |

### `ShellResult` und `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` bewahrt rohe stdout- und stderr-Bytes (UTF-8-Dekodierung erfolgt
opt-in): `.stdout()`, `.text()` (getrimmt), `.lines()`, `.stderr()`, `.bytes()`,
`.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()`
(wandelt Exit-Code ungleich null in `ShellError.NonZeroExit` um) sowie
`IntoIterator` über stdout-Zeilen über `ShellLinesIter` (welcher selbst
sowohl `Iterator` als auch `IntoIterator` implementiert).

Jede `ShellError`-Variante stellt ein öffentliches Feld `command: Text` bereit
(auch über `.command(&self) -> &Text` lesbar) und implementiert `Display`,
`Debug`, `Clone`, `PartialEq`, `Eq` und `Send` (`NonZeroExit` vergleicht
`command`, `status.code()` und `stderr`):

| `ShellError`-Variante | Zusätzliche öffentliche Felder |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` und getaggte Literale `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` konstruiert ein wertsemantisches `ShellCommand`, ohne es sofort
auszuführen. Jede `${expr}`-Interpolation wird automatisch über `ShellEscape`
maskiert, sodass interpolierte Daten zu einem einzigen sicheren Shell-Token
werden; rohes unquotiertes Einfügen erfordert `$unsafe{expr}` innerhalb eines
`unsafe`-Blocks.

| Methode auf `ShellCommand` | Signatur | Verhalten |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Umschließt bereits maskierten Befehlstext |
| `as_text` | `fn(&self) -> &Text` | Leiht den erfassten Befehlstext für Diagnosen aus |
| `run` | `async fn(&self) -> ShellResult` | Führt über `sh` unter dem aktiven `ShellContext` aus |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Führt über `sh_in` unter einem expliziten `ShellContext` aus |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Führt über `sh_check` unter dem aktiven `ShellContext` aus |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Führt über `sh_check_in` unter einem expliziten `ShellContext` aus |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Führt über `sh_with_cancel` aus |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Bricht nach `after` mit 5 s Schonfrist ab |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Asynchroner Generator, der stdout-Zeilen liefert |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | Backpressure-bewusster `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Verbindet zu `self \| other` in einem Shell-Aufruf |
| `merge_stderr` | `fn(self) -> ShellCommand` | Hängt `2>&1` an |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Hängt `> path` an (Aufrufer muss `path` maskieren) |

### `Executor` und Wiederholungen (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` ist ein unveränderlicher Builder (`new`, `with_timeout`,
`with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`,
`run_idempotent`). Der Aufruf von `with_context(ctx: ShellContext)` bindet eine
explizite `ShellContext`-Überschreibung, sodass `Executor.sh` und `Executor.run`
über `sh_with_cancel_in` / `run_with_cancel_in` verteilen, ohne den
Umgebungs-Stack zu lesen oder zu verändern; wird dies weggelassen, liest
`Executor` den aktiven `ShellContext`-Stack. Ohne Wiederholungsrichtlinie geben
`Executor.sh` und `Executor.run` den Status des beendeten Kindprozesses
einschließlich Exit-Codes ungleich null zurück. Mit `with_retry(policy)` werden
Exit-Codes ungleich null in `ShellError.NonZeroExit` umgewandelt und an
`policy.retry_on` übergeben, solange Versuche verbleiben (`max_attempts`
schließt den ersten Versuch ein).

Konstruktoren für `ShellRetryPolicy`: `simple(max)` (exponentielles Full-Jitter
1 s–30 s, wiederholt alles außer `PermissionDenied`), `on_exit_codes(max, codes)`
(500 ms–15 s Jitter) und `custom(max, backoff, retry_on)`.

`with_timeout(duration)` erzwingt eine einzelne Gesamtfrist über alle Versuche
und Backoff-Wartezeiten hinweg; `with_cancel(token)` kombiniert externen Abbruch
mit der Frist. Beide unterbrechen ein laufendes Retry-Sleep und beenden einen
aktiven Kindprozess mit `ShellError.Cancelled`.

## Shell-Escaping (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` verhindert Shell-Injection über vier Shell-Dialekte hinweg:

| Typ / Funktion | Oberfläche | Rolle |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` unter Linux/macOS, `Cmd` unter Windows) | Wählt die Quoting-Regeln der Ziel-Shell |
| `ShellEscape` | Protokoll mit `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Eingebaute Impls: `Text`, `Int`, `Bool`, `&T`, `List<T>` (leerzeichengetrennt), `Maybe<T>` (`""` bei `None`), `ShellRaw`. | Erforderliche Schranke für `${expr}` in `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Unquotiertes Opt-out für wörtliche Übernahme hinter `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Reines Single-Pass-Quoting pro Dialekt |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Verbindet quotierte Tokens mit Leerzeichen |
| `validate_sh` | `fn(s: &Text) -> Bool` | Prüft ausgeglichene einfache/doppelte Anführungszeichen und abschließenden Backslash |

## Typisierte Pipelines und Transducer (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` gibt eine `Pipeline<Text, Text>` zurück (`len(&self) -> Int` meldet die Anzahl der Stufen), die verschachtelte
`Command`-Stufen und Zeilenstufen (`with_map`, `with_filter`, `with_take`,
`with_drop`, `with_transducer`) exakt in Deklarationsreihenfolge ausführt.
Zusammenhängende `Command`-Stufen werden über Shell-Pipes verbunden; Zeilenstufen
laufen an ihrer deklarierten Position und streamen ihre transformierte Ausgabe
mit nicht-blockierender Backpressure-Behandlung, Early-Exit-Behandlung
(Broken-Pipe) und Abbruchunterstützung in den `stdin` jedes nachfolgenden
Befehls. Reine Befehls-Pipelines werden direkt ausgeführt und bewahren
Exit-Status, `stderr` und rohe Bytes wortgetreu.

Führen Sie Pipelines mit `run()`, `run_in(&ctx)`,
`run_with_cancel(&token, grace)` oder `run_with_cancel_in(&ctx, &token, grace)`
aus — unter Wahrung der aktiven oder expliziten `ShellContext`-Berechtigungs-
und Umgebungsgrenzen über jede Stufe hinweg.

`core.shell.transducer` stellt shellorientierte Fabriken über
`core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`
bereit:

| Kategorie | Exporte |
| --- | --- |
| Zustandslose Operatoren | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Zustandsbehaftete Operatoren | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Komposition | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Senken | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Treiber | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` konsumiert `xs` der Reihe nach und stoppt sofort, wenn eine
Stufe oder Senke `ReduceResult.Reduced(acc)` zurückgibt. Für zustandsbehaftete
Folds kombinieren Sie `StatefulTransducer.new(initial_state, operation)` mit
`let (mut state, operation) = stage.into_parts();` und übergeben `operation`
und `&mut state` an `transduce_stateful`.

## Typisierte Befehls-DSLs (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Alle drei DSLs modellieren Befehle als algebraische Summentypen mit validierten
Verfeinerungsatomen (`parse(Text) -> Result<T, ShellError>`), einem
quotierenden Renderer `.render() -> Text` / `.render_for(ShellFlavour) -> Text`
sowie einem erstklassigen asynchronen Executor (`git`, `docker`, `kubectl`), der
rendert und über `sh_check` ausführt.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Validierte Atome & Enums:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **`GitCmd`-Varianten:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Executor:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Validierte Atome & Helfer:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **`DockerCmd`-Varianten:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Executor:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` parametrisiert Befehle über einen Markertyp, der
`KubeResource` implementiert:

| Markertyp | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Validierte Atome & Enums:** `KubeName.parse` (DNS-1123-Label, ≤ 63 Zeichen), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **`KubectlCmd<R>`-Varianten:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Der Aufruf von `render` auf `Logs` oder `Exec` für einen Ressourcenmarker, bei dem `supports_logs()` / `supports_exec()` `false` ist, löst eine Panic aus.
- **Executor:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Reine Built-ins und Dateisystem-Hilfsfunktionen (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Eingebaute Datei- und PATH-Operationen (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Reine Verum-Implementierungen über `core.io.fs` und `core.base.env` vermeiden
das Spawnen von Unterprozessen und liefern einheitliche
`Result<..., ShellError>`-Fehler:

| Gruppe | Funktionen |
| --- | --- |
| Kopieren / Verschieben / Löschen | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (fällt über Volumes hinweg auf Kopieren+Löschen zurück), `rm(path)`, `rm_rf(path)` (gelingt, wenn der Pfad bereits fehlt) |
| Verzeichnisse | `mkdir(path)`, `mkdir_p(path)` |
| Lesen / Schreiben | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Abfragen & PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (prüft `.exe`/`.cmd`/`.bat` unter Windows), `command_exists(&program)` |
| Temp-Helfer | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Dateisystem-Globbing (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` gibt lexikografisch sortierte
`PathBuf`-Werte unter einem expliziten Basisverzeichnis zurück. `glob`,
`glob_files`, `glob_dirs` und `glob_with_hidden` arbeiten vom aktuellen
Arbeitsverzeichnis des Prozesses aus. `*` bleibt innerhalb einer Pfadkomponente,
`**` überschreitet Trennzeichen, `?` passt auf ein Nicht-Trennzeichen-Byte und
`[abc]`/`[!abc]` passen auf Zeichenklassen. Die Traversierung betritt echte
Verzeichnisse und überspringt den Abstieg durch symbolische Links; ungültige
Muster liefern `ShellError.SpawnFailed`.

### Pfade überwachen (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` fragt das aktuelle Verzeichnis alle 200 ms ab;
`watch_with(pattern, interval, filter)` konfiguriert Intervall und `WatchFilter`
(`default()` überspringt anfängliche Treffer mit 100 ms Debounce;
`with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` hat vier
Varianten: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`,
`Deleted { path }`, `Renamed { path }` (alle bieten `.path()`).

Starten Sie Watcher innerhalb einer aktiven `AsyncRuntime`, lesen Sie
Ereignisse über `handle.receiver.recv_fut().await` oder `handle.for_each(f).await`
und stoppen Sie über `handle.job.kill().await`. Unter macOS verwendet
`watch_native(pattern)` `kqueue` (abonniert anfänglich passende Pfade; `Modified`
trägt `Maybe.None`-Zeitstempel). Unter Linux schlägt die native
inotify-Kompilierung derzeit fehl; unter Windows fällt `watch_native` auf
Polling zurück.

## Reine Text-Hilfsfunktionen (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Prozessinterne, reine Alternativen zum Spawnen von `grep`, `sed`, `awk`,
`sort`, `uniq` und `wc`:

| Funktion / Typ | Signatur | Verhalten |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Exakter Teilstring-, Groß-/Kleinschreibung-ignorierender oder invertierter Zeilenfilter |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Regex-Zeilenfilter / Extraktion des ersten Treffers je passender Zeile |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Literale oder Regex-Ersetzung (unterstützt `$1`, `$2`-Rückverweise) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Zeilenweise literale Ersetzung |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 0-indizierte Feldextraktion nach Whitespace oder explizitem Trennzeichen (`""` falls fehlend) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Lexikografische Sortierung und Deduplizierung aufeinanderfolgender Duplikate |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implementiert `Clone`, `PartialEq`, `Eq`, `Debug`) | Zeilen-, Wort- und Byte-Zähler |
| `column_format` | `(&List<List<Text>>) -> Text` | Tabellarischer Formatierer mit automatischer Breite und Leerzeichenauffüllung |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Pipeline-kompatible Transducer-Wrapper |

## CBGR-verwaltete Ressourcen (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` und `FileLock` sind `affine`-Typen, die Betriebssystem-Handles
beim Verwerfen (Drop) automatisch freigeben; `SharedFd` ermöglicht
referenzgezähltes Teilen über asynchrone Tasks hinweg.

| Typ | Zentrale API | Drop-Verhalten |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Schließt den zugrunde liegenden `File`-Deskriptor |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Schließt das Handle und löscht die Datei, sofern nicht persistiert |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Gibt die beratende Ganzdatei-Sperre frei und schließt die Datei |
| `SharedFd` | `new(ShellFd)`, inhärentes `clone(&self) -> SharedFd` (nicht das `Clone`-Protokoll), `as_raw()`, `is_unique()` | Schließt den Deskriptor, wenn der letzte Klon verworfen wird |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // beratende Sperre wird hier automatisch freigegeben
```

## Kontext, Berechtigungen und `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, bereichsgebundener DI-Stack und freie Hilfsfunktionen (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` kapselt Arbeitsverzeichnis, additive Umgebungsüberschreibungen,
Shell-Dialekt, Shell-Binary, `PermissionSet`, optionalen `MockLayer`, `verbose`
und `dry_run`:

- **Konstruktoren:** `ShellContext.default()`, `ShellContext.for_tests()` (strikter leerer Mock + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Verkettbare Builder:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Auflösungshelfer:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Freie Helfer:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — jeder liest den aktiven `ShellContext` über `current_shell_context()` und leitet eine aktualisierte Kopie ab, ohne prozessglobalen Zustand zu verändern.

`core.shell.context` pflegt einen thread-sicheren, durch `Mutex` geschützten
bereichsgebundenen `ShellContext`-Stack, der von `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`,
`Executor` (sofern `.with_context(...)` nicht gesetzt ist) sowie `cwd` / `cd` /
`set_env` herangezogen wird:

| Funktion / Typ | Signatur | Verhalten |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Gibt einen Snapshot-Klon des obersten `ShellContext` zurück und fällt bei leerem Stack auf `ShellContext.default()` zurück |
| `push_shell_context` | `fn(ctx: ShellContext)` | Legt `ctx` als aktiven `ShellContext` oben auf den Stack |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Entfernt den zuletzt aufgelegten `ShellContext` und gibt ihn zurück, falls vorhanden |
| `set_shell_context` | `fn(ctx: ShellContext)` | Ersetzt den aktiven `ShellContext` oben auf dem Stack (oder legt ihn auf, falls der Stack leer ist) |
| `reset_shell_context` | `fn()` | Leert alle installierten Frames und stellt `ShellContext.default()` wieder her |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | RAII-Guard, der `ctx` beim Eintritt auflegt und ihn beim `Drop` (oder vorzeitig über `release()`) automatisch wieder entfernt |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Führt `body` innerhalb von `ShellContextGuard.enter(ctx)` aus und stellt den vorherigen Kontext bei Rückkehr oder Unwind wieder her |

Für nebenläufige asynchrone Tasks, die eine Task-Isolation ohne Berührung des
prozessweiten Umgebungs-Stacks benötigen, übergeben Sie `&ctx` explizit über
`sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`,
`ShellCommand.{run_in, run_check_in}` oder `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Bereichsgebundene RAII-Installation auf dem aktiven ShellContext-Stack:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // vorheriger ShellContext wird hier wiederhergestellt

    // Expliziter Kontext pro Aufruf (Task-isoliert, keine Änderung des Umgebungs-Stacks):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Synchroner bereichsgebundener Helfer:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Shell-Berechtigungen (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` trägt unabhängige optionale Zulassungslisten (`run`,
`fs_read`, `fs_write`, `net`, `env`) zusammen mit dem Summentyp
`PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Beginnen Sie mit
`PermissionSet.deny_all()` und aktivieren Sie Fähigkeiten über `with_run`,
`with_fs_read`, `with_fs_write`, `with_net` und `with_env`, oder verwenden Sie
`PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` prüft auf einen exakten Programmpfad oder dessen Basisnamen.
- `check_fs_read` / `check_fs_write` vergleichen lexikalisch normalisierte absolute Pfade mit literalen Verzeichnissen (inklusive Unterverzeichnissen) oder Glob-Mustern.
- `check_net(host, port)` prüft exakte Hosts, Wildcard-Domains (`*.example.invalid:443`) und IPv4-/IPv6-CIDRs (`[::1]:22`); Port `0` fordert eine reine Host-Prüfung an.
- `check_env` prüft vollständige Variablennamen.
- `parse_frontmatter(source)` parst `// !@permission(...)`-Direktiven auf eine `deny_all()`-Basis (oder liefert `unrestricted()`, wenn keine Direktive vorhanden ist).

### `MockLayer` — testbare Shell-Skripte {#8-mocklayer-testable-shell-scripts}

Erstellen Sie einen Mock-Kontext aus einer Liste von `MockResponse`-Werten mit
`MockResponse.success(pattern, stdout)` und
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

    // Explizite Kontextverteilung (kein Unterprozess gestartet):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Oder auf dem bereichsgebundenen Umgebungs-Stack installieren, sodass verschachtelte Helfer den Mock erben:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` ist strikt (`strict_no_match = true`, löst bei nicht
passenden Befehlen `ShellError.SpawnFailed` aus); `MockLayer.lenient(responses)`
/ `ShellContext.lenient_mock(...)` fällt bei Nicht-Treffer durch. Das Matching
prüft zuerst den exakten Befehl, dann Teilstring-Enthaltensein und schließlich
die Wildcard `"*"`. Wenn ein `MockLayer` in Unit-Tests direkt über
`mock.dispatch(&cmd)` angesteuert wird, liefert `mock.recorded_calls()` das
Protokoll der abgesetzten Befehle.

## Hintergrund-Jobs und Streaming (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Hintergrund-Jobs (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Rufen Sie `background(command)` oder `background_with_grace(command, grace)`
innerhalb eines aktiven asynchronen Tasks auf, um ein `JobHandle` zu erhalten
(`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Sowohl
`wait()` als auch `kill()` konsumieren das Handle; das Awaiten von `JobWait`
liefert `Result<ShellResult, ShellError>`.

| Orchestrator | Signatur | Semantik |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Wartet auf alle Handles in Eingabereihenfolge |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Führt alle Befehle nebenläufig aus; Fehler brechen Geschwister-Tasks nicht ab |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Begrenzt gleichzeitige Befehle, wenn `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Bricht Peers beim ersten Fehler oder Exit-Code ungleich null ab; wartet vor Rückgabe des ersten Fehlers auf die Bereinigung |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Strukturierte Nursery-Ausführung; Exit-Codes ungleich null werden auf elementweise `NonZeroExit` abgebildet |

### Begrenztes Zeilen-Streaming (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` gibt einen `LineStream` zurück
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, Methoden
`collect()` und `for_each(f)`). `StreamConfig` hält seine Felder privat;
`StreamConfig.default()` setzt `buffer = 256`,
`on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB`; die Voreinstellungen `StreamConfig.lossy(cap)`
(`DropOldest`) und `StreamConfig.sampled(cap, interval)` (`Sample(interval)`)
sowie `OverflowPolicy.DropNewest` und
`OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` steuern Backpressure.
`stream_lines(&command)` umschließt dies als asynchronen Generator mit
`max_memory = 0`.

## Interaktive Eingaben, Fortschritt und Signale (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Interaktive Eingaben (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Zeigt Prompt an und liest eine Zeile (`input_opt` gibt `Maybe.None` bei EOF zurück) |
| `input_default` | `(&Text, &Text) -> Text` | Gibt bei leerer Eingabe `default` zurück |
| `input_required` | `(&Text) -> Text` | Fragt erneut ab, bis die Eingabe nichtleer ist |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Fragt mit Ausgabe `× <msg>` erneut ab, bis der Validator `Result.Ok` liefert |
| `password` | `(&Text) -> Text` | Liest eine Passwortzeile (Plattform-Shims zum Deaktivieren des Echos sind derzeit No-Ops, sodass Eingaben bis zur Anbindung der Terminal-Echo-Intrinsics weiter ausgegeben werden) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (Standard `false`) oder `[Y/n]` (Standard `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Nummerierte Menüauswahl (1-basierte Anzeige; `multi_select` gibt 0-basierte Indizes zurück) |

### Fortschrittsbalken und Spinner (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implementiert `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Rendert verstrichene Zeit und ETA über Wagenrücklauf.
- `Spinner` (`@must_consume`, implementiert `Drop`): `Spinner.start(label)` startet eine asynchrone Animation auf der aktuellen Laufzeit mit `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` liefert ein `Future`, das den Task abbricht, die Zeile löscht und die Abschlussnachricht ausgibt.

### Signal-Fallen (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Element | Signatur | Verhalten |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installiert einen umgebungsfreien Prozess-Signalhandler |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Installiert Handler für `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Registriert `handler` auf `Int`, `Term` und `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Bereichsgebundene Installation mit RAII-Wiederherstellung über `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignoriert `sig` während `body` und setzt die Disposition danach zurück |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Stellt die vorherige OS-Disposition bei `release()` oder `Drop` wieder her |

Die Übergabe eines nicht abfangbaren Signals (`Signal.Kill` oder `Signal.Stop`) an `trap` oder `SignalGuard.install` gibt `Result.Err(SignalError.Uncatchable(sig))` zurück, ohne die Signaldispositionen des Prozesses zu verändern.

## Verfeinerungstypisierte Skriptkonfiguration (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` stellt geparste Konfigurationsatome bereit, die ungültige
Eingaben mit `ShellError.SpawnFailed` abweisen:

| Typ | Validierungsvertrag | Akzessoren |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — erfordert mindestens ein Element | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — prüft `min <= len <= max`; implementiert `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — entspricht `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — weist eingebettete NUL-Bytes (`\0`) ab | `as_text()` |
| `SemVerRef` | `parse(s)` — SemVer-Versionsstring | `as_text()` |
| `PortNumber` | `parse(n)` — Ganzzahl in `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123-Hostname, ≤ 253 Zeichen | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 Kleinbuchstaben/Ziffern/Punkte/Bindestriche, kein `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — kombiniert `KubeName`, `SemVerRef`, `KubeNamespace`, `.yaml`/`.yml`-Pfad und `timeout: PortNumber` | Öffentliche Felder (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Skript-Helfer (`core.shell.script`) {#script}

Komplettlösungen für eigenständige `#!/usr/bin/env verum`-Shell-Skripte:

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Gibt benutzerseitig übergebene CLI-Argumente zurück (ohne `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Gibt das `n`-te Benutzerargument zurück (0-indiziert) |
| `args_count` | `fn() -> Int` | Anzahl der Benutzerargumente |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Beendet sofort mit `code`, `0` oder `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Gibt `msg` auf stderr aus und beendet mit `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Parst `// !@permission(...)`-Frontmatter in einen `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Liest `path` und ruft `bootstrap` auf |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Beendet mit `0` bei `Result.Ok(())`, oder gibt `error: ...` auf stderr aus und beendet mit `1` bei `Result.Err` |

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

## Status {#status}

| Untermodul | Status | Konformitätssuite |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` & `default_flavour` abgedeckt; `Escaper`-Zeicheniterationsmethoden auf Sprachebene getestet) |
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
| `exec`, `interactive` | **unverified** | Noch kein eigenständiges Suite-Verzeichnis |

## Siehe auch {#see-also}

- [Kochbuch: Shell-Scripting](../cookbook/shell-scripting.md) — praktische `core.shell`-Rezepte.
- [Kochbuch: Ein CLI-Werkzeug bauen](../cookbook/cli-tool.md) — Kombination von `core.cli` und `core.shell`.
- [Skript-Modus](../getting-started/script-mode.md) — eigenständige Skripte, Shebangs und CLI-`--allow`-Sandboxing.
- [`core.cli`](./cli.md) — deklaratives CLI-Argument-Parsing und -Verifikation.
- [`core.script`](./script.md) — Einbettung von Verum-Skripten in ein Verum-Host-Programm.
- [`core.io`](./io.md) — zugrunde liegende Datei- und Prozessprimitive.
- [`core.context`](./context.md) — Dependency-Injection-Substrat für `ShellContext`.

---
sidebar_position: 26
title: "core.shell — typowane skrypty powłoki"
description: "Framework Verum do typowanych skryptów powłoki — literały ShellCommand sh#\"...\", Executor z ponawianiem/limitem czasu/anulowaniem, kompozycja Pipeline i Transducer, DSL-e GitCmd/DockerCmd/KubectlCmd, deskryptory plików i blokady zarządzane przez CBGR, czyste funkcje wbudowane, narzędzia tekstowe, interaktywne pytania, postęp, sygnały oraz pomocniki skryptowe."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą dla core.shell.escape (complete) oraz częściowych zestawów w core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker i dsl.kubectl). Executor, jobs, stream oraz pozostałe podmoduły uruchomieniowe i interaktywne pozostają niezweryfikowane; zakresowe rozsyłanie DI dla ShellContext jest podpięte do core.shell.exec, ShellCommand i Executor."
slug: "/pl/docs/stdlib/shell"
locale: "pl"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — typowane skrypty powłoki {#core-shell-typed-shell-scripting}

**Warstwa:** Ring 5 (`domain`) · **Import (`mount`):** `mount core.shell.*;`

`core.shell` to framework języka Verum do pisania skryptów powłoki. Łączy
ergonomię powłoki (literały ze znacznikiem `sh#"..."`, potoki, wzorce glob,
obserwatory plików, zapytania interaktywne, sygnały oraz wewnątrzprocesowe
wbudowane operacje na plikach i tekście) z gwarancjami języka systemowego:
automatycznie eskejpowaną interpolacją poleceń, typowanymi wartościami
`ShellResult` / `ShellError`, afinicznymi zasobami OS zarządzanymi przez CBGR
(`ShellFd`, `TempFile`, `FileLock`), politykami uprawnień (`PermissionSet`) oraz
typowanymi DSL-ami poleceń dla `git`, `docker` i `kubectl`.

Wybierz `core.shell` do skryptów automatyzacji, budowania, wdrażania oraz DevOps
orkiestrujących procesy i pliki. Wybierz [`core.cli`](/pl/docs/stdlib/cli) przy
projektowaniu złożonych interfejsów flag i podpoleceń, a
[`core.script`](/pl/docs/stdlib/script) przy osadzaniu interpretera skryptów
czasu wykonania wewnątrz aplikacji hosta w Verum.

### Wybór interfejsu powłoki {#choosing-a-shell-interface}

| Interfejs | Przykład | Najlepsze zastosowanie |
|---|---|---|
| **Literał znakowany `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Zwięzłe polecenia z automatycznym eskejpowaniem chroniącym przed wstrzyknięciem powłoki |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Bezpośrednie uruchamianie procesów z jawnym anulowaniem i sprawdzaniem kodu wyjścia |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Niestabilne kroki sieciowe/CI wymagające ponawiania, opóźnienia (backoff) i limitów czasu |
| **`Pipeline` + transduktory** | `pipeline(...).pipe(...).run()` | Przeplatane wieloetapowe polecenia oraz wewnątrzprocesowe transformacje wierszy |
| **Typowane DSL-e (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Uściślone dane wejściowe (`GitUrl`, `DockerImage`, `KubeName`) wcześnie odrzucające błędne argumenty |
| **Czyste funkcje wbudowane** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Wieloplatformowe operacje na plikach/ścieżkach bez uruchamiania zewnętrznych plików binarnych |

## Szybki start {#quick-start}

### Czyste eskejpowanie poleceń i narzędzia tekstowe (uruchamialne bez tworzenia procesów) {#pure-shell-helpers}

Buduj bezpiecznie zacytowane polecenia oraz filtruj i deduplikuj wiersze w całości wewnątrz procesu, bez uruchamiania żadnych zewnętrznych procesów:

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

### Uruchamianie zewnętrznych poleceń i wzorców glob (`async`) {#async-shell-commands}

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

## Struktura modułu {#module-layout}

`mount core.shell.*;` reeksportuje główne API ze wszystkich podmodułów:

| Podmoduł | Główne eksporty |
| --- | --- |
| `core.shell.command` | `ShellCommand` (typ wartości literałów `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (reeksportowane przez `core.shell.*`); zamontuj `ExitStatus` i `ShellLinesIter` bezpośrednio z `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (oraz `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` z `core.base.iterator`) |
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

## Wykonywanie poleceń (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Podstawowe funkcje wykonawcze {#core-executor-functions}

Standardowe dyspozytory pobierają aktywny `ShellContext` ze stosu kontekstu zakresowego (`current_shell_context()`); ich odpowiedniki `*_in` przyjmują jawne `&ShellContext` bez modyfikowania stanu otoczenia:

| Funkcja | Zwracany typ | Zachowanie |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Uruchamia tekst polecenia przez `<shell> -c`; przechwytuje stdout, stderr i status zakończenia. Błędy dyspozycji dają syntetyczny wynik z kodem zakończenia `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Uruchamia tekst polecenia przez `<shell> -c`; błędy dyspozycji zgłasza jako `Result.Err`. Zakończony proces potomny zachowuje swój status zakończenia (wywołaj `.ok()?`, aby odrzucić niezerowe kody wyjścia). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Bezpośrednie uruchomienie przekazujące `args: List<Text>` bez interpretacji przez powłokę. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Anulowalne wykonanie w powłoce; wysyła `SIGTERM`, a po upływie `grace: Duration` (`Duration.zero()` używa domyślnych 5 s) wysyła `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Anulowalne uruchomienie bezpośrednie z identycznym oknem łagodnego zakończenia. |

### `ShellResult` i `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` zachowuje surowe bajty stdout i stderr (dekodowanie UTF-8 jest opcjonalne): `.stdout()`, `.text()` (przycięty), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (konwertuje niezerowy kod wyjścia na `ShellError.NonZeroExit`) oraz `IntoIterator` po wierszach stdout za pośrednictwem `ShellLinesIter` (który sam implementuje zarówno `Iterator`, jak i `IntoIterator`).

Każdy wariant `ShellError` udostępnia publiczne pole `command: Text` (odczytywalne również przez `.command(&self) -> &Text`) i implementuje `Display`, `Debug`, `Clone`, `PartialEq`, `Eq` oraz `Send` (`NonZeroExit` porównuje `command`, `status.code()` i `stderr`):

| Wariant `ShellError` | Dodatkowe pola publiczne |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` i literały ze znacznikiem `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` tworzy wartość `ShellCommand` o semantyce wartości bez jej natychmiastowego wykonywania. Każda interpolacja `${expr}` jest automatycznie eskejpowana przez `ShellEscape`, dzięki czemu interpolowane dane stają się pojedynczym bezpiecznym tokenem powłoki; surowe niecytowane wstawienie wymaga `$unsafe{expr}` wewnątrz bloku `unsafe`.

| Metoda na `ShellCommand` | Sygnatura | Zachowanie |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Opakowuje już zeskejpowany tekst polecenia |
| `as_text` | `fn(&self) -> &Text` | Pożycza przechwycony tekst polecenia do diagnostyki |
| `run` | `async fn(&self) -> ShellResult` | Wykonuje przez `sh` pod aktywnym `ShellContext` |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Wykonuje przez `sh_in` pod jawnym `ShellContext` |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Wykonuje przez `sh_check` pod aktywnym `ShellContext` |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Wykonuje przez `sh_check_in` pod jawnym `ShellContext` |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Wykonuje przez `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Anuluje po czasie `after` z 5-sekundowym okresem łagodnym |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Asynchroniczny generator zwracający wiersze stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` świadomy przeciwciśnienia |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Łączy jako `self \| other` w jednym wywołaniu powłoki |
| `merge_stderr` | `fn(self) -> ShellCommand` | Dopisuje `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Dopisuje `> path` (wywołujący musi zeskejpować `path`) |

### `Executor` i ponowienia (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` to niemodyfikowalny konstruktor (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). Wywołanie `with_context(ctx: ShellContext)` wiąże jawne nadpisanie `ShellContext`, dzięki czemu `Executor.sh` i `Executor.run` rozsyłają wywołania przez `sh_with_cancel_in` / `run_with_cancel_in` bez odwoływania się do stosu otoczenia ani jego modyfikowania; gdy zostanie pominięte, `Executor` odczytuje aktywny stos `ShellContext`. Bez polityki ponowień `Executor.sh` oraz `Executor.run` zwracają status zakończonego procesu potomnego, włącznie z niezerowymi kodami wyjścia. Z `with_retry(policy)` niezerowe kody wyjścia są konwertowane na `ShellError.NonZeroExit` i przekazywane do `policy.retry_on`, dopóki pozostają próby (`max_attempts` obejmuje próbę początkową).

Konstruktory `ShellRetryPolicy`: `simple(max)` (wykładniczy backoff z pełnym jitterem 1 s–30 s, ponawia wszystko poza `PermissionDenied`), `on_exit_codes(max, codes)` (jitter 500 ms–15 s) oraz `custom(max, backoff, retry_on)`.

`with_timeout(duration)` wymusza jeden łączny termin dla wszystkich prób i opóźnień backoff; `with_cancel(token)` składa zewnętrzne anulowanie z terminem. Każde z nich przerywa sen między ponowieniami i kończy aktywny proces potomny błędem `ShellError.Cancelled`.

## Eskejpowanie w powłoce (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` zapobiega wstrzykiwaniu poleceń powłoki w czterech dialektach powłok:

| Typ / Funkcja | Powierzchnia | Rola |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` na Linuksie/macOS, `Cmd` na Windows) | Wybiera reguły cytowania docelowej powłoki |
| `ShellEscape` | Protokół z `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Wbudowane implementacje: `Text`, `Int`, `Bool`, `&T`, `List<T>` (łączone spacjami), `Maybe<T>` (`""` dla `None`), `ShellRaw`. | Wymagane ograniczenie dla `${expr}` w `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Dosłowne niecytowane wyłączenie eskejpowania stanowiące zaplecze `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Jednoprzebiegowe czyste cytowanie dla wybranego dialektu |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Łączy zacytowane tokeny spacjami |
| `validate_sh` | `fn(s: &Text) -> Bool` | Sprawdza zrównoważenie pojedynczych/podwójnych cudzysłowów oraz końcowy ukośnik wsteczny |

## Typowane potoki i transduktory (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` zwraca `Pipeline<Text, Text>` (`len(&self) -> Int` zwraca liczbę etapów), który wykonuje przeplatane etapy `Command` oraz etapy wierszowe (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) dokładnie w kolejności deklaracji. Sąsiadujące etapy `Command` łączą się potokami powłoki; etapy wierszowe uruchamiają się w zadeklarowanym miejscu i przesyłają strumieniowo przekształcone wyjście na standardowe wejście (stdin) każdego kolejnego polecenia, z nieblokującą obsługą przeciwciśnienia (*backpressure*), obsługą wczesnego zakończenia (*broken pipe*) oraz wsparciem dla anulowania. Potoki złożone wyłącznie z poleceń wykonują się bezpośrednio i zachowują dosłownie kod wyjścia, stderr oraz surowe bajty.

Potoki uruchamia się za pomocą `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)` lub `run_with_cancel_in(&ctx, &token, grace)` — z zachowaniem aktywnych lub jawnych granic uprawnień i środowiska `ShellContext` na każdym etapie.

`core.shell.transducer` dostarcza zorientowane na powłokę fabryki nad `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Kategoria | Eksporty |
| --- | --- |
| Operatory bezstanowe | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Operatory stanowe | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Kompozycja | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Ujścia (sinks) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Sterowniki | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` konsumuje `xs` po kolei i zatrzymuje się natychmiast, gdy dowolny etap lub ujście zwróci `ReduceResult.Reduced(acc)`. Dla zwijań stanowych należy połączyć `StatefulTransducer.new(initial_state, operation)` z `let (mut state, operation) = stage.into_parts();` i przekazać `operation` oraz `&mut state` do `transduce_stateful`.

## Typowane DSL-e poleceń (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Wszystkie trzy DSL-e modelują polecenia jako algebraiczne typy sumaryczne ze zwalidowanymi atomami uściślającymi (`parse(Text) -> Result<T, ShellError>`), rendererem cytującym `.render() -> Text` / `.render_for(ShellFlavour) -> Text` oraz pierwszoklasowym asynchronicznym wykonawcą (`git`, `docker`, `kubectl`), który renderuje polecenie i rozsyła je przez `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Zwalidowane atomy i wyliczenia:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Warianty `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Wykonawca:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

- **Zwalidowane atomy i pomocniki:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Warianty `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Wykonawca:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

`KubectlCmd<R: KubeResource>` parametryzuje polecenia typem znacznikowym implementującym `KubeResource`:

| Typ znacznikowy | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Zwalidowane atomy i wyliczenia:** `KubeName.parse` (etykieta DNS-1123, ≤ 63 znaków), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Warianty `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Wywołanie `render` na `Logs` lub `Exec` dla znacznika zasobu, gdzie `supports_logs()` / `supports_exec()` wynosi `false`, wywołuje panikę.
- **Wykonawca:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Czyste funkcje wbudowane i narzędzia systemu plików (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Wbudowane operacje na plikach i zmiennej PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Implementacje w czystym Verum nad `core.io.fs` i `core.base.env` unikają uruchamiania podprocesów i zgłaszają jednolite błędy `Result<..., ShellError>`:

| Grupa | Funkcje |
| --- | --- |
| Kopiowanie / przenoszenie / usuwanie | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (przechodzi na kopiowanie+usunięcie między woluminami), `rm(path)`, `rm_rf(path)` (kończy się sukcesem, jeśli ścieżka już nie istnieje) |
| Katalogi | `mkdir(path)`, `mkdir_p(path)` |
| Odczyt / zapis | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Zapytania i PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (sprawdza `.exe`/`.cmd`/`.bat` na Windows), `command_exists(&program)` |
| Pomocniki plików tymczasowych | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Dopasowywanie wzorców w systemie plików (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` zwraca leksykograficznie posortowane wartości `PathBuf` w jawnym katalogu bazowym. `glob`, `glob_files`, `glob_dirs` oraz `glob_with_hidden` operują od bieżącego katalogu roboczego procesu. `*` pozostaje w obrębie jednej składowej ścieżki, `**` przekracza separatory, `?` dopasowuje pojedynczy bajt niebędący separatorem, a `[abc]`/`[!abc]` dopasowują klasy znaków. Przechodzenie wchodzi do rzeczywistych katalogów i pomija schodzenie przez dowiązania symboliczne; nieprawidłowe wzorce zwracają `ShellError.SpawnFailed`.

### Obserwowanie ścieżek (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` odpytuje bieżący katalog co 200 ms; `watch_with(pattern, interval, filter)` konfiguruje interwał oraz `WatchFilter` (`default()` pomija początkowe dopasowania z eliminacją drgań (debounce) 100 ms; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` ma cztery warianty: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (wszystkie udostępniają `.path()`).

Uruchamiaj obserwatory wewnątrz aktywnego `AsyncRuntime`, odczytuj zdarzenia przez `handle.receiver.recv_fut().await` lub `handle.for_each(f).await` i zatrzymuj przez `handle.job.kill().await`. Na macOS `watch_native(pattern)` używa `kqueue` (subskrybując początkowo pasujące ścieżki; `Modified` zawiera znaczniki czasu `Maybe.None`). Na Linuksie natywna kompilacja inotify obecnie zawodzi; na Windows `watch_native` wraca do odpytywania (polling).

## Czyste narzędzia tekstowe (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Wewnątrzprocesowe, czyste alternatywy wobec uruchamiania `grep`, `sed`, `awk`, `sort`, `uniq` i `wc`:

| Funkcja / Typ | Sygnatura | Zachowanie |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Dokładny podciąg, filtr bez rozróżniania wielkości liter lub odwrócony filtr wierszy |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filtr wierszy przez regex / wyodrębnienie pierwszego dopasowania na pasujący wiersz |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Zastępowanie dosłowne lub przez regex (obsługuje odwołania wsteczne `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Dosłowne zastępowanie w każdym wierszu |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Wyodrębnianie pola indeksowanego od 0 według białych znaków lub jawnego separatora (`""`, jeśli brak) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Sortowanie leksykograficzne i usuwanie kolejnych duplikatów |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implementuje `Clone`, `PartialEq`, `Eq`, `Debug`) | Zliczanie wierszy, słów i bajtów |
| `column_format` | `(&List<List<Text>>) -> Text` | Formater tabelaryczny z automatycznym doborem szerokości i dopełnieniem spacjami |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Opakowania transduktorów kompatybilne z `Pipeline` |

## Zasoby zarządzane przez CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` i `FileLock` są typami afinicznymi (`affine`), które automatycznie zwalniają uchwyty OS przy porzuceniu (drop); `SharedFd` zapewnia współdzielenie zliczane referencjami między zadaniami asynchronicznymi.

| Typ | Główne API | Zachowanie przy porzuceniu (drop) |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Zamyka bazowy deskryptor `File` |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Zamyka uchwyt i usuwa plik, chyba że został utrwalony (`persist`) |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Zwalnia doradczą blokadę całego pliku i zamyka plik |
| `SharedFd` | `new(ShellFd)`, własna metoda `clone(&self) -> SharedFd` (nie protokół `Clone`), `as_raw()`, `is_unique()` | Zamyka deskryptor przy porzuceniu ostatniego klonu |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // blokada doradcza zwalniana automatycznie w tym miejscu
```

## Kontekst, uprawnienia i `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, zakresowy stos DI i wolne funkcje pomocnicze (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` hermetyzuje katalog roboczy, addytywne nadpisania zmiennych środowiskowych, dialekt powłoki, plik binarny powłoki, `PermissionSet`, opcjonalną warstwę `MockLayer`, flagi `verbose` oraz `dry_run`:

- **Konstruktory:** `ShellContext.default()`, `ShellContext.for_tests()` (ścisły pusty mock + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Łańcuchowe metody budujące:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Pomocniki rozwiązywania:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Wolne funkcje pomocnicze:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — każda odczytuje aktywny `ShellContext` przez `current_shell_context()` i wyprowadza zaktualizowaną kopię bez mutowania globalnego stanu procesu.

`core.shell.context` utrzymuje bezpieczny wątkowo, chroniony przez `Mutex` zakresowy stos `ShellContext`, z którego korzystają `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (gdy nie ustawiono `.with_context(...)`) oraz `cwd` / `cd` / `set_env`:

| Funkcja / Typ | Sygnatura | Zachowanie |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Zwraca klon migawkowy szczytowego `ShellContext`, wracając do `ShellContext.default()`, gdy stos jest pusty |
| `push_shell_context` | `fn(ctx: ShellContext)` | Odkłada `ctx` na stos jako aktywny `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Zdejmuje i zwraca ostatnio odłożony `ShellContext`, jeśli istnieje |
| `set_shell_context` | `fn(ctx: ShellContext)` | Zastępuje aktywny `ShellContext` na szczycie stosu (lub odkłada go, gdy stos jest pusty) |
| `reset_shell_context` | `fn()` | Czyści wszystkie zainstalowane ramki, przywracając `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Strażnik RAII odkładający `ctx` przy wejściu i zdejmujący go automatycznie przy `Drop` (lub wcześniej przez `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Uruchamia `body` wewnątrz `ShellContextGuard.enter(ctx)`, przywracając poprzedni kontekst przy powrocie lub odwijaniu |

Dla współbieżnych zadań asynchronicznych wymagających izolacji na poziomie zadania bez dotykania ogólnoprocesowego stosu otoczenia przekaż `&ctx` jawnie za pomocą `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}` lub `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Zakresowa instalacja RAII na aktywnym stosie ShellContext:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // poprzedni ShellContext przywrócony tutaj

    // Jawny kontekst per wywołanie (izolacja zadań, brak mutacji stosu otoczenia):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Synchroniczna funkcja pomocnicza zakresu:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Uprawnienia powłoki (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` przechowuje niezależne opcjonalne listy dozwolonych zasobów (`run`, `fs_read`, `fs_write`, `net`, `env`) wraz z typem sumarycznym `PermissionKind` (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Zacznij od `PermissionSet.deny_all()` i włączaj zdolności za pomocą `with_run`, `with_fs_read`, `with_fs_write`, `with_net` oraz `with_env`, albo użyj `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` dopasowuje dokładną ścieżkę programu lub jej nazwę bazową.
- `check_fs_read` / `check_fs_write` porównują leksykalnie znormalizowane ścieżki bezwzględne z dosłownymi katalogami (obejmując potomków) lub wzorcami glob.
- `check_net(host, port)` dopasowuje dokładne hosty, domeny z symbolem wieloznacznym (`*.example.invalid:443`) oraz prefiksy CIDR IPv4/IPv6 (`[::1]:22`); port `0` żąda sprawdzenia samego hosta.
- `check_env` dopasowuje pełne nazwy zmiennych.
- `parse_frontmatter(source)` parsuje dyrektywy `// !@permission(...)` na bazie `deny_all()` (lub zwraca `unrestricted()`, gdy nie ma żadnej dyrektywy).

### `MockLayer` — testowalne skrypty powłoki {#8-mocklayer-testable-shell-scripts}

Zbuduj kontekst mockujący z listy wartości `MockResponse` za pomocą `MockResponse.success(pattern, stdout)` oraz `MockResponse.failure(pattern, stderr, code)`:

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

    // Jawna dyspozycja kontekstu (bez uruchamiania podprocesu):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Lub instalacja na zakresowym stosie otoczenia, aby zagnieżdżone pomocniki dziedziczyły mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` jest ścisłe (`strict_no_match = true`, zgłaszając `ShellError.SpawnFailed` dla niedopasowanych poleceń); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` przepuszcza polecenie w razie braku trafienia. Dopasowanie sprawdza najpierw dokładne polecenie, następnie zawieranie podciągu, a potem symbol wieloznaczny `"*"`. Gdy sterujesz `MockLayer` bezpośrednio w testach jednostkowych przez `mock.dispatch(&cmd)`, wywołanie `mock.recorded_calls()` zwraca dziennik rozesłanych poleceń.

## Zadania w tle i strumieniowanie (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Zadania w tle (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Wywołaj `background(command)` lub `background_with_grace(command, grace)` wewnątrz aktywnego zadania asynchronicznego, aby uzyskać `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Zarówno `wait()`, jak i `kill()` konsumują uchwyt; oczekiwanie na `JobWait` zwraca `Result<ShellResult, ShellError>`.

| Orkiestrator | Sygnatura | Semantyka |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Oczekuje na wszystkie uchwyty w kolejności wejściowej |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Uruchamia wszystkie polecenia współbieżnie; błędy nie przerywają rodzeństwa |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Ogranicza współbieżne polecenia, gdy `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Anuluje pozostałe przy pierwszym błędzie lub niezerowym kodzie wyjścia; czeka na posprzątanie przed zwróceniem pierwszego błędu |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Strukturalne wykonanie w żłobku (`nursery`); niezerowe kody wyjścia mapują się na per-elementowy błąd `NonZeroExit` |

### Ograniczone strumieniowanie wierszy (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` zwraca `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, metody `collect()` i `for_each(f)`). `StreamConfig` zachowuje swoje pola jako prywatne; `StreamConfig.default()` ustawia `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`; predefiniowane ustawienia `StreamConfig.lossy(cap)` (`DropOldest`) i `StreamConfig.sampled(cap, interval)` (`Sample(interval)`) wraz z `OverflowPolicy.DropNewest` oraz `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` kontrolują przeciwciśnienie. `stream_lines(&command)` opakowuje to jako asynchroniczny generator z `max_memory = 0`.

## Interaktywne pytania, postęp i sygnały (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Interaktywne pytania (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Wyświetla monit i wczytuje jeden wiersz (`input_opt` zwraca `Maybe.None` na EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Zwraca `default` dla pustego wejścia |
| `input_required` | `(&Text) -> Text` | Ponawia monit, aż wejście będzie niepuste |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Ponawia monit wypisując `× <msg>`, aż walidator zwróci `Result.Ok` |
| `password` | `(&Text) -> Text` | Wczytuje wiersz hasła (platformowe wstawki wyłączania echa są obecnie puste, więc wpis jest widoczny do czasu podłączenia funkcji wbudowanych echa terminala) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (domyślnie `false`) lub `[Y/n]` (domyślnie `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Numerowany wybór z menu (wyświetlanie indeksowane od 1; `multi_select` zwraca indeksy od 0) |

### Paski postępu i kręciołki (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implementuje `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Renderuje upływający czas i ETA z powrotem karetki.
- `Spinner` (`@must_consume`, implementuje `Drop`): `Spinner.start(label)` uruchamia animację asynchroniczną w bieżącym środowisku uruchomieniowym przy użyciu `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` zwraca `Future`, który anuluje zadanie, czyści wiersz i wypisuje komunikat końcowy.

### Pułapki sygnałów (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Element | Sygnatura | Zachowanie |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instaluje bezśrodowiskową procedurę obsługi sygnału procesu |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Instaluje procedurę obsługi dla `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Rejestruje `handler` dla `Int`, `Term` i `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Zakresowa instalacja z przywracaniem RAII przez `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignoruje `sig` podczas `body`, a następnie przywraca dyspozycję |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Przywraca poprzednią dyspozycję OS przy `release()` lub `Drop` |

Przekazanie nieprzechwytywalnego sygnału (`Signal.Kill` lub `Signal.Stop`) do `trap` albo `SignalGuard.install` zwraca `Result.Err(SignalError.Uncatchable(sig))` bez modyfikowania dyspozycji sygnałów procesu.

## Konfiguracja skryptu z typami uściślającymi (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` dostarcza sparsowane atomy konfiguracyjne, które odrzucają nieprawidłowe wejście błędem `ShellError.SpawnFailed`:

| Typ | Kontrakt walidacji | Akcesory |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — wymaga co najmniej jednego elementu | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — sprawdza `min <= len <= max`; implementuje `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — dopasowuje `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — odrzuca osadzone bajty NUL (`\0`) | `as_text()` |
| `SemVerRef` | `parse(s)` — łańcuch wersji semantycznej | `as_text()` |
| `PortNumber` | `parse(n)` — liczba całkowita w `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nazwa hosta RFC-1123, ≤ 253 znaków | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 małych liter/cyfr/kropek/myślników, bez `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — łączy `KubeName`, `SemVerRef`, `KubeNamespace`, ścieżkę `.yaml`/`.yml` oraz `timeout: PortNumber` | Pola publiczne (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Pomocniki skryptowe (`core.shell.script`) {#script}

Kompletny zestaw narzędzi dla samodzielnych skryptów powłoki `#!/usr/bin/env verum`:

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Zwraca argumenty CLI podane przez użytkownika (z wyłączeniem `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Zwraca `n`-ty argument użytkownika (indeksowany od 0) |
| `args_count` | `fn() -> Int` | Liczba argumentów użytkownika |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Kończy natychmiast z kodem `code`, `0` lub `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Wypisuje `msg` na stderr i kończy z kodem `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Parsuje frontmatter `// !@permission(...)` do `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Czyta `path` i wywołuje `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Kończy z kodem `0` dla `Result.Ok(())`, lub wypisuje `error: ...` na stderr i kończy z kodem `1` dla `Result.Err` |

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

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` i `default_flavour` pokryte; metody iteracji znakowej `Escaper` testowane na poziomie języka) |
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
| `exec`, `interactive` | **unverified** | Brak jeszcze samodzielnego katalogu zestawu testów |

## Zobacz także {#see-also}

- [Książka kucharska: skrypty powłoki](/pl/docs/cookbook/shell-scripting) — praktyczne receptury dla `core.shell`.
- [Książka kucharska: budowanie narzędzia CLI](/pl/docs/cookbook/cli-tool) — łączenie `core.cli` i `core.shell`.
- [Tryb skryptowy](/pl/docs/getting-started/script-mode) — samodzielne skrypty, shebangi oraz piaskownica CLI `--allow`.
- [`core.cli`](/pl/docs/stdlib/cli) — deklaratywne parsowanie i weryfikacja argumentów CLI.
- [`core.script`](/pl/docs/stdlib/script) — osadzanie skryptów Verum wewnątrz hostowego programu Verum.
- [`core.io`](/pl/docs/stdlib/io) — bazowe prymitywy plików i procesów.
- [`core.context`](/pl/docs/stdlib/context) — warstwa wstrzykiwania zależności dla `ShellContext`.

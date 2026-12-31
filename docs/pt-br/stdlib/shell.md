---
sidebar_position: 26
title: "core.shell — scripting de shell tipado"
description: "Framework de scripting de shell tipado de Verum — literais ShellCommand sh#\"...\", Executor com retentativa/timeout/cancelamento, composição de Pipeline e Transducer, DSLs GitCmd/DockerCmd/KubectlCmd, FDs e travas gerenciados por CBGR, embutidos puros, utilitários de texto, prompts, progresso, sinais e auxiliares de script."
status: partial
status_detail: "Os testes de conformidade no interpretador passam para core.shell.escape (complete) e suítes parciais em core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker e dsl.kubectl). Executor, jobs, stream e os demais submódulos de tempo de execução/interativos permanecem não verificados; o despacho de injeção de dependência de escopo de ShellContext está conectado em core.shell.exec, ShellCommand e Executor."
slug: "/pt-br/docs/stdlib/shell"
locale: "pt-br"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — scripting de shell tipado {#core-shell-typed-shell-scripting}

**Camada:** Anel 5 (`domain`) · **Mount:** `mount core.shell.*;`

`core.shell` é o framework de scripting de shell de Verum. Ele une ergonomia de
shell (literais marcados `sh#"..."`, pipelines, globs, observadores de arquivo,
prompts, sinais e embutidos de arquivo/texto no mesmo processo) com garantias de
linguagem de sistemas: interpolação de comando escapada automaticamente, valores
tipados `ShellResult` / `ShellError`, recursos afins do SO gerenciados por CBGR
(`ShellFd`, `TempFile`, `FileLock`), políticas de capacidade (`PermissionSet`) e
DSLs tipadas de comando para `git`, `docker` e `kubectl`.

Escolha `core.shell` para scripts de automação, build, implantação e DevOps que
orquestram processos e arquivos. Escolha [`core.cli`](./cli.md) ao projetar
interfaces complexas de argumentos de flags/subcomandos, e
[`core.script`](./script.md) ao embutir um interpretador de scripts em tempo de
execução dentro de uma aplicação hospedeira em Verum.

### Escolhendo uma interface de shell {#choosing-a-shell-interface}

| Interface | Exemplo | Melhor uso |
|---|---|---|
| **Literal marcado `sh#"..."`** | `sh#"rg ${pat} src".run_check().await?` | Comandos concisos com escape automático contra injeção de shell |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Execução direta de processos com cancelamento explícito e verificação do código de saída |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Etapas instáveis de rede/CI que exigem retentativas, backoff e timeouts |
| **`Pipeline` + transdutores** | `pipeline(...).pipe(...).run()` | Comandos em múltiplos estágios intercalados com transformações de linhas no processo |
| **DSLs tipadas (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Entradas refinadas (`GitUrl`, `DockerImage`, `KubeName`) que rejeitam argumentos malformados cedo |
| **Embutidos puros** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Operações multiplataforma em arquivos/caminhos sem iniciar binários externos |

## Início rápido {#quick-start}

### Escape puro de comandos e utilitários de texto (executável sem gerar processos) {#pure-shell-helpers}

Construa comandos com citação segura e filtre/deduplique linhas inteiramente no mesmo processo, sem iniciar processos externos:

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

### Executando comandos externos e globs (`async`) {#async-shell-commands}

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

## Estrutura do módulo {#module-layout}

`mount core.shell.*;` reexporta a superfície de API principal de todos os submódulos:

| Submódulo | Exportações principais |
| --- | --- |
| `core.shell.command` | `ShellCommand` (o tipo de valor dos literais `sh#"..."`) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (reexportados por `core.shell.*`); importe `ExitStatus` e `ShellLinesIter` diretamente de `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (além de `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` de `core.base.iterator`) |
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

## Execução de comandos (`core.shell.exec`, `core.shell.command`, `core.shell.executor`) {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### Funções centrais do executor {#core-executor-functions}

Os despachantes padrão resolvem o `ShellContext` ativo a partir da pilha de contexto com escopo (`current_shell_context()`); suas contrapartes `*_in` aceitam um `&ShellContext` explícito sem modificar o estado ambiente:

| Função | Tipo de retorno | Comportamento |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Executa o texto do comando via `<shell> -c`; captura stdout, stderr e status de saída. Erros de despacho produzem um resultado sintetizado com código de saída `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Executa o texto do comando via `<shell> -c`; expõe erros de despacho como `Result.Err`. Um processo filho concluído retém seu status de saída (chame `.ok()?` para rejeitar saídas diferentes de zero). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Execução direta passando `args: List<Text>` sem interpretação por shell. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Execução de shell cancelável; envia `SIGTERM` e, após `grace: Duration` (`Duration.zero()` usa o padrão de 5 s), envia `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Execução direta cancelável com janela de tolerância idêntica para encerramento. |

### `ShellResult` e `ShellError` (`core.shell.result`) {#shellresult-and-shellerror-core-shell-result}

`ShellResult` preserva os bytes brutos de stdout e stderr (a decodificação UTF-8 é
opcional): `.stdout()`, `.text()` (aparado), `.lines()`, `.stderr()`, `.bytes()`,
`.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()`
(converte saída diferente de zero em `ShellError.NonZeroExit`) e `IntoIterator`
sobre as linhas de stdout via `ShellLinesIter` (que por si só implementa tanto `Iterator` quanto `IntoIterator`).

Toda variante de `ShellError` expõe um campo público `command: Text` (também
legível via `.command(&self) -> &Text`) e implementa `Display`, `Debug`, `Clone`,
`PartialEq`, `Eq` e `Send` (`NonZeroExit` compara `command`, `status.code()` e
`stderr`):

| Variante de `ShellError` | Campos públicos adicionais |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` e literais marcados `sh#"..."` (`core.shell.command`) {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` constrói um `ShellCommand` com semântica de valor sem executá-lo
imediatamente. Toda interpolação `${expr}` é escapada automaticamente por meio de
`ShellEscape` para que dados interpolados tornem-se um único token de shell
seguro; interpolação bruta sem aspas exige `$unsafe{expr}` dentro de um bloco
`unsafe`.

| Método em `ShellCommand` | Assinatura | Comportamento |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Encapsula texto de comando já escapado |
| `as_text` | `fn(&self) -> &Text` | Empresta o texto de comando capturado para diagnósticos |
| `run` | `async fn(&self) -> ShellResult` | Executa via `sh` sob o `ShellContext` ativo |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Executa via `sh_in` sob um `ShellContext` explícito |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Executa via `sh_check` sob o `ShellContext` ativo |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Executa via `sh_check_in` sob um `ShellContext` explícito |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Executa via `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Cancela após `after` com tolerância de 5 s |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Gerador assíncrono que produz linhas de stdout |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | `LineStream` ciente de contrapressão |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Une como `self \| other` em uma única invocação de shell |
| `merge_stderr` | `fn(self) -> ShellCommand` | Anexa `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Anexa `> path` (o chamador deve escapar `path`) |

### `Executor` e retentativas (`core.shell.executor`) {#executor-and-retries-core-shell-executor}

`Executor` é um construtor imutável (`new`, `with_timeout`, `with_retry`,
`with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`).
Chamar `with_context(ctx: ShellContext)` vincula uma sobrescrita explícita de
`ShellContext` para que `Executor.sh` e `Executor.run` despachem por meio de
`sh_with_cancel_in` / `run_with_cancel_in` sem consultar ou mutar a pilha
ambiente; quando omitido, `Executor` lê a pilha ativa de `ShellContext`. Sem
uma política de retentativa, `Executor.sh` e `Executor.run` retornam o status do
filho concluído, incluindo saídas diferentes de zero. Com `with_retry(policy)`,
saídas diferentes de zero são convertidas em `ShellError.NonZeroExit` e passadas
para `policy.retry_on` enquanto restarem tentativas (`max_attempts` inclui a
tentativa inicial).

Construtores de `ShellRetryPolicy`: `simple(max)` (exponencial com jitter total
de 1 s–30 s, tenta novamente tudo exceto `PermissionDenied`),
`on_exit_codes(max, codes)` (jitter de 500 ms–15 s) e
`custom(max, backoff, retry_on)`.

`with_timeout(duration)` impõe um único prazo total ao longo das tentativas e
atrasos de backoff; `with_cancel(token)` compõe o cancelamento externo com o
prazo. Qualquer um deles interrompe o sono entre retentativas e encerra um filho
ativo com `ShellError.Cancelled`.

## Escape de shell (`core.shell.escape`) {#shell-escaping-core-shell-escape}

`core.shell.escape` previne injeção de shell em quatro dialetos de shell:

| Tipo / Função | Superfície | Papel |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` no Linux/macOS, `Cmd` no Windows) | Seleciona as regras de citação do shell de destino |
| `ShellEscape` | Protocolo com `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Impl. embutidas: `Text`, `Int`, `Bool`, `&T`, `List<T>` (unido por espaços), `Maybe<T>` (`""` em `None`), `ShellRaw`. | Restrição exigida para `${expr}` em `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Opt-out literal sem aspas que respalda `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Citação pura de passagem única por dialeto |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Une tokens citados com espaços |
| `validate_sh` | `fn(s: &Text) -> Bool` | Verifica aspas simples/duplas balanceadas e barra invertida final |

## Pipelines e transdutores tipados (`core.shell.pipeline`, `core.shell.transducer`) {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` retorna um `Pipeline<Text, Text>` (`len(&self) -> Int` informa a contagem de estágios) que executa estágios `Command`
intercalados com estágios de linha (`with_map`, `with_filter`, `with_take`,
`with_drop`, `with_transducer`) na ordem exata de declaração. Estágios `Command`
contíguos são unidos com pipes de shell; estágios de linha executam na sua
posição declarada e transmitem em fluxo sua saída transformada para o stdin de
qualquer comando subsequente, com tratamento de contrapressão não bloqueante,
tratamento de saída antecipada (*broken pipe*) e suporte a cancelamento.
Pipelines somente de comandos executam diretamente e preservam literalmente o
código de saída, o stderr e os bytes brutos.

Execute pipelines com `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)`
ou `run_with_cancel_in(&ctx, &token, grace)` — preservando os limites de
permissão e de ambiente do `ShellContext` ativo ou explícito em todos os
estágios.

`core.shell.transducer` fornece fábricas voltadas a shell sobre
`core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Categoria | Exportações |
| --- | --- |
| Operadores sem estado | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Operadores com estado | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Composição | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Coletores (*sinks*) | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Condutores | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` consome `xs` em ordem e para imediatamente quando um estágio ou
coletor retorna `ReduceResult.Reduced(acc)`. Para dobras (*folds*) com estado,
pareie `StatefulTransducer.new(initial_state, operation)` com
`let (mut state, operation) = stage.into_parts();` e passe `operation` e
`&mut state` para `transduce_stateful`.

## DSLs de comandos tipados (`git`, `docker`, `kubectl`) {#typed-command-dsls-git-docker-kubectl}

Todas as três DSLs modelam comandos como tipos soma algébricos com átomos de
refinamento validados (`parse(Text) -> Result<T, ShellError>`), um renderizador
com citação `.render() -> Text` / `.render_for(ShellFlavour) -> Text` e um
executor assíncrono de primeira classe (`git`, `docker`, `kubectl`) que
renderiza e despacha via `sh_check`.

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **Átomos validados e enums:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **Variantes de `GitCmd`:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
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

- **Átomos validados e auxiliares:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **Variantes de `DockerCmd`:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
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

`KubectlCmd<R: KubeResource>` parametriza comandos por um tipo marcador que
implementa `KubeResource`:

| Tipo marcador | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Átomos validados e enums:** `KubeName.parse` (rótulo DNS-1123, ≤ 63 caracteres), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **Variantes de `KubectlCmd<R>`:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Chamar `render` em `Logs` ou `Exec` para um marcador de recurso em que `supports_logs()` / `supports_exec()` seja `false` entra em pânico.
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

## Embutidos puros e utilitários de sistema de arquivos (`builtins`, `glob`, `watch`) {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### Operações embutidas de arquivo e PATH (`core.shell.builtins`) {#built-in-file-and-path-operations-core-shell-builtins}

Implementações em Verum puro sobre `core.io.fs` e `core.base.env` evitam gerar
subprocessos e expõem erros uniformes `Result<..., ShellError>`:

| Grupo | Funções |
| --- | --- |
| Copiar / mover / remover | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (recorre a cópia+exclusão entre volumes), `rm(path)`, `rm_rf(path)` (tem sucesso se o caminho já estiver ausente) |
| Diretórios | `mkdir(path)`, `mkdir_p(path)` |
| Ler / escrever | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Consultas e PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (verifica `.exe`/`.cmd`/`.bat` no Windows), `command_exists(&program)` |
| Auxiliares temporários | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Globbing de sistema de arquivos (`core.shell.glob`) {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` retorna valores `PathBuf` ordenados
lexicograficamente sob um diretório-base explícito. `glob`, `glob_files`,
`glob_dirs` e `glob_with_hidden` operam a partir do diretório de trabalho do
processo. `*` permanece dentro de um componente de caminho, `**` cruza
separadores, `?` corresponde a um byte não separador e `[abc]`/`[!abc]`
correspondem a classes de caracteres. A travessia entra em diretórios reais e
pula a descida por links simbólicos; padrões inválidos retornam
`ShellError.SpawnFailed`.

### Observação de caminhos (`core.shell.watch`) {#watching-paths-core-shell-watch}

`watch(pattern)` sonda o diretório atual a cada 200 ms;
`watch_with(pattern, interval, filter)` configura o intervalo e `WatchFilter`
(`default()` ignora correspondências iniciais com debounce de 100 ms;
`with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` possui quatro
variantes: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`,
`Deleted { path }`, `Renamed { path }` (todas expõem `.path()`).

Inicie observadores dentro de um `AsyncRuntime` ativo, leia eventos via
`handle.receiver.recv_fut().await` ou `handle.for_each(f).await` e pare via
`handle.job.kill().await`. No macOS, `watch_native(pattern)` usa `kqueue`
(inscrevendo-se nos caminhos inicialmente correspondentes; `Modified` carrega
timestamps `Maybe.None`). No Linux, a compilação nativa com inotify falha
atualmente; no Windows, `watch_native` recorre a polling.

## Utilitários de texto puros (`core.shell.text_utils`) {#pure-text-utilities-core-shell-textutils}

Alternativas puras no mesmo processo em vez de gerar `grep`, `sed`, `awk`,
`sort`, `uniq` e `wc`:

| Função / Tipo | Assinatura | Comportamento |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Filtro de linha por substring exata, sem distinção de caixa ou invertido |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Filtro de linha por regex / extração da primeira correspondência por linha correspondente |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Substituição literal ou por regex (suporta retro-referências `$1`, `$2`) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Substituição literal por linha |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | Extração de campo indexada em 0 por espaços em branco ou separador explícito (`""` se ausente) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Ordenação lexicográfica e deduplicação consecutiva |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implementa `Clone`, `PartialEq`, `Eq`, `Debug`) | Contagem de linhas, palavras e bytes |
| `column_format` | `(&List<List<Text>>) -> Text` | Formatador tabular com largura automática preenchida com espaços |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Invólucros de transdutor compatíveis com pipeline |

## Recursos gerenciados por CBGR (`core.shell.resources`) {#cbgr-managed-resources-core-shell-resources}

`ShellFd`, `TempFile` e `FileLock` são tipos `affine` que liberam handles do SO
automaticamente ao serem descartados; `SharedFd` fornece compartilhamento com
contagem de referências entre tarefas assíncronas.

| Tipo | API principal | Comportamento no drop |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Fecha o descritor `File` subjacente |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Fecha o handle e remove o arquivo a menos que seja persistido |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Libera a trava consultiva de arquivo inteiro e fecha o arquivo |
| `SharedFd` | `new(ShellFd)`, `clone(&self) -> SharedFd` inerente (não é o protocolo `Clone`), `as_raw()`, `is_unique()` | Fecha o descritor quando o último clone é descartado |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // trava consultiva liberada automaticamente aqui
```

## Contexto, permissões e `MockLayer` (`context`, `permissions`) {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`, pilha de DI com escopo e auxiliares livres (`core.shell.context`) {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` encapsula diretório de trabalho, sobrescritas aditivas de
ambiente, dialeto de shell, binário de shell, `PermissionSet`, `MockLayer`
opcional, `verbose` e `dry_run`:

- **Construtores:** `ShellContext.default()`, `ShellContext.for_tests()` (mock vazio estrito + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Construtores encadeáveis:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Auxiliares de resolução:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Auxiliares livres:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — cada um lê o `ShellContext` ativo por meio de `current_shell_context()` e deriva uma cópia atualizada sem mutar o estado global do processo.

`core.shell.context` mantém uma pilha de `ShellContext` com escopo protegida
por `Mutex` e segura entre threads, consultada por `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`,
`Executor` (quando `.with_context(...)` não está definido) e
`cwd` / `cd` / `set_env`:

| Função / Tipo | Assinatura | Comportamento |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Retorna um clone instantâneo do `ShellContext` do topo, recorrendo a `ShellContext.default()` quando a pilha está vazia |
| `push_shell_context` | `fn(ctx: ShellContext)` | Empilha `ctx` como o `ShellContext` ativo |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Desempilha e retorna o `ShellContext` empilhado mais recentemente, se houver |
| `set_shell_context` | `fn(ctx: ShellContext)` | Substitui o `ShellContext` ativo no topo da pilha (ou o empilha quando a pilha está vazia) |
| `reset_shell_context` | `fn()` | Limpa todos os quadros instalados, restaurando `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | Guarda RAII que empilha `ctx` na entrada e o desempilha automaticamente em `Drop` (ou antecipadamente via `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Executa `body` dentro de `ShellContextGuard.enter(ctx)`, restaurando o contexto anterior no retorno ou desenrolamento de pilha |

Para tarefas assíncronas concorrentes que exigem isolamento por tarefa sem
tocar na pilha ambiente do processo inteiro, passe `&ctx` explicitamente usando
`sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`,
`ShellCommand.{run_in, run_check_in}` ou `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Instalação RAII com escopo na pilha ShellContext ativa:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // ShellContext anterior restaurado aqui

    // Contexto explícito por chamada (isolado por tarefa, sem mutação da pilha ambiente):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Auxiliar síncrono com escopo:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Permissões de shell (`core.shell.permissions`) {#shell-permissions-core-shell-permissions}

`PermissionSet` carrega listas de permissão opcionais independentes (`run`,
`fs_read`, `fs_write`, `net`, `env`) ao lado do tipo soma `PermissionKind`
(`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Comece a partir de
`PermissionSet.deny_all()` e habilite capacidades via `with_run`,
`with_fs_read`, `with_fs_write`, `with_net` e `with_env`, ou use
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

- `check_run` corresponde a um caminho exato de programa ou ao seu nome-base.
- `check_fs_read` / `check_fs_write` comparam caminhos absolutos normalizados lexicalmente com diretórios literais (cobrindo descendentes) ou padrões glob.
- `check_net(host, port)` corresponde a hosts exatos, domínios curinga (`*.example.invalid:443`) e CIDRs IPv4/IPv6 (`[::1]:22`); a porta `0` solicita uma verificação apenas de host.
- `check_env` corresponde a nomes completos de variáveis.
- `parse_frontmatter(source)` analisa diretivas `// !@permission(...)` sobre uma linha de base `deny_all()` (ou retorna `unrestricted()` quando nenhuma diretiva está presente).

### `MockLayer` — scripts de shell testáveis {#8-mocklayer-testable-shell-scripts}

Construa um contexto simulado (*mock*) a partir de uma lista de valores
`MockResponse` usando `MockResponse.success(pattern, stdout)` e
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

    // Despacho de contexto explícito (nenhum subprocesso gerado):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Ou instale na pilha ambiente com escopo para que auxiliares aninhados herdem o mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` é estrito (`strict_no_match = true`, levantando
`ShellError.SpawnFailed` em comandos não correspondidos);
`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` prossegue em
caso de ausência. A correspondência verifica primeiro o comando exato, depois
contenção de substring e depois o curinga `"*"`. Ao acionar uma `MockLayer`
diretamente em testes de unidade via `mock.dispatch(&cmd)`,
`mock.recorded_calls()` retorna o registro de comandos despachados.

## Tarefas em segundo plano e streaming (`jobs`, `stream`) {#background-jobs-and-streaming-jobs-stream}

### Tarefas em segundo plano (`core.shell.jobs`) {#background-jobs-core-shell-jobs}

Chame `background(command)` ou `background_with_grace(command, grace)` dentro de
uma tarefa assíncrona ativa para obter um `JobHandle` (`command()`,
`is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Tanto `wait()` quanto
`kill()` consomem o handle; aguardar `JobWait` retorna
`Result<ShellResult, ShellError>`.

| Orquestrador | Assinatura | Semântica |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Aguarda todos os handles na ordem de entrada |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Executa todos os comandos concorrentemente; erros não abortam irmãos |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Limita comandos concorrentes quando `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Cancela pares no primeiro erro ou saída diferente de zero; aguarda limpeza antes de retornar o primeiro erro |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Execução estruturada em viveiro (*nursery*); saídas diferentes de zero mapeiam para `NonZeroExit` por item |

### Streaming limitado de linhas (`core.shell.stream`) {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` retorna um `LineStream`
(`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, métodos
`collect()` e `for_each(f)`). `StreamConfig` mantém seus campos privados; `StreamConfig.default()` define `buffer = 256`,
`on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`,
`max_memory = 16 MiB`; os predefinidos `StreamConfig.lossy(cap)`
(`DropOldest`) e `StreamConfig.sampled(cap, interval)` (`Sample(interval)`),
além de `OverflowPolicy.DropNewest` e
`OverflowPolicy.Coalesce(fn(Text, Text) -> Text)`, controlam a contrapressão.
`stream_lines(&command)` encapsula isso como um gerador assíncrono com
`max_memory = 0`.

## Prompts interativos, progresso e sinais (`interactive`, `progress`, `signal`) {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### Prompts interativos (`core.shell.interactive`) {#interactive-prompts-core-shell-interactive}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Exibe prompt e lê uma linha (`input_opt` retorna `Maybe.None` em EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Retorna `default` em entrada vazia |
| `input_required` | `(&Text) -> Text` | Repete o prompt até receber entrada não vazia |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Repete o prompt imprimindo `× <msg>` até o validador retornar `Result.Ok` |
| `password` | `(&Text) -> Text` | Lê uma linha de senha (os shims de desabilitação de eco por plataforma são atualmente no-ops, portanto a entrada ainda ecoa até que intrínsecos de eco de terminal sejam conectados) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (padrão `false`) ou `[Y/n]` (padrão `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Seleção em menu numerado (exibição baseada em 1; `multi_select` retorna índices baseados em 0) |

### Barras de progresso e spinners (`core.shell.progress`) {#progress-bars-and-spinners-core-shell-progress}

- `Progress` (`@must_consume`, implementa `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Renderiza tempo decorrido e ETA via retorno de carro.
- `Spinner` (`@must_consume`, implementa `Drop`): `Spinner.start(label)` inicia uma animação assíncrona no runtime atual usando `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` retorna um `Future` que cancela a tarefa, limpa a linha e imprime a mensagem final.

### Armadilhas de sinal (`core.shell.signal`) {#signal-traps-core-shell-signal}

| Item | Assinatura | Comportamento |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Instala um tratador de sinal de processo livre de ambiente |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Instala tratador para `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Registra `handler` em `Int`, `Term` e `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Instalação com escopo e restauração RAII via `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignora `sig` durante `body` e depois restaura a disposição |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Restaura a disposição anterior do SO em `release()` ou `Drop` |

Passar um sinal não capturável (`Signal.Kill` ou `Signal.Stop`) para `trap` ou `SignalGuard.install` retorna `Result.Err(SignalError.Uncatchable(sig))` sem modificar as disposições de sinal do processo.

## Configuração de script com tipos de refinamento (`core.shell.verify`) {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` fornece átomos de configuração analisados que rejeitam
entradas inválidas com `ShellError.SpawnFailed`:

| Tipo | Contrato de validação | Acessadores |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — requer pelo menos um elemento | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — verifica `min <= len <= max`; implementa `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — corresponde a `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — rejeita bytes NUL (`\0`) embutidos | `as_text()` |
| `SemVerRef` | `parse(s)` — string de versão semântica | `as_text()` |
| `PortNumber` | `parse(n)` — inteiro em `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — nome de host RFC-1123, ≤ 253 caracteres | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 caracteres minúsculos/dígito/ponto/traço, sem `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — combina `KubeName`, `SemVerRef`, `KubeNamespace`, caminho `.yaml`/`.yml` e `timeout: PortNumber` | Campos públicos (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Auxiliares de script (`core.shell.script`) {#script}

Utilitários completos para scripts autônomos `#!/usr/bin/env verum`:

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Retorna argumentos de CLI fornecidos pelo usuário (excluindo `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Retorna o `n`-ésimo argumento do usuário (indexado em 0) |
| `args_count` | `fn() -> Int` | Contagem de argumentos do usuário |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Encerra imediatamente com `code`, `0` ou `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Imprime `msg` em stderr e encerra com `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Analisa o cabeçalho `// !@permission(...)` em um `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Lê `path` e chama `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Encerra com `0` em `Result.Ok(())`, ou imprime `error: ...` em stderr e encerra com `1` em `Result.Err` |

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

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` e `default_flavour` cobertos; métodos de iteração de caracteres de `Escaper` testados no nível da linguagem) |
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
| `exec`, `interactive` | **unverified** | Ainda não há diretório de suíte autônomo |

## Veja também {#see-also}

- [Livro de receitas: scripting de shell](../cookbook/shell-scripting.md) — receitas práticas de `core.shell`.
- [Livro de receitas: construindo uma ferramenta de CLI](../cookbook/cli-tool.md) — combinando `core.cli` e `core.shell`.
- [Modo script](../getting-started/script-mode.md) — scripts autônomos, shebangs e sandboxing `--allow` da CLI.
- [`core.cli`](./cli.md) — análise declarativa de argumentos de CLI e verificação.
- [`core.script`](./script.md) — embutindo scripts Verum dentro de um programa Verum hospedeiro.
- [`core.io`](./io.md) — primitivas subjacentes de arquivo e processo.
- [`core.context`](./context.md) — substrato de injeção de dependência para `ShellContext`.

---
sidebar_position: 26
title: "core.shell — scripting de shell tipado"
description: "O framework de scripting de shell do Verum — literais marcados sh#\"...\", Pipeline / Transducer tipados, DSLs GitCmd / DockerCmd, descritores de arquivo gerenciados por CBGR, contexto de shell tipado por permissões."
status: regression-only
slug: "/pt-br/docs/stdlib/shell"
locale: "pt-br"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — scripting de shell tipado {#core-shell-typed-shell-scripting}

`core.shell` é o framework de scripting de shell do Verum. Ele é o
equivalente prático de `bash` / `zsh` / `fish` somado à disciplina
tipada que o Verum traz para tarefas de sistema: todo comando é um
`ShellResult` tipado, todo descritor de arquivo é um recurso gerenciado
por CBGR, toda permissão é uma capacidade tipada, e todo comando externo
aceita uma `MockLayer` para testes.

O framework visa scripts de nível shell (trabalho de substituição do
`bash`) sem comprometer as garantias de verificação que distinguem o
Verum como uma linguagem de sistemas. Um script `core.shell` de 20
linhas obtém tipos de refinamento, disciplina de capacidades e ativação
opcional de verificação formal junto à ergonomia habitual de shell.

## 1. Superfície de importação única {#1-single-import-surface}

```verum
mount core.shell.*;
```

Após esta única linha de importação (`mount`), o chamador tem acesso a:

- `sh#"..."` — despacho de shell por literal marcado (no nível do parser)
- `sh()` / `sh_check()` / `run()` — executores em nível de função
- `Executor` — executor de comandos com suporte a timeout / retry / cancelamento
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — concorrência
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — streaming
- `Pipeline<A,B>` — construtor tipado para pipelines fluentes
- `Transducer<A,B>` — operadores de stream componíveis
- `GitCmd` / `DockerCmd` — DSLs de comandos tipados
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — built-ins
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — recursos gerenciados por CBGR
- `ShellContext` / `PermissionSet` / `MockLayer` — primitivas de injeção de dependência (DI)
- `Escaper` / `ShellEscape` / `ShellRaw` — protocolo de escape
- `ShellResult` / `ShellError` — tipos de retorno e de erro

## 2. As três funções executoras {#2-the-three-executor-functions}

| Função | Retorno | Comportamento |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Executa texto de shell e captura stdout, stderr e o status de saída. Um erro de despacho produz um resultado com código de saída 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Executa texto de shell e retorna erros de despacho ao chamador. Um processo filho concluído preserva seu status de saída. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Passa um `List<Text>` de argumentos diretamente para o programa e captura sua saída. |

Use `result.code()`, `result.stdout()` e `result.stderr()` para inspecionar um processo concluído. Chamar `result.ok()` converte uma saída mal-sucedida em `ShellError.NonZeroExit` com o comando, o status e o stderr.

### Tentando novamente um comando {#retrying-a-command}

`Executor.new().sh(&command).await` e `Executor.new().run(&program, args).await` retornam o status do processo filho concluído, incluindo uma saída diferente de zero. Configure `with_retry(policy)` para tratar essa saída como um `ShellError.NonZeroExit`. O predicado recebe o erro enquanto houver outra tentativa disponível. O primeiro despacho conta para o limite. Uma tentativa posterior bem-sucedida retorna sua própria saída. Uma nova tentativa rejeitada ou esgotada retorna o último erro.

`with_timeout(duration)` aplica um único prazo limite entre todas as tentativas e intervalos de espera (backoff). `with_cancel(token)` também aceita cancelamento pelo chamador. Qualquer um deles pode interromper o atraso entre tentativas. Quando um comando em execução é cancelado, o executor interrompe o processo filho e retorna `ShellError.Cancelled`.

Um chamador em outro módulo pode construir uma variante de `ShellError` ou vincular seus
campos nomeados em um `match`. Toda variante identifica o comando associado
em um campo público `command: Text`.

| Variante | Outros campos públicos |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Globbing no sistema de arquivos {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` retorna valores `PathBuf`
ordenados para correspondências abaixo de um diretório base explícito. `glob`,
`glob_files` e `glob_dirs` usam o diretório de trabalho do processo e
excluem nomes iniciados por ponto. `glob_with_hidden` permite que o chamador
os inclua. `glob_files` seleciona arquivos regulares e `glob_dirs` seleciona
diretórios. Um link pode corresponder ao tipo de seu destino. A travessia entra em diretórios
reais e ignora a descida por links, incluindo links para ancestrais.
Um padrão inválido retorna `ShellError.SpawnFailed`.

`*` permanece dentro de um componente de caminho. Um `**` no final pode consumir todo o
caminho restante, incluindo separadores. Em `**/file`, o prefixo corresponde a zero
ou mais componentes de diretório completos. O padrão corresponde a `file` e
`src/file` e exclui `profile`. O curinga `?` corresponde a um byte.

## 3. Despacho de shell por literal marcado {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` constrói um valor `ShellCommand` sem executá-lo imediatamente;
chame `.run().await` ou `.run_check().await?` para executar. Toda interpolação `${expr}`
é automaticamente escapada via `Escaper` / `ShellEscape` para que
valores embutidos permaneçam como tokens únicos e seguros de shell. Use `$unsafe{expr}` dentro de um
bloco `unsafe` apenas ao interpolar deliberadamente sintaxe de shell confiável.

## 4. Pipelines tipados + transdutores {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` retorna um `Pipeline<Text, Text>` cujos estágios de comando se unem com
pipes de shell (`|`) e cujos estágios de linha (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) executam na ordem declarada sobre o
stdout capturado. Um `core.base.iterator.Transducer<A, B>` transforma um redutor
sobre `B` em um redutor sobre `A`. Cada chamada escolhe seu tipo de acumulador.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` consome
a lista na ordem de entrada. A transformação identidade passa cada item ao
sumidouro (sink). Retornar `ReduceResult.Reduced(acc)` interrompe antes do próximo item.
Uma lista vazia retorna o acumulador inicial sem chamar o sink.

Passe `counter` como o sink para contar itens a partir de um inteiro inicial.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` libera o item e retorna `ReduceResult.Continue(())`.
Um redutor síncrono exige limpeza síncrona para seu tipo de entrada.

Para um fold com estado, passe a operação e o estado do chamador separadamente para
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
A operação recebe o sink e o estado mutável uma vez, antes do primeiro
item. O redutor retornado processa os itens em ordem e para em `Reduced`.
`StatefulTransducer.new(initial_state, operation)` os agrupa para armazenamento.
Use `let (mut state, operation) = stage.into_parts();` para recuperar ambos por
valor e inspecionar o estado após o fold. Se o acumulador mantiver uma
referência, seu referente deve permanecer vivo enquanto o resultado estiver em uso.

## 5. DSLs de comando tipados — `GitCmd`, `DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` e `DockerCmd` são TIPOS SOMA com variantes de registro, e não construtores
fluentes: você nomeia o subcomando e preenche seus campos. Eles também não
executam — `render()` produz o texto de comando com aspas, e `sh` o executa.
Não existe `.run()` em nenhum dos dois tipos, nem construtor `GitCmd.log()` /
`DockerCmd.build(..)`.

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
    build_args: [("VERSION", "1.2.3")],   // um CAMPO, não um passo `.build_arg`
};
let img = sh(&build.render()).await.ok()?;
```

O valor da DSL está na RENDERIZAÇÃO: cada campo passa pelas regras de aspas
do host (`render_for(flav)` seleciona um `ShellFlavour` diferente),
portanto um nome de branch ou uma tag contendo um espaço ou uma aspa
não consegue escapar do seu argumento.
Cada campo de variante mapeia para uma flag ou operando tipado, de modo que nomes escritos incorretamente
surgem como erros em tempo de compilação.

## 6. Recursos gerenciados por CBGR {#6-cbgr-managed-resources}

`ShellFd`, `TempFile`, `FileLock` e `SharedFd` detêm seus manipuladores de SO e
os liberam automaticamente no drop (`close`, `unlink`, desbloqueio consultivo)
sem cerimônia de `defer`.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // bloqueio exclusivo mantido durante o tempo de vida de `lock`
    do_critical_work();
}  // bloqueio liberado aqui, automaticamente
```

## 7. Permissões de shell {#7-shell-permissions}

Um `PermissionSet` mantém regras separadas para iniciar programas, ler e gravar caminhos, contatar hosts e acessar variáveis de ambiente. Construa uma política com `PermissionSet.deny_all()` e habilite cada capacidade necessária. Cada método `with_*` substitui a lista de permissões daquela capacidade. Uma lista vazia nega todas as solicitações para aquela capacidade.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Passe a política para `ShellContext.with_permissions`. O executor de comandos verifica o programa antes de iniciá-lo e retorna `ShellError.PermissionDenied` quando a verificação falha. Regras de programa aceitam um comando exato ou seu basename. Regras de ambiente correspondem ao nome completo da variável.

Use `with_fs_read` e `with_fs_write` para regras de caminho. As duas verificações comparam um caminho absoluto após normalização léxica. Um diretório literal cobre seus descendentes. Padrões glob como `/project/out/*.log` selecionam caminhos correspondentes. Links simbólicos são resolvidos pelo sistema de arquivos quando o chamador usa o caminho.

Use `with_net` para hosts exatos, domínios curinga e redes IPv4 ou IPv6. Anexe uma porta para restringir uma regra, por exemplo `*.example.invalid:443` ou `[::1]:22`. Um chamador que passa porta zero solicita uma verificação apenas de host.

`core.shell.permissions.parse_frontmatter` lê diretivas `// !@permission(...)`, iniciando com uma política deny-all e coletando as concessões listadas. Um script sem diretiva recebe `PermissionSet.unrestricted()`. Para permissões de script impostas pela CLI em Nível 0 e AOT de Nível 1, use frontmatter TOML `// /// script` com `permissions = [...]` e `verum run --allow` / `--deny-all` (consulte [Modo script](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — scripts de shell testáveis {#8-mocklayer-testable-shell-scripts}

A camada de mock é construída a partir de uma lista de `MockResponse` e entregue a um
`ShellContext` por um construtor estático — não existe um construtor encadeável
`.mock(pattern, output)`:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` e
`MockResponse.failure(pattern, stderr, code)` são os dois construtores.
Um padrão corresponde primeiro exatamente e depois por substring; `"*"` é um
curinga geral. `ShellContext.lenient_mock([..])` faz a mesma coisa com
`strict_no_match` desativado, de modo que um comando sem correspondência recai em um shell
real em vez de levantar erro.

:::caution{title="Ainda não conectado ao sistema de contextos"}
`provide ShellContext = ctx;` ainda não alcança `sh()` / `sh_check()`.
Ambos resolvem seu contexto chamando `ShellContext.default()`
INTERNAMENTE (`core/shell/exec.vr`), portanto um contexto de mock fornecido é
construído e depois ignorado — o comando ainda é executado de verdade.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` afirma a mesma
coisa em seu próprio comentário e é uma especificação `typecheck-pass` exatamente por
esse motivo: ela fixa a superfície de construção, que ESTÁ entregue, e
não reivindica o despacho, que não está.

Até que essa conexão chegue, use a camada de mock por meio de um `ShellContext`
que você passa explicitamente e leia os resultados a partir de `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Tarefas em segundo plano {#9-background-jobs}

Chame `background(command)` ou `background_with_grace(command, grace)` dentro de uma tarefa assíncrona em execução. A tarefa assume a posse do texto do comando e retorna um `JobHandle` imediatamente. Use `command()` para inspecionar o comando enviado e `is_finished()` para verificar seu estado.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Tanto `wait()` quanto `kill()` consomem o manipulador e retornam um futuro `JobWait`. Aguarde-o com `await` para receber `Result<ShellResult, ShellError>`. Uma saída normal preserva o código de saída do processo, incluindo um código diferente de zero, junto com stdout e stderr. O cancelamento entra em vigor quando solicitado. Um processo em execução tem o período de carência especificado para encerrar antes que o runtime force o encerramento e faça a coleta (reap).

`parallel(commands).await` retorna o resultado de cada comando na ordem de entrada. `parallel_bounded(commands, limit).await` mantém até `limit` comandos em execução simultânea quando o limite é positivo. Ambos preservam o status de saída de cada processo concluído.

`fail_fast(commands).await` retorna os resultados bem-sucedidos na ordem de entrada. Se um comando falhar enquanto um anterior ainda estiver em execução, o grupo cancela seus pares e aguarda a limpeza deles antes de retornar o primeiro erro observado. Uma saída diferente de zero produz `ShellError.NonZeroExit` com o status e o stderr originais.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` executa os comandos em uma nursery e retorna um resultado por entrada. Um comando que sai sem sucesso contribui com um `ShellError.NonZeroExit` em sua posição. A nursery relata suas próprias falhas de tarefa por meio do `Result` externo.

## 10. Streaming — leitores de linha limitados {#10-streaming-bounded-line-readers}

Chame `core.shell.stream.stream_lines_bounded(&command, config).await` a partir de um `AsyncRuntime` ativo. Isso inicia o comando de shell e retorna `Result<LineStream, ShellError>`. O receptor produz linhas de stdout como UTF-8. As quebras de linha são removidas e uma linha final pode terminar em EOF. UTF-8 inválido produz um `ShellError.SpawnFailed` carregando o comando.

`StreamConfig.default()` armazena em buffer até 256 linhas, lê até 8192 bytes por vez e limita o stdout total a 16 MiB incluindo quebras de linha. Um buffer cheio faz o produtor aguardar. `StreamConfig.lossy(capacity)` descarta a linha em buffer mais antiga quando cheio. `StreamConfig.sampled(capacity, interval)` mantém a primeira linha e depois uma linha a cada `interval` posições. Capacidade e intervalo devem ser positivos.

`stream.collect().await` drena um `LineStream` em `Result<List<Text>, ShellError>`. Aguarde `stream.job.wait()` para obter o status de saída do comando. O gerador assíncrono `stream_lines(&command)` usa pré-busca limitada e não possui limite total de bytes.

### Observando caminhos {#watching-paths}

`core.shell.watch.watch(pattern)` sonda o diretório atual a cada 200 ms. Use
`watch_with(pattern, interval, filter)` para alterar o intervalo ou configurar um
`WatchFilter`. O glob primário e qualquer padrão de filtro correspondem a caminhos relativos ao
diretório observado. Use `/` entre componentes em um glob.

`WatchFilter.default()` ignora caminhos existentes e usa uma janela de debounce
de 100 ms. `with_initial(true)` relata correspondências existentes como `Created`.
`with_pattern(pattern)` restringe ainda mais as correspondências. `with_debounce(window)`
publica as alterações líquidas na primeira varredura igual ou posterior à expiração da janela.
Uma alteração que reverte antes dessa varredura não produz evento. Uma janela zero
publica alterações na varredura que as observa. A sondagem compara
horários de modificação com resolução de um segundo.

Inicie um observador dentro de um `AsyncRuntime` ativo. No macOS, `watch_native(pattern)` usa kqueue para se inscrever nos caminhos que correspondem na inicialização. Uma renomeação nativa carrega o caminho relatado pelo SO. Modificações nativas carregam `Maybe.None` para ambos os timestamps. Modificações por sondagem carregam `Maybe.Some` com os timestamps Unix anterior e atual.

Leia um evento com `handle.receiver.recv_fut().await`. Aguardar `handle.job.kill()` solicita o cancelamento e retorna `ShellError.Cancelled` após a parada do worker. O receptor de eventos fecha quando o worker é encerrado. Aguarde `handle.job.wait()` para observar um erro de registro ou de sistema de arquivos.

O backend nativo do Linux seleciona inotify e atualmente falha ao compilar. No Windows, `watch_native` recai para o observador por sondagem, que usa `core.io.fs.read_dir` e `core.io.fs.metadata` apoiados por manipuladores nativos de busca de diretório do Windows e consultas de informações de arquivo.

## 11. Referências cruzadas {#11-cross-references}

- [Cookbook → Ferramenta CLI](../cookbook/cli-tool.md) — construindo
  uma aplicação CLI completa com `core.shell`.
- [Cookbook → Scripting de shell](../cookbook/shell-scripting.md) —
  receitas de `core.shell`.
- [Tutoriais → Ferramenta CLI](../tutorials/cli-tool.md) — passo a passo
  guiado.
- [Stdlib → io](./io.md) — a fundação de E/S de arquivos.
- [Stdlib → context](./context.md) — o mecanismo de DI para
  `ShellContext`.
- [Linguagem → sistema de contextos](../language/context-system.md) —
  a superfície de linguagem subjacente.
- [Tipos de arquitetura → Capability](../architecture-types/primitives/capability.md)
  — a contraparte arquitetural de `PermissionSet`.

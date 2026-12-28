---
title: Scripts de shell
description: Scripts de shell com qualidade de produção, escape com segurança de tipos, concorrência estruturada, DSLs tipadas de comandos e verificação.
locale: "pt-br"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/pt-br/docs/cookbook/shell-scripting"
---

# Scripts de shell {#shell-scripting}

O framework de scripts de shell do Verum (`core/shell/`) substitui scripts ad-hoc
em estilo `bash` ou `zx` por um runtime totalmente tipado e verificável, que escala
de comandos rápidos de uma linha a daemons de longa duração. Tudo o que segue
pressupõe uma única importação:

```verum
mount core.shell.*;
```

Isso traz para o escopo o executor (`run`, `sh`, `Executor`), auxiliares de
concorrência estruturada (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`),
streaming (`stream_lines`), DSLs tipadas de comandos (`git`, `docker`, `kubectl`),
funções integradas (`cp`, `which`, `mkdir_p`), prompts interativos (`input`, `confirm`,
`password`), indicadores de progresso (`Progress`, `Spinner`) e os auxiliares de
configuração com tipos de refinamento.

Para a referência completa da API, consulte
[stdlib → shell](../stdlib/shell.md).

## Início rápido {#quick-start}

Faça o escape seguro de argumentos não confiáveis para shells POSIX com
`Escaper.posix` e valide a sintaxe de comandos com `validate_sh`:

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

## Escolhendo uma API de execução de shell {#choosing-a-shell-api}

| Necessidade | API | Escape automático? | Observações |
|---|---|---|---|
| Comando rápido com variáveis interpoladas | `sh#"cmd ${arg}".run_check().await?` | Sim (`ShellEscape`) | Escolha padrão; falha em código de saída diferente de zero |
| Inspecionar código de saída sem falhar em não zero | `sh#"cmd ${arg}".run().await` | Sim (`ShellEscape`) | Retorna `ShellResult` diretamente com `code()`, `success()`, `text()`, `stderr()` |
| Transmitir stdout grande linha a linha | `stream_lines(cmd)` | Sim | Memória constante para acompanhamento de logs ou pipes grandes |
| Argumentos programáticos, variáveis de ambiente, timeouts, retentativas | `Executor` / `Pipeline` | Sim (lista argv) | Melhor para bibliotecas reutilizáveis e pipelines estruturados |
| Construtores tipados de subcomandos | `core.shell.dsl.{git, docker, kubectl}` | Sim | Flags tipadas e saídas estruturadas para ferramentas CLI comuns |

## Despacho por literal etiquetado com escape automático {#tagged-literal-dispatch-with-auto-escape}

A primitiva fundamental é o literal etiquetado `sh#"..."`. Cada `${expr}`
dentro do literal passa automaticamente pelo protocolo `ShellEscape`,
de modo que dados do usuário não conseguem escapar da forma com aspas:

`sh#"..."` constrói um valor `ShellCommand` — já com escape automático, mas ainda
não executado. Executá-lo é uma etapa separada e explícita (`.run()` ou
`.run_check()`, ambos `async`), lendo o `ShellContext` local à thread ativo
(`core.shell.context.current_shell_context()`, ou passe um contexto explícito
com `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // seguro — mesmo se user_input for "'; rm -rf /"
    Result.Ok(())
}
```

Quando você realmente precisar interpolar texto de shell sem escape (raro e perigoso),
use `$unsafe{...}` dentro de um bloco `unsafe`:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Receitas rápidas {#quick-recipes}

### Executar um comando e capturar a saída {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, sem espaços nas extremidades
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Encadear vários comandos via pipe {#pipe-through-several-commands}

`Text` não tem um método `parse` — a conversão é um protocolo `from_str` chamado
**no tipo de destino**, e não encadeado na string de origem:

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

### Analisar saída JSON em um valor tipado {#parse-json-output-into-a-typed-value}

Não existe um recurso geral do tipo «analisar texto JSON como tipo `T`». O único
protocolo de JSON tipado para valor na stdlib (`JsonDeserialize<T>`) pertence
ao extrator de corpo de requisição HTTP do Weft — ele é acoplado a verificações
de `Content-Type` e códigos de status HTTP, não estando disponível para texto arbitrário.
O que está disponível de forma geral é `core.encoding.json.parse`, que retorna uma
árvore `JsonValue` não tipada para você percorrer manualmente:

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

Se o seu programa precisar de registros `Pod` completos em vez de uma contagem, estenda
o braço do `match` acima campo a campo (`JsonValue.JsonString` para `name`,
`JsonValue.JsonBool` para `ready`); hoje não há um derive que faça isso
automaticamente fora do caminho de manipuladores do Weft.

### Executar comandos em paralelo {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Fazer streaming de saída de longa duração {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

Para produtores muito rápidos, use a variante limitada com política explícita de estouro:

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

### Cancelamento com período de carência {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

O executor envia `SIGTERM` primeiro, aguarda até `5s` pelo encerramento gracioso
e então escala para `SIGKILL` — seguindo as convenções padrão de encerramento do Unix.

### Nova tentativa com backoff exponencial {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## DSLs tipadas de comandos {#typed-command-dsls}

Para ferramentas invocadas com frequência, prefira os tipos algébricos de comando
em vez de `sh#` em texto livre. Cada DSL fornece átomos de argumentos com tipos de
refinamento e um método `render()`.

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

URLs e refspecs inválidos são rejeitados na construção:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — refinamento violado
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

A DSL do kubectl é parametrizada por um tipo marcador `KubeResource` (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), que fornece o
substantivo do recurso e as flags de capacidade (`supports_logs()`,
`supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

Ao renderizar `KubectlCmd.Logs` ou `KubectlCmd.Exec`, `render()` verifica
`R.supports_logs()` e `R.supports_exec()` em tempo de execução e entra em pânico
se invocado em um recurso que não suporta essa operação (por exemplo,
`KubectlCmd<ConfigMap>.Logs`).

## Funções integradas (sem criação de processos) {#built-ins-no-spawning}

Implementações em Verum puro para operações comuns de arquivos. Mais rápidas do
que iniciar processos `cp`/`rm`/`which` por chamada e igualmente portáveis entre plataformas:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Configurações com tipos de refinamento {#refinement-typed-configurations}

`core/shell/verify.vr` fornece átomos de refinamento reutilizáveis. Os construtores
retornam `Err` para entradas inválidas. `NonEmpty.from_list` aceita uma lista por posse
e reporta `ShellError.SpawnFailed` para uma entrada vazia. Para uma entrada não vazia,
`first()` empresta o primeiro elemento e `into_list()` retorna os elementos em sua ordem original.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` também verifica o nome do serviço, a versão, o namespace,
a extensão do manifesto e o tempo limite.

## Prompts interativos {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Indicadores de progresso {#progress-indicators}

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

Inicie o spinner a partir de uma tarefa no runtime ativo. Um download pode manter o
handle retornado até o evento de conclusão. Retorne o future de parada ao escalonador
para imprimir a contagem final de bytes após o encerramento da animação. Descartar o
handle cancela a animação e limpa a linha.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Permissões (frontmatter) {#permissions-frontmatter}

Para scripts Verum autônomos executados via `verum` ou `verum run`, declare
concessões de capacidades impostas em um bloco de metadados TOML `// /// script`
(e sobrescreva ou estenda-as com `--allow`, `--allow-all` ou `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Consulte [Modo de script — Isolando scripts com permissões](../getting-started/script-mode.md#frontmatter)
para ver a gramática completa de permissões da CLI em Nível 0 e Nível 1 AOT.

No nível da biblioteca, `core.shell.permissions.parse_frontmatter` e
`bootstrap_from_file` também analisam diretivas `// !@permission(...)` em um
`PermissionSet` / `ShellContext` que você pode inspecionar diretamente (`check_run`,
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

## `ShellContext` com escopo e testes com mocks {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` gerencia uma pilha segura entre threads de valores
`ShellContext` (diretório de trabalho, sobrescritas aditivas de ambiente,
dialeto de shell, permissões e `MockLayer`) lida automaticamente por `sh`,
`sh_check`, `run`, `sh_with_cancel`, `run_with_cancel` e literais `sh#"..."`:

- **Escopo síncrono**: `with_shell_context(ctx, || { ... })` empilha `ctx`,
  executa a closure e restaura o contexto anterior no retorno ou desenrolamento.
- **Guarda RAII (ideal para `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  empilha `ctx` e o desempilha automaticamente quando `_guard` sai de escopo
  (ou antes via `guard.release()`). Leia o instantâneo ativo a qualquer momento
  com `current_shell_context()`.
- **Despachantes explícitos por chamada**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in` e `ShellCommand.{run_in, run_check_in}` executam sob um
  `&ShellContext` explícito sem tocar na pilha ambiente — ideal para tarefas
  concorrentes em um `nursery`.
- **`Executor` vinculado**: `Executor.new().with_context(ctx)` anexa um
  `ShellContext` diretamente ao pipeline de timeout, retentativa e cancelamento
  de um executor.

Construa respostas pré-definidas `ShellContext.mock([...])` para testar a lógica
de shell de forma hermética sem criar processos reais:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Contexto ambiente com escopo via guarda RAII (intercepta sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Despacho explícito por chamada (zero mutação ambiente):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor vinculado a um contexto simulado:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Use `ShellContext.for_tests()` para obter uma camada simulada vazia estrita
pareada com `PermissionSet.deny_all()`, e `cd(&path)` / `set_env(&key, &val)`
para derivar contextos modificados a partir de `current_shell_context()`.
Consulte [stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
para precedência de correspondência (exata → substring → curinga `"*"`) e
`recorded_calls()`.

## Veja também {#see-also}

- [stdlib → shell](../stdlib/shell.md) — referência completa da API
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementação
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — cobertura de verificação de tipos

---
sidebar_position: 8
title: Diagnósticos de falha
description: Como o conjunto de ferramentas Verum captura pânicos e sinais fatais, e como inspecionar os relatórios estruturados de falha que ele produz.
locale: "pt-br"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/pt-br/docs/tooling/diagnostics"
---

# Diagnósticos de falha {#crash-diagnostics}

O binário `verum` instala um relator de falhas (crash reporter) na
inicialização do processo. Todo pânico e todo sinal fatal (`SIGSEGV`,
`SIGBUS`, `SIGILL`, `SIGFPE`, `SIGABRT` em Unix;
`SetUnhandledExceptionFilter` no Windows) gera um relatório estruturado
em disco contendo:

- o comando executado pelo usuário, seu diretório de trabalho (`cwd`) e
  uma visão filtrada do ambiente do processo (chaves com aparência de
  segredos são ocultadas);
- a identidade congelada da compilação — versão do `verum`, SHA do git,
  perfil de compilação, triple de destino, `rustc --version`;
- a fase do compilador em que a falha ocorreu, por meio de um **rastro
  de breadcrumbs** RAII mantido pelo pipeline;
- um backtrace de Rust, que é resolvido para `arquivo:linha` quando o
  binário é distribuído com tabelas de linhas DWARF (consulte
  [perfis](#debug-info-profile)).

Os metadados de compilação vêm do executável que instala o relator. A
CLI `verum` e seu comando `lsp` usam a mesma identidade embutida,
incluindo revisão do Git e estado de modificações locais (dirty state),
triples de destino e de máquina hospedeira de compilação, versão do
compilador, perfil de compilação e carimbo de data/hora. Um arquivo de
código-fonte sem metadados Git relata `unknown` para a revisão e o
estado de modificações.

Os relatórios ficam em `~/.verum/crashes/` como um par correspondente
`.log` (legível por humanos) e `.json` (com esquema versionado). O
relator mantém os últimos 50 por padrão e rotaciona os mais antigos para
fora.

O subcomando `verum diagnose` é a interface voltada ao usuário para o
repositório de relatórios — listar, exibir, sanitizar, empacotar e
enviar.

## Início rápido {#quick-start}

Monte um `PanicReport` estruturado com `Location` e metadados de thread de
`core.diagnostics` e inspecione seu contexto formatado `file:line:column`:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Estrutura do relatório {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← legível por humanos
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← estruturado (esquema v1)
```

Os nomes de arquivo são ordenados cronologicamente (data ISO-8601 com
`-` no lugar de `:` para portabilidade entre sistemas de arquivos).

### Exemplo de `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Exemplo de `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Breadcrumbs (rastro de execução) {#breadcrumbs}

O pipeline instrumenta suas principais fases com breadcrumbs RAII — o
rastro de nomes de fase e detalhes por fase que antecederam a falha.
Fases típicas:

| Fase | Quando |
|-------|--------|
| `compiler.run_native_compilation` | Driver de compilação AOT |
| `compiler.phase.stdlib_loading` | stdlib embutida |
| `compiler.phase.project_modules` | módulos irmãos |
| `compiler.phase.load_source` / `.parse` | front-end |
| `compiler.phase.type_check` | inferência de tipos |
| `compiler.phase.verify` | refinamento / SMT |
| `compiler.phase.cbgr_analysis` | análise de nível CBGR |
| `compiler.phase.ffi_validation` | verificações de fronteira FFI |
| `compiler.phase.rayon_fence` | aguardar workers rayon antes do LLVM |
| `compiler.phase.generate_native` | geração de código LLVM |
| `compiler.codegen.vbc_to_llvm` | rebaixamento interno VBC → LLVM |
| `compiler.phase.interpret` | Nível 0 (interpretador VBC) |

Código de terceiros que embute `verum_compiler` / `verum_vbc` pode
empilhar seus próprios breadcrumbs adquirindo um guard com escopo de
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API da crate Rust do compilador). O guard é
automaticamente removido na saída do escopo, de modo que um breadcrumb
não pode sobreviver ao trabalho que o envolve.

O rastro é limitado (64 entradas) e espelhado para um snapshot entre
threads para que o manipulador de sinais possa incluí-lo mesmo quando o
TLS da thread ofensora estiver inacessível.

## Dados sensíveis {#sensitive-data}

O relator é conservador quanto ao que captura:

- `argv`, `cwd` e os detalhes dos breadcrumbs são **preservados
  literalmente** no relatório em disco. Eles se destinam ao
  desenvolvedor que executou a compilação — o relatório é local, não
  enviado automaticamente.
- As variáveis de ambiente são filtradas. Apenas `VERUM_*`, `RUST*`,
  `CARGO*` e uma lista de permissão curada (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*`, etc.) sobrevivem. Qualquer variável cujo
  nome contenha `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH` ou `PASSPHRASE` é
  substituída por `<redacted>` mesmo que o nome em si esteja na lista de
  permissão.

Ao compartilhar um relatório externamente, use `--scrub-paths` para
substituir `$HOME` por `~` e o nome de usuário atual por `<user>` na
saída emitida. Os originais em disco não são modificados.

## O comando `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Lista relatórios recentes em `~/.verum/crashes/`, do mais novo para o
mais antigo, com um resumo de uma linha para cada um (tipo, mensagem,
compilação, última fase conhecida).

```bash
verum diagnose list                # últimos 20
verum diagnose list --limit 50     # amplia a janela
```

### `show` {#show}

Imprime o relatório completo na saída padrão (`stdout`). Por padrão,
exibe o mais recente.

```bash
verum diagnose show                                # .log mais recente
verum diagnose show path/to/report.log
verum diagnose show --json                         # formato estruturado
verum diagnose show --scrub-paths                  # exibição segura para compartilhamento
```

### `bundle` {#bundle}

Empacota relatórios recentes (tanto o `.log` quanto o `.json`) em um
único `.tar.gz` adequado para anexar a uma issue. Um README dentro do
arquivo explica onde enviá-lo.

```bash
verum diagnose bundle                              # últimos 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # sanitiza todos os arquivos no pacote
```

`--scrub-paths` reescreve cada arquivo empacotado — os originais em
`~/.verum/crashes` permanecem intactos.

### `submit` {#submit}

Abre uma nova issue no GitHub por meio da CLI `gh`. Os caminhos são
sempre sanitizados antes do envio; o caminho do `.tar.gz` é impresso
para que o usuário o anexe manualmente (a CLI `gh` não aceita anexos no
momento da criação da issue).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # imprime a invocação do gh
```

Requer `gh auth login`.

### `env` {#env}

Imprime o snapshot do ambiente de compilação/hospedeiro que o relator
capturou no momento da instalação — útil ao diagnosticar dúvidas como
"qual `verum` estou executando" sem precisar de uma falha.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Exclui todos os relatórios em `~/.verum/crashes/`.

```bash
verum diagnose clean          # solicita confirmação
verum diagnose clean --yes    # sem interação
```

## Perfil de informações de depuração {#debug-info-profile}

O `[profile.release]` principal permanece sem símbolos de depuração
(stripped) para tamanho de binário e estabilidade em tempo de execução
(manter DWARF em release reintroduz uma condição de corrida no registro
de passes do LLVM no macOS — veja a nota abaixo). Um perfil dedicado
mantém tabelas de linhas para que os backtraces dos relatórios de falha
sejam resolvidos para `arquivo:linha`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Isso produz `target/release-debug-tables/verum` mais um pacote externo
`.dSYM` (macOS) ou `.dwp` (Linux) ao lado do binário. O tamanho do
binário principal permanece inalterado; os dados extras ficam no pacote,
que a crate `backtrace` consulta automaticamente ao resolver frames.

Distribua a compilação `debug-tables` para usuários que estejam
investigando um bug relatado; mantenha a compilação `release` principal
nos caminhos de produção. **Não** incorpore `debug = "line-tables-only"`
em `[profile.release]` — os passes extras do emissor DWARF expandem a
superfície de inicialização preguiçosa (lazy-init) que disputa com os
caminhos de despertar dos workers rayon, reintroduzindo uma taxa de
~70 % de SIGSEGV na etapa de geração de código `phase_generate_native`.

## Encadeando seu próprio hook de pânico {#chaining-your-own-panic-hook}

`crash.install` encadeia-se a qualquer hook que tenha sido definido
antes dele. Se você precisar de métricas personalizadas de pânico além do
relatório de falha, instale seu próprio hook primeiro e depois chame
`verum_error.crash.install(...)` — o relator de falhas delegará ao hook
instalado anteriormente antes de executar seu próprio trabalho.

A própria CLI do Verum **não** instala por padrão o `PanicLogger`
padrão de `verum_error.panic_handler`. Benchmarks mostraram que o hook
extra desestabilizava de forma mensurável as compilações release no
caminho da condição de corrida de geração de código; o relatório
estruturado produzido pelo relator de falhas já contém tudo o que o
`PanicLogger` registraria, além do rastro de breadcrumbs e do snapshot
do ambiente.

## Ressalvas de segurança em sinais {#signal-safety-caveats}

O relator busca segurança async-signal (best-effort async-signal-safe),
não de forma estrita. Ele:

- instala-se em uma pilha de sinais alternativa (`sigaltstack`) para que
  um estouro de pilha ainda alcance o manipulador;
- pré-cria o diretório de relatórios no momento da instalação;
- usa a crate `backtrace` para capturar frames a partir do caminho do
  sinal (escolha pragmática — não é estritamente sig-safe, mas funciona na
  prática para ferramentas de desenvolvimento);
- reemite o sinal original após gravar o relatório para que o kernel
  ainda produza um core dump se `ulimit -c` permitir.

Uma falha grave pode deixar o alocador global envenenado; nesse caso, a
gravação do JSON pode falhar e apenas o breve aviso em `stderr`
sobrevive. Esse aviso ainda inclui o ID do relatório para que uma
execução subsequente possa correlacionar os dois eventos.

## Configuração {#configuration}

Tudo o que foi descrito acima é controlado por
`verum_error.crash.CrashReporterConfig`:

| Campo | Padrão | O que controla |
|-------|--------|----------------|
| `app_name` | `"verum"` | String literal de marca exibida em cinco lugares: o cabeçalho de log `=== {Titlecased} crash report ===` (primeira letra capitalizada automaticamente), a linha `Build: {app_name} {ver} (...)` do relatório legível, o campo `app_name` do bloco `environment` do envelope JSON, o prefixo `stderr` `{app_name}: internal compiler error...` e a dica `` run `{app_name} diagnose bundle` `` exibida após uma falha. Integradores sobrescrevem esse campo para rebatizar todas as superfícies em um único lugar. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Espelhado em `EnvSnapshot.verum_version` (mantido com esse nome para estabilidade de esquema) e renderizado na linha Build do relatório legível. |
| `build` | `BuildIdentity::default()` | Perfil, destino, hospedeiro de compilação, versão do compilador, revisão Git, estado de modificações e carimbo de data/hora do executável integrador. Campos não especificados exibem `not supplied`; a CLI passa sua própria identidade embutida. |
| `report_dir` | `None` | Não definido significa `default_report_dir()`: `~/.verum/crashes/` quando `HOME` (ou `USERPROFILE`) resolve, e `$TMPDIR/verum-crashes` quando não resolve — um contêiner de CI headless cai no segundo caso. Criado no momento da instalação para que o manipulador de sinais não precise fazê-lo. |
| `retention` | `50` | Relatórios mais antigos são rotacionados para fora após cada gravação bem-sucedida — o rotacionador exclui os mais antigos primeiro por `mtime`. |
| `capture_backtrace` | `true` | Também força `RUST_BACKTRACE=1` para que o simbolizador capture frames mesmo que o usuário não tenha definido a variável de ambiente. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` em uma pilha de sinais alternativa via `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Defina como `false` se um processo hospedeiro possuir seu próprio manipulador. |
| `redact_sensitive_env` | `true` | Quando `true`, variáveis de ambiente cujo nome corresponda a `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (substring sem distinção de maiúsculas/minúsculas) são renderizadas como `<redacted>` mesmo quando passam pela lista de manutenção. Defina como `false` apenas em ambientes de desenvolvimento onde você precisa do ambiente bruto. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Renderizado literalmente sob a linha "Please file an issue at:" em caso de falha. Integradores apontam isso para seu próprio rastreador. |

Ferramentas derivadas que embutem o compilador devem instalar com um
`app_name` + `issue_tracker_url` apropriados para elas, de modo que suas
superfícies de falha direcionem os usuários ao rastreador de bugs
correto. O `app_name` flui por todas as superfícies de renderização
voltadas ao usuário — cabeçalho de log, linha de compilação, envelope
JSON, marca em `stderr`, dica de `diagnose bundle` — portanto uma única
sobrescrita rebatiza todo o relator sem tocar em nenhum código de
renderização:

Na prática, um integrador constrói um `CrashReporterConfig`, define
`app_name` e `issue_tracker_url` para seus próprios identificadores,
fornece sua `BuildIdentity` embutida por meio de `build` e chama
`verum_error.crash.install(cfg)`. A biblioteca de tratamento de erros não
deriva a identidade da aplicação a partir de sua própria compilação nem
de variáveis de ambiente em tempo de execução.

O cabeçalho capitaliza a primeira letra, portanto `myapp` é renderizado
como `Myapp`. O `app_name` em minúsculas é usado literalmente no prefixo
`stderr` e na dica de `diagnose bundle`, seguindo a convenção de shell
de nomes de ferramentas em minúsculas.

## Opções de configuração de renderização {#render-configuration-knobs}

Integradores que acionam `verum_diagnostics::Renderer` diretamente
controlam o formato da saída por meio de `RenderConfig`. Todo campo
documentado é respeitado pelo consumidor (sem defesas inertes):

| Campo | Padrão | O que controla |
|-------|--------|----------------|
| `colors` | `true` | Códigos de escape ANSI ao redor de severidade / spans. |
| `context_lines` | `2` | Linhas exibidas acima / abaixo de cada linha rotulada. |
| `show_line_numbers` | `true` | Quando `false`, a margem preenche com espaços da mesma largura para que o alinhamento das barras verticais permaneça consistente para parsers posteriores. |
| `max_line_width` | `120` | Limita a renderização da linha de código-fonte. Linhas maiores que o limite são renderizadas com um sufixo de reticências (fatiamento seguro para UTF-8 por contagem de caracteres). `0` desativa o truncamento. Limita o tamanho do diagnóstico em cargas de código minificado. |
| `show_source` | `true` | Chave mestra do bloco de trecho de arquivo. |
| `show_suggestions` | `true` | Alterna as sugestões de correção embutidas (fix-it). |
| `show_doc_urls` | `true` | Alterna os rodapés de URL `verum-lang.org/errors/<code>`. |
| `unicode_output` | `true` | Glifos de desenho de caixa e setas vs alternativa ASCII. |
| `terminal_width` | `80` | Espelho somente leitura via `Renderer::terminal_width()`. O renderizador em si não faz quebra automática de linha (os terminais fazem isso gratuitamente); o valor é exposto para que compositores externos (servidores LSP encapsulando em JSON-RPC, formatadores de CI) possam consultar a configuração definida. |
| `relative_paths` | `false` | Quando `true`, o cabeçalho do trecho de arquivo remove o prefixo `cwd` de caminhos absolutos. Recorre ao caminho original em caso de qualquer falha (erro na consulta de `cwd`, montagem de sistema de arquivos diferente, caminho não ser filho de `cwd`). |

## Veja também {#see-also}

- **[Referência → Comandos da CLI — `verum diagnose`](/pt-br/docs/reference/cli-commands#verum-diagnose)** — referência completa de flags.
- **[Guias → Solução de problemas](/pt-br/docs/guides/troubleshooting)** — receitas para erros comuns.
- **[Comunidade → Contribuindo](/pt-br/docs/community/contributing)** — como relatar um bug no compilador.

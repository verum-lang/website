---
sidebar_position: 5
title: "Comandos da CLI"
description: "Documentação do Verum: Comandos da CLI."
locale: "pt-br"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/pt-br/docs/reference/cli-commands"
---

# Comandos da CLI {#cli-commands}

Referência completa dos comandos `verum`. Para uma visão geral orientada ao uso, consulte
**[Ferramentas → CLI](/pt-br/docs/tooling/cli)**.

## Projeto {#project}

### `verum new <name>` {#verum-new}

Cria um novo projeto Verum.

Flags:
- `-p, --profile <application|systems|research>` — perfil de linguagem que controla os recursos disponíveis.
- `-t, --template <binary|library|web-api|cli-app>` — modelo de projeto a gerar (padrão `binary`).
- `--lib` — cria um projeto de biblioteca (atalho para `--template library`).
- `--vcs <git|none>` — sistema de controle de versão a inicializar (padrão `git`).
- `--path <DIR>` — cria o projeto em um diretório personalizado em vez de `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Inicializa um projeto Verum no diretório atual.

Flags:
- `-p, --profile <application|systems|research>` (obrigatória) — perfil de linguagem que controla os recursos disponíveis.
- `-t, --template <binary|library|web-api|cli-app>` — modelo de projeto a gerar (padrão `binary`).
- `--lib` — cria um projeto de biblioteca (atalho para `--template library`).
- `--force` — sobrescreve um `verum.toml` existente.
- `--name <NAME>` — sobrescreve o nome do projeto (padrão: nome do diretório atual).

### `verum deps add <name>` {#verum-deps-add}

Adiciona uma dependência. Flags:
- `--version <version>` — fixa a versão.
- `--dev` — dependência exclusiva de desenvolvimento.
- `--build` — dependência exclusiva de compilação.

### `verum deps remove <name>` {#verum-deps-remove}

Remove uma dependência.

Flags: `--dev`, `--build` — remove da seção de desenvolvimento ou de compilação.

### `verum deps update [<package>]` {#verum-deps-update}

Atualiza dependências (todas ou uma específica).

### `verum deps list` {#verum-deps-list}

Flags:
- `--tree` — exibe em formato de árvore.

## Compilação e execução {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` compila um projeto ou um arquivo `.vr` individual. Omita `PATH` para compilar o projeto atual.

Flags:
- `--profile <NAME>` — nome do perfil de compilação.
- `--refs <managed|checked|mixed>` — modo de segurança de referências (`managed`, `checked` ou `mixed`).
- `--release` — seleciona o mesmo perfil que `--profile release`. Os projetos usam `dev` por padrão.
- `--target <triple>` — compilação cruzada.
- `--target-cpu <CPU>` — Seleciona o modelo de CPU de destino. Para uma placa AVR, escolha o modelo do microcontrolador instalado, por exemplo `atmega328p`.
- `--target-features <FEATURES>` — Separe os recursos por vírgulas sem espaços e use `+` ou `-` para ativá-los ou desativá-los. Use `=` se o valor começar com um sinal de menos. As duas opções substituem `[llvm].target_cpu` e `[llvm].target_features` de forma independente.
- `--features <list>` — habilita funcionalidades.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — tarefas paralelas.
- `--timings` — relatório de tempos por fase.
- `--verify <strategy>` — sobrescreve a estratégia de verificação
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — imprime a telemetria de roteamento de verificação após a compilação.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Gera um arquivo objeto relocável (`.o`) sem fazer a ligação. Incompatível com `--emit-asm`, `--emit-llvm`, `--emit-bc` e `--emit-vbc`.
- `--emit-asm` — Gera código assembly (`.s`) para o destino escolhido sem fazer a ligação.
- `-o <FILE>` / `--output <FILE>` — Define o arquivo de saída apenas com `--emit-obj` ou `--emit-asm`. Use um caminho diferente do arquivo de entrada. Os caminhos relativos partem do diretório onde o comando foi executado.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — subsistema PE do Windows (`console` por padrão ou `gui`; ignorado em alvos que não sejam Windows).
- `--keep-temps` — mantém artefatos intermediários.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Para exigir a documentação da API pública e detectar inconsistências antes da geração de código, compile o projeto ou um arquivo `.vr` com estas opções.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Código | Regra de compilação | Padrão | Como corrigir |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Adicione uma descrição `///` acima da declaração pública. |
| `DOC002` | `doc_integrity` | `-W` | Um link como `[Type](#Type)` deve apontar para uma única declaração visível no mesmo módulo. |
| `DOC003` | `doc_integrity` | `-W` | Após `@param`, informe o nome do parâmetro conforme declarado e a descrição na mesma linha. Use apenas uma entrada por parâmetro. |
| `DOC004` | `missing_param_docs` | `-A` | Use `@param value descrição` para cada parâmetro nomeado, com o nome que aparece na assinatura. |
| `DOC005` | `doc_integrity` | `-W` | Corrija a sintaxe no bloco `verum,check`. O analisador ignora exemplos `verum` comuns. |
| `DOC006` | `doc_integrity` | `-W` | Atribua uma âncora exclusiva a cada declaração pública na documentação. |

`-A` desativa a regra, `-W` emite um aviso e `-D` ou `-F` interrompem a compilação em caso de violação. Prevalece a configuração mais rigorosa. `-D warnings` transforma avisos em erros sem ativar as regras desabilitadas por `-A`.

### `verum run [FILE]` {#verum-run-file}

Executa um único arquivo `.vr` (interpretador por padrão), um diretório de projeto (`[codegen].tier` configurado, com padrão `aot`) ou `-` para executar um script a partir da entrada padrão.

Flags:
- `-e, --eval <EXPR>` — avalia código Verum inline ou uma expressão diretamente
  em memória (expressões puras imprimem o resultado automaticamente; scripts com múltiplas instruções executam literalmente).
- `--interp` — executa via interpretador VBC (Verum Bytecode) de Nível 0 (sobrescreve o nível do projeto).
- `--aot` — compila para código nativo via LLVM AOT e executa; mutuamente exclusivo com `--interp`.
- `--tier <interpret|aot>` — seletor explícito do nível de execução que sobrescreve `[codegen].tier`.
- `-r, --release` — aplica as configurações de `release` sem alterar o nível de execução selecionado. O valor explícito de `[profile].opt-level` no script tem prioridade.
- `--timings` — mostra em `stderr` o modo de execução efetivo e a duração, inclusive quando há um acerto no cache. Com AOT, a medição termina antes do início do programa nativo.
  Execute `verum run --interp --timings .` novamente na raiz do projeto. `ProjectCachedVbc` indica
  que o interpretador reutilizou o bytecode em cache. `ProjectInterpreter` indica que o Verum
  recompilou o projeto.
  Na máquina virtual, `stderr` também mostra `Baseline JIT` seguido de JSON, mesmo ao reutilizar bytecode em cache. `policy` indica a permissão, `code_bytes` conta os bytes gerados e `returned` conta os retornos lógicos à máquina virtual, incluindo as saídas normais de laços.
- `--allow <SCOPE>` (repetível) — adiciona uma concessão de permissão de script (`<kind>[=<targets>]`,
  ex.: `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — concede incondicionalmente todos os tipos de permissão de script; mutuamente exclusivo com `--deny-all`.
- `--deny-all` — remove todas as permissões de script, incluindo concessões do frontmatter; mutuamente exclusivo com `--allow-all`.
- `--stdin-filepath PATH` — resolve a entrada padrão interpretada (`-`) como este arquivo de projeto
  sem gravá-lo em disco, incluindo suas importações do projeto.
- `--stdin-mode source|script` — política de análise sintática para essa entrada via stdin. `source`
  preserva declarações de módulo e cabeçalhos de script; `script` também permite instruções de nível superior avulsas. Requer `--stdin-filepath`; omitir o modo preserva o padrão de scripting via stdin da CLI. Arquivos importados mantêm o modo declarado em seu código-fonte.
- Argumentos após `--` são encaminhados ao programa.
- `--runtime-report FILE` — grava erros CBGR limitados, medições de despacho de métodos VBC
  e resultados de tarefas assíncronas; requer `--interp` e um arquivo-fonte,
  stdin (`-`) ou expressão (`-e`), não uma execução de projeto.
  A saída deve ser um arquivo novo; arquivos existentes e links simbólicos são recusados.
- `--runtime-run-id ID` — identidade opcional da invocação para `--runtime-report`;
  caso contrário, um UUID é gerado. Aceita de 1 a 128 letras ASCII, dígitos, `-`, `_` ou `.`.

O relatório de execução identifica separadamente os bytes do código-fonte submetido e o código-fonte preparado
pela CLI. Para `-e`, o código-fonte submetido é a instrução `print` gerada.
A recusa do compilador torna as observações indisponíveis; encerrar o processo pode
deixar um relatório incompleto. Os consumidores devem verificar o esquema, a identidade da execução e o hash do código-fonte
antes de utilizá-lo. Consulte [Observações de execução do Studio](../tooling/studio.md#inspect-runtime-diagnostics)
para limites de captura e navegação no código-fonte. As observações em tempo de execução não estabelecem
segurança de memória para caminhos não executados.

### `verum check [PATH]` {#verum-check-path}

Executa apenas a verificação de tipos.

Flags:
- `--workspace` — verifica cada membro do workspace.
- `--parse-only` — interrompe explicitamente após a verificação sintática.
- `--script` — permite instruções de nível superior no arquivo de entrada selecionado; não pode
  ser usado para um projeto ou com `--workspace`.

A verificação comum realiza a análise de tipos. Comentários do executor de testes como `@skip`,
`@test: parser` ou `@expect` não alteram a verificação do compilador.

Verificações limpas de projeto (`0` erros) são armazenadas em cache em disco em
`target/.verum-check-cache/v1.bin` (`CheckCache`), indexadas por uma impressão digital BLAKE3 do projeto
que abrange a identidade do binário do compilador, a identidade resolvida da stdlib e
sobrescritas, opções de alvo/cfg/verify/linguagem, bytes do manifesto e cada tupla ordenada
`(module_path, physical_path, content_blake3)` entre o projeto e cogs locais com dependência de caminho.
Execuções com falha nunca são armazenadas em cache; execuções limpas com avisos reproduzem os diagnósticos
serializados exatos em acertos quentes. Defina `VERUM_NO_CHECK_CACHE=1` para ignorar o
cache.

### `verum test` {#verum-test}

Descobre funções `@test`, `@property` e `@test_case` em `tests/` e `core-tests/`
e as executa contra o arquivo pré-compilado da biblioteca padrão embutido no binário
(`runtime.vbca` e `runtime.core_metadata`), sem exigir um diretório-fonte `core/`
adjacente. O nível é controlado por `--interp` / `--aot` (padrão:
AOT; testes de propriedade sempre passam pelo interpretador independentemente da flag
— consulte **[Ferramentas → Testes de propriedade](/pt-br/docs/tooling/property-testing)**).

A busca só inclui `../core-tests/` quando o pacote se chama `core` e fica em um diretório `core/` que contém `mod.vr`.

Filtragem:
- `--filter <STR>` — correspondência por substring no nome do teste.
- `--exact` — exige correspondência exata em vez de substring.
- `--skip <PATTERN>` — exclui testes cujo nome contenha `PATTERN`; repetível.
- `--include-ignored` — executa todos os testes, incluindo os marcados com `@ignore`.
- `--ignored` — executa APENAS testes marcados com `@ignore`.
- `--list` — imprime os testes descobertos e sai sem executar.

Nível:
- `--interp` — interpretador de Nível 0. Quando vários arquivos de teste são selecionados, o Verum normalmente inicia um processo por arquivo.
- `--aot` — binário nativo de Nível 1 por teste (padrão).
- `--tier interpret|aot` — o mesmo, na forma longa.

Tempo de execução:
- `--release`.
- `--nocapture` — não suprime stdout/stderr.
- `--test-threads <N>` — Execuções com o mesmo diretório de estado compartilham duas vagas entre `--interp` e `--aot`. Use `--test-threads 1` para executar a suíte em série.
- `--coverage` — habilita instrumentação de cobertura com contador de entrada por função nos binários de teste AOT (sem exportação de perfil externo).

Saída:
- `--format pretty|terse|json|junit|tap|sarif` (padrão `pretty`).
  `json` é NDJSON (um evento por teste mais um resumo). `junit`, `tap`
  e `sarif` suprimem o preâmbulo e emitem um único documento analisável
  para ingestão em CI.

### `verum bench` {#verum-bench}

Descobre funções `@bench` e mede o tempo por função usando
amostragem orientada por orçamento de tempo (convenção Criterion).

Filtragem:
- `--filter <STR>`.

Nível:
- `--interp` / `--aot` / `--tier interpret|aot` — padrão AOT.
  O interpretador roda em processo (não exige `fn main()`); o AOT sintetiza
  um binário driver por função `@bench`.

Amostragem:
- `--warm-up-time <SECS>` (padrão `3.0`).
- `--measurement-time <SECS>` (padrão `5.0`).
- `--min-samples <N>` (padrão `10`).
- `--max-samples <N>` (padrão `100`).
- `--sample-size <N>` — contagem fixa de iterações (sobrescreve o orçamento de tempo).

Saída:
- `--format table|json|csv|markdown` (padrão `table`).
  Estatísticas relatadas: mediana, média, desvio padrão (`stddev`), MAD, IC de 95% por bootstrap,
  contagem de outliers de Tukey 1,5×IQR.

Linhas de base (baselines):
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — compara a execução atual com a linha de base salva.
- `--noise-threshold <PCT>` (padrão `2.0`) — percentual abaixo do qual
  uma regressão é classificada como ruído.

### `verum fmt` {#verum-fmt}

Flags:
- `--check` — retorna erro se houver arquivos não formatados (modo CI).
- `--stdin` — lê código-fonte da entrada padrão e grava a saída formatada em stdout.
- `--stdin-filename <PATH>` — nome de arquivo usado para diagnósticos ao ler de `--stdin`.
- `--threads <N>` — contagem de threads trabalhadoras para formatação de múltiplos arquivos.
- `--on-parse-error <MODE>` — comportamento quando um arquivo falha na análise sintática (`fallback`, `skip` ou `error`; padrão `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

A suíte de análise estática do Verum. Configurável através do bloco `[lint]`
em `verum.toml`; consulte **[Referência → Configuração de lint](/pt-br/docs/reference/lint-configuration)**
para o esquema completo (severidade por regra, perfis, sobrescritas por arquivo,
camadas de arquitetura, convenções de nomenclatura, além de blocos de política de refinamento /
capacidade / contexto / nível CBGR / verificação exclusivos
do Verum).

Flags (estendendo as flags existentes `--fix` / `--deny-warnings`):

- `--fix` — aplica correções automáticas quando disponíveis.
- `--deny-warnings` — todo aviso se torna um erro (barreira de CI).
- `--profile <NAME>` — aplica `[lint.profiles.<NAME>]`. Também selecionável
  via variável de ambiente `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — imprime a documentação da regra, exemplos de
  violações e a correção recomendada.
- `--open` — abre a página de documentação online da regra no navegador
  do sistema (exige `--explain <RULE>`).
- `--inspect` — inspeciona fontes salvas do workspace e emite um relatório JSON
  vinculado à revisão com edições revisadas (mutuamente exclusivo com flags padrão de lint).
- `--list-rules` — lista todas as regras conhecidas + categoria e severidade
  padrão.
- `--validate-config` — executa apenas o validador do carregador de configuração;
  sai com 0 / diferente de zero. Use em hooks de pre-commit.
- `--since <GIT_REF>` — executa o lint apenas nos arquivos modificados desde a referência
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — reporta neste nível ou superior
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (padrão) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — reexecuta o lint em alterações de arquivo. A varredura inicial é executada e, em seguida,
  o observador aplica debounce aos eventos do sistema de arquivos (300 ms) e reexecuta o
  pipeline. Linhas de banner (`Watching for changes`, `change detected`)
  vão para stderr.
- `--watch-clear` — como `--watch`, mas limpa a tela antes de
  cada reexecução (ANSI `2J` + cursor no início).
- `--threads <N>` — contagem de workers rayon para a fase por arquivo.
  `0` = sequencial (auxílio de depuração). O padrão é a contagem de CPUs lógicas.
- `--no-cache` — ignora o cache de digest por arquivo para esta execução
  (também `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — limpa `target/lint-cache/` e sai. Idempotente.
- `--baseline <FILE>` — lê um conjunto de supressão pré-registrado; problemas ativos
  que correspondam a uma entrada são silenciados (com uma linha de contagem).
- `--write-baseline` — captura o conjunto de problemas da execução atual em
  `.verum/lint-baseline.json` (ou no caminho passado via `--baseline`)
  e sai com 0 independentemente da contagem de problemas.
- `--no-baseline` — desabilita o caminho de leitura da linha de base mesmo quando um
  arquivo no caminho padrão existe.
- `--max-warnings <N>` — falha a execução se os avisos excederem `N`
  (substitui `--deny-warnings` quando ambos estão definidos; `N=0` é
  idêntico a `--deny-warnings`).
- `--new-only-since <GIT_REF>` — como `--since`, mas adicionalmente
  filtra problemas que também estavam presentes em `<GIT_REF>` —
  expõe apenas problemas introduzidos pela branch atual (mutuamente
  exclusivo com `--since`).
- `--list-groups` — lista todos os grupos de lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) e as regras que cada um contém.

Sobrescritas de severidade por regra para `verum lint` são configuradas em
`[lint.severity]` em `verum.toml` ou com atributos `@allow` / `@warn` /
`@deny` no código-fonte; as flags `-D` / `-W` / `-A` / `-F` aplicam-se aos
lints do compilador em `verum build` em vez de `verum lint`.

#### Ordenação da saída com `--format json` {#output-ordering-with-format-json}

Quando `--format json` está ativo E nenhum dentre `--baseline` /
`--write-baseline` / `--fix` está definido, `verum lint` executa em
**modo streaming**: os diagnósticos de cada arquivo são enviados para stdout assim
que a fase por arquivo daquele arquivo é concluída. A ordem é
não determinística (conclusão das threads worker). A identidade estável de esquema
é `(rule, file, line, column)`; consumidores que precisem de uma
lista ordenada ordenam a posteriori por essas chaves. Outros formatos (pretty /
human / sarif / tap / gha) e os caminhos de baseline / fix armazenam em buffer
para um único bloco na ordem classificada existente.

### `verum doc` {#verum-doc}

Execute o comando na raiz do projeto. O gerador lê a visão geral do módulo em `//!` e as descrições em `///` ou `@doc` nos arquivos `src/**/*.vr`. Arquivos `.md` avulsos ficam de fora.

- `--format <html|markdown|md|json>` — O índice da API pública e as páginas dos módulos são gravados em `target/doc`. O índice é `index.html` por padrão, `index.md` nas duas variantes de Markdown ou `index.json` para JSON.
- `--document-private-items` — Inclui as declarações privadas e grava o resultado separadamente em `target/doc-private`. Publique apenas o diretório da API pública.
- `--open` — Abre o índice se a geração for bem-sucedida.
- `--no-deps` — Limita a exportação ao projeto atual, que já é o comportamento padrão.

Problemas na documentação geram diagnósticos. Um erro de análise sintática do código-fonte deixa páginas parciais (`"partial": true` no JSON) e retorna um código de saída diferente de zero. O gerador não verifica os tipos dos exemplos nem os executa. As anotações registram as verificações solicitadas. Os resultados das provas são obtidos separadamente.

### `verum doc-render` {#verum-doc-render}

O gerador automático de artigos de documentação — renderiza um corpus de
documentos `.vr` com referências cruzadas (teoremas, citações) em um único
artefato publicável. Subcomandos:

- `render` — renderiza o corpus como um único documento.
- `graph` — exporta o grafo de citações (citante → citado).
- `check-refs` — audita referências cruzadas quebradas e **sai com código diferente de zero** em
  qualquer citação pendente (adequado para CI).

Flags comuns: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Flags:
- `--all` — limpa os caches também, não apenas `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Observa alterações nos arquivos-fonte e recompila um projeto (`build`, `test`, `run`) ou
reexecuta um script `.vr` avulso. `COMMAND` tem como padrão `build`. Argumentos
após `--` são encaminhados ao script observado.

Flags:
- `--clear` — limpa o terminal antes de cada execução.
- `--aot` — compila e executa um script observado com AOT de Nível 1 em vez do interpretador.

## Verificação {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Executa o pipeline de verificação formal no arquivo especificado (ou no projeto
inteiro, quando `FILE` é omitido). Consulte também
**[Verificação → Fluxo de trabalho na CLI](/pt-br/docs/verification/cli-workflow)**.

**Estratégia**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Padrão `proof`**.
  (`runtime` executa apenas verificações em tempo de execução; `thorough` impõe
  invariantes de laço e medidas de terminação; `certified` reverifica a
  formação no núcleo de prova antes do SMT; `compare` contrasta o custo de
  tempo de execução vs. prova; `cubical` e `dependent` habilitam pipelines de
  táticas dedicados.)
- `--solver <auto|portfolio|capability>` — padrão `auto`.
  Seleciona o modo de despacho de verificação (`auto`, `portfolio` paralelo ou
  roteamento por `capability`). Valores desconhecidos geram erro com a lista de valores aceitos.
- `--timeout <SECONDS>` — tempo limite base do solver (padrão `120`).
  Multiplicadores específicos por estratégia são aplicados: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — formato preferido de certificado de prova quando
  a estratégia `Certified` exporta rastros de prova (`verum-native | canonical |
  alethe`). Padrão `verum-native`. Afeta apenas a exportação de certificados; não
  altera qual motor interno descarrega uma obrigação.

**Escopo**:
- `--function <NAME>` — verifica uma única função.
- `--diff <GIT_REF>` — verifica apenas as funções cujo código-fonte foi alterado
  desde a referência informada (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Ideal para CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — aplica um perfil nomeado `[verify.profiles.<NAME>]`
  de `verum.toml`. As flags da CLI ainda prevalecem sobre o perfil; o
  perfil prevalece sobre o bloco `[verify]` de nível superior.

**Orçamento e cache**:
- `--budget <DURATION>` — define o orçamento de tempo do projeto (`120s`, `2m`, `1h` ou um número de segundos). Com `FILE`, a CLI emite um aviso e ignora o orçamento.
- `--cache` — popula e lê o cache de provas em disco (padrão em
  `.verum/verify-cache`).
- `--closure-cache` — habilita o cache incremental de verificação por hash de fechamento
  por teorema (raiz padrão `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — sobrescreve o diretório raiz do cache de fechamento
  (implica `--closure-cache`).
- `--distributed-cache <URL>` — anuncia um cache compartilhado, ex.:
  `s3://bucket/path` ou `redis://host/`. Integrado para reutilização de provas
  em CI entre execuções.
- `--ladder` — roteia obrigações `@verify(strategy)` através do despachante tipado
  da escada de verificação e emite veredictos por teorema (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Um teorema pendente conta uma vez em `pending_strict` se alguma estratégia declarada for `thorough` ou `certified`. Em `totals`, `dispatch_pending` inclui `pending_strict`. Um valor positivo de `hard_failures` retorna `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — formato de saída para `--ladder` (padrão `plain`).

**Perfilamento**:
- `--profile` — mostra quanto tempo levam a análise, a preparação da prova e a verificação.
- `--profile-obligation` — habilita `--profile` e lista até dez das verificações mais lentas, incluindo tentativas que falharam.
- `--export <PATH>` — habilita `--profile` e salva um relatório JSON. Para um único arquivo, use `verum verify src/main.vr --export report.json`.
  O relatório do projeto mostra o resultado de cada arquivo em `files[].status`. A estratégia de prova aparece em `mode`. Quando `mode` é `compare`, a estratégia aparece em `comparison_strategy`. Na verificação de um projeto com `--mode runtime` sem comparação, a CLI emite texto simples e ignora `--budget` e `--export`.
  Para um teorema, leia `status` antes de usar `counterexample`. `timeout` significa que o orçamento de tempo se esgotou, `interrupted` significa que o solver foi interrompido e `inconclusive` significa que a verificação não conseguiu decidir o objetivo. Se `failed` não tiver `counterexample`, leia `diagnostic` para ver por que a prova permanece em aberto. Somente um modelo reportado fornece entradas para testar.

**Depuração**:
- `--dump-smt <DIR>` — despeja cada consulta SMT-LIB gerada, um arquivo por
  obrigação (`<function>-<idx>.smt2`). O verificador ainda é executado; o despejo é um
  efeito colateral. Reproduza uma consulta despejada com `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — ignora o verificador, despacha um
  arquivo SMT-LIB 2 bruto para o solver configurado e imprime
  `sat | unsat | unknown`. Incompatível com o argumento posicional `FILE`.
- `--solver-protocol` — registra cada envio/recebimento do solver em stderr (prefixado
  por `[→]` / `[←]`). Útil para diagnosticar peculiaridades entre solvers.
- `--show-cost` — imprime o modelo de custo da obrigação SMT.
- Para um projeto, `--compare-modes` compara a verificação de provas com a verificação isolada.

**Interativo / integração**:
- `--interactive` — avança pelas obrigações uma de cada vez.
- `--interactive-tactic` — REPL de táticas no estilo Ltac2, imprime o objetivo +
  aceita táticas uma linha por vez.
- `--lsp-mode` — emite diagnósticos como LSP `Diagnostic` JSON delimitados por nova linha
  em stdout (suprime o relatório humano). Para integrações de IDE
  que canalizam `verum verify` via JSON-RPC.

### `verum analyze` {#verum-analyze}

Executa uma suíte de análise estática.

Flags:
- `--escape` — análise de escape CBGR.
- `--context` — análise de contexto de capacidades.
- `--refinement` — análise de tipos de refinamento.
- `--all` — executa todas elas.

### `verum audit` {#verum-audit}

Auditor multimodal de fronteira de confiança — um comando, diversas auditorias
ortogonais controladas por flags explícitas. O modo padrão (sem flags) executa
**avisos de dependências** + **auditoria coord por teorema**.

Flags (modos específicos de auditoria; escolha um):
- `--framework-axioms` — enumera cada marcador `@framework(name, "citation")`
  agrupado por framework. Código diferente de zero em marcadores malformados.
- `--kernel-rules` — imprime as 38 regras de inferência do núcleo implementadas
  por `verum_kernel` (enumeração da TCB voltada ao auditor: 9 Estruturais,
  6 Cúbicas, 4 de Refinamento, 3 de Quociente, 3 Indutivas, 2 de SMT/Axioma,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  reverifica artefatos de prova, inspeciona a cobertura de solidez do núcleo e relata
  extensões de confiança registradas.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — executa reprodução de provas
  de artefatos exportados contra provadores externos configurados.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  compara veredictos de certificados entre implementações independentes de verificadores.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  inspeciona atestações de passes de geração de código, níveis da torre de reflexão, descargas arquiteturais ATS-V,
  descargas de ponte entre frameworks ou emite o pacote combinado de auditoria.
- `--dependent-theorems <AXIOM>` — lista todo teorema cuja prova transitiva
  depende de `<AXIOM>`.
- `--epsilon` — cada marcador `@enact(epsilon = …)` agrupado por
  primitiva ε (dual de `--framework-axioms`).
- `--coord` — coordenada MSFS `(Framework, ν, τ)` por teorema
  (ativado por padrão; `--no-coord` desativa a passagem coord padrão de `audit` sem flags).
- `--accessibility` — marcadores `@enact` / `EpsilonOf` sem
  anotação `@accessibility(λ)` (verificação de fechamento Diakrisis Axi-4).
- `--hygiene` — verificação consultiva que expõe toda forma superficial autorreferencial
  reconhecida.
- `--hygiene-strict` — aplicação estrita que percorre o corpo de toda função livre
  de nível superior em busca de `self` bruto; funções que não são métodos não podem vincular
  `self` legalmente. Código diferente de zero em violações `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — auditoria de classificação OWL 2 (fechamento de subclasse +
  violações de ciclo / disjunção).
- `--framework-conflicts` — pares de frameworks sabidamente incompatíveis
  (uip ⊥ univalence etc.) — código diferente de zero em qualquer conflito.
- `--round-trip` — status de ida e volta 108.T por teorema
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — status de correspondência α-cert ⟺ ε-cert de `@verify(coherent*)`
  por teorema.
- `--proof-honesty` — [inventário de corpos de prova](../verification/proof-honesty.md).
  Relata formatos de declaração, alvos de aplicação única e diagnósticos de arquivo.
  Use `--format json` para o relatório legível por máquina. O comando sai
  com erro se a análise sintática ou as verificações de código-fonte rejeitarem um arquivo.
- `--framework-soundness` — classificação K-FwAx por axioma
  (`sound` / `trivial-placeholder`). Espelha a barreira do lado do núcleo
  `SubsingletonRegime.ClosedPropositionOnly` em tempo de auditoria.
- `--coord-consistency` — invariante de supremo `(Fw, ν, τ)` por teorema
  (`consistent` / `verify-lift` / `missing-framework`).
  Espelha a verificação `check_coord_cite` do lado do núcleo em tempo de auditoria e sai
  com código diferente de zero em qualquer violação `missing-framework`.

Flags comuns:
- `--details` — detalhes completos por aviso.
- `--direct-only` — ignora dependências transitivas.
- `--no-coord` — desativa a auditoria coord por teorema ativada por padrão.
- `--format <plain|json>` — padrão `plain`. `json` produz saída com esquema estável
  para imposição em CI (ex.: falhar a compilação se um PR adicionar uma nova
  dependência de framework-axioma).

Cada modo de auditoria emite um dentre:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
quando invocado com `--format json`.

Para detalhes sobre auditorias individuais:
- [Auditoria de honestidade de provas](/pt-br/docs/verification/proof-honesty)
- [Consistência de coordenadas + solidez de framework](/pt-br/docs/verification/coord-consistency-audit)
- [Coordenada MSFS](/pt-br/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnostica a cadeia de ferramentas de verificação — backends vinculados, matriz avançada
de capacidades (interpolação, síntese, abdução) e ativações de recursos
sugeridas. Não toca no código do usuário.

Flags: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Lê as estatísticas de roteamento da sessão de verificação mais recente.

Flags:
- `--json`.
- `--reset` — limpa as estatísticas após imprimir.

## Ferramentas de prova {#proof-tooling}

Os comandos da trilha de provas operam sobre certificados verificáveis pelo núcleo
(`.vproof`), scripts de táticas e o cache de verificação. Todos eles
aceitam as flags globais `--verbose` / `--quiet` / `--color <auto|always|never>`,
omitidas das listas por comando abaixo.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Elabora teoremas de um arquivo-fonte `.vr` em certificados `.vproof`
verificáveis pelo núcleo de provas.

Flags:
- `--output-dir <DIR>` — diretório de saída para os arquivos `.vproof` emitidos
  (padrão: `<source-dir>/elaborated/`).
- `--allow-empty` — sai com 0 mesmo quando zero certificados foram produzidos
  (todos os teoremas ignorados). Sem esta flag, uma execução em que tudo foi ignorado é um
  erro: um sucesso vazio é indistinguível de uma barreira desconectada,
  e aparece como aprovação no CI.

### `verum check-proof <FILE>` {#verum-check-proof}

Reverifica um certificado de prova `.vproof` através do núcleo de provas.

Flags:
- `--meta-mode` — reverificação com elevação de universo: executa novamente o núcleo com cada
  `Universe(n)` interpretado como `Universe(n + 1)`, ou seja, a prova é
  reproduzida em um universo estritamente mais forte. Um certificado fechado deve
  ser aceito na elevação 0 se e somente se for aceito em qualquer elevação superior
  (cumulatividade de universos); uma discordância indica ou um bug na implementação do deslocamento
  ou uma dependência não sólida de identidade de universo
  na estrutura da prova. Útil como verificação de sanidade antes de publicar.
- `--meta-lift <LIFT>` — nível de elevação explícito (`--meta-mode` equivale a
  `--meta-lift 1`; `--meta-lift 0` é idêntico à execução padrão).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Elabora sugestões de obrigações de prova para um objetivo focado.

Flags:
- `--theorem <THEOREM>` — nome do teorema (usado para rotulagem de diagnóstico
  e atribuição de histórico).
- `--goal <GOAL>` — representação da proposição do objetivo focado; passe via
  stdin com `--goal -` para objetivos de múltiplas linhas.
- `--lemma <NAME:::SIGNATURE>` — um lema em escopo (repetível).
- `--max <MAX>` — número máximo de sugestões (padrão 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Sugere reparos para uma prova com falha, indexados pelo tipo de falha.

Flags:
- `--kind <KIND>` — marcador do tipo de falha.
- `--field <KEY=VALUE>` — campos estruturados por tipo (repetível);
  as chaves obrigatórias diferem por tipo, e a ausência de uma chave obrigatória aparece
  como um erro `InvalidArgument` nomeando a chave.
- `--max <MAX>` (padrão 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL de provas ao vivo com feedback passo a passo de táticas. Subcomandos:

- `batch` — executa comandos do REPL de forma não interativa, a partir de um arquivo
  (`--commands`) e/ou flags `--cmd` repetidas, concatenadas na ordem da
  CLI.
- `tree` — aplica uma sequência de táticas e emite a árvore de prova resultante
  como Graphviz DOT (adequado para `dot -Tsvg`); código de saída diferente de zero em
  qualquer rejeição do núcleo.

### `verum tactic <COMMAND>` {#verum-tactic}

Superfície do catálogo de combinadores de táticas. Subcomandos:

- `list` — cada combinador no catálogo canônico com um resumo de semântica
  em uma linha.
- `explain` — a documentação estruturada completa para um único combinador.
- `laws` — o inventário canônico de leis algébricas.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Propositor de táticas via LLM fail-closed no estilo LCF — propostas só são
admitidas por meio da verificação do núcleo, nunca confiadas diretamente. Subcomandos:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Inspeção de certificados SMT e relatórios de adaptadores. A inspeção estrutural não é
reprodução lógica de provas; consulte [comportamento suportado](/pt-br/docs/tooling/cert-replay).
Subcomandos: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Cache incremental de verificação por hash de fechamento. Subcomandos:

- `stat` — estatísticas resumidas: entradas, tamanho, taxa de acertos.
- `list` — todos os nomes de teoremas em cache.
- `get` — um único registro (impressão digital + veredicto).
- `clear` — remove todas as entradas do cache (idempotente).
- `decide` — sonda o cache: reporta Skip / Recheck para a impressão digital
  fornecida.

### `verum cubical <COMMAND>` {#verum-cubical}

Catálogo de primitivas Cúbicas / HoTT. Subcomandos:

- `primitives` — cada primitiva com um resumo de semântica em uma linha;
  `--category` filtra para uma dentre `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — documentação estruturada completa para uma única primitiva.
- `rules` — cada regra de computação / redução.
- `face` — analisa + valida uma fórmula de face (ex.: `i = 0 ∧ j = 1`).

## Perfilamento {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Verifica um arquivo-fonte ou o cog atual e relata o trabalho realizado pelo compilador.
Sem flags de seção, o comando inclui todas as seções disponíveis.

| Opção | Evidência no relatório |
| --- | --- |
| `--cpu`, `--compilation` | Tempo de relógio decorrido na verificação e nas fases individuais do compilador que registraram medições. |
| `--memory` | Níveis de referência registrados pelo compilador e estimativas de custo CBGR por função a partir do código-fonte. O relatório JSON inclui as premissas do modelo. |
| `--cache` | Número de entradas retidas no cache de análise CBGR do compilador. |
| `--all` | Todas as três seções a partir de uma única verificação. |
| `--functions a,b` | Filtra as estimativas de funções pelo nome exato simples ou qualificado. Os tempos do compilador e as contagens de níveis abrangem a verificação completa. |
| `--hot-threshold PCT`, `--suggest` | Sinaliza funções cuja sobrecarga CBGR modelada atinge o limite. O padrão é cinco por cento. |
| `--precision us`, `--precision ns` | Exibe o tempo decorrido em microssegundos ou nanossegundos. |
| `--json`, `-o PATH` | Emite um documento JSON em stdout ou grava o relatório no arquivo especificado. As opções podem ser combinadas. |

O modo de projeto verifica importações e dependências instaladas como parte da verificação comum do projeto. Um erro de verificação encerra com código de falha. Use um benchmark para medir a execução do programa.

## Documentação e diagnósticos {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Imprime a explicação estendida para um código de erro (ex.: `E0312` ou
`0312` sem o prefixo).

Flags: `--no-color`.

### `verum info` {#verum-info}

Informações do compilador.

Flags:
- `--features` — recursos de compilação habilitados.
- `--llvm` — versão / recursos do LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Inspeciona e exporta os relatórios de falha capturados pelo relator de falhas do `verum`
(pânicos + sinais fatais, persistidos em
`~/.verum/crashes/`). Consulte
**[Ferramentas → Diagnósticos de falha](/pt-br/docs/tooling/diagnostics)** para o
formato completo, política de ocultação de dados e regras de retenção.

Todos os subcomandos leem de `~/.verum/crashes/`, a menos que
`VERUM_HOME` o sobrescreva.

#### `verum diagnose list` {#verum-diagnose-list}

Lista relatórios recentes, do mais novo para o mais antigo.

Flags:
- `--limit <N>` (padrão 20) — limita o número de entradas exibidas.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Imprime um único relatório em stdout. O padrão é o mais recente.

Flags:
- `REPORT` — caminho para um arquivo `.log` ou `.json`.
- `--json` — imprime a forma estruturada em vez do log legível por humanos.
- `--scrub-paths` — substitui `$HOME` por `~` e o nome de usuário atual
  por `<user>` na saída impressa. O relatório em disco
  não é modificado.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Empacota relatórios recentes (pares `.log` + `.json`) em um único
`.tar.gz` adequado para anexar a uma issue.

Flags:
- `-o, --output <path>` (padrão `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (padrão 5).
- `--scrub-paths` — sanitiza todos os arquivos colocados no pacote.
  Os originais em `~/.verum/crashes/` permanecem intactos.

#### `verum diagnose submit` {#verum-diagnose-submit}

Abre uma nova issue no GitHub com os relatórios mais recentes através da CLI `gh`.
Os caminhos são sempre sanitizados antes do envio; o caminho do pacote é
impresso para que o usuário possa anexá-lo manualmente (a CLI `gh` não
aceita anexos no momento da criação da issue).

Flags:
- `--repo <owner/name>` (padrão `verum-lang/verum`).
- `--recent <N>` (padrão 3).
- `--dry-run` — imprime o comando `gh` sem executá-lo.

Requer `gh auth login`. Sai com um erro claro se `gh` não estiver
instalado.

#### `verum diagnose env` {#verum-diagnose-env}

Imprime o instantâneo do ambiente de compilação/host capturado pelo relator no
momento da instalação — versão do `verum`, SHA do git, perfil de compilação, triple
de destino, `rustc --version`, SO, arquitetura e contagem de núcleos de CPU.

Flags: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Exclui todos os relatórios do diretório de falhas.

Flags:
- `--yes` — ignora a confirmação.

## Serviços {#services}

### `verum lsp` {#verum-lsp}

Servidor de linguagem.

Flags:
- `--transport <stdio|socket>` (padrão `stdio`).
- `--port <N>` (obrigatório para `socket`).
- Sobrescritas de recursos da linguagem.

O cliente pode definir `initializationOptions.verumStdlibSource` como `true`. Se o SDK contiver os códigos-fonte correspondentes e o servidor anunciar `capabilities.experimental.verumStdlibSource`, a navegação até a definição e a visualização Peek podem abrir um documento `verum-stdlib://<id>/core/…` somente para leitura. Para obter o texto com `verum/stdlibSource`, use o URI exato retornado pelo servidor.

### `verum dap` {#verum-dap}

Adaptador de depuração.

Flags: mesmo formato que `lsp`.

## Interativo {#interactive}

### `verum repl` {#verum-repl}

Flags:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Abre o workspace gráfico localmente ou em um nó remoto de desenvolvimento, compilação ou GPU.
`WORKSPACE` tem como padrão o diretório atual (`.`).

Flags:
- `--host <IP_OR_HOST>` — IP ou nome de host da interface para vinculação (padrão `127.0.0.1`;
  também `VERUM_STUDIO_HOST`). Use `0.0.0.0`, `::` ou um IP específico de LAN / WireGuard
  / Tailscale para hospedagem em nó remoto.
- `--port <PORT>` — porta TCP de escuta (`0` seleciona uma porta efêmera disponível).
- `--public-origin <ORIGIN>` (repetível) — origem(ns) pública(s) explícita(s) para
  hospedagem atrás de proxy reverso (ex.: `https://studio.node1.example.com`; também
  `VERUM_STUDIO_PUBLIC_ORIGIN` separado por vírgulas). Fixa os cabeçalhos `Host` e
  `Origin` permitidos.
- `--token <TOKEN>` — token de sessão Bearer pré-compartilhado opcional (`>= 24`
  caracteres imprimíveis sem espaços em branco; também `VERUM_STUDIO_TOKEN`). Quando omitido,
  o Studio gera um novo token CSPRNG de 256 bits na inicialização.
- `--codex <PATH>` / `--agy <PATH>` — seleciona executáveis locais da CLI do Codex ou do Antigravity.
- `--proof <PATH>` — seleciona o worker de prova de código-fonte `verum-source-replay`.

Quando vinculado a um endereço curinga (`0.0.0.0` ou `::`) sem `--public-origin`,
o Studio exige que o host e a porta de `Origin` do navegador correspondam a `Host`. O Studio
serve HTTP simples em seu listener vinculado; termine TLS através de um proxy reverso
HTTPS, WireGuard/Tailscale ou encaminhamento de porta SSH ao expor o Studio além do
loopback.

Consulte **[Verum Studio](/pt-br/studio)** e **[Manual de Referência do Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Consulta e gerencia o cache persistente de VBC. Scripts e projetos locais usam entradas separadas
no mesmo diretório, por padrão `$HOME/.verum/script-cache`. Cada subcomando aceita `--root <DIR>`
para selecionar outro diretório.

O interpretador pode reutilizar o bytecode de um projeto local sem dependências externas nem
configurações sobrescritas por variáveis de ambiente se a verificação anterior terminou sem erros
ou avisos. Antes disso, o Verum confere se o manifesto, a lista de arquivos de código-fonte e o
conteúdo desses arquivos permanecem inalterados.

Subcomandos:
- `path` — imprime o diretório raiz do cache resolvido.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — exibe entradas em cache (`--limit 0` para ilimitado; `--json` emite NDJSON).
- `clear [-y|--yes]` — exclui todas as entradas do cache (`--yes` ignora a confirmação).
- `gc [--max-size BYTES] [--dry-run]` — remove as entradas acessadas há mais tempo até que o tamanho total seja no máximo `--max-size` (suporta sufixos binários `K`/`M`/`G`; padrão `256M`).
- `show <KEY>` — exibe metadados de uma entrada pela chave hexadecimal BLAKE3 de 64 caracteres ou qualquer prefixo único (pelo menos 4 caracteres hexadecimais).

### `verum serve --agent` {#verum-serve-agent}

Serve o Agent Protocol voltado para máquinas sobre stdio usando JSON-RPC com
enquadramento `Content-Length` (`stdout` emite apenas quadros do protocolo).

### `verum hooks <COMMAND>` {#verum-hooks}

Gerencia hooks do git pertencentes ao Verum para o repositório atual.

Subcomandos:
- `install` — instala `.git/hooks/pre-commit` executando `verum lint --since HEAD --severity error` e `verum fmt --check`.
- `uninstall` — remove o hook pre-commit gerenciado pelo Verum (recusa-se a excluir hooks não gerenciados).
- `status` — informa se há um hook instalado e gerenciado pelo Verum.

## Diagnósticos, paridade e arquitetura {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Executa uma verificação de integridade da instalação da toolchain.

Flags:
- `--json` — emite um objeto NDJSON por verificação em vez de saída legível por humanos.
- `--strict` — sai com código diferente de zero em avisos, bem como em falhas.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Executa o arquivo `.vr` com o interpretador VBC e depois com LLVM AOT. O código `3` indica uma falha, um modo de execução não confirmado ou uma diferença entre os bytes de `stdout`.

Flags:
- `--json` — emite um relatório de paridade legível por máquina.

### `verum inspect <BINARY>` {#verum-inspect}

Lê o manifesto `Shape` ATS-V embutido em um binário AOT compilado pelo Verum sem
exigir arquivos-fonte.

Flags:
- `--json` — imprime o JSON bruto do manifesto.

### `verum arch <COMMAND>` {#verum-arch}

Operações do Sistema de Tipos Arquitetural ATS-V.

Subcomandos:
- `query` — inspeciona a superfície transitiva de capacidades inferida, a fixação `@arch_module` e o julgamento bidirecional (`--json` emite o contrato de máquina).
- `explain` — gera dados estruturados de `Shape`, achados de antipadrões e sugestões para um cog.
- `catalog` — lista os códigos canônicos de antipadrões (`ATS-V-AP-NNN`).
- `check` — analisa um arquivo `.vr`, extrai atributos `@arch_module(...)`, executa o catálogo de antipadrões e relata violações.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Executa e compara suítes de benchmark de verificação formal entre sistemas de prova.

Subcomandos:
- `run` — executa a suíte contra um único sistema e emite resultados brutos.
- `compare` — executa em múltiplos sistemas (`--system` filtra os alvos) e emite uma matriz de comparação.
- `metrics` — lista as métricas suportadas e suas direções `higher_is_better`.

## Empacotamento {#packaging}

### `verum package publish` {#verum-package-publish}

Publica no registro.

Flags:
- `--dry-run`.
- `--allow-dirty` — publica com alterações não confirmadas (uncommitted).

### `verum package search <query>` {#verum-package-search}

Flags: `--limit <N>` (padrão 10).

### `verum package install <name>` {#verum-package-install}

Flags: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Pré-compila um cog local em um arquivo `.vbca` — o mesmo
pipeline de registro global com que a própria stdlib é compilada, aplicado
ao seu cog. Lê `Verum.toml` para obter o nome + versão do cog, percorre a
árvore de código-fonte e grava o arquivo no caminho canônico do registro
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Distribuir um
cog pré-compilado permite que os consumidores ignorem a recompilação de seu código-fonte quando seu formato
e metadados de declaração são compatíveis com a toolchain consumidora.

Se o compilador relatar visibilidade de campo arquivado desconhecida, identidade de string
ambígua ou ausência de autoridade de declaração invocável, recompile o cog declarante
com `verum cog precompile --cog-dir <DIR>` usando a toolchain atual. O
diretório-fonte deve conter `Verum.toml`. A recompilação também regenera os
caches de metadados do compilador para o esquema atual. Editar cabeçalhos de versão
não consegue recuperar políticas de campo ausentes, equações de tipos-fonte ou propriedade de
captura. Consulte [compatibilidade de arquivos](/pt-br/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flags:
- `--cog-dir <DIR>` — diretório do cog contendo `Verum.toml` (padrão:
  diretório atual).
- `--out <FILE>` — sobrescreve o caminho `.vbca` de saída.
- `--target <TRIPLE>` — triple de destino para o qual compilar (padrão: host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Verifica se um `.vbca` distribuído pelo registro é **idêntico byte a byte** a uma nova
pré-compilação local de seu código-fonte — uma verificação de reprodutibilidade / adulteração. Três
modos:

- **Local:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Remoto:** `<name>@<version> [--registry <URL>]` — baixa tanto o
  tarball de código-fonte quanto o arquivo de referência do registro, pré-compila
  localmente e compara byte a byte.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operações do registro de distribuição de cogs.

Subcomandos: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Gerenciamento do arquivo `.vbca` da biblioteca padrão e do código-fonte do SDK local. Comandos
comuns como `verum build`, `verum run` e `verum test` usam o arquivo pré-compilado
embutido no binário diretamente, sem exigir uma árvore-fonte `core/` adjacente;
a árvore-fonte do SDK local é necessária apenas para ferramentas que percorrem o código-fonte (`verum audit`,
ir-para-definição do LSP, execução passo a passo no depurador).

Subcomandos:
- `check` — verifica os tipos dos módulos nomeados da biblioteca padrão contra as declarações do alvo selecionado.
- `precompile` — pré-compila `core/` em um arquivo `.vbca` (padrão `target/precompiled-stdlib/runtime.vbca`; sobrescreva o código-fonte com `--stdlib-path`).
- `install` — instala a árvore-fonte correspondente do SDK da stdlib em `~/.verum/sdk-<blake3-prefix>/core/` para ferramentas que percorrem o código-fonte (`verum audit`, LSP, depurador).
- `verify` — recalcula o digest blake3 do SDK em disco contra o prefixo do arquivo embutido no compilador em execução e sai com código diferente de zero em caso de divergência.
- `list` — lista as árvores do SDK do Verum instaladas em `~/.verum/`, marcando a que corresponde ao binário em execução.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Inspeciona o cabeçalho de um arquivo `.vbc` / `.vbca` ou sua carga útil de bytecode.

Flags:
- `--raw` — emite saída em linha única `key=value` para uso em scripts.
- `--dump-fn <SUBSTRING>` — despeja o bytecode de toda função cujo nome contenha `<SUBSTRING>`.
- `--string <ID>` — resolve um identificador da tabela de strings (como um seletor de método `CallM`) para o seu nome.

### `verum tree` {#verum-tree}

Árvore de dependências.

Flags:
- `--duplicates`.
- `--depth <N>`.

## Workspace {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Executa um comando em cada membro do workspace.

## Configuração {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` valida `verum.toml` após aplicar as opções da linha de comando. O comando mostra o valor explícito de `debug_info` levando em conta `-Z codegen.debug_info=<MODE>`. Se o valor não for informado, o comando usa `[profile.dev].debug` e mostra `line` para `true` e `none` para `false`. O campo JSON é `features.codegen.debug_info`.

Flags:
- `--json` — saída legível por máquina (esquema estável entre lançamentos).
- `-Z key=val` — substitui uma configuração de linguagem compatível.
- `--tier interpret|aot` — pré-visualiza o efeito de sobrescrever o nível.
- Todas as demais sobrescritas de recursos da linguagem (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) são respeitadas.

### `verum config validate` {#verum-config-validate}

Valida `verum.toml` sem compilar. Sai com 0 em caso de sucesso, diferente de zero
com diagnósticos para valores inválidos (incluindo sugestões do tipo "você quis dizer"
para erros de digitação em enums).

Flags:
- `-Z key=val` e sobrescritas de recursos da linguagem — a validação é executada
  contra a configuração efetiva mesclada, de modo que combinações não suportadas
  vindas de flags da CLI também são capturadas.

## Exportação de provas {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Exporta IR tipada versionada (`typed-ir`) para um único arquivo-fonte ou uma ontologia em
sintaxe funcional OWL 2 (`owl2-fs`) para um projeto. Alvos de assistentes de prova
externos (`dedukti`, `coq`, `lean`, `agda`, `metamath`) são reconhecidos e
rejeitados antes de criar ou substituir arquivos de saída, porque a tradução exata
de provas preservando enunciados não está disponível.

`verum export-proofs` é um alias para `verum export` com as mesmas restrições de formato
e recusa de alvos de prova — consulte
[Exportação de provas](../verification/proof-export.md) e
[Fluxo de trabalho de verificação na CLI](../verification/cli-workflow.md).

Flags:
- `--to <FORMAT>` — `typed-ir` (AST tipada versionada) ou `owl2-fs` (ontologia).
- `[FILE]` — arquivo-fonte obrigatório para `typed-ir`; não utilizado por `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — caminho do arquivo de saída (padrão: `<source>.vtir`
  para `typed-ir`, `certificates/owl2-fs/export.ofn` para `owl2-fs`).
- `--with-provenance` — emite um arquivo auxiliar de proveniência da ontologia em
  `<output>.provenance.json` (registra a atribuição de origem, não é um teorema
  verificado; não utilizado por `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

A contraparte de entrada do `verum export` — traz enunciados de teoremas
*de* outro sistema de provas para o Verum. Analisa um arquivo-fonte de
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` ou
`hol`, e renderiza as declarações encontradas.

Flags:
- `--from <SYSTEM>` — o sistema de origem (veja a lista acima).
- `--out <PATH>` — grava a saída renderizada em um arquivo em vez de stdout.
- `--format <FORMAT>` — `skeleton` (padrão — emite código-fonte `.vr`),
  `json` (carga útil estruturada para ferramentas) ou `summary` (lista legível por
  humanos).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importa um formato de base de conhecimento para tipos Verum. O formato de origem
suportado é a sintaxe funcional **OWL 2** (`--from owl2-fs`, também escrito
`ofn`); o importador emite um arquivo `.vr` (padrão `<input>.vr`, sobrescreva
com `-o/--output`) modelando as classes e relações da ontologia como
declarações Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Percorre marcadores `@extract` / `@extract_witness` / `@extract_contract`
pelo projeto e emite arquivos de programa por alvo (Verum, OCaml,
Lean ou Coq) em `<DIR>/<decl>.<ext>` (padrão `extracted/`).

Isto é extração de *programas* (o conteúdo computacional de
Curry-Howard), distinta de `verum export`, que emite *certificados
de prova* para provadores externos.

Flags:
- `[FILE]` — entrada `.vr` explícita opcional. Sem ela, todos os arquivos `.vr`
  sob o diretório do manifesto são verificados.
- `--output <DIR>` — diretório de saída (padrão `extracted/`).

Comportamento:
- Cada marcador emite um arquivo por alvo. Uma declaração que carrega
  múltiplos atributos `@extract(<target>)` produz um arquivo por
  alvo.
- A palavra-chave `realize="<fn_name>"` em qualquer atributo `@extract*`
  curto-circuita a síntese de corpo e emite um invólucro fino que
  delega para a função nativa nomeada — útil para vincular uma
  superfície verificada a uma intrínseca de tempo de execução.

Consulte **[Verificação → Extração de programas](/pt-br/docs/verification/program-extraction)**
para o guia completo.

### `verum completions <SHELL>` {#verum-completions}

Gera scripts de autocompletar para shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Shells: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Versão {#version}

### `verum version` {#verum-version}

Flags: `--verbose`.

A saída detalhada inclui a revisão Git embutida e o estado sujo (dirty), carimbo de data/hora
de compilação em segundos Unix, versão real do compilador Rust e triple de destino.
Esses são os mesmos valores pertencentes à aplicação usados em relatórios de falha.
Compilações de código-fonte sem Git relatam `unknown` para revisão e estado sujo.

## Sobrescritas de recursos da linguagem {#language-feature-overrides}

Todos os comandos que compilam ou verificam código (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) aceitam o mesmo conjunto de
sobrescritas de recursos da linguagem:

:::caution{title="verum verify não é um deles"}
`verum verify` não aceita as flags de sobrescrita de recursos de compilação —
`verum verify --tier interpret file.vr` sai com `error: unexpected
argument '--tier' found`. Em vez disso, ele possui seu próprio eixo de verificação (`--mode`,
`--solver`, `--timeout`, `--budget`); consulte
[Verificação → Fluxo de trabalho na CLI](../verification/cli-workflow.md).
:::

**Flags de alto nível:**

| Flag | Equivalente em verum.toml |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Válvula de escape genérica:**

```
-Z <section>.<field>=<value>
```

Qualquer caminho pontilhado dentro do manifesto (ex.: `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Precedência** (menor → maior): padrões < `verum.toml` < flags de alto
nível < sobrescritas `-Z`.

Chaves `-Z` inválidas produzem um erro descritivo listando todos os prefixos
válidos. Erros de digitação disparam sugestões do tipo "você quis dizer".

## Variáveis de ambiente {#environment-variables}

```
VERUM_HOME                  # raiz da toolchain (padrão ~/.verum)
VERUM_LOG                   # nível de log (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # token bearer para publicação de pacotes
VERUM_NO_CHECK_CACHE        # defina como 1 para ignorar o CheckCache persistente de verum check
VERUM_STUDIO_HOST           # --host padrão para verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # lista --public-origin separada por vírgulas para proxies reversos do Studio
VERUM_STUDIO_TOKEN          # token de sessão pré-compartilhado do Studio (>= 24 caracteres)
```

A telemetria de roteamento SMT é configurada por meio de `verum build --smt-stats`
ou `[verify].enable_telemetry` / `[verify].persist_stats` em `verum.toml`, em
vez de uma variável de ambiente.

`verum package publish` lê `VERUM_REGISTRY_TOKEN` antes de seu arquivo de
credenciais. Consulte [Pacotes cog](/pt-br/docs/tooling/cog-packages#publishing) para requisitos de autenticação
e publicação.

## Veja também {#see-also}

- **[Ferramentas → CLI](/pt-br/docs/tooling/cli)** — visão geral orientada ao uso.
- **[Verificação → verificação gradual](/pt-br/docs/verification/gradual-verification)** — estratégias `--mode` de `verify`.
- **[Arquitetura → Integração SMT](/pt-br/docs/architecture/smt-integration)** — detalhes internos de `smt-info` / `smt-stats`.

---
sidebar_position: 7
title: Extensão do VS Code
description: "Verum para VS Code — realce de sintaxe, LSP, dicas embutidas (inlay hints), depurador e painel de perfil."
locale: "pt-br"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/pt-br/docs/tooling/vscode-extension"
---

# Extensão do VS Code {#vs-code-extension}

A extensão **Verum for VS Code** é a principal integração de IDE
para Verum. Ela é um invólucro leve do VS Code em torno de `verum lsp` e
`verum dap` — o trabalho pesado (análise sintática, verificação de tipos,
validação de refinamentos, análise CBGR, verificação respaldada por SMT) acontece no
binário `verum`. A extensão fornece a superfície do editor:
realce, snippets, comandos, dicas embutidas (inlay hints), ações de código, o
painel de perfil e a integração de depuração.

## Início rápido {#quick-start}

Crie um único arquivo `.vr` no seu workspace do VS Code para confirmar realce de sintaxe, tipos ao passar o cursor, dicas embutidas (inlay hints) e depuração com `verum run` / `verum dap` de ponta a ponta:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Instalação {#install}

### Pelo Marketplace {#from-the-marketplace}

Instale [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) pelo Marketplace ou execute o comando a seguir em um terminal. A extensão exige o VS Code 1.150 ou superior.

```bash
code --install-extension MaximSereda.verum-vscode
```

### A partir de um arquivo `.vsix` {#from-a-vsix-file}

Na visualização de Extensões, abra o menu **…**, escolha **Install from VSIX…** e selecione o arquivo `verum-vscode-<version>.vsix` baixado.

A extensão exige o binário `verum` no `$PATH` (ou que
`verum.lsp.serverPath` seja definido com um caminho absoluto). Instale a toolchain
conforme descrito em [Instalação](/pt-br/docs/getting-started/installation).

## O que vem incluído {#what-ships-inside}

| Componente | O que faz | Baseado em |
|------------|-----------|------------|
| **Gramática TextMate** | Realce de sintaxe offline completo em relação à [especificação EBNF](../reference/grammar-ebnf.md) — palavras-chave, predicados de refinamento, strings multilinha brutas, literais etiquetados, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Realce semântico** | Adições guiadas por LSP sobre o TextMate: tipos de refinamento vs. tipos regulares, níveis de referência CBGR, identificadores de prova, provedores / consumidores de contexto. | `verum lsp` → `textDocument/semanticTokens` |
| **Snippets** | Estruturas baseadas em prefixo para `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, formas de refinamento, literais etiquetados e blocos de prova. | `snippets/verum.json` |
| **Diagnósticos** | Diagnósticos versionados do compilador para buffers abertos; resultados explícitos de refinamento no cursor possuem status de prova separado. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Ações de código** | Promover `&T` → `&checked T`, inserir fallback de verificação em tempo de execução, enfraquecer refinamento, converter para tipo sigma. | `textDocument/codeAction` |
| **Dicas embutidas (inlay hints)** | Tipos de refinamento inferidos, parâmetros genéricos inferidos, dicas de nível CBGR. | `textDocument/inlayHint` |
| **Painel de perfil** | Webview exibindo métricas de verificação / CBGR / compilação e navegação para pontos críticos. | requisição personalizada `verum/getProfile` |
| **Adaptador de depuração** | Iniciar / passo a passo / breakpoints via `verum dap` comunicando-se por DAP sobre stdio. | `verum dap --transport stdio` |
| **Provedor de tarefas** | `build` / `run` / `test` / `check` integrados a `verum` com o problem matcher `$verum`. | API de tarefas do VS Code |
| **Links no terminal** | `file.vr:42:10` em qualquer terminal torna-se um link clicável. | API de links de terminal do VS Code |

## Ativação {#activation}

A extensão é ativada em qualquer uma destas situações:

- Ao abrir um arquivo `.vr` (`onLanguage:verum`).
- Ao iniciar ou resolver uma sessão de depuração de `type: verum` (`onDebugResolve:verum`).
- Ao executar ou resolver uma tarefa Verum (`onTaskType:verum`).

Na ativação, a extensão inicia:

```
${verum.lsp.serverPath} lsp --transport stdio
```

e mantém o cliente ativo durante todo o ciclo de vida da janela. O primeiro
`.vr` aberto é analisado como um módulo. Edições posteriores produzem análise
versionada; tipos importados e contratos de todo o projeto exigem uma verificação de projeto.

## Explorar arquitetura {#explore-architecture}

Abra **Verum: Show Architecture** para inspecionar as declarações do arquivo ativo,
requisitos explícitos de contexto, importações e diagnósticos. A árvore usa a mesma
resposta `verum/documentSnapshot` que o [Studio](./studio.md), sem um segundo parser
na extensão. Selecionar um item navega até seu intervalo no código-fonte.

Um snapshot deve corresponder ao URI, à versão e ao hash do código-fonte do buffer aberto. Editar,
fechar ou alternar documentos limpa entradas obsoletas; respostas atrasadas não podem
restaurá-las. Esta é uma visão em nível de código-fonte da Arquitetura como Tipo, não uma prova
de comportamento em tempo de execução nem uma análise completa entre módulos. Atualize o binário `verum`
junto com a extensão para disponibilizar esse protocolo.

Ações de refinamento no cursor são explícitas e exigem código-fonte salvo. Resultados e
edições sugeridas são verificados em relação à revisão do documento antes da exibição ou
aplicação. Os quatro resultados de validação são **valid**, **invalid**, **unknown**
e **not applicable**; uma lista de diagnósticos vazia nunca é rotulada como verificada.
Consulte [resultados de verificação](./lsp.md#analysis-revisions-and-verification-outcomes)
para o limite preciso.

## Comandos {#commands}

Todos os comandos ficam na categoria **`Verum`** (Ctrl/Cmd-Shift-P):

| Comando | Atalho padrão | Efeito |
|---------|---------------|--------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Executa `verum run <file>` como uma tarefa do VS Code (anexando `-- <args>` quando `verum.run.defaultArgs` não estiver vazio). |
| `Verum: Run Test` | — | Executa `verum test --filter <fn>` quando o cursor está em uma declaração `fn`, ou `verum test` em todo o projeto (`verum test` descobre testes do projeto e não aceita argumento posicional `<file>`). |
| `Verum: Show Architecture` | — | Foca a visualização de explorador `Verum Architecture` apoiada por `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Exibe o relatório de análise de escape CBGR para o sigilo `&` no cursor despachando `editor.action.showHover` (o balão de hover renderiza nível, mutabilidade, veredito de escape e disponibilidade de promoção). Emitido pela ação de código LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Solicita `verum/promoteToChecked` para promover `&T` → `&checked T` com comentário de prova. |
| `Verum: Show Quick Fixes` | — | Aciona ações de correção rápida do editor (incluindo fallbacks de verificação em tempo de execução quando a promoção por análise de escape não está disponível). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Solicita `verum/inferRefinement` para o símbolo no cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Solicita `verum/validateRefinement` para validação explícita única no cursor. |
| `Verum: Profile Current File` | — | Solicita `verum/getProfile` para o arquivo ativo e preenche o painel de perfil. |
| `Verum: Open Profile Dashboard` | — | Foca o webview `Verum Profile` no explorador. |
| `Verum: Show CBGR Performance Profile` | — | Exibe o detalhamento CBGR a partir do perfil do arquivo ativo. |
| `Verum: Show Verification Timing Availability` | — | Informa se os dados de temporização de verificação por função estão disponíveis para o arquivo ativo. |
| `Verum: Show Type Hierarchy` | — | Abre a visualização de hierarquia de tipos LSP para o símbolo no cursor. |
| `Verum: Find All References` | — | Abre a visualização de referências LSP para o símbolo no cursor. |
| `Verum: Show Implementations` | — | Abre a visualização de implementações LSP para o símbolo no cursor. |
| `Verum: Restart Language Server` | — | Encerra e reinicia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Registra o estado atual do servidor no canal de saída *Verum Language Server*. |
| `Verum: Format Document` | — | Delega para `editor.action.formatDocument` via formatador LSP. |

A verificação de contratos em nível de função (`verum.verifyFunction`) não é
exposta pelo servidor de linguagem; use `verum verify` na CLI para
obrigações de prova de função inteira.

Os métodos JSON-RPC `verum/*` suportados que sustentam a inspeção de linguagem são compartilhados com o Studio;
o servidor os roteia por meio de
`LspService.build(...).custom_method(...)`. A camada SMT é isolada atrás de uma
thread de SO dedicada `verum-smt-worker` para que os futures dos handlers sejam
`Send` — consulte
[LSP → Métodos JSON-RPC personalizados `verum/*` — arquitetura](/pt-br/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
para o caminho completo de chamadas.

## Configuração {#configuration}

A extensão lê as configurações sob `verum.*`. Os padrões correspondem às
recomendações em [CLI](/pt-br/docs/tooling/cli) e
[LSP](/pt-br/docs/tooling/lsp).

### LSP {#lsp}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.lsp.enable` | `true` | Chave geral para o servidor de linguagem Verum. |
| `verum.lsp.serverPath` | `"verum"` | Caminho para o executável da CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (prazo < 100 ms) / `thorough` (< 1 s) / `complete` (usa o timeout configurado). |
| `verum.lsp.enableRefinementValidation` | `true` | Habilita a validação explícita de refinamentos no cursor; os diagnósticos padrão do compilador permanecem independentes. |
| `verum.lsp.showCounterexamples` | `true` | Anexa valores de testemunha concretos aos erros de refinamento. |
| `verum.lsp.showInlayHints` | `true` | Tipos inferidos e dicas embutidas LSP padrão. |
| `verum.lsp.diagnosticDelay` | `200` ms | Debounce (`0`–`2000` ms) antes de atualizar a visualização de Arquitetura após uma edição. |
| `verum.lsp.smtTimeout` | `50` ms | Timeout de verificação por obrigação (`10`–`1000` ms) para validação ao vivo no cursor, encaminhado para `verum lsp` (o timeout em tempo de build é separado; consulte `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Armazena em cache resultados do cursor por conteúdo-fonte, posição, modo e configuração. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL das entradas do cache (`60`–`3600` s). O servidor troca capacidade/TTL dinamicamente em `workspace/didChangeConfiguration` — sem reinicialização. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacidade do cache (`100`–`10000`). Ao reduzir, as entradas mais antigas são removidas. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Máximo de passos de rastreamento de execução (`1`–`20`) anexados a um contraexemplo. |
| `verum.lsp.showBreakingFixes` | `true` | Inclui correções rápidas que podem quebrar chamadores existentes. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` despeja o tráfego LSP no canal de saída. |

:::note{title="Configurações da extensão vs. opções de inicialização do servidor LSP"}
`verum lsp` aceita chaves adicionais no lado do servidor em `initializationOptions`
e `workspace/didChangeConfiguration` do LSP — incluindo `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (que aceita `smtTimeout` como apelido),
`lint.{enabled, profile, binary}` e `fmt.{enabled, binary}` (consulte
[LSP → Configuração](/pt-br/docs/tooling/lsp#configuration)). O esquema atual da
extensão do VS Code declara `verum.lsp.smtTimeout` acima e não declara
configurações `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` ou `verum.fmt.*`; dentro do VS Code esses controles do lado do
servidor permanecem nos padrões de `verum lsp` (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Habilita estimativas detalhadas de CBGR do servidor de linguagem (meta `< 15 ns` por verificação). |
| `verum.cbgr.showOptimizationHints` | `false` | Dicas embutidas opcionais (opt-in) em toda referência `&` sugerindo promoção para `&checked T`. Desligado por padrão; o balão de hover já exibe essa informação sob demanda. |

### Verificação {#verification}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.verification.showCostWarnings` | `true` | Emite aviso quando uma única obrigação excede o limiar lento. |
| `verum.verification.slowThresholdMs` | `5000` | Limiar de verificação lenta (`100`–`60000` ms). |

### Code lens, execução, formatação e depuração {#code-lens-run-formatting-and-debug}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.codeLens.enable` | `true` | Liga/desliga todos os code lenses. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" acima de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" acima de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Contagem de referências acima de símbolos de nível superior. |
| `verum.run.defaultArgs` | `[]` | Argumentos padrão de linha de comando passados após `--` por `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Habilita a formatação através do servidor de linguagem Verum (use `editor.formatOnSave` para formatar ao salvar). |
| `verum.semanticHighlighting.enable` | `true` | Usar tokens semânticos LSP sobre o TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, suporte completo a passo a passo/breakpoints) ou `aot` (LLVM, reduzido). |
| `verum.debug.dapServerPath` | `""` | Sobrescreve o caminho do servidor DAP; vazio recorre a `verum.lsp.serverPath`. |

Alterações nas configurações são encaminhadas ao vivo via
`workspace/didChangeConfiguration` — nenhuma reinicialização é necessária para nenhuma
delas.

## Modelo de realce de sintaxe {#syntax-highlighting-model}

A gramática é **orientada à gramática**: toda palavra-chave, forma literal e
formato de atributo na [especificação EBNF](../reference/grammar-ebnf.md)
possui um padrão TextMate correspondente. Pontos principais:

- **Palavras-chave**. Todos os quatro níveis — reservadas (`let` / `fn` / `is`),
  primárias (`type` / `where` / `using`), controle de fluxo, assíncrono, prova e
  modificadores de propriedade (`ref` / `move`) — são reconhecidos de forma exaustiva.
  Declarações no estilo Rust como `struct` / `enum` / `trait` e macros com `!`
  **não** são sintaxe de Verum e não são realçados como palavras-chave do Verum.
- **Strings**. Aspas triplas `"""..."""` (sempre brutas, sempre
  multilinha), strings de bytes `b"..."`, interpoladas `f"..."` /
  `f"""..."""` (com escopo de especificador de formato `{expr:format}` interno) e
  literais de caractere `'x'`.
- **Literais etiquetados**. `sql#"""..."""` e seus cerca de 40 equivalentes de tags de formato
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`,
  `rx`, `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`,
  `asm`, …) com escopos embutidos específicos da linguagem quando faz
  sentido, além de interpolação `${expr}`.
- **Predicados de refinamento**. A forma `{ self > 0 && self <= 100 }`
  após uma referência de tipo é detectada heuristicamente e
  marcada com escopo `meta.refinement.verum`, com `self` realçado como uma
  variável da linguagem.
- **Atributos**. `@derive(A, B)` realça cada derivação;
  `@verify(formal)` valida contra as 13 estratégias na
  gramática; `@name(args)` recebe escopos genéricos de parâmetro/valor.
- **Sem `#[...]`**. Verum usa `@` exclusivamente; não existem
  atributos com cerquilha no estilo Rust.
- **Sem macros `name!`**. Verum não possui sintaxe de macro com exclamação —
  construções em tempo de compilação usam todas `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, `@my_macro` definida pelo usuário).

## Guia rápido de snippets {#snippets-cheatsheet}

Os prefixos mais comuns:

| Prefixo | Expande para |
|---------|--------------|
| `fn` | Definição de função |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Função com fronteira de erro tipada |
| `fn-using` | Função com cláusula `using [Context]` |
| `type` | Alias de tipo |
| `type-refined` | Tipo de refinamento (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Tipo registro / tipo soma |
| `type-newtype` | Invólucro opaco (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Formas `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Importações de módulos |
| `match-maybe` / `match-result` | Correspondência de padrões em `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Blocos de tratamento de erros |
| `defer` / `errdefer` | Limpeza com escopo |
| `async-fn` / `spawn` / `nursery` / `select` | Assincronia / concorrência estruturada |
| `ref-checked` / `ref-unsafe` | Sigilos de nível CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Construções de prova |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Estruturas de literais etiquetados |
| `fstring` / `fstring-multi` / `raw-string` | Formas de literais de string |

## Depuração {#debugging}

A extensão fornece um tipo de configuração de depuração do VS Code `verum`.
Pressione F5 dentro de qualquer arquivo `.vr` para iniciar a configuração padrão:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` executa o programa por meio do interpretador VBC
com suporte completo a DAP (step-into, step-over, breakpoints e inspeção
de variáveis). `tier: "aot"` faz linkagem nativa e expõe um conjunto
reduzido de breakpoints. A paleta de configuração inicial oferece três
modelos: *Debug Current File*, *Debug with Arguments* e *Debug
(Stop on Entry)*.

## Tarefas {#tasks}

A extensão registra um tipo de tarefa `verum`. Em `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

O problem matcher `$verum` reconhece cabeçalhos de diagnóstico entre colchetes
da forma `(error|warning|info)[A-Z\d+]: …` seguidos de `--> file.vr:L:C`.
Como a CLI atual do Verum formata códigos de diagnóstico entre colchetes angulares
(por exemplo, `error<E400>: …`), a correspondência na saída de tarefas captura
apenas linhas entre colchetes; use os diagnósticos LSP ao vivo no painel de
Problemas ou os links clicáveis no terminal da extensão (`file.vr:L:C`) para ir
diretamente aos erros da CLI.

## Solução de problemas {#troubleshooting}

### A barra de status exibe `Verum: Error` {#status-bar-shows-verum-error}

O servidor LSP falhou ao iniciar. Verifique o canal de saída *Verum Language Server*
para ver o stderr real. Causas mais prováveis:

- `verum` não está no `$PATH` — ajuste `verum.lsp.serverPath`.
- Versão do `verum` antiga demais para a gramática do seu arquivo — baixe novamente o
  binário em [GitHub Releases](https://github.com/verum-lang/verum/releases)
  e substitua `/usr/local/bin/verum`.
- VPN corporativa reescrevendo certificados — não tem relação; o LSP usa stdio.

### Validação de refinamento no cursor retorna `unknown` ou ignora refinamentos complexos {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Quando a validação ao vivo no cursor retornar `unknown` para um refinamento complexo,
eleve `verum.lsp.validationMode` de `"quick"` (< 100 ms) para `"thorough"` (< 1 s)
ou `"complete"`, e aumente `verum.lsp.smtTimeout` (padrão `50` ms, até `1000` ms).
Em clientes LSP personalizados que configuram `verificationEngine` diretamente,
observe que `"fast"` utiliza um orçamento reduzido e `"disabled"` desativa as
consultas do worker (sempre retornando `unknown`). Para orçamentos completos de
solver, execute `verum verify` na CLI. Consulte
[Verificação / Roteamento SMT](/pt-br/docs/verification/smt-routing).

### Obrigações `@verify(formal)` expiram por tempo limite ao digitar {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` usa `quick` por padrão (orçamento ≤ 100 ms).
Para arquivos críticos que você está provando ativamente, altere para `thorough` — ele
aceita um teto de 1 s e tenta novamente com outra tática. Para orçamentos completos
de solver, verifique em tempo de build via `verum check` em vez de
durante a digitação.

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` solicita ao compilador que ele eleve
uma referência CBGR para o nível de custo zero. Se a análise de escape não conseguir
provar que a referência é local à pilha, a promoção é recusada.
Use `Verum: Show Quick Fixes` em vez disso para inserir um fallback de verificação
em tempo de execução quando houver um disponível para aquela referência.

## Veja também {#see-also}

- **[LSP](/pt-br/docs/tooling/lsp)** — o conjunto de recursos em nível de protocolo que a
  extensão expõe.
- **[CLI](/pt-br/docs/tooling/cli)** — os comandos invocados pelas ações de tarefa /
  execução / teste / depuração.
- **[Instalação](/pt-br/docs/getting-started/installation)** — instale
  o binário `verum` que a extensão aciona.
- **[Studio](/pt-br/docs/tooling/studio)** — workspace gráfico que utiliza o serviço de linguagem compartilhado.

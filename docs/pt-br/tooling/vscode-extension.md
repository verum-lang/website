---
sidebar_position: 7
title: Extensão do VS Code
description: "Verum para VS Code — realce de sintaxe, LSP, dicas embutidas (inlay hints), depurador e painel de perfil."
locale: "pt-br"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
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
- Ao abrir um workspace que contenha `verum.toml` ou qualquer arquivo `.vr`.
- Ao iniciar uma sessão de depuração de `type: verum`.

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
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` em um terminal do editor. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` no cursor. |
| `Verum: Verify Function Contracts` | — | A verificação de contratos no escopo da função não é exposta pelo servidor de linguagem; use o fluxo de prova do compilador. |
| `Verum: Show Escape Analysis` | — | Exibe o relatório de análise de escape CBGR para o sigilo `&` no cursor. Redespacha para `editor.action.showHover`; o balão de hover já contém o markdown estruturado (nível, mutabilidade, veredito de escape, disponibilidade de promoção). Emitido pela ação de código LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Solicita ao servidor a promoção de `&T` → `&checked T` com comentário de prova. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Envolve em um fallback em tempo de execução quando a análise de escape falha. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Solicita ao servidor uma sugestão de refinamento para o símbolo no cursor. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Validação SMT única (one-shot) do refinamento no cursor. |
| `Verum: Profile Current File` | — | Executa o profiling; os resultados preenchem o painel. |
| `Verum: Open Profile Dashboard` | — | Foca o webview no painel do explorador. |
| `Verum: Restart Language Server` | — | Encerra e reinicia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Estado atual + contagem de falhas. |
| `Verum: Format Document` | `Cmd+Shift+F` | Delega ao formatador LSP. |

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
| `verum.lsp.enable` | `true` | Chave geral. |
| `verum.lsp.serverPath` | `"verum"` | Caminho para o binário `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (prazo de 100 ms) / `thorough` (1 s) / `complete` (timeout configurado). |
| `verum.lsp.enableRefinementValidation` | `true` | Habilita a validação explícita de refinamentos no cursor; os diagnósticos padrão do compilador permanecem independentes. |
| `verum.lsp.showCounterexamples` | `true` | Anexa valores de testemunha concretos aos erros de refinamento. |
| `verum.lsp.showInlayHints` | `true` | Tipos inferidos e níveis CBGR embutidos no texto. |
| `verum.lsp.diagnosticDelay` | `200` ms | Debounce para atualizar a visualização de arquitetura após uma edição. |
| `verum.lsp.verificationEngine` | `"auto"` | Modo de verificação agnóstico de solver (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Os mecanismos de verificação subjacentes são detalhes internos do compilador. |
| `verum.lsp.verificationTimeout` | `50` ms | Timeout de verificação por obrigação para validação ao vivo no cursor (o timeout em tempo de build é separado; consulte `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Armazena em cache resultados do cursor por conteúdo-fonte, posição, modo e configuração. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL das entradas do cache. O servidor troca capacidade/TTL dinamicamente em `workspace/didChangeConfiguration` — sem reinicialização. |
| `verum.lsp.cacheMaxEntries` | `1000` | Capacidade do cache. Ao reduzir, as entradas mais antigas são removidas. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Máximo de passos de rastreamento de execução anexados a um contraexemplo. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` despeja o tráfego LSP no canal de saída. |

### CBGR {#cbgr}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Habilita profiling por desreferência CBGR (meta `< 15 ns` por verificação). |
| `verum.cbgr.showOptimizationHints` | `false` | Dicas embutidas opcionais (opt-in) em toda referência `&` — selos compactos (`0ns` para promovível, `~1.5ns` para CBGR de nível 0, nada em `&checked` / `&unsafe`). Ignorado em posições de tipo (`fn f(p: &T)`). Desligado por padrão; o balão de hover já exibe essa informação sob demanda. |

### Verificação {#verification}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.verification.showCostWarnings` | `true` | Emite aviso quando uma única obrigação excede o limiar lento. |
| `verum.verification.slowThresholdMs` | `5000` | Limiar de verificação lenta. |

### Integração de lint e formatação {#lint-and-formatting-integration}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.lint.enabled` | `true` | Executa `verum lint` na publicação de diagnósticos para buffers salvos. |
| `verum.lint.profile` | `null` | `--profile NAME` opcional repassado para `verum lint`. |
| `verum.lint.binary` | `null` | Caminho para o binário `verum` usado para linting (`null` resolve pelo `PATH`). |
| `verum.fmt.enabled` | `true` | Usa `verum fmt` como fonte da verdade para `textDocument/formatting` (`false` recorre ao formatador interno do LSP). |
| `verum.fmt.binary` | `null` | Caminho para o binário `verum` usado para formatação (`null` resolve pelo `PATH`). |

### Code lens / formatação / depuração {#code-lens-formatting-debug}

| Configuração | Padrão | Significado |
|--------------|--------|-------------|
| `verum.codeLens.enable` | `true` | Liga/desliga todos os code lenses. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" acima de `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" acima de `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Contagem de referências acima de cada símbolo de nível superior. |
| `verum.formatting.enable` | `true` | Formatar ao salvar. |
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
  primárias (`type` / `where` / `using`), controle de fluxo, assíncrono, prova —
  são reconhecidos de forma exaustiva. Termos no estilo Rust como `struct` / `enum` / `trait` /
  `impl` / `ref` / `move` / `drop` **não** são sintaxe de Verum e não
  são realçados.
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
| `sql` / `rx` / `json` / `html` / `url` / `date` | Estruturas de literais etiquetados |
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

O problem matcher `$verum` analisa saídas `error[V####]: …` / `--> file.vr:L:C`
e as exibe como diagnósticos no painel de Problemas.

## Solução de problemas {#troubleshooting}

### A barra de status exibe `Verum: Error` {#status-bar-shows-verum-error}

O servidor LSP falhou ao iniciar. Verifique o canal de saída *Verum Language Server*
para ver o stderr real. Causas mais prováveis:

- `verum` não está no `$PATH` — ajuste `verum.lsp.serverPath`.
- Versão do `verum` antiga demais para a gramática do seu arquivo — baixe novamente o
  binário em [GitHub Releases](https://github.com/verum-lang/verum/releases)
  e substitua `/usr/local/bin/verum`.
- VPN corporativa reescrevendo certificados — não tem relação; o LSP usa stdio.

### `verum.lsp.verificationEngine` definido como `fast` ou `disabled` ignora refinamentos complexos {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Comportamento esperado — `fast` utiliza um orçamento de verificação reduzido para latência interativa,
enquanto `disabled` desativa consultas de refinamento no cursor (retornando `unknown`).
Use `auto` ou `balanced` para a verificação de refinamentos no dia a dia, ou `thorough` quando
estiver provando ativamente obrigações mais difíceis. Consulte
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
Use `Verum: Add Runtime Check (Result<T, E>)` em vez disso, que envolve
a desreferência em um resultado falível.

## Veja também {#see-also}

- **[LSP](/pt-br/docs/tooling/lsp)** — o conjunto de recursos em nível de protocolo que a
  extensão expõe.
- **[CLI](/pt-br/docs/tooling/cli)** — os comandos invocados pelas ações de tarefa /
  execução / teste / depuração.
- **[Instalação](/pt-br/docs/getting-started/installation)** — instale
  o binário `verum` que a extensão aciona.
- **[Studio](/pt-br/docs/tooling/studio)** — workspace gráfico que utiliza o serviço de linguagem compartilhado.

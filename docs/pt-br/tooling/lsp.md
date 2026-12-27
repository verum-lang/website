---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — diagnósticos, autocompletar, hover, contraexemplos de refinamento, dicas de CBGR.
locale: "pt-br"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/pt-br/docs/tooling/lsp"
---

# Servidor de linguagem {#language-server}

`verum lsp` executa um servidor **Language Server Protocol 3.17** por
padrão sobre stdin/stdout, e também oferece suporte a `--transport socket --port <PORT>`
(TCP em `127.0.0.1`) e `--transport pipe` (soquete de domínio Unix
`/tmp/verum-lsp.sock` ou pipe nomeado do Windows `\\.\pipe\verum-lsp`). Todos os
principais editores podem se conectar. O servidor compartilha sua infraestrutura
de indexação com o [Studio](/pt-br/docs/tooling/studio) e o REPL.

## Início rápido {#quick-start}

Abra este arquivo autocontido em qualquer editor com suporte a LSP para inspecionar assinaturas de refinamento ao passar o cursor, níveis de empréstimo CBGR e diagnósticos em tempo real do `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Verifique sua configuração do LSP em 60 segundos {#verify-lsp-in-60-seconds}

1. **Confirme se o binário do servidor inicia:** execute `verum lsp --help` e verifique se seu editor aponta para o mesmo executável `verum` no `PATH` (use `verum doctor` para verificar a disponibilidade dos metadados da stdlib).
2. **Verifique o modo de transporte:** a maioria dos editores inicia `verum lsp` sobre stdio; para depuração remota ou inspeção manual, passe `--transport socket --port 9257` ou `--transport pipe`.
3. **Inspecione o escopo de análise ao vivo:** passe o cursor sobre um símbolo do prelúdio (`List`, `Maybe`) ou uma importação `mount core.*`. Se os diagnósticos relatarem ausência de metadados da stdlib em um hospedeiro autônomo, verifique se o artefato `.core_metadata` embutido no binário de lançamento está intacto.
4. **Alinhe o modo de script vs módulo:** arquivos sem frontmatter `#!` ou `// /// script` usam sintaxe de módulo por padrão; abra scripts de rascunho de nível superior com `languageId: "verum-script"` ou adicione um cabeçalho de script.
5. **Confirme verificações de projeto completo:** o LSP verifica buffers abertos e declarações de dependências referenciadas para feedback de baixa latência; execute `verum check` ou `verum verify` pela CLI para aceitação completa de compilação e contratos do projeto.

## Recursos {#features}

### Diagnósticos {#diagnostics}

Os documentos abertos são analisados sintaticamente e verificados quanto a tipos
em relação a uma geração capturada dos arquivos-fonte do projeto. O serviço
compartilha resolução de candidatos de módulos, visibilidade de exportação,
resolução de importações e preparação de declarações com o compilador. Tipos,
funções, apelidos e reexportações do projeto alimentam, portanto, diagnósticos,
autocompletar de nomes importados, hover e navegação para definição a partir do
mesmo registro de fontes.

Arquivos-fonte iniciados por `#!` (tolerante a BOM UTF-8) ou por um bloco inline
de frontmatter `// /// script` são analisados como scripts. Suas instruções de
nível superior usam o escopo de script do compilador, e os diagnósticos retêm as
posições originais no código-fonte. Quando um bloco de frontmatter
`// /// script` ... `// ///` declara dependências locais `path` — seja em forma
de array de tabelas (`dependencies = [{ name = "helper", path = "./helper" }]`)
ou em forma de tabela (`[dependencies]` / `helper = { path = "./helper" }`) — o
servidor de linguagem extrai e resolve esses módulos locais automaticamente para
diagnósticos, hover, autocompletar e ir para definição sem exigir um
`verum.toml`. Arquivos sem cabeçalho de script usam sintaxe de módulo por
padrão. Clientes podem abrir explicitamente uma entrada com
`languageId: "verum-script"` para permitir instruções de nível superior, ou
`"verum"` para preservar declarações de código-fonte. O modo pertence a esse
documento, participa da revisão do projeto e sobrevive a edições incrementais.
Ele não autoriza sintaxe de script em arquivos importados. Para alterar o modo,
feche e reabra o documento com o ID de linguagem correspondente. O Studio expõe
essa política compartilhada em suas opções de execução.

Um manifesto `Verum.toml` ou `verum.toml` fornece o nome do cog e dependências
de caminho local, além de selecionar `src/` como raiz dos fontes quando esse
diretório existe. Sem um manifesto, o diretório do workspace permanece como raiz
dos fontes. Buffers abertos sobrescrevem o conteúdo capturado em disco.
Alterações no conteúdo efetivo de dependências reverificam os consumidores
abertos, incluindo consumidores cuja versão de documento não mudou. Abrir ou
fechar um fonte salvo inalterado reutiliza a análise dos outros documentos.
Fechar uma dependência editada na estrutura de fontes restaura seu conteúdo em
disco e invalida os consumidores quando esse conteúdo difere. Fechar um arquivo
nunca salvo remove suas declarações da geração. A reutilização baseia-se nos
dados reais de módulo lidos pelo verificador, incluindo buscas que falharam e
apelidos. Edições não relacionadas podem manter uma verificação concluída
enquanto avançam o recibo de geração do projeto. Reexportações, alterações em
declarações observadas e importações recém-resolvíveis invalidam essa
reutilização; uma varredura de catálogo depende conservadoramente do catálogo
completo. Notificações de observador de arquivos e requisições de análise também
detectam fontes e manifestos alterados em disco.

Entradas abertas dentro do projeto, porém fora da raiz de fontes configurada,
também participam da análise. Sua propriedade de módulo relativa ao projeto e
os bytes exatos do buffer entram na mesma geração de fontes; o serviço não
precisa salvá-los primeiro nem pesquisar diretórios adicionais. Essas entradas
participam enquanto estiverem abertas. Importações, tipos e navegação usam o
mesmo registro que os fontes regulares do projeto. Dois arquivos-fonte que
reivindicam o mesmo módulo são rejeitados como ambíguos; nenhum arquivo
sobrescreve o outro. O modo de script explícito não contorna essa regra nem
permite que uma entrada substitua um módulo de biblioteca instalado. A
propriedade de módulo é preservada quando o namespace do projeto está
configurado. Módulos locais e de dependências com o mesmo sufixo mantêm
identidades distintas; uma requisição relativa ambígua deve ser qualificada em
vez de selecionar uma por ordem de registro.

Cada conjunto de diagnósticos publicado inclui sua versão de documento;
requisições de snapshot também retornam um hash de geração do projeto derivado
dos fontes efetivos, da configuração do projeto e da identidade da biblioteca.
Versões de documento e encarnações de reabertura permanecem guardas de
publicação separadas. Gerações obsoletas de diagnósticos não podem substituir
resultados atuais. `verum/getProfile` relata verificações de projeto concluídas
em `compilationMetrics.projectChecks`, de modo que a reutilização de documentos
inalterados é observável. As posições usam colunas UTF-16 do LSP, incluindo
caracteres fora do BMP e quebras de linha CRLF. Sem uma raiz de workspace, a
análise permanece restrita ao módulo local.

A CLI de release fornece seus metadados de tipos da biblioteca padrão embutidos
a este serviço. Importações de biblioteca usam a projeção de exportação de
módulos e o verificador de tipos do compilador, incluindo propriedade de
declarações, visibilidade pública, constantes e valores estáticos. Os snapshots
incluem `library_metadata.sha256`; a identidade do artefato também participa do
hash de geração do projeto. Símbolos de biblioteca sem texto-fonte fornecem
informações de tipo sem um local de navegação inventado.

Hospedeiros independentes podem fornecer o artefato `.core_metadata` da release
correspondente. Sem ele, `analysis_scope` relata análise com builtins. Cogs
binários instalados via registro não são carregados pelo serviço de editor. A
propagação de protocolos blanket somente-fonte continua sendo responsabilidade do
compilador. Uma lista de diagnósticos vazia cobre os corpos dos módulos abertos
e as declarações de dependências disponíveis, não todos os corpos de
dependências nem contratos de todo o projeto. Use o verificador de projeto da
CLI para aceitação de compilação. O lint opcional em disco só é executado quando
o código salvo corresponde ao buffer; a validação de refinamento no cursor é uma
requisição separada.

Intervalos de diagnóstico pertencem ao arquivo e à revisão de código-fonte que
os produziram. Erros descobertos ao importar uma dependência são publicados para
essa dependência, incluindo arquivos fechados; respostas de diagnóstico pull
incluem-nos como relatórios de documentos relacionados. Snapshots de documento
expõem-nos em `dependency_diagnostics`, com o URI do fonte e o SHA-256,
separadamente dos diagnósticos do buffer atual. Colunas Unicode usam coordenadas
UTF-16 do LSP.

As requisições `verum/documentSnapshot` e `verum/projectSnapshot` expõem essas
mesmas declarações, vinculações resolvidas, hashes de fontes, revisão do projeto
e problemas de captura ao Studio, à visualização de Arquitetura do VS Code e às
ferramentas de agente revisadas. A captura de fontes é limitada a 4.096
arquivos, 512 KiB por arquivo e 64 MiB no total; exceder um limite relata
análise indisponível em vez de reter uma geração mais antiga. Diretórios
explícitos de bibliotecas-fonte podem ser fornecidos por meio do mapa
`initializationOptions.libraryRoots` na inicialização, mapeando o nome do cog
para a raiz absoluta dos fontes. Seleção de recursos personalizados de
compilação, montagens relativas a arquivos e carregamento de arquivos binários
continuam sendo responsabilidades da compilação do compilador.

### Árvore sintática sem perdas para IDE {#lossless-ide-syntax-tree}

Os documentos abertos são analisados por meio do pipeline de árvore sintática
incremental sem perdas (`LosslessParser` / `EventBasedParser` com `AstSink`),
preservando o texto-fonte literal em ida e volta junto da AST semântica usada
para diagnósticos, navegação e refatoração.

Declarações de protocolo em todas as grafias de superfície — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` e
`unsafe type ... is protocol` — delegam diretamente à gramática canônica do
compilador em vez de usar um parser reduzido separado. Tanto a árvore sintática
concreta sem perdas quanto o portador canônico `TypeDecl` de protocolo rebaixado
retêm identidade exata de `FileId`, spans precisos em bytes, atributos externos
contíguos iniciais (como `@cfg` e `@deprecated`), modificadores de visibilidade
(incluindo `public(in ...)` restrito), parâmetros genéricos, limites `extends`,
cláusulas `where` e `where meta`, tipos e constantes associados e assinaturas de
métodos de contexto. Quando a recuperação sintática ocorre dentro de uma
declaração de protocolo malformada, cada diagnóstico recuperado do parser é
emitido no span exato do token ofensor.

### Navegação de código {#code-navigation}

- **Ir para definição / declaração / definição de tipo / implementação.**
- **Localizar referências** — incluindo despachos de métodos de protocolo.
  Para uma função montada, o servidor acompanha a declaração através dos
  arquivos abertos, incluindo chamadas por meio de um apelido de importação. Uma
  vinculação local com o mesmo nome pertence a uma declaração diferente.
- **Símbolos do documento** — árvore recolhível de itens de nível superior.
- **Símbolos do workspace** — busca difusa (fuzzy-search) entre cogs.
- **Destaques e links do documento** — realce do mesmo símbolo e links
  clicáveis de `mount`.
- **Intervalos de seleção e dobramento** — expansão/contração de seleção
  sensível à sintaxe e dobramento de código.
- **Hierarquia de chamadas** — quem chama esta função e quem ela chama.
- **Hierarquia de tipos** — quem implementa este protocolo e quem estende aquele.
- **Code lens e valores de depuração em linha** — pontos de entrada
  executáveis e inspeção de valores do depurador.

### Edição {#editing}

- **Autocompletar** — sensível ao contexto, métodos de protocolo após `.`,
  completação de padrões em `match`, itens de módulo após `mount`.
  Argumentos de atributos com um conjunto finito de valores permitidos emitem
  snippets de escolha LSP: digitar `@inline(` oferece `always | never | hint
  | release` em linha; `@repr(` oferece `C | packed | transparent |
  cache_optimal`; `@optimize(` oferece `none | size | speed |
  balanced`; `@device(` oferece `cpu | gpu`.
- **Ajuda de assinatura** — dicas de argumentos ao vivo enquanto você digita uma
  chamada.
- **Hover** — tipo completo, refinamentos, contratos, atributos, comentários de
  documentação e propriedades **efetivas** computadas (por ex., "promovido para
  `&checked`").
- **Dicas em linha (inlay hints)**:
  - Tipos inferidos em vinculações `let`.
  - Nível CBGR (`&T` → `&checked T` após promoção).
  - Bits de capacidade (`Database with [Read]`).
  - Cláusulas de contexto `using [...]` (quando implícitas).
  - Predicados de refinamento (quando inferidos).
- **Renomear** — sensível a símbolos, respeita visibilidade.
  Para funções montadas, abra os arquivos importadores antes de renomear a
  declaração. Se o grafo do projeto identificar um importador fechado, o
  servidor recusa a renomeação para evitar uma edição parcial. Ele também recusa
  edições ambíguas e alterações que sobrescreveriam um apelido de importação
  local.
- **Ações de código**:
  - Importação automática.
  - Derivar métodos de protocolo ausentes.
  - Adicionar anotação `@verify(...)`.
  - Dividir / mesclar braços de `match`.
  - Promover para `&checked` onde a prova obtiver êxito.
  - Converter `if let` em `match`.
  - Expandir macros em linha.
  - "Extrair função" com propagação automática de `using [...]`.

### Formatação {#formatting}

- **Formatação de arquivo inteiro, de intervalo e ao digitar** (acionada em
  `}`, `;`, `\n` e `>` para pipelines `|>`) via `verum fmt` (com fallback
  interno no LSP quando `fmt.enabled` for `false`).
- Configurável via `[fmt]` (ou `[format]`) em `verum.toml` ou `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refatoração {#refactoring}

- **Extrair função / variável.**
- **Incorporar (inline) função / variável.**
- **Converter forma de refinamento** — em linha ↔ em nível de tipo ↔
  cláusula `requires` simples.
- **Elevar / rebaixar (lift / sink)** — mover uma vinculação para cima ou para
  baixo na estrutura de blocos.
- **Dessugarizar** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Tokens semânticos {#semantic-tokens}

Realce sintático refinado baseado em análise estática:

- Distingue variáveis **não utilizadas** / mutadas / movidas.
- Colore **referências portadoras de capacidades** de forma distinta.
- Indica caminhos de código **verificados** vs não verificados.
- Tonalidade diferente para funções **puras** em comparação a funções que usam contextos ou têm efeitos colaterais.

## Configuração {#configuration}

O servidor respeita cada opção de configuração que o cliente envia por meio de
`initializationOptions` (na inicialização) **e** por meio de
`workspace/didChangeConfiguration` (ao vivo, sem reinicialização). Objetos
aninhados `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
enviados via `workspace/didChangeConfiguration` são achatados nas mesmas chaves
`LspConfig` mostradas abaixo.

### Chaves de `initializationOptions` {#initializationoptions-keys}

| Chave | Tipo | Padrão | Finalidade |
|-------|------|--------|------------|
| `enableRefinementValidation` | bool | `true` | Chave mestra para diagnósticos de refinamento. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Prazo por chamada: 100 ms, 1 s ou o `verificationTimeout` configurado. |
| `showCounterexamples` | bool | `true` | Inclui contraexemplos concretos nos diagnósticos. |
| `maxCounterexampleTraces` | int | `5` | Limite de passos do rastro de execução em um contraexemplo. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Estratégia de verificação agnóstica de resolvedor para validação de refinamento no cursor (`"disabled"` desativa consultas ao worker e retorna `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Tempo limite por consulta de verificação na validação ao vivo no cursor (também aceita o apelido `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Armazena consultas de verificação em cache para que refinamentos inalterados não sejam reexecutados. |
| `cacheTtlSeconds` | int | `300` | TTL das entradas no cache. |
| `cacheMaxEntries` | int | `1000` | Capacidade do cache. Ao reduzir, as entradas mais antigas são removidas. |
| `cbgrEnableProfiling` | bool | `false` | Ativa instrumentação de profiling em tempo de execução para CBGR. |
| `cbgrShowOptimizationHints` | bool | `false` | Dicas em linha opcionais de CBGR (selos `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Publica diagnósticos quando uma função demora para ser verificada. |
| `verificationSlowThresholdMs` | int | `5000` | Limite acima do qual uma função passa a ser considerada "lenta". |
| `lint.enabled` | bool | `true` | Executa `verum lint` em documentos salvos durante a publicação de diagnósticos (apelido plano: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | `--profile NAME` opcional repassado ao `verum lint` (apelido plano: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Caminho explícito para o binário `verum` para linting (`null` usa `PATH`; apelido plano: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Roteia `textDocument/formatting` por meio de `verum fmt` (`false` recorre ao formatador interno do LSP; apelido plano: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Caminho explícito para o binário `verum` para formatação (`null` usa `PATH`; apelido plano: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Mapa opcional de inicialização de nome de cog para diretório raiz absoluto de fontes para bibliotecas-fonte. |

O servidor aplica essas chaves uma vez no momento de `initialize` e as reaplica
toda vez que recebe `workspace/didChangeConfiguration`. O cache é redimensionado
(`resize`) no local — entradas aquecidas sobrevivem quando a nova capacidade
permite. Observe que o `verum_lsp` lê sua configuração a partir de
`initializationOptions` e `workspace/didChangeConfiguration` do LSP, e não de
uma seção `[lsp]` em `verum.toml`.

### Sobrescritas no lado do editor (VS Code) {#editor-side-overrides-vs-code}

A extensão do VS Code contribui com estas configurações `verum.*` em
`settings.json` e encaminha suas chaves voltadas ao servidor na inicialização
e em alterações de configuração ao vivo:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Esquema do VS Code vs. opções completas de inicialização do LSP"}
`verum.lsp.smtTimeout` é encaminhado como `smtTimeout` (que `verum lsp` aceita
junto com `verificationTimeout`). As chaves adicionais do lado do servidor
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` e
`libraryRoots` são aceitas diretamente por `verum lsp` via
`initializationOptions` do LSP (por exemplo, no Neovim ou em clientes LSP
personalizados) em vez de serem declaradas como configurações no manifesto da
extensão do VS Code.
:::

### Métodos JSON-RPC personalizados `verum/*` — arquitetura {#custom-verum-json-rpc-methods-architecture}

Os métodos `verum/*` suportados estão listados em
[Extensões LSP personalizadas](#custom-lsp-extensions). Seu caminho de chamada é:

1. O cliente envia `verum/validateRefinement` (ou similar) pelo transporte
   stdio / TCP / pipe.
2. O roteador LSP despacha para o método assíncrono `handle_*` correspondente,
   registrado por meio da cadeia padrão de métodos personalizados.
3. Os manipuladores de refinamento capturam o documento aberto e analisam esse
   código-fonte exato. A validação envia o trabalho SMT para uma thread dedicada
   `verum-smt-worker`. Uma resposta é recusada se o documento tiver sido
   alterado, fechado ou reaberto durante a análise.
4. A thread worker possui exclusivamente o contexto do adaptador de resolvedor;
   ela retorna `SmtCheckResult` por meio de um `tokio.sync.oneshot`. Apenas tipos
   `Send` cruzam a fronteira do `await`.
5. `getEscapeAnalysis` e `getProfile` não tocam na camada SMT — eles são
   executados diretamente no contexto assíncrono do manipulador.

Superfícies complementares no lado do cliente:

- `verum.showEscapeAnalysis` (comando do VS Code) reposiciona o cursor e invoca
  `editor.action.showHover` — a caixa de hover já contém o markdown completo de
  CBGR retornado pelo servidor.
- Correções rápidas / promover para `&checked` também estão disponíveis por meio
  de `textDocument/codeAction` padrão, que o LSP já roteia.
- Os comandos da CLI `verum profile` / `verum verify --profile` continuam sendo
  os pontos de entrada não interativos.

## Integração com editores {#editor-integration}

### VS Code {#vs-code}

Instale [Verum para VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) pelo Marketplace ou execute o comando a seguir em um terminal. A extensão requer VS Code 1.150 ou posterior.

```bash
code --install-extension MaximSereda.verum-vscode
```

Recursos exclusivos da extensão do VS Code:

- Explorador de contraexemplos em linha.
- Code lens "Executar teste no cursor".
- Validação explícita de refinamento no cursor com resultados inconclusivos
  distintos.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### IDEs JetBrains {#jetbrains-ides}

Instale o plugin **Verum** pelo marketplace. Ele registra um cliente LSP
nativo e expõe as correções rápidas específicas do Verum no menu de intenções
do IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / qualquer editor com suporte a LSP {#kate-sublime-any-lsp-capable-editor}

Configuração genérica de LSP: comando `verum lsp`, marcador de raiz
`verum.toml`, tipo de arquivo `.vr`.

## Extensões LSP personalizadas {#custom-lsp-extensions}

Além do LSP 3.17 padrão, o servidor Verum roteia estes métodos JSON-RPC:

| Método | Finalidade |
|---|---|
| `verum/stdlibSource` | Retorna o código-fonte embutido da biblioteca padrão para uma URI de módulo `core.*` (usado para ir para definição na stdlib). |
| `verum/validateRefinement` | Valida o refinamento em uma posição do cursor; retorna `{ status, valid, diagnostics, performance_ms }` com contraexemplos e edições de correção rápida. |
| `verum/promoteToChecked` | Promove `&T` → `&checked T` com comentário de prova; retorna os `TextEdit`s a aplicar. |
| `verum/inferRefinement` | Infere o tipo de refinamento mais restrito para um símbolo a partir de seus usos; retorna `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis` | Relatório de análise de escape CBGR para o sigilo de referência sob o cursor; retorna `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile` | Retorna o resumo em cache de compilação / profiling de CBGR por documento usado pelo webview do painel. |
| `verum/documentSnapshot` | Retorna `verum-document-analysis/1` para um documento aberto (hash do fonte, versão, diagnósticos, declarações, contextos, mounts, diagnósticos de dependências). |
| `verum/documentEvidence` | Retorna evidências estruturadas de verificação e análise para um snapshot de documento aberto. |
| `verum/projectSnapshot` | Retorna `verum-project-analysis/1` entre documentos abertos e dependências-fonte (`coverage: "open-documents-and-source-dependencies"`), incluindo topologia de importação e metadados de biblioteca. |
| `verum/checkSnapshot` | Verifica um documento aberto (caminho aquecido) ou um rascunho alternativo transitório restaurando o buffer aberto ao retornar. |

Esses métodos são registrados por meio da cadeia de métodos personalizados do
serviço LSP. A sessão do adaptador SMT que conduz os métodos de refinamento é
executada em uma thread dedicada do sistema operacional (`verum-smt-worker`)
isolada do runtime assíncrono, de modo que os futures que cruzam o limite
`Send` nunca capturem tipos de vinculação de adaptador que não implementam
`Send`.

## Revisões de análise e resultados de verificação {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` aceita `{ textDocument: { uri }, version }` e retorna
`verum-document-analysis/1`: o hash exato do fonte, a versão, diagnósticos do
compilador, intervalos de declarações, requisitos de contexto e mounts. Uma
versão incompatível é recusada com `ContentModified`. `verum/documentEvidence`
inspeciona evidências estruturadas para um snapshot de documento aberto, e
`verum/checkSnapshot` verifica o buffer aberto aquecido ou um rascunho
transitório restaurando o buffer aberto na saída. `verum/projectSnapshot`
retorna `verum-project-analysis/1` entre documentos abertos e dependências-fonte
com `coverage: "open-documents-and-source-dependencies"`; não é uma prova de
todo o projeto. O [Studio](./studio.md) e a
[extensão do VS Code](./vscode-extension.md) consomem essas projeções
compartilhadas.

Os métodos de refinamento usam campos em snake_case: `text_document`,
`include_proof`, `inferred_type` e `performance_ms`. O documento precisa estar
aberto na sessão LSP. `verum/validateRefinement` relata um destes valores:

| Status | Significado |
|--------|-------------|
| `valid` | A obrigação de refinamento selecionada foi descarregada. |
| `invalid` | Um contraexemplo foi encontrado para essa obrigação. |
| `unknown` | A validação estava desativada, sem suporte pelo worker selecionado, expirou por tempo limite ou foi inconclusiva. |
| `not_applicable` | Nenhuma obrigação de refinamento suportada foi encontrada no cursor. |

O campo de compatibilidade `valid` é verdadeiro apenas para o status `valid`.
Uma obrigação ausente, um resultado ausente ou um tempo limite expirado nunca
devem ser apresentados como uma prova. Os caches de validação são vinculados ao
conteúdo-fonte, à posição do cursor, ao modo e à configuração. Resultados
inconclusivos não são armazenados em cache. Definir `verificationEngine` como
`"disabled"` produz `unknown` em vez de afirmar validade. Essa operação no
cursor não estabelece correção de toda a função ou de todo o projeto; use os
comandos de verificação para essas obrigações.

## Desempenho {#performance}

O servidor de linguagem combina três mecanismos incrementais para manter a
edição responsiva em workspaces grandes:

- **Impressão digital de interface separando declarações e corpos**: Cada módulo
  computa um hash insensível a spans de suas declarações exportadas
  separadamente dos corpos de funções. Edições apenas no corpo em uma
  dependência reutilizam resultados de verificação de tipos em cache para
  consumidores inalterados e atualizam spans de definição no local sem
  reverificar os tipos dos módulos dependentes; alterações de assinatura ou
  exportação reverificam os consumidores afetados.
- **Worker de verificação preguiçoso**: A thread dedicada do worker de
  verificação em segundo plano é iniciada de forma preguiçosa na primeira
  requisição de validação de refinamento, em vez de na inicialização do
  servidor, mantendo baixo o tempo de partida a frio para edição comum.
  Consultas de refinamento respeitam prazos por chamada e reutilizam resultados
  em cache quando o código-fonte e as configurações são idênticos; um estouro
  de prazo nunca conta como sucesso de verificação.
- **`CoreMetadataIndex` fragmentado em `VRMETA2`**: Metadados de tipos da
  biblioteca padrão são carregados de um arquivo auxiliar (sidecar) `VRMETA2`
  fragmentado que decodifica apenas o diretório de módulos antecipadamente
  (zero-copy para metadados de release embutidos) e decodifica fragmentos
  individuais de módulos da stdlib sob demanda à medida que as importações os
  referenciam.

## Registro de logs e diagnósticos {#logging-and-diagnostics}

Como `stdout` e `stderr` transportam o fluxo JSON-RPC do LSP no modo stdio,
`verum lsp` anexa logs de rastreamento do servidor em `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

Você também pode definir o nível de rastreamento do LSP no editor como
`"verbose"` para inspecionar as mensagens JSON-RPC, a temporização das
requisições, as taxas de acerto do cache e as decisões do worker de verificação
diretamente no painel de saída do seu editor.

## Robustez contra entradas adversárias {#robustness-against-adversarial-input}

O LSP é executado no processo do editor ou como um subprocesso de servidor de
longa duração; um pânico em qualquer manipulador de requisição derruba a conexão
do servidor de linguagem e força uma reinicialização manual. O LSP do Verum
mantém um contrato rígido de **nenhum pânico em qualquer entrada**: todo ponto
de entrada que ingere texto arbitrário de documento e uma posição de cursor
deve terminar sem falhar, mesmo diante de:

- **Cursores UTF-8 multibyte** — acentos combinantes (`U+0301`), pontos de
  código de plano suplementar de 4 bytes (`U+1F980`), identificadores CJK
  (`测试`, `函数`), letras gregas / cirílicas / hebraicas / árabes em posição
  de identificador ou comentário. A posição do cursor transportada pelo LSP pode
  cair dentro de uma sequência multibyte (arredondamento de coluna UTF-16 ↔
  UTF-8); o servidor ajusta para o limite de caractere imediatamente anterior em
  vez de entrar em pânico na fatia.
- **Delimitadores desbalanceados** (por ex., `((((((`, `}}}}}}`,
  `({[<({[<({[<` intercalados).
- **Tokens truncados** — toda palavra-chave e forma estrutural cortada no meio
  da palavra.
- **Entradas estruturais patológicas** — genéricos aninhados com profundidade
  256, `match` com 1000 braços, cadeia de métodos de 1000 passos, 256 atributos
  `@inline` empilhados, documentos com uma linha de 64 KB ou com 100 mil
  linhas em branco.
- **Sequências de escape malformadas** em literais de string e de caractere,
  incluindo formas não terminadas.
- **Bytes NUL** no meio do código-fonte.

As primitivas de texto seguras para UTF-8 do servidor residem em
`verum_common::text_utf8` e são compartilhadas entre LSP, REPL, diagnósticos e
o desmontador de bytecode:

- `clamp_to_char_boundary(text, byte_offset)` — arredonda um deslocamento em
  bytes PARA BAIXO até o limite de caractere imediatamente anterior.
- `safe_prefix(text, byte_offset)` — substituição segura para UTF-8 de
  `&text[..n]`.
- `truncate_chars(text, max_chars)` — truncamento por contagem de caracteres
  (para trechos de pré-visualização em diagnósticos).
- `find_word_bounds(text, byte_offset, is_word_char)` — retorna os limites de
  início/fim de palavra em bytes nos limites de caractere; usado por
  `prepare_rename`, `word_at_position`, `complete_at_position`.

As primitivas não realizam alocações no caminho crítico, usam apenas stdlib
(`is_char_boundary` / `char_indices`) e executam em `O(prefix-length)` — o
mesmo limite assintótico que o código ad-hoc com falhas que elas substituem.

## Veja também {#see-also}

- **[CLI](/pt-br/docs/tooling/cli)** — subcomando `verum lsp`.
- **[Studio](/pt-br/docs/tooling/studio)** — workspace gráfico que usa o mesmo serviço de linguagem.
- **[REPL](/pt-br/docs/tooling/repl)** — modo interativo orientado a linhas.
- **[Instalação](/pt-br/docs/getting-started/installation)** — configuração de
  editores.

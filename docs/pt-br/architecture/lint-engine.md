---
sidebar_position: 19
title: Motor de lint
description: "Como o verum lint combina um motor de varredura textual tolerante a erros de análise sintática e um motor de passagens sobre a AST do verum_fast_parser com regras personalizadas declarativas e cache por resumo criptográfico de arquivo."
locale: "pt-br"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/pt-br/docs/architecture/lint-engine"
---

# Arquitetura do motor de lint {#lint-engine-architecture}

O `verum lint` distribui **dois motores cooperantes** no mesmo binário,
ambos invocados a partir de `commands::lint::lint_file`:

1. **Motor de varredura textual** — rápido, baseado em linhas e de baixo custo. Captura a
   classe de "rustismos" (`Box::new`, `Vec`, `String`, …) e qualquer regra
   cuja evidência seja um formato de expressão regular. Implementado diretamente no
   módulo `lint`.
2. **Motor de AST** — analisa sintaticamente o arquivo diretamente para a AST do compilador
   (`verum_ast::Module`) via `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), e então percorre o `Module` resultante
   com o trait de produção `verum_ast::Visitor`. Utilizado por
   toda regra que precisa de conhecimento estrutural: predicados de refinamento,
   listas de atributos, cláusulas `using [...]`, caminhos de montagem e assinaturas de
   tipos. Implementado no módulo `lint_engine`.

   Árvores sintáticas sem perdas do tipo red-green (`verum_parser` / `verum_syntax`)
   são exclusivas de IDE/LSP (`verum_lsp`) e não são usadas pelo `verum lint` nem
   pelo pipeline do compilador.

Os motores são ortogonais — regras de varredura textual não possuem AST, e regras de AST
não possuem visão textual. Cada um executa de forma independente por arquivo e mescla
os diagnósticos em uma única lista de ocorrências filtrada por
`LintConfig::effective_level`.

## Início rápido {#quick-start}

Execute uma função refinada compacta que passa tanto pela passagem sintática rápida de lint quanto pela passagem semântica de lint de refinamento e CBGR:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Por que dois motores {#why-two-engines}

A varredura textual é boa para:

- correspondência de padrões contra uma expressão regular (`\.unwrap\(\)`),
- velocidade (sem análise sintática — passagem única, baseada em linhas),
- funcionar em arquivos que ainda não analisam sintaticamente (estado intermediário de edição no IDE).

A AST é boa para:

- introspecção de atributos (`@verify` está presente? `@hot` está presente?),
- inspeção de formato de tipos (`TypeKind::Refined { predicate, .. }`),
- conhecer o *escopo de vinculação* de um nome (importações usadas vs. não usadas,
  detecção de sombreamento, resolução de `it` em predicados de refinamento),
- imunidade a falsos positivos (um `TODO` em um literal de texto *não* é um
  comentário TODO na AST).

Um motor unificado que fizesse ambos com capacidade total ou reconstruiria um
varredor textual tolerante a erros de análise (a escolha do clippy — e o clippy vive
dentro do rustc) ou perderia a resiliência da varredura textual. A divisão em dois motores
do Verum mantém cada um no seu melhor.

## A interface de passagem de lint {#the-lint-pass-interface}

Cada regra de AST é uma *passagem*. Uma passagem é uma pequena unidade que expõe
cinco informações sobre si mesma além de um único ponto de entrada que a executa:

| Item            | Papel |
|-----------------|------|
| `name`          | Identificador estável referenciado pela configuração `[lint]`. |
| `description`   | Resumo de uma linha voltado ao usuário, exibido por `verum lint --explain`. |
| `default_level` | A severidade que a passagem emite quando o usuário não a sobrescreveu. |
| `category`      | Categoria usada por predefinições (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Executa a passagem contra um contexto por arquivo e retorna seus achados brutos. |

O conjunto de passagens é um **registro estático**: o motor embarca
todas as passagens disponíveis em tempo de compilação e não há carregador de
plugins. Adicionar uma regra significa anexar uma entrada ao registro
e um descritor à tabela de regras — sem script de compilação e sem
macro de registro.

As passagens são tipicamente sem estado — o estado por chamada vive dentro de um
visitante novo que a passagem constrói dentro de `check`. O
visitante é o visitante de AST de produção exportado por `verum_ast`;
o motor de lint não mantém um caminhante paralelo. Novas passagens
sobrescrevem apenas os métodos de visita relevantes à sua preocupação; todo
outro nó é percorrido por padrão.

## O contexto de lint {#the-lint-context}

Cada passagem recebe um contexto por arquivo com três campos:

| Campo    | Papel |
|----------|------|
| `file`   | O caminho sendo verificado, usado para localização do diagnóstico. |
| `source` | O texto-fonte original, usado por passagens que precisam de consultas em nível de byte. |
| `module` | A AST já analisada sintaticamente. |

As passagens sempre veem o módulo **já analisado sintaticamente** — E/S de arquivo e
análise sintática acontecem uma vez por arquivo, não uma vez por passagem. Adicionar novas
passagens tem custo essencialmente nulo.

## Span → (linha, coluna) {#span-line-column}

Os spans do Verum são intervalos de bytes. Os diagnósticos de lint precisam de `(linha,
coluna)` para os editores, portanto o motor fornece um auxiliar que percorre
o código-fonte uma vez por chamada (linear no tamanho do arquivo). Para a cardinalidade típica
de lint — dezenas de ocorrências por arquivo — esse custo é desprezível.

## Integração dos motores {#engine-integration}

`lint_file` executa os dois motores em sequência:

1. **Lê** o arquivo uma vez.
2. **Regras de varredura textual** executam sobre o texto bruto, usando um descritor leve
   baseado em linhas produzido por uma única passagem sobre o código-fonte. Esse
   estágio é tolerante a falhas de análise sintática e sempre dispara.
3. **Passagens de AST** executam somente se o arquivo for analisado sintaticamente sem erros. O
   módulo analisado é compartilhado com todas as passagens por meio do contexto de
   lint.
4. **Agrega** a lista de ocorrências resultante e a retorna ao
   chamador.

Se a análise sintática falhar, as passagens de AST simplesmente não disparam — os achados da
varredura textual ainda são relatados. Isso confere ao linter a mesma
robustez que um IDE espera de um arquivo digitado pela metade.

## Resolução de severidade {#severity-resolution}

Ambos os motores emitem ocorrências no nível *padrão* de cada regra.
A filtragem ocorre **após** a coleta: para cada ocorrência bruta, o
nível efetivo é calculado percorrendo a pilha de precedência e
emitindo a ocorrência no nível resolvido ou descartando-a
quando a regra está configurada como desativada.

A pilha de precedência está documentada em
[configuração de lint → pilha de precedência](/pt-br/docs/reference/lint-configuration#precedence-stack):
`severity_map` → predefinição → desativado / negado / permitido /
avisado → padrão.

## Lições aproveitadas {#lessons-borrowed}

| Origem | O que adotamos |
|--------|--------------|
| **rustc / clippy** (LateLintPass) | O idioma de "passagem percorre a AST" e o padrão de visitante com travessia padrão. Divergimos por não ter equivalente à MIR — cada passagem é de estágio único na AST. |
| **scalafix** (descoberta de regras) | Modelo de registro estático em vez de um carregador de plugins. Adicionar uma regra = anexar à fatia; sem script de compilação, sem macro de registro. |
| **biome / oxc** (JS/TS) | Agregação de resultados — passagens emitem valores brutos, o motor filtra por severidade a jusante. Consistente com nosso curto-circuito `LintLevel::Off`. |
| **golangci-lint** | A noção de *executar múltiplos linters com estado de arquivo compartilhado*. Nossa divisão em dois motores reflete isso; cada passagem compartilha o `Module` analisado em vez de reanalisar por regra. |

## Adicionando uma nova regra {#adding-a-new-rule}

1. Adicione uma struct com uma implementação de `LintPass` no
   módulo `lint_engine`.
2. Adicione uma entrada `LintRule { name, level, description, category }` na
   constante `LINT_RULES` em `lint.rs` para que `--list-rules`,
   `--explain` e `--validate-config` a enxerguem.
3. Adicione a struct à fatia `PASSES` em `lint_engine::passes()`.
4. Documente-a em [regras de lint → categoria](/pt-br/docs/reference/lint-rules).

É só isso — nenhum outro arquivo é tocado. A CLI, os formatadores JSON / GitHub Actions
e o encanamento de `severity_map` / predefinições / `--validate-config`
passam a funcionar automaticamente.

## Regras de AST escritas pelo usuário {#user-authored-ast-rules}

Passagens embutidas não são a única maneira de adicionar lints estruturais —
`[[lint.custom]]` aceita um bloco `[lint.custom.ast_match]` que
descreve um formato de AST declarativamente. A passagem `CustomAstRulesPass` lê
cada regra do usuário a partir do `LintConfig` carregado e executa um pequeno `Visitor`
contra o módulo analisado por arquivo.

Por que uma única passagem para *todas* as regras de AST do usuário em vez de uma passagem por
regra:

- Os nomes das regras do usuário vivem em `LintConfig`, não no registro estático `PASSES`
  — eles são descobertos em tempo de execução, não em tempo de compilação.
- O comparador de cada regra do usuário é um de quatro formatos fixos — não há
  lógica fornecida pelo usuário, apenas dados. Portanto, uma passagem + um `match` sobre
  `spec.kind` cobre todos eles.
- Um visitante por arquivo, com todas as regras dobradas nele, mantém a AST percorrida
  exatamente uma vez, independentemente de quantas regras do usuário estejam definidas.

Regras de AST do usuário suportam exatamente quatro valores de `kind`, cada um
correspondendo a um formato bem definido de AST:

| `kind`         | Corresponde a |
|----------------|-----------------|
| `method_call`  | Expressões de chamada de método (`receiver.name(args)`). |
| `call`         | Expressões de chamada de função. |
| `attribute`    | Atributos anexados a itens no nível de módulo. |
| `unsafe_block` | Blocos de expressão `unsafe { ... }`. |

Regras do usuário são dados, não código: o comparador é um dos quatro
formatos acima e o motor despacha puramente com base no campo
`kind`. O diagnóstico de cada regra do usuário é marcado com o `name`
configurado da regra, capturado automaticamente por todo formatador a jusante.

Regras do usuário participam gratuitamente de todos os recursos a jusante:
`[lint.severity]`, sobrescritas por arquivo, atributos `@allow(...)`,
filtragem por `--severity`, `--format sarif|tap|json|github-actions`.

## Cache por resumo criptográfico de arquivo {#per-file-digest-cache}

Como os diagnósticos de lint são determinísticos para um dado `(source, LintConfig,
verum_cli version)`, o linter persiste resultados por arquivo em
`target/lint-cache/<config-hash>/<source-hash>.json` junto a um `index.json` de nível
superior (implementado em `commands::lint_cache`). Qualquer alteração nas
configurações `[lint]`, predefinições, regras personalizadas ou na versão de `verum_cli`
produz um novo diretório `<config-hash>`; chaves por arquivo dobram tanto o
caminho do arquivo quanto os bytes do código-fonte para que regras sensíveis ao caminho
invalidem com precisão.

Veja **[compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
para os diretórios separados de cache de compilação e verificação.

## Contrato de desempenho {#performance-contract}

O linter foi projetado em torno de orçamentos de latência previsíveis tanto
para execuções interativas em um único arquivo quanto para varreduras
paralelas de repositórios:

| Cenário | Meta | Perfil de custo |
|---------|------|-----------------|
| Arquivo único (~1.000 linhas, todas as regras ativadas) | `< 5 ms` | Leitura única do código-fonte, uma passagem pelas linhas e um percurso compartilhado da AST entre todas as passagens registradas |
| Varredura a frio de repositório com 100 arquivos (8 threads) | `< 500 ms` | Trabalho por arquivo distribuído entre threads trabalhadoras sem estado mutável de AST compartilhado |
| Varredura com cache aquecido de repositório com 100 arquivos (8 threads) | `< 50 ms` | Servida a partir de `target/lint-cache/` após verificações de digest de configuração e código-fonte |
| Escalonamento paralelo multiarquivo (200 arquivos) | aceleração `>= 1.5x` sobre execução sequencial | Escalonamento linear com a contagem de arquivos, protegendo contra varreduras quadráticas acidentais |

A CI testa continuamente a regressão desses orçamentos em cargas de trabalho
de arquivo único e multiarquivo para que regressões `O(n²)` acidentais
falhem antes do lançamento.

## Veja também {#see-also}

- **[Referência → Regras de lint](/pt-br/docs/reference/lint-rules)** — cada regra que o linter verifica atualmente.
- **[Referência → Configuração de lint](/pt-br/docs/reference/lint-configuration)** — o esquema `[lint]`.
- módulo `lint_engine` — o código-fonte do motor de AST.
- módulo `lint` — motor de varredura textual + `LintConfig` + predefinições.

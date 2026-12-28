---
sidebar_position: 4
title: Comparações
description: "Como o Verum se posiciona em relação a Rust, OCaml, Swift, Idris, Dafny e F*."
locale: "pt-br"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/pt-br/docs/foundations/comparisons"
---

# Como o Verum se compara {#how-verum-compares}

Um posicionamento em relação às linguagens das quais o Verum toma ideias
emprestadas e cujos usuários o Verum tem maior probabilidade de atrair. As
posições são honestas: quando uma linguagem concorrente é a escolha certa
para uma tarefa, esta página diz isso abertamente.

## Início rápido {#quick-start}

Veja a combinação distinta do Verum — tipos semânticos, restrições de refinamento e injeção de dependência explícita com `using [...]` — em execução em um programa curto:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Seletor rápido: qual linguagem para qual carga de trabalho {#which-language-for-which-workload}

| Carga de trabalho | Melhor escolha | Por quê |
|---|---|---|
| Serviços de sistemas verificados, APIs, analisadores sintáticos, motores de banco/cripto sem anotações de tempo de vida | **Verum** | LLVM AOT nativo + segurança CBGR + refinamentos de primeira classe, contextos e verificação SMT gradual |
| Código de tempo real rígido / kernel que exija um ecossistema maduro com borrow checker hoje | **Rust** | Ecossistema `crates.io` maduro e cadeia de ferramentas com borrow checker testado em batalha |
| Aplicativos para plataformas Apple e frameworks de UI | **Swift** | Integração nativa com Cocoa/SwiftUI e ferramentas do SDK da Apple |
| Matemática pura verificada por máquina e prova interativa de teoremas em primeiro lugar | **Lean 4 / Idris 2 / F\*** | Ecossistemas dedicados a assistentes de prova e bibliotecas de táticas |
| Ensino ou verificação isolada de algoritmos sem E/S nativa de sistemas | **Dafny** | Linguagem leve voltada à verificação, direcionada a runtimes gerenciados |

## Tabela resumo (TL;DR) {#tl-dr-table}

| Recurso / Preocupação                | Verum              | Rust          | Swift             | OCaml            | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|--------------------|---------------|-------------------|------------------|--------------|--------------|--------------|-------------|
| Tipos de refinamento                 | primeira classe    | não           | não               | não              | via TH/LH    | não          | sim          | sim         |
| Tipos dependentes                    | Σ/Π; caminhos†     | const generics| não               | GADTs            | kinds promovidos / famílias de tipos | sim | limitado | sim      |
| Orientado por SMT                    | sim (roteado)      | via kani      | não               | não              | LH (externo) | não          | sim          | sim         |
| Posse / empréstimo                   | três níveis + CBGR | borrow-ck     | ARC               | não              | não          | linear opc.  | GC           | F\*→C       |
| Tempos de vida nas assinaturas       | não                | sim           | não               | não              | não          | não          | não          | não         |
| Efeitos colaterais / dependências na assinatura | contextos (`using`) + `throws` + propriedades computacionais inferidas (sem efeitos algébricos) | não* | throws | efeitos (OCaml 5) | IO / tipos de efeito | efeitos | especificações | efeitos |
| Async de primeira classe             | sim                | sim           | sim               | sim (OCaml 5)    | IO           | não          | não          | não         |
| Concorrência estruturada (nursery)   | nativo             | crate tokio   | task groups       | lwt / eio        | stm          | não          | não          | não         |
| Atenuação baseada em capacidades     | nativo             | não           | não               | não              | não          | não          | não          | não         |
| Nomes da stdlib semanticamente honestos | sim             | `Vec` etc.    | `Array` etc.      | `list` / `array` | `[]`         | `List`       | `seq` etc.   | `list`      |
| Palavras-chave reservadas            | 3 centrais (54 não vinculáveis em posição de ligação)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Literais marcados (`sql#`, `rx#`)    | 40+ nativos§       | não           | não               | não              | TH           | não          | não          | não         |
| Padrão de custo zero para segurança  | nível 1 automático | debug_assert  | elisão de ARC     | —                | —            | linear opc.  | —            | —           |
| Binário nativo via LLVM              | sim                | sim           | sim               | sim (flambda)    | GHC→LLVM     | backend LLVM | —            | extração→C  |
| Certificados de prova                | sim (estrat. cert) | não           | não               | não              | LH (externo) | sim          | não          | sim         |
| HoTT cúbica / caminhos               | fragmento CoreTerm†| não           | não               | não              | não          | não          | não          | não         |

\* O Rust sinaliza async via `async fn` e pureza via `const fn`, mas
não possui uma anotação de *efeito* de primeira classe que cubra E/S,
estado etc.

† O `CoreTerm` mais amplo do Verum representa operações cúbicas/de caminhos.
O cálculo mínimo `.vproof` dá suporte a Π/Σ e ao seu fragmento de tipo
identidade; ele não verifica derivações cúbicas arbitrárias. A elaboração
de código-fonte, a exportação de provas e a cobertura de execução devem ser
avaliadas separadamente. Veja a
[referência de fronteira do núcleo](../architecture/trusted-kernel.md).

‡ Apenas 3 palavras-chave (`let`, `fn`, `is`) são centrais reservadas em todo
lugar, mas o analisador sintático rejeita 54 tokens de palavra-chave em posições
de vinculação de variáveis. Veja
[Referência de palavras-chave](/pt-br/docs/reference/keywords).

§ A tabela ativa de literais compostos (`LiteralKind::Composite`) mapeia 70
grafias de tags para 43 tipos de destino distintos, dos quais 16 atualmente
possuem declarações em `core/`; veja o aviso em
[Verum vs Rust](#verum-vs-rust).

---

## Verum vs Rust {#verum-vs-rust}

**DNA compartilhado**: foco em sistemas, tipagem forte, sem pausas de GC,
posse (ownership), abstrações de custo zero, geração de código via LLVM.

### Onde o Verum difere {#where-verum-differs}

**Tipos de refinamento são de primeira classe.** `Int { self > 0 }` é um
tipo, não um newtype verificado em tempo de execução. Os equivalentes mais
próximos no Rust são `typed-builder`, `assert!` em tempo de execução ou
ferramentas externas como
[`kani`](https://model-checking.github.io/kani/) e
[`creusot`](https://github.com/creusot-rs/creusot).

**Tipos dependentes.** `type SizedVec is n: Int, data: [Int; n];` expressa
"comprimento `n`, carga útil de exatamente `n` valores `Int`" — o compilador
consegue provar que os acessos por índice são seguros. O Rust possui const
generics com restrições significativas (sem tipos de retorno dependentes,
sem interação com refinamentos).

**Verificação baseada em SMT como fase do compilador.** O Verum integra um
backend SMT como uma fase de compilação de primeira classe; `@verify(formal)`
faz parte da gramática, não é um gancho para ferramenta externa. (A
implementação despacha obrigações para adaptadores de resolvedores por trás
de um roteador de capacidades.) No Rust, a verificação baseada em SMT vive em
ferramentas externas que reanalisam o código-fonte.

**Referências em três níveis.** O Verum tem `&T` (gerenciada, verificada por
CBGR, orçamento de projeto `< 15 ns`), `&checked T` (provada pelo compilador, 0 ns),
`&unsafe T` (provada pelo programador, 0 ns). O Rust tem `&T` (verificada
pelo borrow checker, 0 ns) e `unsafe` (provada pelo programador). O nível
único do Rust é mais restritivo no nível do código-fonte — o CBGR admite
padrões que o borrow checker do Rust rejeita. O nível único do Rust também
é mais simples.

**Sem tempos de vida nas assinaturas.** O contador de geração do CBGR
absorve a maior parte do que os tempos de vida codificam.
`fn head<T>(xs: &List<T>) -> &T` — sem `'a`. Isso simplifica as assinaturas
e torna o código genérico de ordem superior substancialmente mais fácil de
escrever. O custo: a verificação de CBGR em tempo de execução (nível 0).

**Nomes da biblioteca padrão semanticamente honestos.** `List`, `Text`,
`Map` — não `Vec`, `String`, `HashMap`. Veja
[Honestidade Semântica](/pt-br/docs/foundations/semantic-honesty).

**Macros com prefixo `@`, sem sufixo `!`.** `@derive(Clone)` substitui
`#[derive(Clone)]`. `print("x")` é uma função comum. `f"{x}"` é um
literal, não uma macro. Veja
[Metaprogramação](/pt-br/docs/language/meta/overview).

**Contextos explícitos.** `using [Database, Logger]` substitui estado
ambiente, variáveis locais de thread e globais com `once_cell`. Veja
[Sistema de Contextos](/pt-br/docs/language/context-system).

**Tipos de capacidade.** `Database with [Read]` é um subtipo de `Database`
— uma função que precisa apenas de acesso de leitura não pode realizar
escritas, provado no nível de tipos. Não há equivalente em Rust.

**Literais marcados integrados à linguagem, não enxertados.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
são analisados lexicamente e tipados pelo próprio compilador; os
equivalentes mais próximos do Rust são macros externas e validação orientada
por `proc-macro`, por crate.

:::warning{title="A maioria deles ainda não produz um valor utilizável"}

No caminho ativo `LiteralKind::Composite`, o compilador reconhece 70 grafias
de tags mapeando para 43 tipos distintos, e **16 desses tipos existem em
`core/` — 27 não existem**. `d#"2026-04-17"` tipa como `DateTime` e
`url#"..."` tipa como `Uri`, nenhum dos quais `core/` declara, portanto nada
pode ser chamado neles; `sql#"..."` tipa como `SqlQuery`, igualmente ausente.
Entre as tags com tipos de suporte, `sh#"..."` (`sh`/`shell`/`bash`) é
convertida diretamente para `ShellCommand.new(...)` com escape de argumentos,
enquanto a maioria das outras tags ainda armazena texto simples em tempo de
execução — com consequências documentadas em
[cookbook/regex](/pt-br/docs/cookbook/regex).

Três das cinco formas nomeadas neste parágrafo estão nesse grupo de tipos
ausentes. Confira qualquer uma delas da mesma maneira — a resposta é o teste
completo:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

O primeiro não imprime nada e o segundo imprime uma declaração. A contagem
acima é real e a análise léxica é real; o valor tipado ao final dela, na
maior parte das vezes, não é.
:::

### Quando o Rust é a escolha certa {#when-rust-is-the-right-call}

- Você precisa do ecossistema crates.io hoje.
- Você está fazendo `no_std` embarcado, onde o Rust tem uma trajetória
  madura.
- Sua equipe já está profundamente imersa em Rust e o projeto não se
  beneficiará significativamente de tipos de refinamento.
- Você quer um sistema de tipos mais simples que ainda capture bugs de
  posse.

---

## Verum vs Swift {#verum-vs-swift}

**DNA compartilhado**: contagem de referências estilo ARC disponível
(`Shared<T>`), cláusulas `throws` em funções, casamento de padrões
(pattern matching), protocolos.

### Onde o Verum difere {#where-verum-differs-1}

- **Referências em três níveis vs ARC uniforme.** O nível 0 do Verum é
  CBGR (não ARC); `Shared<T>` existe, mas é opcional (opt-in).
- **Tipos de refinamento.** O Swift não possui.
- **Abstração de tipos e dependência.** O `some P` do Swift oculta um tipo
  concreto preservando sua identidade; `any P` é um contêiner existencial
  cujo tipo subjacente pode variar. Nenhum dos dois deve ser confundido com
  os construtos Π/Σ indexados por valor do Verum. São mecanismos
  diferentes, não uma hierarquia de força. Veja [tipos opacos e em caixa de protocolos do Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Verificação SMT.** O Swift não possui.
- **Biblioteca padrão semanticamente honesta.** `Array`, `String`,
  `Dictionary` do Swift são mais próximos de honestidade operacional.
- **3 palavras-chave centrais reservadas.** O Swift tem 70+; o Verum reserva 3
  palavras-chave centrais (`let`, `fn`, `is`), enquanto 54 tokens de
  palavra-chave não são vinculáveis em posição de ligação de variável (veja
  [Referência de palavras-chave](/pt-br/docs/reference/keywords)).

### Quando o Swift é a escolha certa {#when-swift-is-the-right-call}

- Desenvolvimento para iOS / macOS.
- Você quer a previsibilidade do ARC e o ecossistema da Apple.

---

## Verum vs OCaml {#verum-vs-ocaml}

**DNA compartilhado**: estrutura sintática da família ML, variantes com
casamento de padrões, inferência de tipos, compilação rápida,
expressividade funcional em primeiro lugar.

### Onde o Verum difere {#where-verum-differs-2}

- **Posse e referências.** O OCaml tem um GC uniforme; o Verum tem três
  níveis de referência sem GC.
- **Tipos de refinamento.** O OCaml não possui.
- **Tipos dependentes.** O OCaml tem GADTs, mas não tipos Σ/Π/de caminho.
- **Efeitos algébricos vs contextos.** O OCaml 5 tem efeitos algébricos com manipuladores
  retomáveis (resumable handlers) e troca de pilha baseada em fibras. O
  Verum tem **contextos baseados em capacidades** (`using [...]`) além de
  `throws` explícito — uma alternativa deliberadamente mais leve. Contextos
  são despacho via vtable em armazenamento local da tarefa (~5–30 ns); eles
  não suportam `resume`, mas também não pagam o custo da operação de efeito
  em cada chamada. O compromisso é explicado em detalhes em
  [Linguagem → Sistema de contextos → O que contextos *não* são](/pt-br/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Concorrência.** O Verum traz concorrência estruturada (`nursery`) e
  `select` nativamente; o OCaml depende das bibliotecas `eio` / `lwt`.
- **DSL de provas.** O OCaml não possui; o Verum integra teoremas e táticas.

### Quando o OCaml é a escolha certa {#when-ocaml-is-the-right-call}

- Você precisa do ciclo rápido de compilação para código nativo pelo qual
  o OCaml é famoso.
- Você quer efeitos algébricos como primitivas de biblioteca.
- Seu problema se decompõe de forma limpa sobre um GC; você não precisa de
  controle refinado de memória.

---

## Verum vs Haskell {#verum-vs-haskell}

**DNA compartilhado**: sistema de tipos forte e expressivo; inclinação à
pureza por padrão; classes de tipos (*protocolos* no Verum).

### Onde o Verum difere {#where-verum-differs-3}

- **Efeitos e dependências.** O `IO` do Haskell representa ações com
  sequenciamento explícito; o `using [...]` do Verum expõe capacidades de
  contexto necessárias. Acesso a dependências e composição de efeitos são
  contratos diferentes. Uma alegação de poder expressivo equivalente
  exigiria uma tradução definida preservando comportamento, efeitos e
  manipuladores; nenhuma é estabelecida aqui. Veja a [semântica de E/S do Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  e o [sistema de contextos do Verum](/pt-br/docs/language/context-system).
- **Avaliação preguiçosa (laziness).** O Haskell é preguiçoso por padrão.
  O Verum é estrito; estruturas de dados preguiçosas são opcionais (opt-in).
- **Modelo de memória.** O Haskell tem um GC. O Verum tem três níveis de
  referência.
- **SMT / verificação.** O Haskell depende do LiquidHaskell (um complemento);
  o Verum integra SMT como uma fase de primeira classe.
- **DSL de provas.** O Haskell não possui linguagem de provas integrada; o
  Verum tem teoremas e táticas.
- **Programação no nível de tipos.** O `DataKinds` do GHC promove tipos de
  dados adequados a kinds, e famílias de tipos oferecem suporte a funções
  no nível de tipos. O Verum expõe construtos de função dependente e par
  dependente; sua representação cúbica mais ampla tem os limites de
  fragmento descritos acima. Esses fatos por si sós não estabelecem
  nenhuma relação de contenção entre as linguagens completas. Veja
  [promoção de tipos de dados do GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Quando o Haskell é a escolha certa {#when-haskell-is-the-right-call}

- Sua equipe prospera em um mundo funcional preguiçoso.
- Você quer o ecossistema existente do Hackage.

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Esses sistemas compartilham tipos dependentes e a separação entre
construção de provas e verificação de provas. Seus cálculos, modelos de
execução e bibliotecas suportadas diferem; uma lista de verificação de
recursos não é um ranking de força matemática.

### A linha de base real do Lean {#lean-s-actual-baseline}

O Lean combina uma linguagem de programação com raciocínio formal. Seu
núcleo verifica termos explícitos, e existem implementações independentes
de verificadores em Rust e em Lean. Múltiplos verificadores são, portanto,
uma técnica de engenharia compartilhada, não uma vantagem exclusiva do
Verum.
[Referência do núcleo do Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

O Lean também dá suporte a definições executáveis `partial` e `unsafe` com
restrições explícitas sobre seu uso em provas. A recursão geral em código
de aplicação não exige que todo programa seja provado total.
[Referência de recursão do Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Para qualquer um dos sistemas, aceitar uma prova e estabelecer que seu
enunciado significa o que o autor pretendia são verificações separadas.
Axiomas importados e confiança na avaliação nativa também pertencem ao
perfil escolhido.
[Validando uma prova no Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### A direção concreta do Verum {#verum-s-concrete-direction}

O Verum visa conectar programação de sistemas, disciplina de
memória/referências, contratos e artefatos de prova em uma única plataforma
de linguagem. Seus pontos de extensão úteis são específicos:

| Mecanismo | Superfície atual | Fronteira exigida |
|---|---|---|
| Reprodução de termos de prova | Certificados fechados de Π/Σ/tipo identidade | Declarar o cálculo exato, o enunciado verificado e a ponte de código-fonte suportada |
| Múltiplas estratégias de verificação | Verificação direta e NbE, além de política de manifesto | Reter dependências compartilhadas e resultados incompletos |
| Inventários de fundamentos | Classificação de citações e verificações de conflitos conhecidos | A classificação não constrói uma interpretação nem prova consistência |
| Interoperabilidade de teorias | Exportação e atribuição de arcabouço | Separar andaimes de enunciados de derivações traduzidas |
| Verificação de aplicações | Contratos, roteamento de resolvedores e ferramental de execução | Identificar a confiança no resolvedor e obrigações de preservação em tempo de execução |

A [referência de fronteira do núcleo](../architecture/trusted-kernel.md)
especifica o que essas interfaces estabelecem. A
[ponte de código-fonte](../verification/knowledge-systems.md#source-to-goal-boundary)
recusa explicitamente formas de AST cujos tipos e escopos não consegue
traduzir fielmente; isso é separado de aceitar termos formais fornecidos
manualmente. A combinação delas é valiosa para a
[integração de sistemas de conhecimento](../verification/knowledge-systems.md):
premissas, evidências e comportamento executável podem ser mantidos
visíveis juntos. Isso não estabelece maior solidez (soundness),
fundamentos mais fortes, desempenho superior ou paridade completa de
recursos com outro provador.

### Escolhendo uma ferramenta {#choosing-a-tool}

Use o provador e as bibliotecas que já formalizam a matemática da qual seu
projeto depende. Avalie o Verum quando sua integração com linguagem de
aplicação e interfaces explícitas de verificação resolverem um problema
concreto de engenharia; verifique o backend e o fragmento de prova
relevantes na sua própria carga de trabalho. Nenhuma das escolhas exige
tratar o outro sistema como um limite teórico.

---

## Verum vs F\* {#verum-vs-f}

**DNA compartilhado**: tipos de refinamento, verificação orientada por SMT,
foco em verificação prática.

### Onde o Verum difere {#where-verum-differs-4}

- **Interfaces de automação.** O Verum expõe roteamento de resolvedores e
  modos de verificação. O F\* combina automação SMT com táticas programáveis
  em Meta-F\*; a seleção de resolvedores por si só não classifica o poder
  de prova deles. Compare os objetivos suportados, as evidências retidas e
  as fronteiras de confiança. Veja
  [táticas do F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Integração com sistemas.** O Verum desenvolve seu modelo de referências
  em três níveis dentro da plataforma da linguagem. O F\* possui várias
  rotas de extração e recursos verificados de programação imperativa,
  incluindo Pulse para código concorrente. Suas garantias de memória e
  concorrência dependem do fragmento de código-fonte e do caminho de
  extração selecionados, e não simplesmente da linguagem de saída.
- **Representação cúbica.** O `CoreTerm` mais amplo do Verum contém
  operações cúbicas. Essa é uma superfície de extensão concreta; não é uma
  alegação de que provas arbitrárias de HoTT cúbica sejam aceitas pelo seu
  verificador mínimo ou traduzidas por todos os backends.
- **Ferramental.** O Verum fornece um LSP e ferramentas interativas. O F\*
  dá suporte tanto ao Emacs quanto ao VS Code, incluindo desenvolvimento
  interativo incremental. Avalie diretamente o editor e o fluxo de trabalho
  relevantes. A
  [visão geral oficial do F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  descreve suporte a editores, extração e Pulse.

### Quando o F\* é a escolha certa {#when-f-is-the-right-call}

- Você está escrevendo código de sistemas direcionado a Low\* (criptografia,
  pilhas de rede) e a biblioteca padrão e as provas existentes do F\* são
  fundamentais.
- Você já está profundamente inserido no ecossistema F\*.

---

## Verum vs Dafny {#verum-vs-dafny}

**DNA compartilhado**: tipos de refinamento, verificação orientada por SMT,
verificação voltada ao desenvolvedor.

### Onde o Verum difere {#where-verum-differs-5}

- **Integração com o runtime.** O Dafny usa seu backend de compilação
  selecionado; o Verum desenvolve um runtime com referências em três
  níveis. Compare contratos concretos de alocação e verificação para a
  carga de trabalho alvo.
- **Coleções.** As sequências, conjuntos e mapas do Dafny são tipos de
  valor matemáticos com semântica definida pela linguagem. Suas
  representações compiladas não os reduzem a meros invólucros finos em
  torno de coleções do hospedeiro. As escolhas de nomenclatura do Verum
  são uma preferência de API, não uma garantia matemática mais forte.
- **Coindução.** O Dafny dá suporte a tipos de dados coindutivos e lemas
  maiores (greatest lemmas). Esses mecanismos são distintos dos construtores
  cúbicos/de caminho na representação mais ampla do Verum; nenhum substitui
  o outro.
- **Desenvolvimento de provas.** O Dafny combina descarga por SMT com lemas
  explícitos, indução, asserções, blocos `assert ... by` e provas `calc`.
  Os modos de verificação do Verum configuram a política de verificação e a
  automação; contar nomes de modos não mede a expressividade de prova. Uma
  comparação útil acompanha a estrutura da prova, as premissas e as
  evidências reproduzíveis para as mesmas obrigações.

Esses mecanismos do Dafny são especificados em seu
[manual de referência](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Quando o Dafny é a escolha certa {#when-dafny-is-the-right-call}

- Você precisa de integração estreita com .NET ou com a JVM.
- Você quer o kit de ferramentas de ensino testado em batalha da
  linguagem — o playground online é excelente para integração ao aprendizado
  de verificação.

---

## Verum vs Zig {#verum-vs-zig}

**DNA compartilhado**: foco em sistemas, controle explícito, comptime
(`meta` do Verum), sem alocações ocultas.

### Onde o Verum difere {#where-verum-differs-6}

- **Tipos.** O Verum possui tipos de refinamento e dependentes; o Zig não.
- **Verificação.** O Verum possui verificação SMT como fase do compilador;
  o Zig depende de testes em tempo de execução e `unreachable`.
- **Posse.** O Zig não possui; o programador gerencia alocadores
  explicitamente. O Verum tem CBGR + três níveis.
- **Async.** O Zig removeu async na versão 0.11; o async do Verum prioriza
  concorrência estruturada.
- **Palavras-chave reservadas.** O Verum reserva 3 palavras-chave centrais (54
  não vinculáveis em posição de ligação; veja
  [Referência de palavras-chave](/pt-br/docs/reference/keywords)); Zig ~40.

### Quando o Zig é a escolha certa {#when-zig-is-the-right-call}

- Você quer controle manual de alocador em cada fronteira.
- Você quer uma linguagem menor que o Verum.
- Você precisa da proposta de compatibilidade com C do Zig.

---

## Verum vs Go / Java / Kotlin / Swift para servidores / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

O Verum não está competindo diretamente. Essas linguagens miram prioridades
diferentes — iteração rápida, runtimes gerenciados, ecossistemas amplos,
ferramental industrial. O Verum é mais difícil de aprender e mais lento de
escrever inicialmente.

A questão é se os invariantes com os quais você coloca em produção valem o
custo de aprendizado. Um serviço CRUD que não é verificado não é
catastroficamente pior do que um serviço CRUD que é. Um algoritmo de consenso
que não é verificado às vezes *é*. Escolha de acordo.

---

## Quando o Verum é a escolha certa {#when-verum-is-the-right-call}

- **Sistemas críticos para a segurança**: kernels, hipervisores,
  criptografia, consenso, processadores de transações.
- **Implementações de protocolos** onde um erro de um (off-by-one)
  significa uma CVE.
- **Sistemas financeiros** onde a corretude supera o tempo de lançamento no
  mercado.
- **Projetos de pesquisa** que precisam de desempenho real de compilação *e*
  provas reais.
- **Pipelines de dados e ETLs** onde invariantes de formato são essenciais
  (veja [cookbook/shape-safe](/pt-br/docs/cookbook/shape-safe)).
- **Em qualquer lugar onde você hoje escreve** `// SAFETY: ...` **e
  gostaria que um resolvedor verificasse.**

## Quando o Verum é a escolha errada {#when-verum-is-the-wrong-call}

- Você precisa de uma crate / pacote que ainda não existe no ecossistema
  Verum e o custo de portar é proibitivo.
- A equipe não está pronta para raciocinar sobre tipos de refinamento (eles
  podem ser omitidos, mas isso remove metade do valor).
- O orçamento de corretude do domínio não justifica o investimento de
  aprendizado (protótipos rápidos, scripts, ferramentas descartáveis).
- Você precisa de recursos de runtime gerenciado específicos das plataformas
  .NET / JVM / JS.

---

## Veja também {#see-also}

- **[Princípios de Engenharia](/pt-br/docs/foundations/principles)** — os
  dez princípios de engenharia que o Verum impõe.
- **[Honestidade Semântica](/pt-br/docs/foundations/semantic-honesty)** — a
  filosofia de nomenclatura que molda a biblioteca padrão.
- **[Verificação Gradual](/pt-br/docs/foundations/gradual-verification)** —
  a escada de treze estratégias que diferencia o Verum tanto do Rust quanto
  do Coq.
- **[Migrando de Rust / TypeScript / Go](/pt-br/docs/migrating/from-rust)**
  — guias concretos de tradução.

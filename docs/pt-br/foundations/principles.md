---
sidebar_position: 1
title: Princípios de Engenharia
description: "Os princípios de engenharia que moldam cada decisão no Verum — pague apenas pelo que usar, honestidade semântica, fechamento em três eixos, sem runtime oculto e os princípios que permitem que um único código-fonte abranja de firmware de microcontrolador a corpora de teoremas verificados."
locale: "pt-br"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/pt-br/docs/foundations/principles"
---

# Princípios de Engenharia {#engineering-principles}

O Verum é uma linguagem de sistemas de propósito múltiplo e expressividade
máxima. Seus princípios são formulados como **restrições** — leis de
engenharia que traçam um limite e têm uma consequência concreta na
gramática, no sistema de tipos, no modelo de memória, no runtime e no
conjunto de ferramentas. Nenhum deles é uma preferência estilística. Cada
um é o que faz a linguagem escalar entre firmware embarcado, código de
aplicação, engenharia de corretude e matemática pura — tudo a partir do
mesmo código-fonte.

Os princípios se compõem. Remover qualquer um deles muda a linguagem;
enfraquecer qualquer um deles muda o público-alvo. Eles são apresentados
aqui na ordem em que um leitor os encontra ao escrever código.

## Início rápido {#quick-start}

Execute um módulo pequeno que coloca os princípios centrais do Verum — tipos semânticos, invariantes de refinamento e empréstimo sem mágica — lado a lado:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Pague apenas pelo que usar {#1-pay-only-for-what-you-use}

A disciplina de custo definidora de uma linguagem de sistemas é *quanto
custa este construto quando eu não o uso?* A resposta do Verum é
**zero, por construção, em todas as camadas**.

- Uma função sem anotações executa o mesmo código de máquina que a função
  equivalente em C / Rust / Zig executaria. Não há verificação oculta em
  tempo de execução, nenhuma alocação sombria, nenhum maquinário implícito
  de exceções, nenhuma pausa de coletor de lixo.
- Um tipo de refinamento compila para uma obrigação em tempo de compilação
  e é apagado em tempo de execução. O runtime enxerga apenas o tipo
  subjacente nu.
- Uma declaração de capacidade compila para uma disciplina do verificador de
  tipos e é apagada em tempo de execução. O binário não carrega metadados
  arquiteturais a menos que você opte explicitamente por isso.
- Uma cláusula `using [Logger]` resolve por meio da verificação de tipos de
  injeção de dependência em tempo de compilação; o custo em tempo de
  execução é uma única consulta de provedor, na ordem de nanossegundos.
- Um certificado de prova é um artefato em tempo de compilação; o runtime
  nunca o vê. Promover de `@verify(formal)` para `@verify(certified)` muda o
  custo da compilação, não o do binário.

Essa disciplina é **estrutural para uso embarcado**. Um binário de
microcontrolador compilado com Verum não carrega nenhum runtime que o
desenvolvedor não tenha escrito. Compilações freestanding / `no_std`
(selecionadas via configuração de perfil de destino e
`@cfg(feature = "no_std")`, ou `@cfg(runtime = "embedded")` /
`@cfg(runtime = "none")` dentro de `core/`) removem o runtime do host; o
que resta é o que o desenvolvedor importou. A mesma
disciplina escala para cima: uma aplicação de longa duração compilada com
`@verify(formal)` produz um binário indistinguível em tamanho e formato da
mesma aplicação compilada com `@verify(runtime)` — o trabalho de
verificação aconteceu em tempo de compilação e foi apagado.

**Antipadrão:** Linguagens que contrabandeiam custo em tempo de execução em
um recurso "seguro por padrão". Um recurso "gratuito" cujo custo aparece
quando o binário é executado não é gratuito. O Verum rejeita recursos que
não possam ser demonstrados como custo zero, a menos que explicitamente
invocados.

**Consequência:** Os três níveis de referência do Verum, a escada de
verificação, a superfície de anotação de arquitetura como tipos e o
sistema de contextos são todos explicitamente projetados para que os
níveis não utilizados custem nada. O compilador não pode aceitar um recurso
cujo custo em tempo de execução não possa ser controlado por ponto de uso.

## 2. Honestidade semântica {#2-semantic-honesty}

Os nomes dos tipos descrevem **significado**, não **implementação**. Uma
lista é um `List`. Texto é `Text`. Um mapa é um `Map`. Um valor alocado no
heap é um `Heap`. Um valor compartilhado por contagem de referências é um
`Shared`. Nenhum desses nomes vaza a estratégia de implementação.

A disciplina vai fundo:

- `List<T>` é uma lista — os chamadores dependem de indexação ordenada e
  semântica de iteração, em vez de um layout de armazenamento fixo.
- `Map<K, V>` é um mapa — estratégias de respaldo por hashing ou árvore
  permanecem atrás da mesma superfície pública.
- `Heap<T>` significa "este valor vive no heap". Se o otimizador puder
  provar que a alocação no heap é desnecessária, ele a elide.
- `Shared<T>` significa "este valor tem posse compartilhada". A mecânica de
  contagem de referências não faz parte do vocabulário do usuário.

**Antipadrão:** `Vec` (vetor — uma escolha específica de implementação).
`String` (um buffer específico de bytes UTF-8). `HashMap` (uma estratégia
específica de hash). `Box` (um nome específico para alocação no heap que não
generaliza para padrões embarcados de alocação única ou contextos baseados
em arenas).

**Consequência:** A biblioteca padrão do Verum é *intercambiável* por
implementação. Um alvo onde a alocação no heap é proibida pode fornecer um
`List` apoiado em arena e o código do usuário não muda. Um alvo onde mapas
hash são caros demais pode fornecer um `Map` apoiado em árvore B sem
alterações no código-fonte. Um usuário que importa
`core.collections.{List, Map}` e `core.text.Text` (ou usa as reexportações
em `core.prelude`) escreve código que executa em qualquer alvo suportado
pela biblioteca padrão.

## 3. Fechamento em três eixos — C / V / E {#3-three-axis-closure-c-v-e}

Toda afirmação que vale a pena fazer merece três perguntas:

- **Construtivo (C) — existe uma testemunha?** Alguém consegue lhe entregar
  uma instância daquilo que está sendo afirmado (um valor, um termo de
  prova, um habitante do tipo)?
- **Verificável (V) — existe uma verificação?** Existe um procedimento
  efetivo que, dada uma testemunha candidata, decide se ela satisfaz a
  afirmação?
- **Executável (E) — ele executa?** A testemunha reduz para código executável
  em uma máquina alvo?

Os três eixos são *independentes*. Combinações diferentes produzem status
qualitativamente diferentes. A taxonomia de ciclo de vida do Verum usa os
três eixos para classificar cada artefato nos sete símbolos epistêmicos
canônicos — Teorema (`[T]`), Definição (`[D]`), Condicional (`[C]`),
Postulado (`[P]`), Hipótese (`[H]`), Interpretação (`[I]`) e Retratado
(`[✗]`) — representados em `core.architecture.types.Lifecycle` ao lado das
variantes legadas de planejamento e descontinuação (`Plan` e `Obsolete`). O
status faz parte da interface externamente observável do artefato, exposto
por meio de portões de auditoria e do sistema de tipos, nunca rebaixado a um
comentário.

Este é o **ciclo de vida operacional** de toda afirmação:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Um Teorema `[T]` não pode se apoiar em uma Hipótese `[H]`. O compilador
percorre o grafo de citações e rejeita regressões. Promover um status é
uma ação explícita de engenharia.

A disciplina dos três eixos *não* é específica do Verum. É um padrão
universal que organiza:

- Matemática (uma prova construtiva é C-positiva; uma prova de existência
  não construtiva é C-ausente).
- Engenharia de software (um comentário TODO é C-ausente; um teste de
  propriedades exercitando entradas amostradas é C-parcial / V-parcial /
  E-positivo).
- Documentação (uma citação a uma fonte externa é C-externa / V-externa /
  E-trivial).
- Arquitetura (um diagrama desenhado à mão é C-parcial / V-ausente /
  E-ausente; uma anotação tipada `@arch_module(...)` é C-positiva /
  V-positiva / E-trivial).

A contribuição do Verum é a *mecanização* da disciplina: o status C/V/E de
cada artefato é calculado pelo compilador, exposto pelo ferramental e
estrutural nos portões de auditoria.
**Veja [Arquitetura como Tipos → visão geral de CVE](/pt-br/docs/architecture-types/cve).**

## 4. Verificação é um espectro {#4-verification-is-a-spectrum}

Uma linguagem que exige provas em todo lugar se precifica para fora do
espaço de engenharia de sistemas. Uma linguagem que não admite provas em
lugar algum se precifica para fora do espaço crítico para a segurança. O
Verum admite ambas as extremidades e todos os níveis intermediários,
indexados por um ordinal estritamente monótono para que a força de cada
nível seja comparável.

A escada de verificação vai de asserções em tempo de execução (`runtime`) e
verificações estáticas no nível de tipos (`static`) até verificação formal
automatizada (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), táticas fornecidas pelo usuário e provas verificadas
pelo núcleo (`proof`), concordância com validação cruzada entre múltiplos
backends e exportação de certificados (`certified`), coerência operacional
sob pontes bidirecionais (`coherent`, `coherent_static`,
`coherent_runtime`), e síntese de programas (`synthesize`). Cada nível é
**pelo menos tão forte** quanto todo nível mais fraco — promover uma função
nunca enfraquece uma garantia.

A disciplina aplica-se por função, por módulo ou por projeto. Um protótipo
começa em `runtime`. Uma funcionalidade integrada sobe para `static` ou
`formal`. Uma função crítica para a segurança sobe para `certified`. Um
teorema central para a história de corretude do projeto sobe para `proof`
ou `coherent`. Cada promoção é uma única alteração de atributo; o corpo da
função não se move.

**Antipadrão:** Uma distinção binária "verificado" ou "não verificado". Uma
função que "não compila no modo verificado" porque a verificação é o caso de
uso central da linguagem. O Verum não tem modo verificado — a verificação é
opcional por ponto de chamada, e o código comum não paga custo de
verificação formal a menos que peça por um.

**Consequência:** O Verum sente-se à vontade como a linguagem de implementação
para um bootloader de microcontrolador (zero verificação formal), um
manipulador de rede (tipos de refinamento no parser), primitivas
criptográficas (`@verify(formal)` nas propriedades de tempo constante), um
livro-razão de pagamentos (`@verify(certified)` no invariante de partidas
dobradas) e um corpus de teoremas de pesquisa (`@verify(proof)` em todo o
módulo) — *no mesmo projeto*. **Veja [Verificação → verificação gradual](/pt-br/docs/verification/gradual-verification).**

## 5. Sem estado oculto, sem dependências ocultas {#5-no-hidden-state-no-hidden-dependencies}

Toda dependência é **explícita**. Uma função que precisa de um `Database`
declara `using [Database]`. Uma função que precisa de um `Logger` declara
`using [Logger]`. Uma função que precisa da hora atual declara
`using [Clock]`. Os chamadores fornecem provedores correspondentes por meio
de instruções `provide` (como `provide Database = prod;` ou
`provide Logger = sink in { ... }`); nada é injetado implicitamente.

A mesma gramática `using [...]` conduz a **injeção de dependência em tempo
de execução** e a **meta em tempo de compilação**:

- Tempo de execução (`core.context.standard`): `Database`, `Logger`,
  `Clock`, `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`, `Tracer` —
  provedores conectados explicitamente via `provide`.
- Tempo de compilação (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — capacidades fornecidas pelo compilador
  declaradas no ponto de chamada de metaprogramação.

Uma disciplina de consulta, um modelo de custo. O custo em tempo de
execução é uma consulta de provedor (nanossegundos); o custo em tempo de
compilação é zero. Não há variáveis locais de thread, nenhum estado
ambiente, nenhum singleton global, nenhuma variável de ambiente lida
implicitamente pela biblioteca padrão.

**Antipadrão:** Globais ocultos (uma verificação "se `LOG_LEVEL` estiver
definido..." dentro de um logger), biblioteca padrão com monkey-patching (um
teste que reescreve silenciosamente o relógio do sistema), exceções
implícitas (lançar uma exceção altera a assinatura da função sem alterar a
declaração). O Verum rejeita cada um desses — toda propriedade computacional
que uma função possui é rastreada em tempo de compilação, e toda
dependência faz parte de sua assinatura.

**Consequência:** A refatoração é mecânica. Mover uma função para um
contexto diferente é uma questão de quais provedores o novo contexto expõe;
a assinatura da função diz se a mudança é admissível. Testar é mecânico: o
teste conecta os provedores que deseja. Não existe biblioteca padrão em
"modo de teste" — cada alvo compila com a mesma biblioteca padrão.

## 6. Arquitetura é um tipo {#6-architecture-is-a-type}

A intenção arquitetural — *o que este módulo pode fazer, do que ele depende,
quais invariantes ele preserva, em que estágio de maturidade ele está, em
qual fundamento metateórico ele se apoia* — é uma anotação tipada que o
compilador impõe. Oito primitivas (Capability, Boundary, Composition,
Lifecycle, Foundation, Tier, Stratum, Shape) cobrem o vocabulário; uma
anotação `@arch_module(...)` carrega o tipo arquitetural completo de um cog.

Escalação de capacidades, violação de fronteira, regressão de ciclo de vida,
desvio de fundamento, mistura de níveis, mistura de registradores, quebra de
associatividade de composição, regressão transitiva de citação — cada uma é
um diagnóstico estável emitido em tempo de compilação, com um código de erro
estável que sobrevive a reescritas de prosa. O diagnóstico é uma saída
estruturada que o ferramental posterior pode consumir.

Este é o princípio que faz o Verum escalar para **sistemas federados** sem
perder a disciplina que o faz funcionar em um único chip embarcado. Uma
federação de serviços, cada um com seus próprios invariantes de fronteira e
superfície de capacidades, é um tipo arquitetural que o compilador valida em
todo o projeto. Um desvio na anotação de qualquer serviço aparece como um
diagnóstico, não como um incidente em produção.

**Antipadrão:** Arquitetura por diagrama. Diagramas se distanciam do código;
o código é a fonte da verdade, e diagramas documentam um estado histórico.
O Verum elimina a lacuna entre diagrama e código tornando o diagrama uma
anotação tipada: existe uma única fonte da verdade, e ela é verificada.

**Consequência:** A revisão de código de uma mudança arquitetural torna-se a
revisão de um único diff de anotação. O compilador percorre o grafo. A
crônica de auditoria registra a mudança. **Veja
[Arquitetura como Tipos](/pt-br/docs/architecture-types).**

## 7. A base confiável é pequena o bastante para ler de uma só vez {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

A história de corretude do Verum *não* é "o verificador automatizado disse
que sim, confie em nós". A base confiável é **explícita, em camadas e
auditável**:

- Um núcleo de inicialização (bootstrap) em código-fonte Verum legível à
  mão — regras de inferência mínimas, organizadas como um arquivo por regra,
  mais os andaimes de contexto, julgamento e solidez (soundness) de apoio.
  Um revisor pode lê-lo de ponta a ponta sem dependências externas.
- Um verificador de provas mínimo da base confiável, executando casamento
  direto de regras com substituição explícita. Um revisor também pode lê-lo
  de ponta a ponta.
- Um registro de auditoria decompondo a pegada metateórica de cada regra do
  núcleo — em quais axiomas da teoria dos conjuntos ela se apoia, quais
  universos de Grothendieck ela requer, quais citações externas ela admite.

Um segundo núcleo algorítmico — normalização por avaliação, estruturalmente
distinto do primeiro — executa em paralelo. Testes diferenciais falham a
auditoria no instante em que os dois discordam sobre qualquer certificado.
O fuzzing de mutação estende a verificação diferencial para certificados de
formato arbitrário que a lista canônica não cobre. Um pino sintético de
vivacidade de aceitação contínua (always-accept) mantém a verificação
diferencial não vacua.

Toda citação externa é registrada com uma tripla estruturada (nome do
arcabouço, caminho do lema, string de citação). Citar um axioma não
registrado é erro de compilação. A fronteira de confiança é *enumerável*:
`verum audit --framework-axioms` lista toda premissa externa da qual o
projeto depende.

**Antipadrão:** Uma base confiável grande demais para ler de uma só vez. Uma
fronteira "confiamos no LLVM" que é documentada, mas não enumerada. Um
sistema de provas cujos axiomas citados se tornam invisíveis por fazerem
parte do prelúdio da biblioteca padrão. O Verum rejeita cada um desses — a
fronteira de confiança é o que os revisores podem auditar, e auditar exige
enumeração.

**Consequência:** Adicionar um novo axioma de arcabouço é uma decisão
estrutural de engenharia visível na crônica de auditoria. Remover um axioma
citado é uma redução mensurável da base de confiança. Promover uma regra
admitida com pendência (IOU) para descarregada pelo arcabouço é uma melhoria
concreta e atribuível. **Veja [Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel).**

## 8. Código-fonte único, sem bifurcação entre dialetos {#8-single-source-no-fork-between-dialects}

O código-fonte de um projeto Verum compila para o interpretador, para o alvo
AOT, para o alvo de GPU, para o alvo embarcado, para a auditoria de
verificação, para a exportação de provas e para a extração de programas —
tudo a partir dos mesmos arquivos `.vr`. Não existe "dialeto de pesquisa" vs
"dialeto de produção", nem "modo verificado" vs "modo não verificado", nem
"modo estrito" que desativa metade da linguagem.

Perfis restringem o que o conjunto de ferramentas emite (um perfil embarcado
remove a dependência do alocador de heap; um perfil `no_std` remove a
biblioteca padrão), mas não mudam a linguagem-fonte. Uma função que funciona
no perfil desktop compila de modo idêntico no perfil embarcado se não
depender de um recurso restrito pelo perfil.

A mesma disciplina se aplica aos níveis de verificação: `@verify(runtime)` e
`@verify(certified)` são dois valores de atributo; o corpo da função é
idêntico. Promover um nível de verificação é uma alteração pura de atributo,
não uma reescrita.

**Antipadrão:** Linguagens que se bifurcam em dialetos incompatíveis ao
longo do eixo de verificação ou de plataforma-alvo. Linguagens que exigem uma
"linguagem de especificação" separada ao lado da linguagem de implementação.
Linguagens em que o subconjunto verificado é estritamente menor que a
linguagem de implementação e força reimplementação quando uma função passa
a ser verificada. O Verum rejeita cada um desses.

**Consequência:** Refatorar uma função de "entregue sem verificação" para
"entregue com verificação formal" é uma promoção de nível de verificação,
mais possivelmente uma declaração de tipo de refinamento. O corpo da função
não se move. O mesmo se aplica ao contrário — rebaixar uma função (um
protótipo de pesquisa voltando a ser um experimento rápido) é uma única
alteração de atributo.

## 9. Amigável à auditoria por construção {#9-audit-friendly-by-construction}

Toda afirmação que o Verum faz é **mecanicamente observável**. Os portões de
auditoria emitem JSON estruturado — versionado por esquema, fixado a uma
versão do núcleo, adequado para arquivamento. Compare (diff) dois relatórios
entre lançamentos para ver exatamente o que mudou na postura de confiança do
projeto.

As categorias de auditoria são organizadas em faixas — solidez do núcleo,
tipagem arquitetural, citações de arcabouço, higiene de articulação,
exportação de provas entre formatos, planos de mecanização, ferramental e um
único agregador de pacote que produz um veredicto estrutural para todo o
projeto. Um pacote verde é um compromisso estruturado de que *toda*
afirmação listada é mecanicamente verificada no momento da auditoria.

**Antipadrão:** Uma alegação de "confie em mim, está verificado" sem nenhum
artefato estruturado por trás. Um selo de status cujo significado depende de
qual execução de CI o gerou. Um modo de verificação cuja ausência de avisos é
interpretada como sucesso. O Verum rejeita cada um deles — uma auditoria
verde é um artefato estruturado com um esquema estável e um formato
comparável por diff.

**Consequência:** A postura de verificação de um projeto é um artefato
sustentável. Integrar um novo colaborador inclui ler a crônica de auditoria,
não interrogar engenheiros seniores sobre a "verdadeira" fronteira de
confiança do projeto. Auditorias de conformidade tornam-se uma operação
automatizada de comparação da crônica. **Veja
[Arquitetura como Tipos → protocolo de auditoria](/pt-br/docs/architecture-types/audit-protocol).**

## 10. Expressividade radical onde ela se paga {#10-radical-expressiveness-where-it-earns-its-keep}

Os princípios acima são restrições. O outro lado — o que o Verum *admite* —
é construído em torno da disciplina de "expressividade onde ela se paga". A
linguagem admite:

- **Tipos de refinamento** no sistema de tipos, não como uma camada separada.
  `Int { self > 0 }` é um tipo; funções sobre ele funcionam pela inferência
  normal de tipos; o motor de verificação descarrega os predicados nos
  pontos de uso; o runtime nunca vê o refinamento.
- **Tipos dependentes** com Σ, Π, tipos identidade e caminhos cúbicos. Um
  arranjo indexado por comprimento `[T; n]` (ou um par dependente
  `type SizedVec is n: Int, data: [Int; n];`) cujo
  comprimento é um inteiro no nível de tipos compõe-se com pontos de
  chamada genéricos normais. Um caminho `Path<A>(a, b)` entre dois valores é
  uma prova de primeira classe da igualdade entre eles.
- **Tipos lineares e afins** para recursos que devem ser usados exatamente
  uma vez ou no máximo uma vez. Os atributos de vínculo `@quantity(0)`,
  `@quantity(1)` e `@quantity(omega)` selecionam quantidades subestruturais
  ao lado de declarações de tipo `affine` sem sair da disciplina padrão de
  verificação de tipos.
- **Polimorfismo de ordem superior** (`fn<R>(...)`) para abstrações no estilo
  transducer e código transformado em CPS.
- **Polimorfismo de linhas (row polymorphism)** para registros tipados
  estruturalmente e os tipos de mensagem abertos que frameworks de sistemas
  distribuídos usam.
- **Tipos indutivos quociente e HITs** para raciocinar sobre classes de
  equivalência, mônadas livres e estruturas categóricas superiores.
- **DSL de táticas com metaprogramação** para provas que o motor de
  verificação automatizada não consegue fechar sozinho. Táticas produzem
  termos do núcleo; o núcleo os verifica; nada escapa da fronteira de
  confiança.
- **Avaliação em tempo de compilação** por meio do mesmo sistema de
  contextos que o runtime usa. A metaprogramação tem acesso a informações de
  tipo, acesso à AST, busca de código e reflexão de esquemas.
- **Rebaixamento para GPU** via MLIR para cargas de trabalho em formato de
  tensor que precisam de paralelismo além do que a camada SIMD da CPU
  oferece.

Cada recurso é controlado pela mesma disciplina do restante da linguagem:
pague apenas pelo que usar, sem estado oculto, sem runtime oculto, e o
maquinário é apagado a menos que você o solicite explicitamente. Um projeto
que não precisa de caminhos cúbicos não vê nenhum maquinário de caminhos
cúbicos em seu binário compilado.

## Como os princípios se compõem {#how-the-principles-compose}

Os princípios se compõem em uma única disciplina coerente:

- **Pague apenas pelo que usar** + **honestidade semântica** → uma biblioteca
  padrão cuja implementação é intercambiável por alvo sem alterar os pontos
  de chamada.
- **Fechamento em três eixos** + **arquitetura é um tipo** → uma taxonomia
  de ciclo de vida arquitetural onde o status de cada cog é visível ao
  compilador e exposto em relatórios de auditoria.
- **Verificação é um espectro** + **código-fonte único sem dialetos** →
  migração suave de protótipo a código verificado sem reescrever corpos.
- **Sem estado oculto** + **base confiável pequena o bastante para ler** →
  uma fronteira de confiança enumerável e verificável de ponta a ponta.
- **Amigável à auditoria** + **arquitetura é um tipo** → crônicas de
  auditoria comparáveis por diff onde toda mudança arquitetural deixa
  rastro.
- **Pague apenas pelo que usar** + **expressividade radical** → uma
  linguagem que admite tipos dependentes, caminhos cúbicos, recursos
  lineares e metaprogramação sem impor o custo ao caso de uso simples.

Remover qualquer um dos dez muda a linguagem. Enfraquecer qualquer um dos
dez muda o público-alvo. A combinação é o que faz do Verum uma única
linguagem-fonte entre firmware embarcado, código de aplicação, engenharia de
corretude e matemática pura.

## Para onde ir em seguida {#where-to-go-next}

- O [tour pela linguagem](/pt-br/docs/getting-started/tour) mostra a
  disciplina em código.
- [Arquitetura como Tipos](/pt-br/docs/architecture-types) é onde os
  princípios de fechamento em três eixos e "arquitetura é um tipo" se
  encontram em escala.
- [Verificação](/pt-br/docs/category/verification) é onde o espectro é
  realizado de ponta a ponta.
- A [referência da gramática](/pt-br/docs/reference/grammar-ebnf) é onde
  as formas de superfície são fixadas.
- O [protocolo de auditoria](/pt-br/docs/architecture-types/audit-protocol)
  é onde a observabilidade mecânica é operacionalizada.

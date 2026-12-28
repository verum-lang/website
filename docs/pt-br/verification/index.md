---
sidebar_position: 0
title: "Verificação"
slug: "/pt-br/docs/category/verification"
description: "Documentação do Verum: Verificação."
locale: "pt-br"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verificação em Verum {#verification-in-verum}

O Verum conecta programas executáveis, contratos e provas explícitas. A
interface de verificação deve tornar cada resultado inspecionável: o
enunciado verificado, suas suposições, o mecanismo decisor e qualquer
trabalho inacabado. Rotas diferentes fornecem tipos diferentes de
evidência. Comece pelas
[fronteiras do núcleo](../architecture/trusted-kernel.md) quando um
resultado for autorizar decisões de outro sistema.

Esta página é o **ponto de entrada arquitetural aprofundado**. Ela
explica *qual problema a verificação resolve em Verum*, *como o
compilador codifica esse problema* e *onde cada recurso reside no
pipeline*. As subseções que a seguem são, cada uma, um detalhamento de
uma camada; leia esta página primeiro e depois navegue até a camada de
que precisar.

:::note{title="Quem deve ler esta página"}
Qualquer pessoa que esteja projetando provas, estendendo o resolvedor,
escrevendo um axioma de framework ou auditando a base de computação
confiável. Se você deseja apenas adicionar uma cláusula
`requires`/`ensures` e seguir em frente, comece por
[Contratos](./contracts.md).
:::

---

## Início rápido {#quick-start}

Execute um único módulo Verum que reúne um tipo de refinamento, um contrato de função, um teorema descarregado via SMT e uma função `main` executável:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. A tese central {#1-the-core-thesis}

O objetivo de projeto é uma linguagem na qual os contratos, a
implementação e as obrigações de prova de um programa permanecem
conectados ao longo da compilação. Refinamentos expressam valores
admissíveis, declarações de teoremas expressam afirmações formais e
estratégias de verificação escolhem como investigar essas afirmações.

A conexão envolve diversas obrigações independentes: traduzir o
enunciado de origem fielmente, obter uma derivação válida, verificar suas
suposições e preservar o comportamento em tempo de execução durante a
compilação. Compartilhar uma AST ou um hash de obrigação ajuda a
rastrear essas obrigações; isso não prova todas elas.

O Verum expõe mecanismos concretos para esse trabalho: um verificador
minimalista de termos de prova, integração com resolvedores, inventários
de citações de framework, verificadores comparativos e registros de
atestação do compilador. Suas evidências devem compor sem serem
confundidas entre si. O
[perfil de sistemas de conhecimento](./knowledge-systems.md) torna essa
disciplina explícita para o Noesis e outros sistemas de gestão de teorias.

---

## 2. O modelo de despacho em duas camadas {#2-the-two-layer-dispatch-model}

Toda obrigação de prova flui através de **duas camadas independentes**.
A primeira escolhe *que tipo de garantia você deseja*; a segunda escolhe
*qual motor a entrega*. Confundir essas camadas é a fonte isolada mais
comum de relatos de erro mal direcionados — a maioria dos problemas do
tipo «minha prova está lenta» ou «minha prova não executa» resulta de
descompassos entre intenção e motor.

### Camada 1 — `VerificationLevel` {#layer-1-verificationlevel}

Enumeração de três valores definida em `verum_verification::level`:

| Nível      | Intenção                                                          | Efeito no pipeline                                                                      |
|------------|-------------------------------------------------------------------|-----------------------------------------------------------------------------------------|
| `Runtime`  | Verificar na execução; nenhuma prova exigida.                     | Compila verificações de refinamento em guardas de bytecode. Sem invocação de SMT.       |
| `Static`   | Provar em tempo de compilação; falhar a compilação se a prova falhar. | Invoca SMT; relata falhas através do pipeline de diagnósticos.                          |
| `Proof`    | Provar em tempo de compilação E emitir um certificado.            | Invoca SMT ou provas por táticas; termos de prova nativos fechados (`.vproof` / `verum-native/1`) são verificados pelo núcleo, enquanto rastros opacos de resolvedores SMT são recusados por `replay_smt_cert` com `KernelError::UnsupportedSmtCertificate`. |

A seleção de nível é por declaração, por arquivo ou por projeto. O
compilador adota `Static` como padrão para código com refinamentos e
`Runtime` caso contrário; sobrescritas ficam em `verum.toml` (projeto),
`@verify(<strategy>)` (declaração) ou `--mode` (CLI).

### Camada 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Enumeração de treze estratégias definida em
`verum_smt::verify_strategy`, ordenada ao longo de uma escala monótona
(com `Synthesize` ortogonal):

| Estratégia        | Significado operacional                                                                              |
|-------------------|------------------------------------------------------------------------------------------------------|
| `Runtime`         | Emite asserções em tempo de execução; sem descarregamento pelo resolvedor em tempo de compilação.   |
| `Static`          | Análise estática conservadora (CBGR, fluxo de dados, dobramento de constantes, simplificação de limites); sem SMT. |
| `Fast`            | SMT com resolvedor único e tempo limite curto limitado (padrão de 100 ms).                           |
| `ComplexityTyped` | Verificação em aritmética limitada sobre estratos de tempo polinomial.                               |
| `Formal`          | SMT em portfólio com tempo limite padrão equilibrado (padrão de 5 s).                                |
| `Proof`           | Bloco explícito de táticas `proof { … }` reverificado pelo núcleo (suporta indução).                 |
| `Thorough`        | `Formal` mais cláusulas obrigatórias `decreases`, `invariant` e `frame`.                             |
| `Reliable`        | `Thorough` mais validação cruzada por dois resolvedores exigindo concordância em `unsat`.            |
| `Certified`       | `Reliable` mais validação cruzada e verificações do núcleo (termos de prova nativos usam `.vproof` / `verum-native/1`; `verum export` suporta `typed-ir` e `owl2-fs` e recusa formatos de assistentes de prova externos com código de saída `106`). |
| `CoherentStatic`  | Verificação certificada de articulação pareada com afirmação simbólica de coerência de ação.         |
| `CoherentRuntime` | Verificação certificada de articulação pareada com monitor de coerência em tempo de execução.        |
| `Coherent`        | Verificação bidirecional em tempo de compilação de articulação e coerência de ação.                  |
| `Synthesize`      | Busca inversa / síntese SyGuS a partir da especificação `ensures` (ortogonal à escala).             |

### Projeção para `VerificationLevel` {#projection-to-verificationlevel}

Na camada grossa de pipeline (`VerificationLevel::from_annotation`),
`runtime` mapeia para `Runtime`, `static` mapeia para `Static`, e todas
as estratégias de prova e SMT (`fast`, `complexity_typed`, `formal`,
`proof`, `thorough`, `reliable`, `certified`, `coherent_static`,
`coherent_runtime`, `coherent`, `synthesize`) projetam-se sobre `Proof`,
enquanto o roteamento de granularidade fina e as políticas de tempo
limite e validação cruzada são despachados por `VerifyStrategy`. Conversores tipados posteriores (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) e as
opções `--mode` / `--ladder` / `--coord` da CLI rejeitam nomes de estratégia
desconhecidos em vez de ignorá-los silenciosamente (o parser de superfície
e `Manifest::validate()` bruto aceitam formas arbitrárias de atributo/string).

---

## 3. O pipeline de verificação, de ponta a ponta {#3-the-verification-pipeline-end-to-end}

O caminho SMT voltado ao compilador organiza obrigações de IR nos
estágios abaixo. Ele é separado da ponte mínima de código-fonte
`.vproof`. Um tipo de dados de meta em comum não estabelece que toda
forma da fonte possua uma tradução fiel; veja a
[fronteira de fonte para meta](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A[AST tipada] --> B[Geração de obrigações]
    B --> C[Tradução]
    C --> D[Despacho de estratégia]
    D --> E[Resolver / provar]
    E --> F[Verificações de evidência<br/>rota selecionada]
    F --> G[Certificado]
    B -.-> H[Hipóteses<br/>axiomas<br/>lemas]
    H -.-> C
    D -.-> I[Cache]
    I -.-> D
```

### 3.1 Geração de obrigações {#3-1-obligation-generation}

O passo de AST tipada em `verum_types` emite **obrigações de prova em
nível de IR** à medida que verifica cada declaração. Fontes:

- **Tipos de refinamento.** Todo `Int { p }`, `List<T> { p }` ou apelido
  de refinamento nomeado é rebaixado para uma obrigação em cada ponto
  de vinculação: `p` deve valer para toda entrada, toda atribuição e
  todo retorno.
- **Contratos de função.** `requires p` torna-se uma hipótese na entrada
  do corpo; `ensures q` torna-se a meta na saída do corpo. Cláusulas
  quantificadas (`forall i in 0..len(xs)`) expandem-se em uma fórmula
  universalmente quantificada.
- **Especificações de laço.** `invariant p` deve valer em toda entrada
  e saída do corpo do laço; `decreases m` deve diminuir a cada iteração
  (uma verificação de boa fundação).
- **Declarações de teorema.** O caminho de IR representa a proposição
  enunciada e suas premissas como obrigações. Isso não implica suporte
  na ponte mínima de código-fonte: `from_theorem_decl` recusa parâmetros
  genéricos/de valor e cláusulas `requires` em vez de alterar a meta
  formal.
- **Codificação de tipos algébricos de dados.** Tipos nulários e tipos
  variantes emitem axiomas estruturais (disjunção, exaustividade) — veja
  [codificação de ADT](./adt-encoding.md).

Cada obrigação carrega seu **trecho de origem**, **proveniência**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`) e
**contexto de hipóteses** para o estágio seguinte. Nenhuma obrigação é
jamais emitida sem um trecho real — os diagnósticos sempre apontam para
algo que o usuário escreveu.

### 3.2 Tradução {#3-2-translation}

O módulo `verum_smt::translate` converte uma obrigação de IR em uma
fórmula SMT-LIB. Principais responsabilidades:

- **Seleção de teoria.** Int / Real / Bool / Bitvector / Array / String
  / Sequence — cada termo escolhe seu tipo SMT nativo.
- **Símbolos não interpretados.** Uma função definida pelo usuário que
  não se qualifica para reflexão torna-se um símbolo de função não
  interpretado; as formas de seus argumentos são preservadas, mas seu
  corpo fica oculto para o resolvedor.
- **Reflexão de refinamentos.** Uma função pura, parametrizada e de
  expressão única cujo corpo está dentro do fragmento traduzido recebe um
  axioma definidor que restringe seu símbolo, para que resolvedores
  possam raciocinar sobre seu comportamento. Veja
  [Reflexão de refinamentos](./refinement-reflection.md).
- **Codificação de variantes.** ADTs usam o esquema de
  disjunção/exaustividade descrito em
  [codificação de ADT](./adt-encoding.md). O tradutor mantém um registro
  de etiquetas de variantes por tipo para que padrões como
  `x is Cons(_, _)` tornem-se axiomas sólidos.
- **Seleção de gatilhos de quantificadores.** Cláusulas `forall` /
  `exists` recebem gatilhos extraídos automaticamente a partir das
  formas de termos por `verum_smt::translate::PatternExtractor` e
  validados estruturalmente contra os diagnósticos `W502` / `W503` /
  `W504` (gatilhos são inferidos automaticamente; não existe atributo
  manual de gatilho).
- **Canal de axiomas pendentes.** Aditividade de comprimento para
  concatenação, identidade para coleções vazias, leitura através de
  arranjo (`arr.update(i, v).at(i) == v`) e leis algébricas genéricas
  semelhantes são emitidas preguiçosamente apenas quando a obrigação faz
  referência a elas.

### 3.3 Despacho de estratégia {#3-3-strategy-dispatch}

O roteador de capacidades em `verum_smt::capability_router` classifica a
fórmula SMT por **quais teorias e padrões de quantificadores ela toca** e
então consulta `VerifyStrategy` para escolher um backend:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Veja [Roteamento SMT](./smt-routing.md) para a tabela completa. O
roteador é **transparente para o usuário** — você solicita uma
estratégia, não um resolvedor. Trocar ou estender backends de
resolvedores não requer alterações no código do usuário.

### 3.4 Resolver / provar {#3-4-solve-prove}

Cada estratégia traduz-se em uma invocação concreta ao resolvedor:

- `Static` / `Formal`: chamada única `(check-sat)` com um tempo limite.
- `Thorough`: uma **corrida de portfólio** — múltiplos trabalhadores de
  resolvedor lançados em paralelo; o primeiro a retornar `unsat` vence;
  em caso de discordância, o resultado é registrado como `Split` e
  escalado.
- `Certified`: verificação em portfólio com validação cruzada mais
  verificações de formação do núcleo em obrigações de prova suportadas.
- `Synthesize`: síntese de função estilo SyGuS a partir da cláusula
  `ensures`; retorna um corpo candidato + um certificado de sua
  corretude.

Toda chamada grava telemetria (taxonomia de teoria, backend, desfecho,
tempo) no cache de estatísticas da sessão; veja `verum smt-stats`.

### 3.5 Verificação pelo núcleo e certificados SMT {#3-5-kernel-checking-and-smt-certificates}

Existem duas rotas distintas de artefatos de verificação:

- Um certificado `.vproof` fechado (ou julgamento portátil `verum-native/1`)
  carrega um termo de prova explícito e um tipo reivindicado para o
  verificador minimalista de tipo Π/Σ/identidade. `verum check-proof`
  reverifica esse julgamento diretamente dentro de `verum_kernel`.
- `SmtCertificate` carrega um rastro opaco de resolvedor, nome de
  backend, etiqueta de regra e hash da obrigação. `replay_smt_cert`
  valida a versão de esquema, o backend conhecido, o rastro não vazio,
  a etiqueta de regra e o hash da obrigação e então retorna
  `Err(KernelError.UnsupportedSmtCertificate)` — certificados SMT **não**
  são confiados nem reproduzidos como derivações do núcleo. O invólucro
  `replay_smt_cert_with_obligation` verifica adicionalmente que o hash
  da obrigação do certificado corresponde ao hash esperado do chamador
  antes de delegar para `replay_smt_cert`.

A associação por hash impede a troca de artefatos entre obrigações
nomeadas, mas não prova que um rastro de resolvedor seja sólido.
Obrigações descarregadas por SMT retêm confiança no resolvedor e na
camada de tradução porque as etapas de inferência do resolvedor não são
reconstruídas e verificadas de forma independente em `verum_kernel`.
Nem uma estratégia chamada `Certified` nem uma auditoria bem-sucedida
transformam um resultado opaco de SMT em uma derivação minimalista de
termo de prova.

Veja [fronteiras de confiança do núcleo](../architecture/trusted-kernel.md)
para as verificações implementadas e
[regras de termos de prova](./trusted-kernel.md) para o cálculo
minimalista separado.

---

## 4. Onde cada recurso vive na pilha {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[Código do usuário<br/>contratos + provas] --> Types[verum_types<br/>emissão de obrigações]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>taxonomia de teorias]
    Router --> Adapter1[adaptador primário]
    Router --> Adapter2[adaptador de fallback]
    Router --> Portfolio[corrida de portfólio]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>valida envelope, retorna Err(UnsupportedSmtCertificate)"]

    TacticDSL[DSL de táticas<br/>verum_smt::proof_search] --> NativeProof[Termo de prova nativo<br/>verum_kernel::verify_full]
    NativeProof --> Module[julgamento verificado]
    Logic[predicados puros<br/>reflexão de refinamentos] --> Translate
    Framework[axiomas de framework] --> Registry[Registro CoreTerm mais amplo]
    Cubical[termos cúbicos/HoTT] --> Registry
```

- **Tipos de refinamento e predicados refletidos** → codificados como
  axiomas no tradutor; invisíveis para o núcleo (eles restringem
  símbolos não interpretados, não termos centrais).
- **Declarações `theorem`/`lemma`** → elaboração e geração de
  obrigações. Termos de prova nativos suportados são verificados
  contra seu tipo formal reivindicado; exportações não suportadas e
  correspondência de fonte para meta permanecem explícitas. Os
  conversores mínimos de AST recusam teoremas parametrizados ou com
  premissas, contratos de função e tipos de refinamento; metas formais
  explícitas e as obrigações SMT do compilador permanecem interfaces
  distintas.
- **`@framework(id, "citation")`** → atribuição de framework no
  registro mais amplo. A auditoria de framework inventaria essas
  declarações, não cada componente da fronteira de confiança de execução
  ou tradução.
- **Cúbico / HoTT** → construtores e regras de verificação na
  infraestrutura mais ampla de `CoreTerm`. Eles estão fora do cálculo
  minimalista `.vproof`; a preservação na geração de código é uma
  obrigação separada.
- **Certificados SMT** → envelopes `SmtCertificate` têm esquema, backend,
  etiqueta de regra e integridade de hash da obrigação validados por
  `replay_smt_cert`, que então retorna
  `Err(KernelError.UnsupportedSmtCertificate)` em vez de admitir um
  rastro de resolvedor não verificado no núcleo.

---

## 5. Tipos de obrigação, tipos de prova {#5-kinds-of-obligation-kinds-of-proof}

Nem toda garantia tem a mesma forma. O Verum dá suporte a **quatro
famílias distintas de obrigações**, cada uma com sua técnica natural de
prova:

### 5.1 Proposicional de primeira ordem {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Booleana pura / LIA /
aritmética. Todo resolvedor lida com isso; geralmente em menos de um
milissegundo.

### 5.2 Refinamento + reflexão {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. O predicado referencia funções
do usuário (por exemplo, `len`). Se a função for refletida, o resolvedor
raciocina simbolicamente; caso contrário, ela torna-se uma UF opaca.

### 5.3 Indutiva / estrutural {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Exige indução
sobre `xs`. O Verum oferece três mecanismos:
- `proof by induction(xs)` — a tática gera casos e base.
- Axiomas quantificados a partir de predicados refletidos — funciona para
  leis simples quando o tratamento de quantificadores do resolvedor
  coopera. A reflexão de refinamentos não é recursiva, portanto um
  predicado autorreferente não se torna um axioma.
- Prova estruturada manual (cadeia `have` + tática `ind`) para casos que
  o resolvedor não consegue fechar diretamente.

### 5.4 Equacional / cúbica {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Caminhos
HoTT, univalência, tipos Glue. Não é descarregada por SMT; o núcleo
possui regras nativas (`Refl`, `HComp`, `Transp`, `Glue`). Veja
[Cúbico & HoTT](./cubical-hott.md).

### 5.5 Condicional a axioma de framework {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`. O
axioma não é verificado — ele é **explicitamente confiado** com uma
citação. `verum audit` lista todo axioma de framework no cone de
dependências, tornando a fronteira de confiança enumerável e auditável.

---

## 6. A DSL de táticas {#6-the-tactic-dsl}

Um bloco `proof { … }` é um pequeno programa que produz um termo do
núcleo incrementalmente. Formas de tática integradas reconhecidas por
`grammar/verum.ebnf` e `verum_fast_parser` (referência completa em
[Provas](./proofs.md)):

**Procedimentos de decisão**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Estruturais**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Cúbicas / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (além de `refl` para reflexividade).

**Combinadores**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Andaime**: `have`, `show`, `suffices`, `let`, `obtain`, `calc`,
`apply`, `rewrite` (modificadores `using` são rejeitados em táticas de prova).

**Escapes**: `admit` (assume a meta, marcado no certificado), `sorry`
(assume a meta). Use `verum audit --proof-honesty` e
`verum audit --framework-axioms` para enumerar obrigações admitidas e
dependências confiáveis de framework.

A DSL de táticas é extensível — táticas personalizadas são declaradas com
a palavra-chave `tactic` (`tactic name(...) { ... }`), compõem táticas
embutidas e de biblioteca por meio de combinadores algébricos e
permanecem fora do núcleo confiável porque os termos de prova produzidos
são reverificados. Veja [DSL de táticas](./tactic-dsl.md) para criar
táticas personalizadas.

---

## 7. Estratificação de axiomas de framework {#7-framework-axiom-stratification}

Teoremas do mundo real dependem de frameworks matemáticos externos: uma
prova de teoria quântica de campos apoia-se na teoria da medida; uma
prova estatística apoia-se nos axiomas de Kolmogorov; um resultado de
teoria das categorias pode citar o HTT de Lurie. O Verum torna essa
dependência **explícita e enumerável**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Executar `verum audit --framework-axioms` lista todo axioma de framework
alcançável a partir da API pública de um módulo, com citações. A saída
`--format json` é analisável por máquina para imposição em CI (por
exemplo, «um PR é proibido se adicionar uma nova dependência de
framework»).

A biblioteca padrão fornece módulos de axiomas de framework sob
`core/math/frameworks/`, incluindo `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` e `msfs`. Veja
[Axiomas de framework](./framework-axioms.md) para o inventário completo
e para a criação de novos frameworks.

---

## 8. Estratégia de migração gradual {#8-gradual-migration-strategy}

Um projeto realista não começa totalmente verificado. O gradiente do
Verum permite escalar progressivamente:

1. **Prototipar** — sem anotações. Tudo fica no nível `Runtime`; `check`
   e `run` funcionam com zero chamadas SMT.
2. **Adicionar refinamentos** — `Int { > 0 }` em um parâmetro-chave. O
   padrão escala para o nível `Static` com estratégia `Formal`; provas
   que falham aparecem como erros de compilação. Marcar declarações
   individuais com `@verify(runtime)` permite adiar falhas enquanto você
   itera.
3. **Adicionar contratos** — `requires` / `ensures` em assinaturas de
   função. As obrigações de prova expandem; um predicado auxiliar é
   refletido automaticamente se for puro e de expressão única. A reflexão
   tem custo baixo.
4. **Escrever teoremas** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Agora você está escrevendo provas, não apenas anotações.
5. **Certificar** — `@verify(certified)` nos teoremas e funções que
   exigem verificação com validação cruzada e verificação de formação no
   núcleo.
6. **Reproduzir e auditar** — `verum check-proof <file.vproof>` para
   reverificar certificados nativos através do núcleo confiável, e
   `verum audit --external-prover-replay` para verificações de esquema
   suportadas em provadores externos. Note que `verum export` suporta
   `typed-ir` e `owl2-fs`, e recusa formatos de assistentes de prova
   externos (`lean`, `coq`, `agda`, `dedukti`, `metamath`) com código de
   saída `106` antes de gravar quaisquer arquivos.

Veja [fluxo de trabalho na CLI](./cli-workflow.md) para o conjunto
completo de comandos; veja [corpora de provas](./proof-corpora.md) para
saber como corpora de provas em larga escala são estruturados em Verum.

---

## 9. O que a verificação NÃO faz {#9-what-verification-does-not-do}

A honestidade faz parte do projeto. O compilador **não**:

- **Elimina todo bug.** A verificação prova as *propriedades que você
  escreve*. A corretude da própria especificação está fora do sistema.
- **Elimina o resolvedor da TCB para obrigações SMT.**
  `Fast`, `Formal`, `Thorough`, `Reliable` e `Certified` dependem do
  resolvedor SMT e da camada de tradução para obrigações descarregadas
  por SMT, porque `replay_smt_cert` retorna
  `Err(KernelError.UnsupportedSmtCertificate)` em vez de aceitar rastros
  opacos de resolvedores como derivações do núcleo. A verificação
  independente pelo núcleo aplica-se a termos de prova nativos fechados
  (`.vproof` / `verum-native/1`).
- **Lida com não determinismo concorrente ilimitado.** O raciocínio
  assíncrono é sequencial (*happens-before* + escalonamento bem
  fundado); preempção arbitrária não é um alvo de verificação de
  primeira classe. Use `@lock_level(level: N)` e `@lock_order` para
  verificar a ordenação de aquisição de locks contra deadlocks.
- **Substitui testes.** Provas cobrem a máquina abstrata; testes cobrem
  a concreta (precisão de ponto flutuante, peculiaridades do SO, bordas
  de ABI). Execute ambos.
- **Substitui revisão.** Um axioma `@framework` é tão confiável quanto
  sua citação. Se a citação estiver errada, a prova é vácua. Axiomas de
  framework devem ser revisados pelo mantenedor.

---

## 10. Sequência de leitura {#10-reading-sequence}

Se você é novo na verificação do Verum e deseja a visão completa, leia as
subseções nesta ordem:

1. [Contratos](./contracts.md) — a linguagem de anotações.
2. [Reflexão de refinamentos](./refinement-reflection.md) — como tipos
   de refinamento se estendem com lógica definida pelo usuário.
3. [Codificação de ADT](./adt-encoding.md) — como tipos soma são
   axiomatizados.
4. [Roteamento SMT](./smt-routing.md) — como obrigações chegam a um
   resolvedor.
5. [Ajuste de resolvedores](./solver-tuning.md) — cada botão de
   configuração que o subsistema de resolvedores expõe, com receitas
   prontas para copiar e colar em fluxos comuns (sensível a latência,
   CI, depuração, pesquisa).
6. [Provas](./proofs.md) — a DSL de táticas.
7. [DSL de táticas](./tactic-dsl.md) — criação de táticas
   personalizadas.
8. [Núcleo confiável](./trusted-kernel.md) — o núcleo LCF.
9. [Contraexemplos](./counterexamples.md) — o que o resolvedor retorna
   quando a prova falha.
10. [Exportação de provas](./proof-export.md) — formato de envelope e
    importação entre ferramentas.
11. [Cúbico & HoTT](./cubical-hott.md) — raciocínio equacional além do
    SMT.
12. [Axiomas de framework](./framework-axioms.md) — confiança
    estratificada.
13. [Verificação gradual](./gradual-verification.md) — o espectro de
    estratégias (referência completa).
14. [Fluxo de trabalho na CLI](./cli-workflow.md) — uso completo dos
    comandos.
15. [Corpora de provas](./proof-corpora.md) — como corpora de provas em
    larga escala são estruturados em Verum.
16. [Auditoria de honestidade de provas](./proof-honesty.md) —
    classificação de corpos de prova, diagnósticos de código-fonte e a
    saída JSON de `verum audit --proof-honesty`.
17. [Auditorias de consistência de coordenadas + solidez de framework](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (portão do supremo das
    coordenadas citadas) e `verum audit --framework-soundness`
    (classificador K-FwAx do lado do corpus), conectando verificações de
    solidez em tempo de núcleo e em tempo de auditoria.
18. [Coerência operacional](./coherence.md) —
    `core/verify/coherence.vr`: protocolo portador `CoherenceCert`, soma
    de 3 vias `CoherenceVerdict`, instância concreta
    `IdentityCoherenceCert` e os degraus `coherent_static` /
    `coherent_runtime` / `coherent` de `VerifyStrategy` (ν = ω·2+3 /
    ω·2+4 / ω·2+5).

Se você tiver apenas dez minutos, leia
[Verificação gradual](./gradual-verification.md) e
[Núcleo confiável](./trusted-kernel.md). Juntos, eles cobrem 80% do
projeto.

---

## 11. A disciplina multinúcleo {#11-the-multi-kernel-discipline}

O Verum compara a verificação direta de termos de prova com uma
implementação de Normalização por Avaliação (NbE). Ambas consomem a
mesma linguagem de certificados e compartilham representações de sintaxe
e de níveis de universo. Um terceiro espaço no registro,
`KernelV0Kernel`, invoca o verificador direto antes de verificar a
política do manifesto de bootstrap; ele não é um terceiro algoritmo
independente de verificação de termos.

A auditoria diferencial em processo, a auditoria de mutação e a
auditoria do verificador de referência em Lean exercitam modos de falha
complementares. Controles positivos estabelecem casos suportados;
controles de rejeição e um dublê de teste que sempre aceita verificam que
falhas são observáveis. A concordância nessas entradas é evidência de
regressão, não uma prova geral de solidez nem uma reivindicação de
tecnologia exclusiva.

Veja [verificação diferencial](./two-kernel-architecture.md) para os
mecanismos e [o perfil Noesis](./knowledge-systems.md) para saber como
registrar seus resultados separados.

---

## 12. Além do núcleo — camadas de metassolidez {#12-beyond-the-kernel-meta-soundness-layers}

Módulos adicionais descrevem reflexão, dependências de teoria, lógica de
separação e obrigações de preservação do compilador. Sua contribuição
deve ser lida no nível que eles implementam:

- **Inventários de reflexão e fundação** registram requisitos
  metateóricos declarados. Uma elevação de universo ou uma verificação de
  inclusão de conjuntos em rótulos de requisitos não é uma prova da
  consistência própria de uma teoria.
- **Raciocínio de separação** possui asserções explícitas de heap e
  classificações de fidelidade de ponte. A preservação através da ponte
  selecionada faz parte da afirmação, não uma implicação de seu nome.
- **Atestação de geração de código** registra invariantes de simulação
  propostos e o status de suas evidências. Um teorema citado sobre
  compiladores não verifica automaticamente os passos de rebaixamento do
  Verum.
- **O corpus `kernel_v0`** descreve julgamentos e manifestos de
  bootstrap. O invólucro Rust do registro verifica essas declarações; ele
  não executa um verificador Verum auto-hospedado.

Essas superfícies sustentam um objetivo ambicioso: dependências
inspecionáveis desde as fundações até os programas e o comportamento
operacional. Cada mecanismo adicionado precisa de seu próprio contrato
executável e evidência antes que resultados subsequentes possam
apoiar-se nele.

---

## 13. O catálogo completo de portões de auditoria {#13-the-full-audit-gate-catalog}

Toda afirmação de verificação é mecanicamente inspecionável.
`verum audit` expõe **51 portões de auditoria individuais** organizados
em oito faixas de inspeção mais o agregador `--bundle` (52 flags de
portão no total), junto de sete modificadores específicos do comando de
saída e seleção: `--backend`, `--details`, `--direct-only`, `--docker`
(modificador de backend de contêiner para `--cross-format-roundtrip`),
`--format`, `--no-coord` (ignora a auditoria de coordenadas por teorema
ativada por padrão durante um `verum audit` simples) e `--strict`.

**Faixa de solidez do núcleo** (12 portões): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Faixa ATS-V** (6 portões): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` · `--yoneda`.

**Faixa de framework + citações** (10 portões): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Faixa de higiene + coerência** (7 portões): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Faixa de formato cruzado + exportação** (3 portões): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Faixa de mecanização + cobertura** (6 portões): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Faixa de ferramental** (2 portões): `--proof-term-library` ·
`--signatures`.

**Faixa de stdlib pré-compilada + registro** (5 portões):
`--stdlib-layers` (classificação de camadas sobre o arquivo embutido) ·
`--proof-archive` (decodifica a tabela `theorems` do arquivo e resolve
novamente cada um) · `--cross-format-roundtrip` (ida e volta por teorema
sobre todo `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (retrato por regra do que foi provado ou
admitido) · `--attribute-registry` (exporta todo atributo que o
compilador conhece, com alvos e aridade).

**Agregador**: `--bundle` executa os portões de auditoria configurados e
publica recibos de execução atuais em `target/audit-reports/bundle.json`,
com um novo ID de execução e hash do executável. `checks_passed`
registra o status de execução; `l4_load_bearing` é falso. O pacote não
carrega relatórios por portão anteriores como evidência e não certifica
todos os teoremas ou camadas de verificação. Use
[reprodução nativa de provas](../tooling/native-proof-replay.md) para
admissão exata de certificados por execução.

Veja [Portões de solidez](./soundness-gates.md) para a formalização em
nível de predicado e
[ATS-V → protocolo de auditoria](../architecture-types/audit-protocol.md)
para o detalhamento faixa por faixa e esquemas JSON.

---

## Inventário de recursos {#feature-inventory}

Resumo dos componentes de verificação ao longo desta seção:

**Núcleo de verificação**

- **Despacho em duas camadas** — `VerificationLevel` × `VerifyStrategy`
  com tabela de política verificada por máquina (`evaluate_attempt`).
  Treze estratégias na escala gradual.
- **Tipos de refinamento + reflexão** — predicados puros do usuário
  elevados em axiomas de resolvedor, incluindo projeções sobre campos de
  registro e métodos de protocolo.
- **Codificação de ADT** — tipos de dados SMT nativos por variante com
  reuso em cache de tipos de ordenação.
- **Primitivas cúbicas / HoTT** — `PathTy`, `HComp`, `Transp`, `Glue`
  como regras de núcleo de primeira classe com validação de subtermos.
- **DSL de táticas** — combinadores em forma de bloco, metaprogramação
  Quote/Unquote/GoalIntro, registro de pacotes de táticas em nível de
  cog (sombreamento Project &gt; ImportedCog &gt; Stdlib) e módulos de
  táticas da biblioteca padrão.
- **Ciclo de vida de contraexemplos** — extração → minimização
  sintática (pura, sempre ativa) → minimização semântica
  (delta-debugging, Thorough/Certified) → sugestões de correção.
- **Diagnósticos de gatilhos** — validação estrutural W502 / W503 / W504
  de todo gatilho de quantificador.

**Fronteira de confiança**

- **Verificador minimalista de certificados** — termos fechados de tipo
  Π/Σ/identidade; sua autoridade é separada dos mecanismos mais amplos
  de `CoreTerm`.
- **Comparação NbE** — um algoritmo alternativo com auxiliares
  compartilhados de sintaxe e níveis de universo.
- **Envelopes de certificados SMT** — `replay_smt_cert` valida esquema de
  envelope, backend, etiqueta de regra e hash da obrigação antes de
  retornar `Err(KernelError.UnsupportedSmtCertificate)`; rastros de
  resolvedores não são reproduzidos nem confiados como derivações de
  prova do núcleo.
- **Inventários de fundação e reflexão** — requisitos declarados e
  verificações de política, distintos de provas de consistência.
- **Lógica de separação e atestação do compilador** — obrigações
  explícitas de ponte e preservação com seu status individual de
  evidência.
- **Corpus de bootstrap `kernel_v0`** — descrições de regras do lado do
  Verum e um invólucro apoiado em manifesto em torno do verificador
  direto.

**Saídas**

- **Exportação (`verum export`)** — suporta `typed-ir` (AST tipada
  versionada de arquivo único) e `owl2-fs` (ontologia OWL 2); recusa
  formatos de assistentes de prova externos (`lean`, `coq`, `agda`,
  `dedukti`, `metamath`) com código de saída `106` antes de gravar
  qualquer saída; veja [Exportação de provas](./proof-export.md).
- **Extração de programas** — elevação Curry-Howard de provas
  construtivas para código executável (Verum / OCaml / Lean / Coq) via
  `@extract` / `@extract_witness` / `@extract_contract` além da
  diretiva `realize="<fn>"` para invólucros de vinculação nativa.

**Observabilidade**

- **Perfilamento em nível de obrigação** — detalhamento
  `--profile-obligation` com tempos por obrigação.
- **Canais laterais de diagnóstico do resolvedor** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` encadeados através de cada
  adaptador de resolvedor.
- **Stdlib `core.verify`** — superfície voltada ao usuário espelhando os
  tipos `VerificationLevel` / `ProofAttempt` / `VerificationOutcome` /
  `CoherenceCert` / envelope de certificado do compilador.
- **Envelope `SmtCertificate` (esquema v1)** — portão `schema_version`,
  `verum_version` + `created_at` + `metadata` livre, validação de
  esquema verificada por máquina antes da recusa
  `UnsupportedSmtCertificate` na reprodução.
- **Catálogo de portões de auditoria** — 51 portões individuais de
  inspeção em oito faixas mais o agregador `--bundle` registrando
  recibos de execução por execução (`l4_load_bearing: false`) e sete
  modificadores específicos do comando.

## Veja também {#see-also}

- [Arquitetura → núcleo confiável](../architecture/trusted-kernel.md)
  (perspectiva de hardware/ABI sobre o mesmo núcleo)
- [Arquitetura → integração SMT](../architecture/smt-integration.md)
  (pontos de integração para substituir backends)
- [Linguagem → tipos de refinamento](../language/refinement-types.md)
  (sintaxe de superfície)
- [Ferramental → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)

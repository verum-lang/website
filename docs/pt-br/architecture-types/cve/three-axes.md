---
sidebar_position: 2
title: "CVE — três eixos (C / V / E)"
description: "Construtivo / Verificável / Executável: as três dimensões independentes cujas combinações produzem a taxonomia de sete símbolos do CVE."
slug: "/pt-br/docs/architecture-types/cve/three-axes"
locale: "pt-br"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — três eixos (C / V / E) {#cve-three-axes-c-v-e}

## Autoaplicação CVE do documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definição (define os três eixos; não é um
teorema a ser provado). A demonstração de independência na §4 é
`[T]` Teorema (existe uma testemunha para cada célula da
tabela-verdade).

O arcabouço Construtivo / Verificável / Executável sustenta-se ou
rui com a **independência** de seus três eixos. Se qualquer um dos
eixos fosse derivável de outro, o arcabouço colapsaria em uma
grade bidimensional; os sete status canônicos colapsariam
correspondentemente em quatro. A independência não é, portanto,
estética — é a propriedade estrutural que torna o arcabouço
portante.

Esta página documenta cada eixo com precisão, apresenta exemplos
ao longo de toda a faixa presente/parcial/ausente e demonstra a
independência exibindo artefatos em cada combinação significativa.

## 1. Eixo 1 — Construtivo (C) {#1-axis-1-constructive-c}

Uma afirmação é **construtiva** quando existe um procedimento que
produz uma testemunha — um valor, um termo de prova, um objeto
computacional — que a linguagem pode manipular como uma entidade
de primeira classe.

### 1.1 Faixa de construtividade {#1-1-range-of-constructiveness}

| Modo | Significado | Superfície Verum |
|------|-------------|------------------|
| **Presente** | Construtor realizado; testemunha computável. | `fn id<T>(x: T) -> T { x }` — a identidade polimórfica é um construtor. |
| **Parcial** | Construtor formulado; o tipo da testemunha existe, mas nenhum habitante é exibido. | `type Halts is (Program);` (sem construtor) |
| **Ausente** | Nenhum construtor, nem mesmo parcial; a afirmação é puramente descritiva. | "Este problema é difícil." |

### 1.2 Por que a construtividade importa {#1-2-why-constructiveness-matters}

Um teorema provado por redução ao absurdo clássica sem exibir uma
testemunha é *verdadeiro*, mas *não construtivo*. Em um contexto
de verificação, a distinção tem consequências reais:

- Uma prova construtiva de `∃ x. P(x)` permite ao programa *usar*
  a testemunha — extraí-la, entregá-la, executá-la.
- Uma prova não construtiva informa ao programa que a testemunha
  existe, mas não oferece nenhuma forma de obtê-la.

O projeto de `verum extract` + extração de programas do Verum apoia-se na
construtividade (`verum extract` atualmente emite andaimes de código-fonte por
alvo — `.vr`, `.ml`, `.lean`, `.v` — a partir de atributos `@extract` /
`@extract_witness` / `@extract_contract` em vez de realizar extração completa
de termos de prova elaborados). Um `[T]` Teorema com conteúdo de prova apenas
clássico permanece metateórico em vez de se reduzir a código executável.

### 1.3 Construtividade vs. relevância de prova {#1-3-constructiveness-vs-proof-relevance}

Construtividade *não* é o mesmo que a disciplina de proposições
como tipos da relevância de prova. Uma prova proposicionalmente
relevante ainda pode ser clássica (usando LEM internamente); uma
prova construtiva pode ser proposicionalmente irrelevante
(construída em `Prop` em vez de `Set`/`Type`).

O Verum carrega ambas as distinções de forma independente:

- A construtividade vive no eixo C.
- A relevância de prova vive na disciplina de nível de universo
  (`Type vs Prop`).

Os dois eixos interagem no momento da extração: provas
construtivas + relevantes extraem-se de forma limpa; provas não
construtivas + irrelevantes não se extraem de forma alguma.
Consulte [verificação → extração de programas](../../verification/program-extraction.md)
para a matriz completa de extração.

## 2. Eixo 2 — Verificável (V) {#2-axis-2-verifiable-v}

Uma afirmação é **verificável** quando existe um procedimento
efetivo — um verificador de tipos, um núcleo, uma reprodução de
certificado de prova, um procedimento de decisão — que, dada uma
testemunha candidata, decide se ela satisfaz a afirmação.

### 2.1 Faixa de verificabilidade {#2-1-range-of-verifiability}

| Modo | Significado | Superfície Verum |
|------|-------------|------------------|
| **Presente** | Verificação algorítmica, tempo limitado. | `Int { self > 0 }` — o motor de verificação automatizada decide instâncias. |
| **Condicional** | Efetiva apenas sob suposições declaradas. | "Parada em entradas terminantes" — verificação condicional. |
| **Externa** | Verificação delegada a uma base externa confiável. | `[P]` Postulado citando um teorema publicado. |
| **Ausente** | Nenhuma verificação, nem mesmo parcial. | Uma afirmação declarada sem procedimento. |

### 2.2 A verificabilidade é o substrato da auditoria {#2-2-verifiability-is-the-audit-substrate}

A verificabilidade importa porque a *auditoria* de uma afirmação
depende de reexecutar o verificador. Uma afirmação que é
construtiva, mas não verificável, é *útil* (a testemunha existe),
porém *inauditável* — nenhum terceiro consegue confirmá-la sem
rederivar a testemunha.

É por isso que o status `[T]` Teorema do Verum exige tanto C quanto
V: o teorema deve ser construtivamente provável *e* a prova deve
ser reverificável por um procedimento — tipicamente o núcleo
confiável reproduzindo um certificado de prova.

### 2.3 A hierarquia de verificadores {#2-3-the-verifier-hierarchy}

A escada `VerifyStrategy` do Verum em `core.architecture.types`
(nove estratégias estritamente ordenadas; consulte
[verificação → verificação gradual](../../verification/gradual-verification.md)
para a escada gramatical completa `@verify(...)`) é precisamente
uma hierarquia de V:

- `runtime` — a verificabilidade é "a asserção executa em tempo de
  execução"; o V mais fraco.
- `static` — verificações em nível de fluxo de dados; apenas em
  nível de tipos.
- `fast` — descarga automatizada limitada.
- `formal` — descarga automatizada completa; o V típico para código
  entregue.
- `proof` — prova por tática verificada pelo núcleo.
- `thorough` / `reliable` / `certified` / `synthesize` — V
  progressivamente mais forte (com `certified` adicionando
  materialização de certificado e reverificação pelo núcleo).

O *V mais forte* de uma afirmação é a estratégia mais forte que a
admite. O Verum registra a estratégia mais forte obtida para cada
artefato — uma afirmação que admite `formal` é registrada como tal,
não rebaixada silenciosamente para `runtime`.

## 3. Eixo 3 — Executável (E) {#3-axis-3-executable-e}

Uma afirmação é **executável** quando o construtor reduz-se a
código de máquina executável — bytecode, nativo, kernel de GPU —
sem perder a propriedade que a afirmação declara.

### 3.0 Os três sentidos de executabilidade {#three-senses}

O termo "executável" no uso cotidiano carrega vários sentidos
operacionalmente distintos. Confundi-los é uma fonte típica de
julgamentos obscuros que mascaram o estado real de um artefato. O
eixo CVE-E apoia-se em **um** desses sentidos e deve distingui-lo
de seus vizinhos. O enum `ExecutabilitySense` do Verum
(`core.architecture.types.ExecutabilitySense`) expõe todos os
três; o pino de solidez `executability_sense_canonical_unique`
(`core/architecture/types.vr`) garante que exatamente um deles
(`StructuralReadiness`) ancore CVE-E.

| Sentido | Significado operacional | Canônico para CVE-E? |
|---------|-------------------------|----------------------|
| **`StructuralReadiness`** | O artefato admite uma representação funcional implantável em qualquer ambiente da classe declarada. Prontidão como uma **propriedade do artefato**, não o fato da execução presente. | Sim — ESTE É o conteúdo do eixo E. |
| **`CurrentExecution`** | O artefato está, neste momento, em execução em produção: o programa executa em produção, a lei aplica-se em juízo, o modelo atende requisições. | Mais forte; caracteriza maturidade L0 completa (`[T]` Teorema no sentido de [seven-symbols](./seven-symbols.md)), mas NÃO é o eixo E. |
| **`PostFactumChronicle`** | Histórico acumulado de execuções passadas: registros de execução, o histórico de rastros do artefato. | Material para a crônica de antifragilidade (consulte [overview §1.2 erosões](./overview.md#three-erosions) e [crônica de revisões arquiteturais](./architectural-revisions.md)), NÃO o eixo E. |

**Confusões típicas.** *"O artefato é executável porque certa vez
executou"* (o terceiro sentido usurpa o primeiro); *"o artefato é
executável porque neste exato momento está executando"* (o segundo
usurpa o primeiro, mesmo que a operação atual possa não implicar
prontidão estrutural para uma nova implantação); *"o artefato é
executável porque em princípio poderia executar"* — sem confirmação
de prontidão estrutural — é retórica sem conteúdo.

A auditoria CVE do eixo E verifica sempre o **primeiro** sentido:
pela descrição do artefato é possível construir ou implantar uma
representação funcional em um ambiente adequado sem recorrer a
recursos externos não verificáveis. Essa é a "representação
funcional" na formulação canônica.

A canonicidade é portante: um `[T]` Teorema exige **prontidão
estrutural**, não "atualmente em execução" ou "executou no
passado". Citar execução passada como evidência de E é o ponto de
entrada típico para a colisão de registro
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
— uma auditoria que lê "executável" enquanto o artefato não é
reimplantável.

O auxiliar Verum `executability_sense_is_canonical_e` (espelhando
o método do núcleo `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) confirma
que, entre seus três construtores, apenas `StructuralReadiness` é
E-canônico:

| Construtor               | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Lado Verum — declare o sentido explicitamente quando importar
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Faixa de executabilidade {#3-1-range-of-executability}

| Modo | Significado | Superfície Verum |
|------|-------------|------------------|
| **Presente** | O construtor extrai para um artefato executável rodando em velocidade nativa (a barra de paridade). | Uma função `@verify(formal)` com `@extract(verum)`. |
| **Trivial** | A executabilidade não está em questão; a afirmação é uma definição ou fronteira. | Declaração `type X is …;`. |
| **Ausente** | O construtor existe na metateoria, mas não se reduz a código executável. | Muitos teoremas da matemática clássica cujas provas usam AC. |

### 3.2 A executabilidade aterrissa a verificação {#3-2-executability-lands-verification}

A executabilidade é o que faz a verificação *aterrissar em
produção*. Um certificado de prova que não se reduz a código
executável vive para sempre no corpus de provas, mas nunca afeta o
programa em execução. O Verum prefere agressivamente provas
C-e-V-e-E-positivas porque são essas que entram em produção.

É também por isso que o
[pipeline de extração de programas](../../verification/program-extraction.md)
do Verum é um subsistema de primeira classe em vez de um recurso
secundário: a extração foi projetada para tornar o eixo E operacional
(com `verum extract` atualmente emitindo andaimes de código-fonte `.vr`,
`.ml`, `.lean` e `.v` por alvo a partir de atributos `@extract`, enquanto o
rebaixamento completo de termos de prova elaborados permanece separado).

### 3.3 Executabilidade vs. eficiência {#3-3-executability-vs-efficiency}

A executabilidade é binária (o programa executa? sim/não). A
eficiência é ortogonal — um programa lento ainda é E-positivo. O
Verum acompanha o desempenho como uma preocupação separada por meio
das portas de
[verificação → desempenho](../../verification/performance.md).

## 4. Demonstrando a independência {#4-demonstrating-the-independence}

A independência dos três eixos é demonstrável exibindo artefatos
em toda combinação interessante.

| C | V | E | Glifo | Exemplo do mundo real |
|---|---|---|-------|-----------------------|
| presente | presente | presente | `[T]` Teorema | Uma função `@verify(certified)` com extração. |
| presente | trivial | presente | `[D]` Definição | `type DatabaseUrl is Text { … };`. |
| cond. | cond. | cond. | `[C]` Condicional | Um resultado do núcleo que vale apenas em hospedeiros POSIX. |
| presente | externo | presente | `[P]` Postulado | Limite inferior de Joux 2009, citado, mas não internalizado. |
| parcial | ausente | ausente | `[H]` Hipótese | Uma ideia de projeto não provada com atributo `@plan(...)`. |
| ausente | ausente | ausente | `[I]` Interpretação | Esboço em prosa pura aguardando realização. |
| presente | presente | ausente | (raro) | Prova em papel e caneta exposta no corpus sem extração. |
| ausente | presente | presente | (raro) | Uma verificação computável sem testemunha — por exemplo, uma asserção em tempo de execução. |
| presente | ausente | presente | (raro) | Código que executa, mas não possui especificação — o típico "TODO: prove later". |

As linhas "raro" são reais, porém incomuns. Os sete glifos
canônicos cobrem as combinações produtivas *comuns*; combinações
raras existem na prática, mas tipicamente migram para um dos sete
canônicos ao longo da vida do projeto.

O teste simples de independência: *exibir dois artefatos que
concordam em dois eixos e discordam no terceiro.* Todos os três
eixos admitem isso; logo, todos os três são independentes.

## 5. Referências cruzadas {#5-cross-references}

Cada referência cruzada carrega um **marcador de relação** em
itálico:
*arcabouço* (a declaração canônica que esta página especializa),
*especialização* (um caso mais específico do conteúdo desta página),
*refinamento* (adiciona detalhe sem alterar o escopo),
*instanciação* (aplicação concreta do conteúdo desta página),
*operacionalização* (mecaniza o conteúdo desta página) ou
*pino* (teste invariante cruzado).

- *arcabouço:* [Visão geral do CVE](./overview.md) — a lei
  arquitetural universal do CVE, incluindo
  [divulgação do substrato cognitivo](./overview.md#substrate-disclosure)
  e [fronteira de ancoragem formal](./overview.md#anchoring-disclosure).
- *especialização:* [Sete configurações](./seven-configurations.md)
  — tabela-verdade sobre C/V/E produzindo sete células produtivas.
- *especialização:* [Sete símbolos canônicos](./seven-symbols.md)
  — taxonomia de glifos a partir dos eixos C/V/E.
- *refinamento:* [Sete camadas](./seven-layers.md) — a aplicação em
  camadas dos mesmos três eixos.
- *refinamento:* [Higiene de articulação](./articulation-hygiene.md)
  — autoaplicação CVE-L6 + antipadrões da banda CVE-AH.
- *arcabouço:* [Crônica de revisões arquiteturais](./architectural-revisions.md)
  — crônica em L4 que governa a evolução dos próprios eixos.
- *operacionalização:* [Primitiva Lifecycle](../primitives/lifecycle.md)
  — a primitiva ATS-V que carrega os sete glifos.
- *operacionalização:* [Protocolo de auditoria](../audit-protocol.md)
  — término por meio de `Purpose` declarado
  (consulte [overview §4.3](./overview.md#purpose-disclosure)).

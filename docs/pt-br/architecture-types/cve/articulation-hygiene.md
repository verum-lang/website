---
sidebar_position: 6
title: "CVE — higiene de articulação (L6)"
description: "A disciplina que protege o arcabouço CVE contra armadilhas antifilosóficas: proibições de registro, auditoria de autoaplicação e a camada L6 onde o arcabouço é verificado contra si mesmo."
slug: "/pt-br/docs/architecture-types/cve/articulation-hygiene"
locale: "pt-br"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — higiene de articulação (L6) {#cve-articulation-hygiene-l6}

## Autoaplicação de CVE do documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema de autossustentação em L6 (o arcabouço
aplicado a si mesmo satisfaz as três proibições de registro —
veja §4 abaixo). O campo `self_reference` é diferente de `None`
porque a página documenta a própria verificação que a audita.

O arcabouço CVE é recursivamente autoaplicável: ele faz a *si
mesmo* as mesmas três perguntas que faz a todo outro artefato. A
aplicação recursiva é o que confere ao arcabouço seu status
fundamental — um arcabouço que não consegue articular a si mesmo
em seu próprio vocabulário é, por construção, mais fraco do que os
artefatos que afirma classificar.

A **higiene de articulação** é a disciplina que protege a
autoaplicação contra uma classe pequena, mas bem conhecida, de
armadilhas filosóficas. A higiene opera na camada CVE **L6** — a
camada onde o arcabouço é verificado contra si mesmo.

Esta página documenta as proibições de registro, a auditoria de
autoaplicação e como Verum expõe as violações.

## 1. Por que uma disciplina de articulação? {#1-why-an-articulation-discipline}

O arcabouço CVE é uma metadisciplina. Ele se aplica a:

- código comum (L0),
- termos de prova (L1),
- métodos de prova (L2),
- metateorias (L3),
- formas arquiteturais (L4),
- relatórios de auditoria (L5),
- o próprio arcabouço (L6).

Em L6 o arcabouço está sendo aplicado *ao* próprio arcabouço. Essa
recursão admite antipadrões bem conhecidos oriundos da filosofia
da linguagem:

- **Autorreferência sem operador.** Afirmar "esta sentença é
  construtiva" sem especificar *em que registro* a afirmação
  vive.
- **Colisão de registro.** Misturar vocabulário do nível de objeto
  e do metanível em uma única afirmação.
- **Universalidade sem fundamentação.** Afirmar "toda afirmação é
  tipada em C" sem especificar a camada à qual a universalidade se
  aplica.

Essas armadilhas são sutis. Elas não aparecem como erros óbvios
durante o desenvolvimento; aparecem como *inconsistência lógica na
crônica de auditoria*. A higiene de articulação as captura antes
que isso ocorra.

## 2. A disciplina de proibição de registro {#2-the-register-prohibition-discipline}

A higiene de articulação de Verum impõe três proibições de
registro em L6:

### 2.1 Proibição 1 — nenhuma autorreferência sem operador {#2-1-prohibition-1-no-self-reference-without-operator}

Toda afirmação CVE na crônica de auditoria DEVE especificar a
camada à qual se aplica. Uma afirmação da forma "este artefato é
C-V-E" só é admissível quando a camada é explícita:

- Válido: "Em CVE-L0, `add(2, 3) = 5` é C-V-E."
- Válido: "Em CVE-L4, o Shape de `payment.checkout` é C-V-E."
- Inválido: "X é C-V-E." (qual camada? objeto? prova? arcabouço?)

Mistura de registros e incompatibilidades entre observador e
registro são capturadas no nível do sistema de tipos por
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
e
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036),
enquanto formas autorreferenciais sem uma testemunha explícita de
operador disparam
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040).

### 2.2 Proibição 2 — nenhuma mistura entre nível de objeto e metanível {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

Dentro de uma única afirmação, todos os termos devem habitar a
mesma camada. Uma sentença que combina vocabulário de L0 com
vocabulário de L4 é uma colisão de registro:

- Válido: "A função `f` (L0) tem tipo de refinamento `Int { self > 0 }`."
- Válido: "O cog `payment.checkout` (L4) tem Lifecycle `Theorem`."
- Inválido: "A função `f` tem Lifecycle `Theorem`." — `f` é L0;
  `Lifecycle` é L4. A afirmação é uma colisão de registro.

### 2.3 Proibição 3 — nenhuma universalidade sem fundamentação {#2-3-prohibition-3-no-ungrounded-universality}

Quantificações universais (∀, "todo", "sempre") devem especificar
a camada sobre a qual variam:

- Válido: "Todo cog anotado (L4) carrega um Lifecycle."
- Válido: "Toda regra do núcleo (L1/L2) é admissível no estágio `BoundedByOneInaccessible` da torre de reflexão MSFS (L3)."
- Inválido: "Toda afirmação é tipada em C." (sobre qual camada?
  apenas L0? todas as camadas?)

A universalidade sem fundamentação é a mais sutil das três: a
afirmação sem fundamentação *pode* ser verdadeira em toda camada,
mas a auditoria não consegue verificá-la mecanicamente porque o
alcance da quantificação está indefinido.

## 3. O portão de auditoria L6 {#3-the-l6-audit-gate}

Estes são critérios de revisão para afirmações de auditoria. O
atual `verum audit --bundle` não implementa uma verificação
universal de autoaplicação L6 sobre todos os diagnósticos,
citações e campos de relatório. Ele emite diagnósticos de execução
com `l4_load_bearing: false`; isso não deve ser apresentado como
prova de que toda regra de articulação foi verificada. Veja o
[protocolo de auditoria](../audit-protocol.md).

Predicados estruturados no nível de tipo na faixa de higiene de
articulação CVE (`AP-033`..`AP-040`) são implementados em
`crates/verum_kernel/src/arch_anti_pattern.rs`. Durante a fase
ATS-V do compilador (`phase_ats_v`), `AP-033`, `AP-035` (via
`strict: true`), `AP-037` e `AP-038` são conectados diretamente às
formas `@arch_module` analisadas; `has_plan_attribute` (`AP-034`),
`in_mature_corpus` (sinalizador de corpus de `AP-035`),
`observer_role_register_mismatches` (`AP-036`) e `self_module_path`
(`AP-040`) ainda não são preenchidos por `phase_ats_v` (e
`parse_foundation` aceita apenas os seis fundamentos CHL, portanto
`AP-039` é atualmente exercitado por meio de contextos programáticos do
núcleo e testes unitários/de sonda).

## 4. Autoaplicação — o arcabouço sobrevive? {#4-self-application-does-the-frame-survive}

O teste decisivo da higiene de articulação é se o arcabouço CVE,
quando aplicado a si mesmo, *satisfaz* as três proibições de
registro. A resposta é **sim** — por projeto.

A autoaplicação do arcabouço:

- *"O arcabouço CVE é construtivo?"* — Sim, em CVE-L6. O
  arcabouço é realizado como tipos Verum e despachantes de
  auditoria.
- *"O arcabouço CVE é verificável?"* — Sim, em CVE-L6. O manifesto
  de glifo CVE para regra é enumerável e auditado.
- *"O arcabouço CVE é executável?"* — Sim, em CVE-L6. Todo portão
  de auditoria é um subcomando executável.

Cada resposta especifica sua camada (CVE-L6). O vocabulário de
cada resposta permanece dentro de L6. A universalidade está
fundamentada na camada específica.

O arcabouço, portanto, *sobrevive* à sua própria higiene de
articulação. Essa é a propriedade que torna CVE adequado como uma
fundação e não apenas uma convenção.

## 5. Por que as proibições são necessárias {#5-why-the-prohibitions-are-necessary}

Um ceticismo natural: *"se o arcabouço sobrevive por aplicação
cuidadosa, por que expor as proibições explicitamente?"*

A resposta: as proibições não protegem o uso *projetado* do
arcabouço; elas protegem o uso *não intencional* do arcabouço. Uma
base de código que adota CVE pode produzir relatórios de auditoria
cuja prosa viola a disciplina de higiene. Sem critérios de revisão
L6, violações de registro se propagam silenciosamente para a
crônica de auditoria.

As proibições são, portanto, *critérios de qualidade sobre a
crônica de auditoria* — análogas a como o verificador de tipos é
um portão de qualidade sobre o código-fonte. Ambos impedem que
artefatos silenciosamente errados cheguem à produção.

## 6. Gatilhos comuns da proibição de registro em L6 {#6-common-l6-register-prohibition-triggers}

Três padrões violam mais comumente os critérios de revisão L6:

**Gatilho 1.** Uma mensagem de diagnóstico que usa vocabulário do
nível de objeto para descrever um conceito arquitetural:

- Inválido: "Esta *função* tem Lifecycle Theorem."
- Válido: "Este *cog* tem Lifecycle Theorem."

**Gatilho 2.** Um resumo de auditoria que agrega entre camadas
sem especificar a camada:

- Inválido: "Total de artefatos construtivos: 1024."
- Válido: "Total de artefatos construtivos CVE-L0: 1024.
  Total de artefatos construtivos CVE-L4: 64."

**Gatilho 3.** Uma citação de arcabouço que eleva um resultado sem
documentar o trânsito entre camadas:

- Inválido: "Citado sob `@framework(joux_2009, "Theorem 4.2")`."
- Válido: "Citado sob `@framework(joux_2009, "Theorem 4.2 — generic group lower bound")`."
  (a citação especifica *que tipo* de teorema em *qual camada*)

As correções para cada gatilho são mecânicas durante a revisão da
crônica e a autoria de diagnósticos.

## 7. A conexão L6 ↔ CVE-AH {#7-the-l6-cve-ah-connection}

A higiene de articulação em L6 conecta-se à faixa de higiene de
articulação CVE por meio de quatro antipadrões fundamentais:

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — o papel do observador diverge do registro do conteúdo da
  afirmação. Distinto de [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)
  do MTAC: `AP-029` dispara sobre decisões arquiteturais (uma
  refatoração reivindicada sem seu adjunto inverso); `AP-036`
  dispara sobre prosa da crônica de auditoria em que o registro do
  observador e o conteúdo da afirmação discordam.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — cog `[T]` em modo estrito sem um `CognitiveSubstrate`
  declarado. A autodivulgação do substrato faz parte da higiene L6;
  veja [visão geral §4.1 divulgação de substrato](./overview.md#substrate-disclosure).
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — cog `[T]` sob fundação não CHL (`CustomFoundation`) sem
  `FormalAnchoring` declarado. A lei arquitetural estende-se entre
  domínios apenas quando a ancoragem paralela é nomeada
  explicitamente; veja [visão geral §4.2 fronteira de ancoragem formal](./overview.md#anchoring-disclosure).
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — padrão `Shape` autorreferencial sem `SelfReferenceWitness`
  declarado. Operacionaliza a
  [disciplina de autorreferência](#self-reference-spec) abaixo
  ("nunca auto-X, sempre operador + ponto fixo"). Fecha o
  invariante aberto **R4** de revisão arquitetural.

Juntas, as regras de revisão da crônica em L6 cobrem colisões de
registro no nível da prosa, enquanto `AP-036`, `AP-038`, `AP-039` e
`AP-040` capturam colisões de registro no nível do sistema de tipos
e construções autorreferenciais sem testemunha.

## 8. Autorreferência: operador + ponto fixo como disciplina em nível de tipo {#self-reference-spec}

> **Declarações da seção.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek
> vivem todos dentro da ancoragem CHL (teoremas categoriais de
> ponto fixo). `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[T]` Teorema da lei arquitetural (operacionalizado via
> [`AP-040`](../anti-patterns/articulation.md#ap-040)).

O princípio da higiene de articulação é uma especialização do
fechamento em CVE para **construções autorreferenciais**, enunciado
em CVE-L4 (lei arquitetural) e operacionalizado em CVE-L0 por meio
de [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040):

> **Princípio (CVE-L4).** Para toda construção autorreferencial
> $X$ admitida em CVE-L0, a identidade da construção não é a
> afirmação nua "$X$ é $X$", mas o ponto fixo
> $\mathrm{Fix}(\mathcal{T}_X)$ de um operador explicitamente
> nomeado $\mathcal{T}_X$ sob um teorema de ponto fixo citado em
> CVE-L4.

A decomposição em CVE:

| Eixo | Realização |
|---|---|
| **C** | o operador $\mathcal{T}_X$ é dado **construtivamente** — uma regra explícita de transformação sobre o argumento |
| **V** | a existência do ponto fixo é **provada** via um teorema de ponto fixo: Banach para operadores contrativos, Tarski–Knaster para monótonos, Adamek para funtores contínuos em categorias cocompletas |
| **E** | o ponto fixo é **computado** — iterações $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$ são um programa |

O princípio aplica-se em todo domínio onde surge autorreferência:

| Domínio | A forma auto-X | Higiene de articulação |
|---|---|---|
| Matemática | "o conjunto de todos os conjuntos que não contêm a si mesmos" | operador + ponto fixo em uma categoria onde tal ponto existe e é único |
| Engenharia de software | código automodificável | ambiente de metaprogramação seguro em tipos; primeiro construir o operador de transformação, depois encontrar o ponto estável |
| Sistema jurídico | uma constituição que regula sua própria emenda | um procedimento formal de emenda (operador) + o ponto fixo como a constituição estável que sobrevive a iterações de emenda |
| Arquitetura de IA | um processo de treinamento automodificável | operador de meta-aprendizado + ponto fixo como a arquitetura estável que sobrevive ao metatreinamento |
| Estrutura organizacional | uma organização reestruturando a si mesma | procedimento formal de reestruturação (operador) + ponto fixo como a estrutura estável |

A técnica de higiene de articulação é o **contorno construtivo**
da família de teoremas de impossibilidade (Russell, Gödel, Tarski,
Lawvere e suas generalizações). Esses teoremas mostram: em um
sistema completo, qualquer formulação "auto-X" leva a um paradoxo.
A higiene fornece uma maneira operacional de trabalhar com
construções autorreferenciais **sem** cair em paradoxo: em vez de
"auto-X", um operador e seu ponto fixo em uma categoria adequada.
Aplicável não apenas na matemática, mas em qualquer domínio onde
análogos desses teoremas de impossibilidade operem (sistemas de
software via teoria da computabilidade, sistemas jurídicos via
teoremas de impossibilidade sobre autovalidação total, etc.).

A leitura operacional: **em CVE-L0 (nível de objeto), uma afirmação
autorreferencial só é admissível quando é rearticulada como o
ponto fixo de um operador explicitamente nomeado sob um teorema
de classe de ponto fixo em CVE-L4.** Toda declaração `Shape`
autorreferencial em CVE-L0 sem um `SelfReferenceWitness` explícito
é operacionalmente indistinguível de uma construção de paradoxo de
Russell; a afirmação nua "X é X" (ou seus análogos em CVE-L0 — um
cog que cita a si mesmo em `composes_with`, uma capacidade que
visa o próprio holon do cog, uma constituição que ratifica seu
próprio processo de emenda) dispara
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
(`Error` em modo estrito, `Warning` caso contrário).

Verum operacionaliza essa disciplina por meio de dois tipos de
primeira classe e um antipadrão dedicado.

### 8.1 Os dois tipos de primeira classe {#8-1-the-two-new-types}

#### Classificador por propriedade universal {#fixpoint-class-universal}

Categorialmente, um teorema de ponto fixo é a afirmação de que,
para uma categoria escolhida $\mathcal{C}$ e uma classe escolhida
de endomorfismos $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$,
todo $\mathcal{T} \in \mathcal{E}$ possui um ponto fixo
$\mathrm{Fix}(\mathcal{T})$ — e, quando aplicável, o ponto fixo é
único. O tipo das testemunhas de ponto fixo é, portanto, indexado
pela tripla $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

O tipo `FixpointClass` do lado Verum
(`core.architecture.types.FixpointClass`, espelhado por
`verum_kernel::arch::FixpointClass`) habita diretamente esse
classificador universal: ele é o tipo registro
$(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$,
onde cada componente é um enum separado:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

Os três teoremas nomeados — Banach, Tarski–Knaster, Adamek —
são produzidos por **construtores inteligentes** que fixam as
triplas canônicas $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$:

| Construtor inteligente | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | Unicidade |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | único |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | existência garantida; unicidade condicional |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | único a menos de isomorfismo canônico (álgebra inicial) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | conforme citado |

Uma testemunha é construída ergonomicamente chamando
`fixpoint_class_banach()` (correspondendo a
`verum_kernel::arch::FixpointClass::banach()`
no lado do núcleo), enquanto expõe a categoria e a classe de
endomorfismos como campos consultáveis de primeira classe em vez
de ocultá-los dentro de uma etiqueta plana.

A tripla é **aberta**: outros teoremas nomeados (variante de
reticulados de Knaster–Tarski, ponto fixo de Kleene em dcpos,
Brouwer para autoaplicações contínuas de conjuntos convexos
compactos, Lefschetz para aplicações algébrico-topológicas, ...)
são admitidos via `fixpoint_class_custom_fixpoint(citation)`
carregando uma citação `@framework(...)`, enumerável por meio de
`verum audit --framework-axioms`. À medida que novos teoremas de
ponto fixo são adicionados ao registro de arcabouços de um
projeto, o classificador universal se estende sem modificação de
nenhum enum.

Paridade cruzada: cada construtor inteligente e cada variante de
enum componente é testado por pino por
`pin_fixpoint_class_four_canonical` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

**`SelfReferenceWitness`**
(`core.architecture.types.SelfReferenceWitness`) empacota o
par operador + ponto fixo mais a classe de ponto fixo citada:

```verum
public type SelfReferenceWitness is {
    operator: Text,        // caminho para o cog que implementa T_X
    fixed_point: Text,     // caminho para o cog que implementa Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

A testemunha reside em `ShapeDeclarations.self_reference:
Maybe<SelfReferenceWitness>`
(`core.architecture.types.ShapeDeclarations`) ao lado de
`purpose`, `substrate`, `anchoring` e `e_sense`. O predicado
`check_self_reference_without_operator` de `AP-040` em
`crates/verum_kernel/src/arch_anti_pattern.rs` impõe que qualquer
cog cujo `Shape` exiba um padrão auto-X carregue uma testemunha
diferente de `None`.

### 8.2 A regra de detecção (AP-040) {#8-2-the-detection-rule-ap-040}

Em `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`
(exercitado por testes unitários do núcleo e `arch_probe`;
`ctx.self_module_path` ainda não é preenchido por `phase_ats_v` ou
`verum audit --arch-corpus`), o `Shape` de um cog exibe um **padrão
auto-X** quando `self_path` é não vazio e pelo menos uma das
seguintes condições ocorre:

1. O próprio caminho de módulo do cog (`self_path`) aparece em
   `composes_with` (a variante mais comum).
2. Uma entrada `Capability.Read` ou `Capability.Write` em `exposes`
   ou `requires` visa um recurso cuja string de tag contém
   `self_path` (por exemplo `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
   a partir do cog `synarc.governance.constitution`).
3. Uma `Capability.CustomCapability(tag)` em `exposes` ou
   `requires` cuja tag contém `self_path` (por exemplo
   `synarc:holon/<self>`).

Quando auto-X está presente, `AP-040` dispara (`Error` em modo
estrito, `Warning` caso contrário), a menos que
`Shape.declarations.self_reference` carregue uma testemunha
explícita.

### 8.3 Exemplo trabalhado — um cog de emenda constitucional {#8-3-worked-example-a-constitution-amendment-cog}

**Sem testemunha (dispara AP-040 quando `self_module_path` é fornecido):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // PRÓPRIO
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarações omitidas: o modo estrito dispara AP-037/AP-038, e AP-040
    // rejeita a autorreferência sem testemunha quando self_module_path é verificado
)
module synarc.governance.constitution;
```

O cog cita a si mesmo em `composes_with` (a forma do paradoxo de
Russell: "a constituição é composta pela constituição"). Sob
`check_self_reference_without_operator`, o modo estrito rejeita a
declaração com severidade `Error`.

**Com testemunha (admitido por AP-037, AP-038 e AP-040):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // PRÓPRIO, testemunhado
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

A testemunha rearticula o auto-X nu como: *a constituição é o
ponto fixo único do operador de emenda sob o teorema de Banach*.
`AP-040` admite o cog porque `self_reference` está presente;
qualquer teorema de ponto fixo customizado fornecido via
`fixpoint_class_custom_fixpoint(citation)` é pareado com um
marcador `@framework(...)` para que `verum audit --framework-axioms`
enumere a base citada.

### 8.4 A disciplina aplicada a recursos existentes da cadeia {#8-4-the-discipline-applied-to-existing-chain-features}

Vários conceitos no nível da cadeia que parecem autorreferência
são articulados como operador + ponto fixo. Os caminhos abaixo
nomeiam módulos no projeto **chain**, não na árvore do
compilador/stdlib de Verum — nenhum deles se resolve sob `core/` ou
`crates/`, e são exemplos externos ilustrativos:

| Conceito | Operador | Ponto fixo | Classe |
|---|---|---|---|
| Rotação de conjunto de validadores (§A2.6) | `synarc.consensus.rotation_operator` | conjunto ativo de validadores | `fixpoint_class_tarski()` (monótono em reticulado ponderado por participação) |
| Guardedness coindutiva de holon (§L6) | `synarc.cognition.holon_operator` | holon autossimilar em profundidade-N | `fixpoint_class_adamek()` (funtor contínuo em coálgebra) |
| Articulação canônica de Diakrisis (§A1.1) | `core.math.diakrisis.canonicalize` | forma canônica única | `fixpoint_class_banach()` (contrativo na métrica de Bures) |
| Autoaplicação do pacote de auditoria (§L4) | `chain.audit.self_audit` | cog de auditoria com status `[T]` | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

Cada um desses é uma autorreferência legítima porque o cog declara
explicitamente o operador e o ponto fixo. `AP-040` captura cogs
que exibem autorreferência sem declarar uma testemunha.

## 9. A disciplina aplicada — um exemplo de revisão de crônica {#8-the-discipline-applied-a-real-example}

Um breve exemplo trabalhado de revisão em L6 sobre prosa de
crônica. Suponha que uma nota da crônica de auditoria contenha:

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

A revisão contra a Proibição 3 sinaliza *universalidade sem
fundamentação* — sobre quais cenários? Todos os cenários possíveis,
a bateria padrão de cinco entradas ou pares customizados?

Reescrita com escopo explícito:

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

A afirmação delimitada nomeia a entrada exata e o ramo de veredito
para que um auditor possa verificar a afirmação diretamente contra
`target/audit-reports/counterfactual.json`.

## 10. Referências cruzadas {#9-cross-references}

Marcadores de relação conforme a convenção introduzida em
[three-axes §5](./three-axes.md#5-cross-references):

- *enquadramento:* [Visão geral de CVE](./overview.md) — lei
  arquitetural universal de CVE (esta página operacionaliza L6).
- *enquadramento:* [Três eixos](./three-axes.md) — eixos C/V/E cuja
  autoaplicação em L6 esta página audita.
- *enquadramento:* [Sete camadas](./seven-layers.md) — onde L6 se
  situa na estratificação.
- *operacionalização:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
  e [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
  — contrapartes no sistema de tipos para colisões de registro.
- *operacionalização:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  — autodivulgação de substrato (veja
  [visão geral §4.1](./overview.md#substrate-disclosure)).
- *operacionalização:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  — fronteira de ancoragem formal (veja
  [visão geral §4.2](./overview.md#anchoring-disclosure)).
- *operacionalização:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
  — disciplina de autorreferência operador+ponto fixo (veja
  [§8 acima](#self-reference-spec)).
- *operacionalização:* [Protocolo de auditoria](../audit-protocol.md)
  — executor de portões e escopo dos diagnósticos `--bundle`.

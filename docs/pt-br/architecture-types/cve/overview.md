---
sidebar_position: 1
title: "CVE — Construtivo / Verificável / Executável"
description: "O arcabouço universal de corretude que Verum aplica a toda proposição: tipos, teoremas, formas arquiteturais e provas."
slug: "/pt-br/docs/architecture-types/cve"
locale: "pt-br"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Construtivo / Verificável / Executável {#cve-constructive-verifiable-executable}

## Autoaplicação de CVE neste documento {#document-cve-declarations}

Esta página é, ela própria, um artefato CVE-L0 sujeito à disciplina
que documenta. Conforme o [§4.3 encerramento da auditoria](#purpose-disclosure),
a página declara seu propósito e seus limiares explicitamente para que
sua própria auditoria seja encerrada:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // cada conceito definido explicitamente
        v_min: CveThresholdV.NamedCertification, // passa nos portões de build e validação do site
        e_min: CveThresholdE.StructurallyReady,  // página pronta para implantação e leitura no site
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulado da lei arquitetural CVE
(esta página **enuncia** a lei; a lei é **aplicada** por
páginas posteriores e operacionalizada pela
[faixa CVE-AH](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)).

CVE — **C**onstrutivo / **V**erificável / **E**xecutável — é
o arcabouço universal de corretude que Verum aplica a toda
proposição que o sistema pode carregar. Não é um recurso
específico de Verum; é uma *metadisciplina* que a linguagem importa,
aplica a si mesma recursivamente e utiliza para representar a fronteira
de confiança de cada artefato em uma forma única e legível por máquina.

A intuição motivadora é esta: sobre qualquer afirmação que valha a pena
fazer, vale a pena fazer três perguntas.

1. **Existe um construtor?** — existe um procedimento que
   produz uma instância do que está sendo afirmado (uma testemunha,
   um termo de prova, um valor)?
2. **Existe uma verificação?** — existe um procedimento efetivo que,
   dado um candidato, decide se ele é de fato uma instância?
3. **Ele executa?** — o construtor se reduz a código de máquina
   executável ou permanece um artefato de papel e lápis?

As três perguntas formam eixos ortogonais. Diferentes combinações
produzem estados qualitativamente distintos, capturados pelos
[sete símbolos canônicos CVE](./seven-symbols.md).

## 1. Por que um arcabouço universal? {#1-why-a-universal-frame}

Equipes de engenharia rotineiramente usam terminologia ad hoc — "isto é um
rascunho", "vamos verificar depois", "funciona, mas não está provado",
"é um stub" — sem um mapeamento preciso da prosa para um estado
verificável por máquina. O custo dessa imprecisão se acumula:

- Uma função de "rascunho" pode ser referenciada a partir de código de
  produção sem que ninguém perceba a cadeia de dependências.
- Um teorema "stub" pode ser o fundamento de uma afirmação de auditoria
  sem que ninguém perceba que a auditoria se reduz a uma referência
  circular.
- Um tipo "descontinuado" pode ser referenciado a partir de uma fronteira
  "verificada" sem produzir um diagnóstico óbvio — o verificador vê o
  tipo, não vê a descontinuação e assina a afirmação.

O CVE elimina essa imprecisão dando a cada artefato um único estado
canônico extraído de um vocabulário finito e exaustivo. Não há
"meio verificado" nem "quase um teorema". Todo artefato está em
exatamente uma configuração CVE, exposta por exatamente um glifo CVE,
e esse glifo faz parte da interface externamente observável do artefato.

### 1.1 A engenharia do conhecimento como objeto {#knowledge-engineering}

O CVE trata de uma classe de artefatos mais ampla do que qualquer
disciplina isolada: teorias e teoremas matemáticos, modelos físicos
e predições, sistemas de software e especificações, redes neurais e seu
treinamento, atos jurídicos e sua aplicação, normas e protocolos,
cursos e currículos, estruturas organizacionais e **qualquer outro
artefato no qual o conhecimento seja expresso para uso**. A classe é
aberta: à medida que novas disciplinas emergem — direito programável,
ciência verificável por máquina, ecossistemas de agentes autônomos,
infraestruturas de durabilidade civilizacional — cada uma exige a mesma
disciplina arquitetural. O CVE é a lei arquitetural universal
aplicável a todas elas.

### 1.2 As três erosões às quais um sistema de conhecimento deve sobreviver {#three-erosions}

Todo sistema de conhecimento em CVE-L5 (nível de corpus) cujo propósito
declarado inclua uma vida útil superior a uma geração sofre três
classes de erosão. O arcabouço CVE em CVE-L4 defende contra todas as
três simultaneamente quando aplicado de CVE-L0 a CVE-L6:

1. **Erosão lexical.** Termos sofrem deriva de significado. O que se lê
   com precisão no momento da autoria torna-se ambíguo, polivalente ou
   inaplicável décadas depois. Isso afeta teoremas matemáticos (mudanças
   de convenção metamatemática), atos jurídicos (evolução da doutrina
   jurídica), interfaces de software (incompatibilidades de versão) e
   modelos científicos (mudança de paradigma).

2. **Erosão instrumental.** Sistemas de verificação, modelos
   computacionais, instrumentos de medição e linguagens de programação
   sucedem uns aos outros. Uma prova em um sistema, quando o conjunto de
   ferramentas muda, exige rederivação. Um programa compilado para um
   formato exige portabilidade; uma medição feita com um instrumento
   exige recalibração na geração seguinte. Um sistema de conhecimento
   preso a implementações específicas diverge de seu ambiente de
   execução.

3. **Erosão de registro.** Sem um critério explícito, a fronteira entre
   asserção formal, princípio metodológico, observação descritiva e
   gesto retórico se dissolve. O sistema de conhecimento se enche de
   asserções cujo estatuto é indistinguível: o que é verificável, o que
   é aceito por fé, o que é executável, o que é mero acompanhamento
   retórico?

O fechamento trieixo do CVE — testemunha construtiva (defende contra
afirmações sem fundamento), verificação comprovável (defende contra
afirmações inescrutáveis), representação executável (defende contra
afirmações puramente verbais) — derrota todas as três erosões
simultaneamente. Todo corpus CVE-L5 construído com fechamento CVE
sobrevive a gerações de mudança de ferramentas; todo corpus CVE-L5 sem
fechamento CVE é dissolvido pela erosão a uma taxa proporcional aos
eixos ausentes.

### 1.3 O princípio em uma frase {#cve-principle}

Todo artefato de conhecimento $A$ — teorema, modelo teórico, programa,
lei, protocolo, arquitetura de rede neural, simulação, especificação,
programa educacional, estrutura organizacional — deve satisfazer
simultaneamente três eixos:

1. **Construtividade (C).** $A$ possui uma testemunha construtiva
   explícita: um objeto concreto que realiza $A$, ou um procedimento
   formal que produz tal objeto.
2. **Verificabilidade (V).** $A$ possui uma verificação formal de suas
   propriedades declaradas, executável mecanicamente — seja uma prova
   em um sistema de verificação, uma bateria de testes com cobertura
   declarada, conformidade formal de contrato ou aprovação em um
   protocolo de certificação estipulado.
3. **Executabilidade (E).** $A$ possui uma representação operacional no
   sentido de **prontidão estrutural para execução**: um programa
   implantável em um ambiente adequado; um funtor atuando entre
   categorias; um protocolo implantável entre partes; uma instrução
   para um executor; uma lei com procedimento de aplicação; um modelo
   treinado pronto para aceitar entradas; um cenário de simulação.
   Prontidão como propriedade do artefato, distinta do fato da execução
   presente e da crônica *post-factum* de execuções passadas — veja os
   [três sentidos de E](./three-axes.md#three-senses).

A violação de qualquer um dos eixos **em relação ao propósito declarado
do artefato** (veja [encerramento da auditoria](#purpose-disclosure))
qualifica $A$ como defeituoso e aciona uma de três ações: reposição do
componente ausente, rebaixamento de estado ou exclusão. O CVE é
**arquitetural**, não específico de domínio: não é derivado de dentro
de um domínio específico, é **escolhido** como lei de construção. A
justificativa é operacional — quando aplicado de forma consistente, o
CVE protege qualquer sistema de conhecimento das três erosões da §1.2,
garante compatibilidade com a evolução das ferramentas e sustenta a
durabilidade.

O CVE é **uma** lei arquitetural possível da engenharia do conhecimento,
não a única concebível. Tripartições alternativas são imagináveis e
podem ser racionais sob objetivos diferentes. A vantagem do CVE é o
fechamento operacional em três eixos escolhidos de modo a cobrir o ciclo
completo, da construção do artefato, passando por sua verificação, até
seu uso executável. Adotar o CVE é adotá-lo por essas propriedades, não
como dogma. Divulgar o substrato cognitivo (veja §4.1 abaixo) faz parte
dessa honestidade operacional.

## 2. Os três eixos em detalhe {#2-the-three-axes-in-detail}

### 2.1 Construtivo (C) {#2-1-constructive-c}

Uma afirmação é **construtiva** quando existe um procedimento que
produz uma instância — um valor, um termo de prova, uma testemunha —
que o sistema pode manipular como um objeto de primeira classe.

| Modo | Significado | Exemplo |
|---|---|---|
| **Presente** | Um construtor é realizado na linguagem; a testemunha é computável. | `fn id<T>(x: T) -> T { x }` — um construtor para a identidade polimórfica. |
| **Parcial** | Um construtor é *formulado*, mas não realizado; o tipo da testemunha existe, mas nenhum habitante é exibido. | `type Halts is (Program);` declarado sem um produtor construtivo de testemunha. |
| **Ausente** | Nenhum construtor, nem mesmo parcial; a afirmação é puramente descritiva. | "X é um problema difícil." |

A construtividade não é binária; é a afirmação de que você pode
*entregar a alguém* uma instância. Um teorema provado por redução ao
absurdo clássica sem construção de testemunha é *menos* construtivo
do que um provado exibindo a testemunha — mesmo que ambos sejam
igualmente verdadeiros.

### 2.2 Verificável (V) {#2-2-verifiable-v}

Uma afirmação é **verificável** quando existe um procedimento efetivo
(procedimento de decisão, verificador de tipos, reverificador de núcleo
ou reprodução de certificado de prova) que, dado um candidato a
testemunha, decide se ele satisfaz a afirmação.

| Modo | Significado | Exemplo |
|---|---|---|
| **Presente** | O sistema carrega uma verificação algorítmica executada em tempo limitado. | Tipo de refinamento `Int { self > 0 }` — o motor de verificação formal decide as instâncias. |
| **Condicional** | A verificação é efetiva apenas sob premissas declaradas. | "Parada em entradas que terminam" — verificável somente se a terminação for dada. |
| **Ausente** | Nenhuma verificação, nem mesmo parcial; a afirmação é asseverada sem procedimento. | Um Postulado `[P]` citado de um corpus externo (V interno ausente, delegado externamente). |

A verificabilidade é o *substrato de auditoria*. Uma afirmação
construtiva mas não verificável ainda pode ser útil (a testemunha
existe), mas nenhum terceiro pode confirmá-la sem rederivar a
testemunha do zero.

### 2.3 Executável (E) {#2-3-executable-e}

Uma afirmação é **executável** quando o construtor se reduz a código
executável em uma máquina-alvo — bytecode, nativo, kernel de GPU — sem
perder a propriedade que a afirmação declara.

| Modo | Significado | Exemplo |
|---|---|---|
| **Presente** | O construtor é extraído para um programa ou binário executável em velocidade nativa (a barra de paridade). | Uma função `@verify(formal)` com `@extract(verum)`. |
| **Trivial** | A executabilidade não está em questão; a afirmação é uma definição ou marcador de fronteira. | Uma declaração `type X is …;`. |
| **Ausente** | O construtor existe na metateoria, mas não se reduz a código executável. | Muitos teoremas da matemática clássica cujas provas usam AC. |

A executabilidade é o que faz a verificação *chegar* à produção. Verum
prefere agressivamente provas positivas em C, V e E porque essas são
as que entregam código; o raciocínio exclusivamente clássico é
permitido, mas marcado.

## 3. A ortogonalidade dos três eixos {#3-the-orthogonality-of-the-three-axes}

Os três eixos são *independentes*. Cada combinação de presente /
ausente entre os três é um estado significativo, e os
[sete símbolos canônicos CVE](./seven-symbols.md) cobrem exatamente as
combinações que surgem na prática. Algumas células ilustrativas:

| C | V | E | Glifo | Nome do estado |
|---|---|---|---|---|
| presente | presente | presente | `[T]` | **Teorema** — fechamento completo; a afirmação mais forte que Verum pode fazer. |
| presente | trivial | presente | `[D]` | **Definição** — uma fronteira estabelecida por decreto; nada a provar. |
| cond. | cond. | cond. | `[C]` | **Condicional** — provado sob hipóteses listadas. |
| presente | ext. | presente | `[P]` | **Postulado** — aceito via citação externa. |
| parcial | ausente | ausente | `[H]` | **Hipótese** — especulativa, com plano de maturação. |
| ausente | ausente | ausente | `[I]` | **Interpretação** — apenas descritiva; estado transitório. |
| n/a | n/a | n/a | `[✗]` | **Retratado** — retirado, mantido para registro. |

A tabela completa com a interpretação de cada célula está em
[Sete configurações](./seven-configurations.md).

## 4. O CVE aplica-se recursivamente — a si mesmo {#4-cve-applies-recursively-to-itself}

O CVE é *autoaplicável*. O arcabouço CVE é, ele próprio, uma proposição
sobre a qual o arcabouço faz as mesmas três perguntas:

- O arcabouço é **construtivo**? Sim — os sete símbolos são
  realizados como variantes de um tipo Verum `type Lifecycle is …`; a
  tabela de configurações é realizada como `seven_configurations_closure_witness`.
- O arcabouço é **verificável**? Sim — o manifesto do lado do núcleo
  dos símbolos CVE e testes cruzados de fixação verificam a paridade de
  variantes em relação à superfície de código-fonte Verum.
- O arcabouço é **executável**? Sim — todo portão de auditoria que
  consome estados CVE é um subcomando executável de `verum audit`.

Essa recursão não é decorativa. É a disciplina L6 de
**higiene de articulação**: um arcabouço que não consegue articular a
si mesmo em seu próprio vocabulário é, por construção, mais fraco do que
os artefatos que afirma classificar. O CVE sobrevive à autoaplicação.

### 4.1 Divulgação do substrato cognitivo {#substrate-disclosure}

O CVE opera sob um modo cognitivo específico — o substrato
**analítico-decomposicional**. A decomposição CVE apoia-se em uma forma
concreta de ler um artefato de conhecimento: a unidade de $A$ é
decomposta em três projeções distinguíveis (C, V, E), e sua maturidade
é lida como a satisfação simultânea de todas as três. As operações são:
diferenciar as projeções, verificar cada uma separadamente, compor o
veredito. Este é o substrato cognitivo operacional do princípio.

O modo analítico-decomposicional **não é a única** forma de trabalhar
com artefatos de conhecimento. Existem substratos alternativos: modos
**holístico-relacionais** avaliam um artefato como um nó não
decomponível em uma rede de relações (por exemplo, a vitalidade de um
conjunto artesanal, a maturidade de uma rede profissional, a
durabilidade de uma tradição pela reprodução multigeracional); modos
**centrados na ação** tratam a própria ação como o artefato (maestria
artesanal, disciplinas performáticas); modos **transmissores de tradição**
localizam a identidade na reprodução multigeracional.

A higiene operacional exige que o arcabouço **conheça seu próprio
modo** e não se disfarce de aparato universal-neutro. O CVE não subsume
esses substratos; afirma apenas que sua decomposição é operacionalmente
produtiva e aplicável a **todo artefato que admita articulação
explícita**. Artefatos que existem em um modo de não-articulabilidade
por princípio (a experiência viva de um mestre, um estilo
idiossincrático, um senso fino de situação) não são cobertos pela
auditoria CVE — essa é uma fronteira explícita de aplicabilidade, a
[distinção entre zona CVE e fora da zona CVE](#cve-zone).

Substratos alternativos permanecem compatíveis com o CVE sob marcação
explícita de fronteira: onde seus objetos intersectam o contorno
articulável, o CVE se aplica; além disso, governam seus próprios
critérios de maturidade. Compatibilidade, não concessão.

| Substrato | Modo operacional | Quando a zona CVE se aplica |
|---|---|---|
| **`AnalyticDecompositional`** | O artefato se decompõe nas projeções K/V/E, cada uma avaliada separadamente, e o veredito é composto. | Padrão para `@arch_module(...)`; o substrato canônico do CVE. |
| **`HolisticRelational`** | O artefato é avaliado como um nó não decomponível em uma rede de relações. | Tradição viva, maturidade de rede profissional, conjunto histórico — o CVE captura apenas o *contorno articulável transmissível*. |
| **`ActionCentric`** | A ação É o artefato (maestria artesanal, disciplinas performáticas). | O CVE captura o protocolo + marcadores mensuráveis; a maestria não articulável situa-se fora da zona CVE. |
| **`TraditionTransmitting`** | A identidade do artefato está na reprodução multigeracional. | O CVE captura os invariantes articuláveis da linhagem de transmissão. |

A enumeração `CognitiveSubstrate` no lado Verum
(`core/architecture/types.vr::CognitiveSubstrate`) expõe todos os
quatro. Em cogs `[T]` em modo estrito, omitir uma declaração explícita
de substrato dispara
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038):
operacionalmente indistinguível de uma afirmação vacante de
universalidade.

#### Zona CVE vs. fora da zona CVE {#cve-zone}

O CVE captura o **contorno articulável transmissível** de cada
artefato — a parte que sobrevive à mudança de executor sem perda de
identidade. Existem aspectos da maestria que não são transmissíveis por
instrução e surgem apenas por meio do trabalho individual: a estética
de um artesão, uma solução original em uma situação nova, uma mão
reconhecível. Esses aspectos **não** são um invólucro externo em torno
de um núcleo formalizável e **não** são uma essência extraformal da
prática — são um **objeto separado** com o qual o CVE não trabalha por
construção, assim como com qualquer fenômeno não regularmente
individual. Sua presença é legítima; eles simplesmente não recaem na
zona CVE do contorno transmissível e não estão sujeitos à auditoria
CVE. A prática madura **sabe claramente** o que dela é transmitido
(zona CVE) e o que surge no trabalho individual do mestre (fora da
zona CVE), e não confunde os registros.

A crítica CVE a modos *ingênuos* centrados na ação ou centrados na
tradição visa violações de registro L6 não tratadas: apelos à
"intuição individual do mestre", à "experiência intransmissível", a
"qualidades acessíveis apenas aos iniciados" — estes violam o eixo C
(nenhum procedimento transmissível) e o eixo V (nenhum critério
verificável). Uma prática madura centrada na ação remove esses apelos
por meio de protocolos explícitos, marcadores mensuráveis e
procedimentos de certificação. Isso não torna a prática menos
"profunda" — torna-a **transmissível de forma verificável**.

### 4.2 Fronteira de ancoragem formal {#anchoring-disclosure}

> **Declarações da seção.** `FormalAnchoring`:
> `CurryHowardLawvere` — esta seção É a formulação canônica da
> ancoragem CHL. `Substrate`: `AnalyticDecompositional`. `Lifecycle`:
> `[D]` Definição (a ancoragem CHL é definida aqui; não é um teorema a
> ser provado).

Na tradição dos fundamentos matemáticos, o fechamento trieixo do CVE
tem uma **ancoragem formal** desenvolvida — a tríade de
**Curry-Howard-Lawvere** (CHL):

| Eixo CVE | Registro | Correspondência formal |
|---|---|---|
| **C** — Construtividade | teoria dos tipos | programas como termos (interpretação BHK: uma proposição é um tipo, uma prova é um termo) |
| **V** — Verificabilidade | lógica formal | proposições como tipos (Curry-Howard) |
| **E** — Executabilidade | teoria das categorias | funtores como transformações (semântica categórica de Lawvere) |

**Correspondência de Curry-Howard** (CVE-L4): existe uma bijeção
$\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
entre provas em dedução natural da proposição $P$ e termos do tipo $P$
no cálculo lambda simplesmente tipado, e analogamente para teorias de
tipos mais ricas. Em sistemas com tipos dependentes (Idris, Lean 4,
Agda, Coq), a correspondência é operacional: a verificação de tipos
implementa a verificação formal por meio dessa bijeção.

**Semântica categórica de Lawvere** (CVE-L4): para cada sistema lógico
$\mathcal{L}$ existe uma categoria $\mathsf{Syn}(\mathcal{L})$ na qual
a derivabilidade $\Gamma \vdash \varphi$ corresponde à existência de
morfismos $\Gamma \to \varphi$. Um funtor
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
transporta derivações canonicamente entre sistemas.

**Fundamentos univalentes (Voevodsky)** (CVE-L4): na teoria homotópica
dos tipos, o axioma da univalência $(A \simeq B) \simeq (A = B)$
identifica tipos equivalentes com tipos iguais. Sob essa identificação,
proposições, provas e programas tornam-se três projeções de um mesmo
objeto; a compatibilidade estrutural dos três registros CVE é garantida
pela univalência.

CHL é a ancoragem **epônima e mais desenvolvida**. Ela **não** é a
única válida. Outros domínios têm seus próprios trirregistros em vários
estágios de formalização. A enumeração `FormalAnchoring` de Verum
torna isso explícito:

| Ancoragem | Trirregistro | Estágio de formalização |
|---|---|---|
| **`CurryHowardLawvere`** | lógica ↔ tipos ↔ categorias | Mais desenvolvida; canônica para matemática/ES |
| **`AutomataTheory`** | gramáticas ↔ autômatos ↔ linguagens | Madura, formalizável |
| **`ControlTheory`** | equações de estado ↔ funções de transferência ↔ realizações | Madura em cenários clássicos |
| **`DistributedProtocols`** | especificações ↔ modelos de execução ↔ traços observáveis | Pesquisa ativa |
| **`FunctionalSystems`** | síntese aferente ↔ programa de ação ↔ aceptor de resultado | Biologia comportamental, fisiologia cognitiva |
| **`InstitutionalDesign`** | estrutura normativa ↔ procedimento de decisão ↔ práticas estabilizadas | Instituições sociais |
| **`CustomAnchoring(name)`** | registrada pelo usuário | Catálogo aberto |

CHL é o epônimo, **não** a única ancoragem válida. O CVE se aplica em
dois regimes: **CVE metodológico** (antes da ancoragem formal em um
domínio) e **CVE formal ancorado** (depois). Um cog `[T]` Teorema sob
uma fundação não-CHL (`CustomFoundation`) sem um `FormalAnchoring`
declarado (`core/architecture/types.vr::FormalAnchoring`) dispara
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` em modo estrito, `Warning` caso contrário; predicado
`check_anchoring_overextension` em
`crates/verum_kernel/src/arch_anti_pattern.rs`): o artefato herda
silenciosamente a semântica CHL que não satisfaz.

A ancoragem formal **não** afirma que o CVE se aplica apenas onde CHL
é diretamente derivável. O princípio CVE se aplica **antes** e
**depois** de estabelecer ancoragem formal completa em um domínio.
*Antes* — como disciplina metodológica com critérios C/V/E específicos
do domínio. *Depois* — como teorema formal sobre fechamento triplo,
com garantias de invariância em relação ao conjunto de ferramentas
análogas à invariância de Yoneda na matemática categórica. Distinguir os
dois regimes é essencial: o paradigma CHL não deve ser extrapolado para
domínios nos quais a formalização correspondente ainda não foi
construída.

### 4.3 Encerramento da auditoria via Purpose declarado {#purpose-disclosure}

Uma auditoria CVE ingênua não possui critério interno de encerramento:
toda inspeção pode revelar um refinamento, e a auditoria deriva para um
polimento infinito. A regra decisória (repor / rebaixar / excluir;
veja [seven-configurations §10](./seven-configurations.md#deciding-rule))
responde *o que fazer com um artefato defeituoso*, mas não *quando a
auditoria está concluída*. Sem um critério explícito de encerramento, a
auditoria entra em laço infinito — toda inspeção encontra um
refinamento, o artefato "melhora", mas nunca se fecha como maduro, e os
recursos de auditoria se consomem em polimento perene. Esta é uma forma
de degradação silenciosa: a auditoria parece estar funcionando, mas
nunca termina.

A auditoria se encerra em relação ao **propósito declarado** de cada
artefato: o papel para o qual ele é construído, com limiares explícitos
em cada um dos três eixos. A declaração é fixada **antes** que o
trabalho comece:

- qual **nível do eixo C** é suficiente (testemunha construtiva
  completa / esquema de construção com parâmetros tipados /
  implementação de referência em um domínio limitado);
- qual **profundidade do eixo V** é exigida (verificação formal
  completa / verificação de tipos mais bateria de testes com cobertura
  declarada / aprovação em uma certificação nomeada);
- qual **forma do eixo E** deve ser alcançada (prontidão estrutural
  para implantação em qualquer ambiente da classe declarada / prontidão
  em um ambiente específico / representação funtorial em uma categoria).

O registro `Purpose` do lado Verum e as enumerações de limiares
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) em
`core/architecture/types.vr` (espelhados em
`crates/verum_kernel/src/arch.rs`) enumeram os níveis por eixo:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Quando a configuração atinge os limiares, a auditoria se encerra —
**nenhuma ação adicional é tomada**, o artefato é sólido para o seu
papel declarado. Sem um propósito declarado,
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(predicado `check_boundless_audit` em
`crates/verum_kernel/src/arch_anti_pattern.rs`) dispara com severidade
`Error` em qualquer cog com `strict: true`: a auditoria torna-se crítica
perene em vez de um procedimento que termina.

O encerramento por meio do propósito declarado não é um relaxamento do
rigor — é a distinção estrutural entre **auditoria com propósito** e
**polimento infinito** que, para sistemas Turing-completos, é proibido
pelo teorema de Rice e, para modelos treinados, é proibido pela
opacidade natural de pesos de alta dimensão.

#### Quatro funções de cada rodada de auditoria {#four-functions-of-every-audit-round}

Cada rodada completa de auditoria executa quatro funções
operacionalmente distintas:


1. **Diferenciar** — determinar em qual eixo o artefato está fechado
   e em qual não está.
2. **Direcionar por metas** — comparar a configuração observada com
   os limiares declarados.
3. **Traduzir** — converter os defeitos observados em uma das três
   ações decisórias:
   [repor, rebaixar, excluir](./seven-configurations.md#deciding-rule).
4. **Encerrar** — emitir "auditoria concluída" ou "outra rodada
   necessária" com base na comparação.

As três primeiras operam a cada rodada; a quarta determina se haverá
uma próxima rodada. Sem uma função explícita de encerramento, as três
primeiras rodam em vazio. Uma auditoria CVE que não chega a "concluída"
ou "incompleta, a seguinte ação é necessária" não é uma auditoria, mas
**crítica perene**.

#### A quarta resolução — preservar inalterado {#the-fourth-resolution-preserve-unchanged}

A regra decisória (espelhada em
[seven-configurations](./seven-configurations.md#deciding-rule))
aplica as três ações quando a configuração **falha em atingir** os
limiares declarados. Quando a configuração **os atinge**, nenhuma das
três ações se aplica: o artefato é preservado em sua forma atual e a
auditoria se encerra. Essa quarta resolução — **preservação sem
alteração** — é o desfecho normal de uma auditoria bem-sucedida; ela
não é listada como uma ação separada porque é a *não aplicação* das
três, e não uma quarta alternativa.

### 4.4 Estabilidade sob evolução de ferramentas {#tool-stability}

O CVE sobrevive a gerações de mudança de ferramentas por meio de três
salvaguardas sobrepostas:

1. **Invariância de ferramentas por eixo.**
   - O **Eixo C** não está preso a nenhum paradigma construtivo
     específico. BHK, teoria dos tipos de Martin-Löf, teoria cúbica
     dos tipos, qualquer paradigma construtivo futuro — todos
     satisfazem o requisito de uma testemunha construtiva explícita.
   - O **Eixo V** não está preso a nenhum sistema de verificação
     específico. Lean, Coq, Agda, Isabelle, arcabouços de testes,
     procedimentos de certificação ou seus sucessores entregam todos
     verificabilidade mecânica.
   - O **Eixo E** não está preso a nenhum modelo computacional
     específico. Máquina de Turing, cálculo lambda, programas
     estruturados monadicamente, computação homotópica, arquiteturas
     neurais, protocolos implantáveis, estatutos — cada qual fornece
     uma representação executável em seu domínio.

   Quando o conjunto de ferramentas muda, o CVE **reancora** nos novos
   instrumentos. O princípio arquitetural não está preso a
   implementações específicas.

2. **Invariância de Yoneda das definições universais.** Conceitos
   definidos por meio de propriedades universais transportam-se
   canonicamente entre categorias — esta é a segunda salvaguarda.
   Renomear o aparato categórico não perde o significado das
   caracterizações universais.

3. **Metagarantia de estratificação.** Em CVE-L1 (metalinguagem), todo
   espaço de sistemas formais suficientemente rico para codificar a
   aritmética recursiva primitiva estratifica-se por força de
   formalização: sistemas efetivos, fundações de completude
   suficiente, classificadores, classificadores máximos, uma classe
   absoluta hipotética. Os teoremas de impossibilidade existentes
   (Gödel, Tarski, Lawvere e suas generalizações) mostram: a classe
   absoluta superior é vazia. Essa invariância de estrato sobrevive a
   mudanças em formalismos concretos — apenas o sistema dentro de um
   estrato muda.

O efeito composto das três salvaguardas é que um corpus construído
com fechamento CVE sobrevive a gerações de mudança de ferramentas sem
perda de conteúdo. Um corpus **não** construído com fechamento CVE não
sobrevive à evolução instrumental; um construído com fechamento CVE
sobrevive. Esta é a razão estrutural para escolher o CVE como princípio
arquitetural.

## 5. O CVE e as sete camadas {#5-cve-and-the-seven-layers}

O CVE é estratificado em camadas. As mesmas três perguntas produzem
respostas diferentes quando feitas no nível de *objeto* versus no
nível *meta* versus no nível *meta-meta*. Verum usa uma estratificação
em sete camadas:

| Camada | Assunto | Exemplo de quem pergunta |
|---|---|---|
| **L0** | O objeto — código, valor, enunciado de teorema | "`add(2, 3) = 5` é C-V-E?" |
| **L1** | A prova — o termo de prova ou certificado | "A prova de `add(2, 3) = 5` é C-V-E?" |
| **L2** | O método de prova — a tática / estratégia / motor de verificação | "A *tática* usada é C-V-E?" |
| **L3** | A fundação do método de prova — a metateoria | "ZFC + 2-inacc é C-V-E?" |
| **L4** | A forma arquitetural que carrega a prova | "A `Shape` do cog é C-V-E?" |
| **L5** | A comunicação da prova a um leitor | "O relatório de auditoria é C-V-E?" |
| **L6** | O próprio arcabouço — o CVE aplicado ao CVE | "O CVE é C-V-E?" |

Cada portão de auditoria visa uma camada específica, e
`verum audit --bundle` registra os resultados atuais da execução dos
portões sob um novo identificador de execução
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`).
Descarregar uma obrigação em uma determinada camada exige a evidência
exata para aquela camada, em vez de inferi-la a partir de um resumo do
pacote.

A discussão completa está em [Sete camadas](./seven-layers.md). Uma
discussão complementar das **proibições de registro L6** — as
armadilhas antifilosóficas específicas que L6 proíbe — está em
[Higiene de articulação](./articulation-hygiene.md).

## 6. Por que isso importa na revisão de código {#6-why-this-matters-in-code-review}

Suponha que você esteja revisando um PR. O PR adiciona uma função que
chama um módulo marcado com
`Lifecycle.Hypothesis(ConfidenceLevel.High)`. O revisor faz três
perguntas CVE:

- C: a hipótese possui um construtor? — geralmente não; é isso que a
  torna uma hipótese.
- V: existe uma verificação? — geralmente não.
- E: ela executa? — geralmente não.

O PR está, portanto, referenciando `[H]` a partir de um contexto que o
tipo da função afirma ser pelo menos `[C]`. O diagnóstico
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)
do ATS-V reconhece esse padrão estaticamente e rejeita o build. O
revisor não precisa *lembrar* que `Hypothesis` está abaixo de
`Conditional` no poset de ciclo de vida; a fase arquitetural trata
disso automaticamente.

Esse é o retorno prático do CVE: toda pergunta de revisão de código que
antes exigia conhecimento tácito da equipe torna-se um diagnóstico RFC
estável com um único nome canônico.

## 7. O CVE não é específico de Verum {#7-cve-is-not-verum-specific}

Os três eixos C / V / E são uma *metadisciplina*. Eles se aplicam a:

- **Matemática** — uma prova construtiva de um teorema clássico é
  positiva em C; uma prova de existência não construtiva tem C ausente.
- **Engenharia de software** — um comentário "TODO" tem C ausente /
  V ausente / E ausente (`[I]` canônico); um teste de propriedade que
  passa em 1000 entradas aleatórias tem C parcial / V parcial / E
  positivo.
- **Documentação** — um postulado aceito e respaldado por uma citação
  externa tem C presente / V externo / E presente (`[P]` canônico).
- **Projeto arquitetural** — um diagrama desenhado à mão tem C parcial /
  V ausente / E ausente; uma anotação `Shape` de ATS-V tem C positivo /
  V positivo (o verificador arquitetural é o procedimento de decisão) /
  E trivial (definições não executam).

A contribuição de Verum não é o arcabouço — o arcabouço é mais antigo
que Verum —, mas a *mecanização* do arcabouço: o estado CVE de cada
artefato é calculado pelo compilador, exposto pelo conjunto de
ferramentas e estruturalmente vinculante nas verificações
arquiteturais.

### 7.1 Fronteira de linhagem {#lineage-boundary}

O CVE de Verum herda cinco linhas formais da **tradição
matemático-engenharia ocidental** de fundamentos e projeto de sistemas
— a linha na qual CHL (veja §4.2 acima) é mais desenvolvida e as
disciplinas de engenharia alcançam o nível de normas internacionais
com projeto contratual explícito.

| Linhagem | Eixo coberto | Contribuição |
|---|---|---|
| **Programa de Hilbert** | V | exigia verificabilidade completa da matemática por redução a um conjunto finito de regras formais; atacado pela incompletude de Gödel, mas a contribuição metodológica — verificação explícita — tornou-se o padrão de todo sistema formal maduro |
| **Construtivismo de Brouwer–Bishop** | C | exigia testemunhas construtivas para toda afirmação existencial; o CVE herda a primazia da testemunha construtiva, mas não a exige exclusivamente (movimentos clássicos são admissíveis sob marcação explícita de estado) |
| **Correspondência de Curry–Howard** | C ↔ V | primeiro exemplo sistemático de fechamento bieixo; fundamento dos sistemas de tipos dependentes (Idris, Lean 4, Agda) |
| **Semântica categórica de Lawvere** | V ↔ E | segunda ponte: cada sistema lógico tem uma semântica categórica; uso sistemático do aparato categórico para representação executável |
| **Fundamentos univalentes (Voevodsky)** | C ↔ V ↔ E | primeiro fechamento triplo sistemático na teoria homotópica dos tipos; o axioma da univalência garante a compatibilidade estrutural dos três registros no contexto univalente |

O CVE também herda programas de engenharia: **Hoare** (semântica
formal de programas, contratos, invariantes — C e V em software);
**linguagem de padrões de Alexander** (realização protoformal de todos
os três eixos na arquitetura); **engenharia de sistemas**
(ISO/IEC/IEEE 15288, modelo em V, projeto baseado em contratos — três
eixos no nível de grandes sistemas); **provas de segurança
criptográfica** (modelo de adversário, prova formal, auditoria de
implementação — três eixos na criptografia). O CVE é a generalização
sistemática de todos esses programas — uma lei que herda as melhores
práticas das disciplinas formais e de engenharia, não uma doutrina e não
uma postura filosófica.

A escolha da linhagem matemático-engenharia ocidental **não é neutra**:
é a linha na qual CHL cristalizou-se em forma moderna e as disciplinas
de engenharia alcançaram o nível de normas internacionais com projeto
contratual explícito. A linhagem é uma *constatação da prontidão formal
atual*, não uma preferência.

Tradições paralelas de trabalho rigoroso do conhecimento existem em
outros contextos culturais-formais e permanecem direções abertas:

- **Lógica indiana clássica (Nyāya)** — teoria formal da inferência por
  meio da silogística de cinco membros, tipologia sistemática de erros
  de raciocínio, os *pramāṇas* (critérios de cognição válida).
- **Metodologia islâmica medieval (kalām, uṣūl al-fiqh)** — trabalho
  sistemático de fundamentos, hierarquia de fontes, procedimento
  formalizado para conciliar precedentes; taxonomia madura de estados
  em paralelo ao esquema dos sete símbolos.
- **Codificação chinesa do direito** — códigos sistêmicos
  Tang/Song/Ming/Qing com procedimento explícito de aplicação,
  disciplina precedencial e protocolos meta-administrativos
  integrados.
- **Análise conceitual budista** — tetralema Mādhyamika como
  procedimento formal de refutação, taxonomia de dharmas do
  abhidharma, epistemologia de Dignāga–Dharmakīrti.
- **Silogística antiga e helenística** — lógica peripatética / estoica
  transmitida por comentadores árabes e latinos; parcialmente
  absorvida na linha ocidental e parcialmente preservada como linhagem
  paralela.

Essas tradições **não** são citadas como ancoragens fundacionais porque
suas correspondências formais com os eixos K/V/E exigem trabalho
sistemático independente ainda não concluído nesta documentação.
Estabelecer tais correspondências é uma direção de pesquisa aberta; o
CVE não reivindica exclusividade ocidental, e ancoragens paralelas
(conforme §4.2) são bem-vindas à medida que sua formalização amadurece.

## 8. Como ler uma base de código classificada por CVE {#8-how-to-read-a-cve-classified-codebase}

Todo cog Verum declara seu `Shape.lifecycle` como um dos
[sete glifos canônicos](./seven-symbols.md). Um relance em
`@arch_module(lifecycle: …)` informa o estado CVE do cog em uma única
camada (L4 — a forma arquitetural). Para obter o panorama completo das
sete camadas, inspecione cada obrigação e sua evidência. O comando
`verum audit --bundle` executa os portões configurados e registra os
resultados atuais de execução. Ele não estabelece uma prova em sete
camadas: `l4_load_bearing` é falso, e arquivos legados por portão não
são importados como evidência vinculada. Veja o
[protocolo de auditoria](../audit-protocol.md) e a
[reprodução nativa](../../tooling/native-proof-replay.md).

## 9. CVE em três frases {#9-cve-in-three-sentences}

Se esta página estiver longa demais, eis o núcleo:

> Uma afirmação é real na medida em que é **construtiva** (alguém
> consegue produzir uma testemunha), **verificável** (um procedimento
> decide a testemunha) e **executável** (a testemunha se reduz a código
> executável). Todo artefato Verum carrega um de sete estados canônicos
> CVE, exposto como um glifo e imposto nas verificações arquiteturais.
> O arcabouço CVE é autoaplicado recursivamente — ele sobrevive a ser
> classificado por si mesmo, que é a propriedade que o torna adequado
> como fundamento e não como convenção.

Para a mecânica técnica, veja
[três eixos](./three-axes.md), [sete configurações](./seven-configurations.md),
[sete símbolos](./seven-symbols.md), [sete camadas](./seven-layers.md),
[higiene de articulação](./articulation-hygiene.md). Para o modo como o
CVE se conecta à primitiva `Lifecycle` do ATS-V, veja
[primitives/lifecycle](../primitives/lifecycle.md).

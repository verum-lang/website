---
sidebar_position: 9
title: "CVE — Primitivas Construtivas / Verificáveis / Executáveis"
description: "O lado CVE do ATS-V: declarações Purpose com limiares K/V/E, portador ShapeDeclarations, classificadores CognitiveSubstrate / FormalAnchoring / ExecutabilitySense e SelfReferenceWitness com FixpointClass. Cada valor que um cog pode colocar em declarations: ShapeDeclarations { ... }."
slug: "/pt-br/docs/architecture-types/primitives/cve"
locale: "pt-br"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Primitivas Construtivas / Verificáveis / Executáveis {#cve-constructive-verifiable-executable-primitives}

As oito primitivas por cog do ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) descrevem **o que um cog faz**. As **primitivas CVE**
descritas nesta página descrevem **como o cog atesta sua quitação** —
o que ele afirma estar construtivamente *presente*, o que afirma estar
verificavelmente *checado* e o que afirma estar executavelmente *pronto*.

O mecanismo CVE é o que transforma intenção arquitetural em obrigação
auditável. Um cog que declara `lifecycle: Lifecycle.Theorem("v1.0")`
está fazendo uma afirmação; seu `CveClosure` juntamente com seu
`ShapeDeclarations` registram as citações de quitação e os limiares
K / V / E que delimitam a auditoria dessa afirmação.

Esta página é o **ponto de entrada de primitivas** para o CVE — cada
variante, cada construtor inteligente e cada escada de limiares em
`core.architecture.types` (espelhados em `verum_kernel::arch`). Para o
arcabouço conceitual (a taxonomia Lifecycle de sete símbolos, o protocolo
de auditoria de sete camadas e o fechamento CVE de três eixos), consulte
o subdiretório [`cve/`](../cve/overview.md).

## 1. O portador — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Cada declaração `@arch_module(...)` pode incluir um campo de nível
superior `declarations: ShapeDeclarations { ... }`. O registro portador:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Todos os cinco campos são `Maybe<...>` — cada declaração CVE é
**opcional** no modo flexível (`shape_declarations_empty()` preenche
cada posição com `Maybe.None`). Cogs em estágios iniciais de Lifecycle
(`Hypothesis`, `Postulate`) podem omitir `declarations`; no modo
`strict: true`, omitir `purpose` dispara
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037), e
para um cog `Theorem` `[T]` estrito, omitir `substrate` dispara
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Cinco campos, cinco preocupações distintas:

| Campo | Pergunta que responde |
|---|---|
| `purpose`        | Qual é o papel deste cog e quais limiares mínimos de K/V/E encerram sua auditoria? |
| `substrate`      | Qual modo cognitivo de articulação o cog adota — analítico-decomposicional, holístico-relacional, centrado na ação ou transmissor de tradição? |
| `anchoring`      | Qual tradição formal sustenta o fechamento nos três eixos — Curry-Howard-Lawvere, teoria dos autômatos, teoria de controle, protocolos distribuídos, sistemas funcionais ou design institucional? |
| `e_sense`        | Qual sentido de "executável" se aplica — prontidão estrutural (canônico para CVE-E), execução atual ou crônica pós-fato? |
| `self_reference` | Se o cog exibir uma forma autorreferencial, qual operador `T_X`, ponto fixo `Fix(T_X)` e teorema de ponto fixo (`Banach` / `Tarski` / `Adamek` / `Custom`) a quitam? |

## 2. `Purpose` — papel + limiares K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Um `Purpose` é o **contrato de término de auditoria** do cog. O campo
`role` é um rótulo conciso legível por humanos para o papel do cog, e os
três campos de limiar estabelecem os níveis mínimos de K / V / E
suficientes para encerrar a auditoria daquele papel. Quando omitido no
modo flexível, `purpose_default()` fornece `role: "unspecified"` com os
limiares `(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 O eixo K — Construtivo {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

Leitura: quão *construtivamente presente* o artefato precisa estar para
seu papel?

| Limiar K | Leitura | Uso típico |
|---|---|---|
| `FullWitness`            | Uma testemunha construtiva explícita, computável e de primeira classe sem lacunas. | Cogs de nível de teorema com testemunhas formais |
| `TypedSchema`            | Um esquema com parâmetros tipados é suficiente (por exemplo, uma interface genérica sob restrições de tipo). | Maioria dos cogs da biblioteca padrão em produção |
| `ReferenceImplBounded`   | Uma implementação de referência limitada a um domínio declarado é suficiente. | Cogs em estágio inicial ou de domínio limitado |

### 2.2 O eixo V — Verificável {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Leitura: por qual limiar de verificação a auditoria se encerra em V?

| Limiar V | Leitura | Uso típico |
|---|---|---|
| `FullFormalProof`     | Uma prova mecanizada checada pelo núcleo na metateoria escolhida quita as afirmações do cog. | Primitivas criptográficas, corretude do núcleo |
| `TypecheckPlusTests`  | O verificador de tipos do Verum mais uma bateria de testes nomeada com cobertura declarada. | Maioria dos cogs da stdlib |
| `NamedCertification`  | Aprovação em uma auditoria externa nomeada ou suíte de conformidade (como FIPS ou Common Criteria). | Primitivas de nível de conformidade regulatória |

### 2.3 O eixo E — Executável {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Leitura: em qual sentido de executabilidade (dentro do quadro canônico
`StructuralReadiness`) o cog deve fechar em E?

| Limiar E | Leitura | Uso típico |
|---|---|---|
| `StructurallyReady`  | Implantável em qualquer ambiente da classe declarada. | Bibliotecas portáveis e cogs de produção |
| `DeployedInOneEnv`   | A implantabilidade em um ambiente-alvo específico é suficiente. | Serviços e integrações vinculados a um ambiente |
| `FunctorialOnly`     | Um funtor em uma categoria é suficiente; nenhuma implantação autônoma em tempo de execução é exigida. | Cogs puramente matemáticos ou metateóricos |

### 2.4 Compondo os três limiares {#2-4-composing-the-three-thresholds}

Os três limiares formam juntos uma **tripla (K, V, E)** que delimita a
auditoria. Um cog que declara
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
compromete-se com a quitação portável mais forte.

Composições convencionais:

| Tipo de cog | (K, V, E) típico |
|---|---|
| Cog de produção da stdlib | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Serviço vinculado a ambiente | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitiva criptográfica | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog puramente teórico | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog exploratório | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — estilo de explicação {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Quatro substratos canônicos. O próprio CVE opera sob
`AnalyticDecompositional`; substratos alternativos são coiguais em seus
respectivos domínios de validade, e a autodeclaração do substrato faz
parte da higiene operacional do CVE:

| Substrato | Leitura | Foco da auditoria |
|---|---|---|
| `AnalyticDecompositional` | Artefato decomposto em projeções K / V / E separadas cujos veredictos se compõem. | Estrutura de tipos, disciplina de decomposição (padrão do CVE) |
| `HolisticRelational`      | Artefato avaliado como um nó não decomponível em uma rede de relações. | Composição entre cogs, consenso de observadores |
| `ActionCentric`           | A própria ação é o objeto primário (domínio técnico, execução/desempenho). | Disciplina de capacidades, comportamento observável em tempo de execução |
| `TraditionTransmitting`   | Identidade preservada por meio da reprodução multigeracional ao longo de uma linhagem. | Disciplina de citação, alinhamento de linhagem |

O auxiliar padrão:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

No modo estrito, um cog `[T]` `Lifecycle.Theorem` sem um `substrate`
declarado dispara
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — fundação na teoria da prova {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Sete variantes (seis tradições nomeadas mais uma válvula de escape
aberta). Cada uma nomeia o triplo registro formal que ancora o fechamento
K / V / E do cog:

| Ancoragem | Aparato de triplo registro |
|---|---|
| `CurryHowardLawvere`   | Lógica ↔ tipos ↔ categorias — a ancoragem canônica para artefatos matemáticos e de engenharia de software |
| `AutomataTheory`       | Gramáticas ↔ autômatos ↔ linguagens — linguagens formais e analisadores sintáticos |
| `ControlTheory`        | Equações de estado ↔ funções de transferência ↔ realizações — sistemas dinâmicos |
| `DistributedProtocols` | Especificações ↔ modelos de execução ↔ rastros observáveis — sistemas distribuídos |
| `FunctionalSystems`    | Síntese aferente ↔ programa de ação ↔ aceptor de resultado — sistemas comportamentais e de fisiologia cognitiva |
| `InstitutionalDesign`  | Estrutura normativa ↔ procedimento de decisão ↔ práticas estabilizadas — instituições sociais e de governança |
| `CustomAnchoring(name)`| Ancoragem registrada pelo usuário fora das seis tradições nomeadas |

Padrão:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Quando um cog `[T]` `Lifecycle.Theorem` utiliza uma `Foundation` fora
dos seis perfis do domínio CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) sem declarar `anchoring`,
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
é disparado (`Error` no modo estrito, `Warning` no modo flexível). Note
que `@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
analisa diretamente as seis variantes unitárias via resolução de nomes
serde.

## 5. `ExecutabilitySense` — o que significa "executável" {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Três sentidos que desambiguam o eixo CVE-E (consulte
[CVE três eixos §3.0](../cve/three-axes.md#three-senses)):

| Sentido | Leitura |
|---|---|
| `StructuralReadiness`  | O artefato admite uma representação funcional implantável em um ambiente adequado. O **único sentido canônico** de CVE-E. |
| `CurrentExecution`     | O artefato está atualmente em execução em produção no momento da declaração. Mais forte que E, mas não equivalente à reimplantabilidade estrutural. |
| `PostFactumChronicle`  | Histórico acumulado de execuções passadas (material para a crônica de antifragilidade, não evidência de CVE-E). |

O auxiliar `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(fixado por `executability_sense_canonical_unique()`) retorna `true`
exclusivamente para `StructuralReadiness`.

## 6. `SelfReferenceWitness` — quitação por ponto fixo {#6-selfreferencewitness-fixed-point-discharge}

Quando o `ModuleShape` de um cog exibe um padrão autorreferencial — seu
próprio caminho de módulo aparece em `composes_with`, ou seu próprio
caminho aparece em um alvo de capacidade em `exposes` ou `requires` — o
cog deve declarar um `SelfReferenceWitness` nomeando o operador `T_X`,
o ponto fixo `Fix(T_X)` e a classe de teorema de ponto fixo que quitam
a recursão:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Três subclassificadores codificam a tripla de propriedade universal
`(category, endomorphism_class, theorem)`:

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
```

`core.architecture.types` fornece quatro construtores inteligentes que
espelham `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

Dentro de `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` aceita essas quatro
chamadas de construtor inteligente (por exemplo, `fixpoint_class: fixpoint_class_banach()`).

### 6.1 Os três teoremas canônicos {#6-1-the-three-canonical-theorems}

| Categoria | Endomorfismo | Teorema | Construtor inteligente | Quando usar |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorfismo contrativo em um espaço métrico (ponto fixo único convergente) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Operador monótono em um reticulado completo (menor / maior ponto fixo) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Endofuntor contínuo em uma categoria cocompleta (ponto fixo de álgebra inicial) |

Para teoremas de ponto fixo personalizados (`fixpoint_class_custom_fixpoint("...")`),
pareie a citação com `@framework(...)` para que
`verum audit --framework-axioms` enumere a base citada. (Observe que
`check_self_reference_without_operator` em si verifica apenas
`d.self_reference.is_some()` quando `ctx.self_module_path` é não vazio
— ela não inspeciona o ciclo de vida do cog operador nem faz
verificação cruzada de `@framework(...)` automaticamente.)

### 6.2 Cogs não autorreferenciais {#6-2-non-self-referential-cogs}

Cogs não autorreferenciais deixam `self_reference: Maybe.None`. Em
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
é disparado (`Error` no modo estrito, `Warning` no modo flexível) sempre
que `ctx.self_module_path` é não vazio e aparece em `composes_with` ou em
um alvo de capacidade `exposes` / `requires` enquanto `self_reference`
for `Maybe.None`. (`ctx.self_module_path` é exercitado por testes do
núcleo e por `arch_probe`; ainda não é populado por `phase_ats_v`,
`verum arch check` ou `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — sinalizador de presença por eixo {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modela as três valorações por eixo ao longo do espaço de
configuração de 3³ = 27 células `CveAxisMode³`. O auxiliar total de 27
ramos `seven_configurations_closure_witness(c, v, e) -> Text` (fixado
por `seven_configurations_closure_exhaustive()`) mapeia cada célula para
seu glifo CVE produtivo canônico (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"` ou `"[I]"`; `"[✗]"` Retracted é um metaestado de retirada fora
de `CveAxisMode³`).

## 8. `CveClosure` — o registro de forma dual {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

A tripla de quitação para os três eixos CVE:

| Campo | Carrega |
|---|---|
| `constructive`          | Caminho da função ou construtor que produz a testemunha construtiva |
| `verifiable_strategy`   | Estratégia da escada estritamente ordenada de nove degraus `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Ponto de entrada executável ou comando de compilação/auditoria que demonstra a testemunha |

Dentro de `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
aceita tanto a grafia de registro `cve_closure: CveClosure { ... }`
quanto os três campos planos `cve_closure_C`, `cve_closure_V_strategy` e
`cve_closure_E`. Os auxiliares `cve_closure_degree(cve) -> Int` (0..=3) e
`cve_closure_is_fully_closed(cve) -> Bool` inspecionam diretamente a
completude do fechamento. Consulte
[verificação gradual](../../verification/gradual-verification.md) para
a semântica da escada de verificação.

## 9. Lendo e escrevendo CVE — exemplo completo {#9-reading-and-writing-cve-full-example}

Um cog manipulador de registro declarando tanto `cve_closure` quanto
`ShapeDeclarations` completo:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Leitura da declaração:

- O cog carrega um `cve_closure` completo (`constructive`,
  `verifiable_strategy`, `executable`), satisfazendo `AP-010` e os
  requisitos de análise estrita.
- Seu `purpose` compromete-se com os limiares `(TypedSchema,
  TypecheckPlusTests, DeployedInOneEnv)`, satisfazendo `AP-037`.
- Seu `substrate` é `ActionCentric`, satisfazendo `AP-038`.
- Seu `anchoring` é `DistributedProtocols`, nomeando a disciplina de
  verificação por rastro de protocolo.
- Seu `e_sense` é o canônico `StructuralReadiness`.
- Sua testemunha `self_reference` nomeia o cog operador, o cog de ponto
  fixo e `fixpoint_class_banach()`, satisfazendo `AP-040`
  (`d.self_reference.is_some()`).

## 10. Etiquetas diagnósticas estáveis e auxiliares {#10-stable-diagnostic-tags-and-helpers}

Cada primitiva CVE fornece auxiliares de dados puros de etiqueta e
construtor em `core.architecture.types` (espelhados no lado do núcleo em
`verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Cada string de etiqueta é testada por fixação para alinhamento entre os
dois lados via [`cross-side-pin`](../cross-side-pin.md).

## 11. Padrões — o que acontece quando CVE é omitido {#11-defaults-what-happens-when-cve-is-omitted}

Um cog que declara `@arch_module(...)` sem um campo `declarations:`
recebe `declarations: Maybe.None`. Em tempo de auditoria, os padrões e
as regras de modo estrito são:

| Campo | Padrão quando omitido | Comportamento em modo estrito / checagem |
|---|---|---|
| `purpose`        | `Maybe.None` (reserva `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` sem `purpose` dispara `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (padrão `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` sem `substrate` dispara `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (padrão `CurryHowardLawvere`) | `Lifecycle.Theorem` sob fundação não-CHL sem `anchoring` dispara `AP-039 AnchoringOverextension` (`Error` no modo estrito, `Warning` no flexível); observe que `parse_foundation` aceita apenas as 6 fundações CHL hoje, portanto `AP-039` é exercitado programaticamente |
| `e_sense`        | `Maybe.None` (padrão canônico `StructuralReadiness`) | Sentidos não canônicos são distinguidos de CVE-E por `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (não autorreferencial) | Forma autorreferencial sem testemunha dispara `AP-040 SelfReferenceWithoutOperator` (`Error` no modo estrito, `Warning` no flexível) quando `ctx.self_module_path` é fornecido (ainda não conectado no compilador/CLI) |

## 12. Autoaplicação — o mecanismo CVE tipa a si mesmo {#12-self-application-the-cve-machinery-types-itself}

Como toda primitiva do ATS-V, o mecanismo CVE tipa a si mesmo:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
declara `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — o cog que define
`Purpose`, `CognitiveSubstrate`, `FormalAnchoring`, `ExecutabilitySense`,
`SelfReferenceWitness` e `ShapeDeclarations` é ele próprio checado pelo
mesmo verificador de tipos arquitetural.

Consulte [autoaplicação](../self-application.md) para saber como o ATS-V
anota sua própria implementação.

## 13. Referências cruzadas {#13-cross-reference}

- [Taxonomia Lifecycle de sete símbolos do CVE](../cve/seven-symbols.md)
- [Protocolo de auditoria de sete camadas do CVE](../cve/seven-layers.md)
- [Sete configurações do CVE](../cve/seven-configurations.md)
- [Fechamento em três eixos do CVE](../cve/three-axes.md)
- [Higiene de articulação — estudo aprofundado de `FixpointClass`](../cve/articulation-hygiene.md)
- [Crônica de revisões arquiteturais](../cve/architectural-revisions.md)
- [Protocolo de auditoria — término e portões](../audit-protocol.md)
- [Autoaplicação](../self-application.md)
- [Testes de fixação entre lados](../cross-side-pin.md)

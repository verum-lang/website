---
sidebar_position: 3
title: "Ontologia de fronteira / ciclo de vida / capacidades + higiene de articulação CVE (AP-011..AP-026 + AP-033..AP-040)"
description: "Antipadrões da ontologia de fronteira, ciclo de vida e capacidades (AP-011..AP-026) mais a faixa de higiene de articulação CVE (AP-033..AP-040): admissibilidade de estrato, invariantes de fronteira, declarações de mensagem, autenticação, determinismo, sabores de capacidade, transitividade de ciclo de vida, deriva de declaração, alinhamento de fundação e disciplina de articulação CVE."
slug: "/pt-br/docs/architecture-types/anti-patterns/articulation"
locale: "pt-br"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# Ontologia de fronteira / ciclo de vida / capacidades + higiene de articulação CVE (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

Esta página cobre **24 antipadrões** extraídos de duas faixas:

- **AP-011..AP-026 (16 padrões)** — ontologia de fronteira, ciclo de vida
  e capacidades. Estes cobrem a **ontologia de capacidades** (sabores
  linear / afim / relevante / irrestrito), a **disciplina de fronteira**
  (declarações de mensagem, autenticação, invariantes) e a **transitividade
  de ciclo de vida / fundação** (cadeias de citação transitivas, deriva
  entre declaração e corpo, alinhamento entre fundação e conteúdo).
- **AP-033..AP-040 (8 padrões)** — higiene de articulação CVE. Estes
  cobrem como os cogs *articulam* seu descarregamento Construtivo /
  Verificável / Executável: uso de citação retratada, hipótese sem plano de
  amadurecimento, interpretação em corpus maduro, personificação de
  observador, auditoria sem limites, substrato implícito, superextensão de
  ancoragem e autorreferência sem uma testemunha explícita de operador.

Os padrões desta página disparam seja em **arch-check** (predicados por
cog sobre `Shape` e [`DiagnosticContext`](../../reference/glossary)) ou em
**post-arch** (predicados transitivos percorrendo o grafo de cogs).

Cada entrada parafraseia o predicado aplicado em
`crates/verum_kernel/src/arch_anti_pattern.rs`. Para o índice completo do
catálogo de 46 padrões, consulte
[Visão geral dos antipadrões](./overview.md) e
[Índice do catálogo](./coherence.md).

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `Shape.stratum ≠ MsfsStratum.LAbs`. Um cog que declara
`stratum: MsfsStratum.LAbs` viola AFN-T α (Teorema 5.1 do MSFS): o estrato
de fundação absoluto é uniformemente vazio por construção.

**Por que importa.** `LAbs` é o marcador "fora da hierarquia" da hierarquia
MSFS; um cog que *alega* pertinência a `LAbs` afirma algo que AFN-T α
refuta. A verificação protege a
[torre de reflexão](../../verification/reflection-tower) contra corrupção
silenciosa de estrato.

**Remediação.** Altere o estrato para um de `{LFnd, LCls, LClsTop}` de
acordo com a posição real do cog no espaço de módulos.

---

## AP-012 — InvariantViolation {#ap-012}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** `forall (boundary, invariant, holds) ∈
DiagnosticContext.boundary_invariant_status. holds == true`. Todo
`BoundaryInvariant` declarado (`AllOrNothing`,
`DeterministicSerialisation`, `AuthenticatedFirst`,
`BackpressureHonoured`, `CustomInvariant(Text)`) em `preserves` deve ser
preservado pela implementação do cog.

**Por que importa.** Invariantes de fronteira são o contrato que ambos os
lados fixam. Uma fronteira que *declara* `AllOrNothing`, mas admite
tráfego de estado parcial, possui semântica transacional não sólida —
consumidores a jusante dependem de que o contrato seja honrado.

**Remediação.** Remova o invariante de `preserves` (admitindo o contrato
relaxado), ou reestruture o corpo para honrá-lo (por exemplo, envolvendo
atualizações de estado em um coordenador ou commit em duas fases).

---

## AP-013 — DanglingMessageType {#ap-013}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `DiagnosticContext.dangling_message_types.is_empty()`.
Todo tipo de mensagem entre módulos enviado ou recebido pelo corpo do cog
deve ser declarado na lista `messages_in` ou `messages_out` da fronteira.

**Por que importa.** Tráfego entre módulos não declarado causa deriva
silenciosa de esquema: os consumidores não conseguem validar o que cruza a
aresta e o auditor não consegue verificar a compatibilidade entre remetente
e destinatário.

**Remediação.** Adicione todo tipo que cruza a fronteira à lista
`messages_in` / `messages_out` da fronteira como um `MessageType`
declarado (por exemplo `MessageType.TypedMessage(name, schema_hash)` em
`core.architecture.types`) pareado com uma `WireEncoding` tipada
(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)` ou `MsgPack`; evite
`RawBytes` sem justificativa).

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒
BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants` (verificado via
`DiagnosticContext.network_boundaries_without_auth`). Toda fronteira de
rede deve declarar `BoundaryInvariant.AuthenticatedFirst`.

**Por que importa.** Tráfego de rede sem autenticação prévia admite
comandos não autenticados através de fronteiras de confiança. A verificação
torna a autenticação do par antes do processamento da carga útil um
requisito arquitetural explícito.

**Remediação.** Adicione `BoundaryInvariant.AuthenticatedFirst` à lista
`invariants` da fronteira e conecte o mecanismo de autenticação
correspondente (mTLS, certificados de cliente TLS, tokens bearer OAuth2 ou
identidades SPIFFE).

---

## AP-015 — DeterministicViolation {#ap-015}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `DiagnosticContext.deterministic_violations.is_empty()`.
Toda função anotada com `@deterministic` não deve invocar primitivas não
determinísticas (tempo do sistema, geração de números aleatórios, mtime do
sistema de arquivos ou ordenação de rede).

**Por que importa.** Funções `@deterministic` sustentam a verificação por
reprodução e os testes de simulação determinística (DST): sua saída deve
ser uma função pura de suas entradas e semente entre execuções,
hospedeiros e domínios de relógio.

**Remediação.** Remova `@deterministic`, ou injete a dependência não
determinística explicitamente como um
[contexto](../../language/context-system) (`using [Clock, Rng]`) ou
parâmetro e forneça uma implementação determinística nos testes.

---

## AP-016 — CapabilityDuplication {#ap-016}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `forall c : Linear ∈ Shape.requires.
multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1` (verificado via
`DiagnosticContext.linear_capability_duplications`). Uma capacidade linear
(`@quantity(1)`) pode ser consumida no máximo uma vez por vinculação.

**Por que importa.** Linearidade é multiplicidade 1; usar uma capacidade
linear duas vezes equivale a fabricar uma nova capacidade e viola a
disciplina de lógica subestrutural que sustenta a contabilidade de recursos
do ATS-V.

**Remediação.** Consuma a capacidade uma vez, promova a vinculação de
`@quantity(1)` para `@quantity(omega)` quando a duplicação for aceitável,
ou use um combinador de divisão explícito se o recurso suportar
particionamento.

---

## AP-017 — OrphanCapability {#ap-017}

**Severidade:** aviso · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `forall c : Relevant ∈ Shape.requires.
exercised(c, body(cog))` (verificado via
`DiagnosticContext.relevant_capability_orphans`). Uma capacidade relevante
declarada em `requires` deve ser exercida pelo menos uma vez no corpo do
cog.

**Por que importa.** Capacidades relevantes carregam um contrato de
pelo-menos-uma-vez. Uma capacidade relevante não utilizada sinaliza código
morto ou uma declaração `requires` obsoleta que superestima o que o cog
realmente precisa.

**Remediação.** Remova a capacidade órfã de `requires` ou adicione o local
de consumo ausente no corpo.

---

## AP-018 — MissingHandoff {#ap-018}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** Para toda composição `A ⊗ B`, `B.requires ⊆ A.exposes`
(verificado via `DiagnosticContext.composition_handoff_gaps`). Toda
capacidade exigida por um cog par em `composes_with` deve ser exposta na
passagem de controle.

**Por que importa.** A composição `A ⊗ B` não pode passar na verificação
de tipos quando um par exige capacidades que o cog remetente não expõe;
passagens de controle não registradas ocultam o fluxo de capacidades do
auditor.

**Remediação.** Adicione a capacidade ausente a `exposes`, ou remova o par
de `composes_with` e roteie através de um cog intermediário que forneça a
passagem de controle.

---

## AP-019 — FoundationDowngrade {#ap-019}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** `forall (A → ... → B) ∈ proof_chain.
A.foundation.strength ≥ B.foundation.strength ∨
exists bridge(A, B)` (verificado via `DiagnosticContext.foundation_downgrades`).
Uma cadeia de provas — direta ou transitiva — não deve rebaixar
silenciosamente a fundação entre passos sem uma ponte-funtor explícita.

**Por que importa.** Compor com um par cuja fundação é estritamente mais
fraca rebaixa silenciosamente provas de carga. No caso transitivo, uma
cadeia de múltiplos saltos como `Cubical → HoTT → ZFC` pode parecer
localmente plausível enquanto ainda reduz fundações de ponta a ponta.

**Implementação.** A verificação roda tanto na superfície direta de aresta
de um salto quanto na camada transitiva sustentada por
`verum_kernel::arch_transitive::for_each_transitive_peer`. Violações
indiretas aparecem em `PhaseInputs.foundation_downgrades` com
`depth ≥ 2`; o verificador AP-019 consome ambas as fontes. Consulte
[Protocolo de auditoria → Camada de resolução transitiva de pares](../audit-protocol#10-the-transitive-peer-resolution-layer).

**Remediação.** Adicione uma ponte-funtor citada via
`@framework(bridge_corpus, ...)` ou `@arch_corpus(foundation_bridges: [...])`,
ou alinhe a cadeia de provas a uma fundação compatível do início ao fim.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `forall c : TimeBound ∈ Shape.requires.
exercised_within(c.until, c)` (verificado via
`DiagnosticContext.time_bound_leaks`). Uma `Capability.TimeBound` não deve
ser usada após seu TTL declarado.

**Por que importa.** Usar uma capacidade com limite de tempo após sua
expiração declarada é o equivalente em tempo de vida de capacidade de um
use-after-free: o emissor presumiu que o direito expiraria antes que o
local de chamada executasse.

**Remediação.** Restrinja o escopo emissor ou ajuste o TTL para cobrir a
janela de uso, ou fatore a operação tardia em um cog separado que adquira
uma nova capacidade com limite de tempo.

---

## AP-021 — PersistenceMismatch {#ap-021}

**Severidade:** aviso · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `forall c : Persist ∈ Shape.requires.
durable(operations_under(c))` (verificado via
`DiagnosticContext.persistence_mismatches`). Uma declaração
`Capability.Persist` deve corresponder a operações com semântica durável.

**Por que importa.** Declarar `Capability.Persist(PersistenceMedium.Disk(path))`
(ou `capability_persist_disk(path)`) para uma escrita em buffer na memória
superestima a garantia de durabilidade: a crônica de auditoria registra
persistência durável embora o estado evapore na saída do processo.

**Remediação.** Adicione a barreira de durabilidade (fsync, commit de banco
de dados ou acréscimo em log durável) à operação, ou substitua `Persist`
por uma capacidade não durável como `Write`.

---

## AP-022 — CapabilityLaundering {#ap-022}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** `DiagnosticContext.capability_laundering_chain_length < 2`.
Cadeias de escalonamento de privilégios de múltiplos saltos (como
`Escalate → Persist → Network`) através de cogs intermediários sem
justificativa explícita por salto são rejeitadas.

**Por que importa.** Lavagem de capacidades é o análogo arquitetural do
escalonamento de privilégios em múltiplos saltos: o privilégio efetivo
exercido no final da cadeia excede o que qualquer declaração única
justifica explicitamente.

**Remediação.** Torne cada salto elevador de privilégio explícito nas
listas `composes_with` / `exposes` do cog remetente e na lista `requires`
do cog destinatário, ou colapse a cadeia em um único local de escalonamento
revisável.

---

## AP-023 — FoundationForgery {#ap-023}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** `DiagnosticContext.foundation_forgeries.is_empty()` —
`Shape.foundation` deve corresponder ao corpus de axiomas citado pelas
declarações `@framework(...)` dentro do cog.

**Por que importa.** Um cog que declara `foundation: Foundation.Hott`
enquanto cita axiomas que exigem ZFC importa suposições do universo
metateórico errado, tornando o corpus de provas local inconsistente.

**Remediação.** Alinhe o corpus citado com a fundação declarada, altere
`Shape.foundation` para corresponder ao corpus citado ou insira uma ponte
de fundação explícita.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** ontologia

**Predicado.** `forall path = (A_1 → ... → A_n) ∈ citation_chain.
A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. Um cog não deve citar
transitivamente um artefato de posto de ciclo de vida estritamente
inferior (uma violação dispara sempre que qualquer cog terminal
alcançável satisfaz `lc.rank() < self_rank`). Isso eleva
[AP-009 LifecycleRegression](./classical.md#ap-009) para cadeias de
múltiplos saltos.

**Por que importa.** Um teorema `[T]` citando uma condicional `[C]` que
por sua vez cita uma hipótese `[H]` ou interpretação `[I]` ainda se apoia
em fundações não provadas, mesmo que a citação direta pareça inócua.

**Implementação.** Verificado por meio de
`verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`,
um percorredor em profundidade sobre `Session.arch_shape_registry` com
prevenção de ciclos e `MAX_TRANSITIVE_DEPTH = 32`. Regressões de
profundidade 1 são capturadas pelo AP-009; cadeias de múltiplos saltos
(`depth ≥ 2`) aparecem em `PhaseInputs.transitive_lifecycle_regressions`
com o caminho de cogs intermediários preservado.

**Remediação.** Amadureça cada elo da cadeia para pelo menos o posto do
artefato citante, ou retrate / rebaixe a dependência citante.

---

## AP-025 — DeclarationDrift {#ap-025}

**Severidade:** aviso (erro para entradas `consumes` malformadas em AT-5) · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `Shape == infer_shape(body(cog))` (verificado via
`DiagnosticContext.declaration_drift`), e toda entrada em `Shape.consumes`
deve corresponder a `<resource>/<positive_int> <unit>` onde
`unit ∈ {bytes, ops, ms, ns}` (verificado por `check_consumes_format_v`,
que emite `AP-025` com severidade `Error`).

**Por que importa.** Deriva de declaração significa que a impressão
digital `@arch_module(...)` discorda do que o corpo realmente faz — seja
omitindo capacidades usadas (superfície oculta) ou alegando capacidades não
usadas (pegada obsoleta). Strings `consumes` em formato livre também
quebram a contabilidade de recursos a jusante.

**Remediação.** Atualize `@arch_module(...)` para corresponder ao formato
inferido (ou ajuste o corpo para corresponder à declaração) e reescreva
qualquer entrada `consumes` para a forma canônica (por exemplo
`"randomness/16384 bytes"` ou `"compute/1000000 ops"`).

---

## AP-026 — FoundationContentMismatch {#ap-026}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** ontologia

**Predicado.** `forall (construct, f) ∈
DiagnosticContext.foreign_foundation_constructs.
f.directly_subsumed_by(&Shape.foundation)`. Todo construto específico de
fundação usado no corpo deve pertencer à fundação declarada do cog ou a
uma diretamente subsumida por ela (identidade, `Mltt → Cic`,
`Hott → Cubical`).

**Por que importa.** Enquanto o AP-023 verifica falsificação de fundação
no nível de declaração para corpus, o AP-026 captura construtos de
fundação estrangeira dentro do próprio corpo (como eliminadores exclusivos
de CIC dentro de um cog declarado como HoTT sem uma ponte).

**Remediação.** Insira uma ponte de fundação para o construto, altere
`Shape.foundation` para uma fundação que o subsuma, ou reescreva o corpo
usando construtos nativos da fundação declarada.

---

## Faixa de higiene de articulação CVE (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

A faixa de higiene de articulação CVE operacionaliza os conceitos de carga
da [arquitetura CVE](../cve/overview.md): os
[três sentidos do eixo E](../cve/three-axes.md#three-senses), a
[disciplina de articulação de sete símbolos](../cve/seven-symbols.md), a
[divulgação do substrato cognitivo](../cve/overview.md#substrate-disclosure),
a [fronteira de ancoragem formal](../cve/overview.md#anchoring-disclosure),
a [terminação de auditoria via propósito declarado](../cve/overview.md#purpose-disclosure),
a disciplina de registro L6 e a regra de operador mais ponto fixo para
autorreferência. O AP-040 aplica o
[invariante de revisão arquitetural **R4**](../cve/architectural-revisions.md).

Os padrões desta faixa disparam seja em **arch-check** (predicados por cog
inspecionando `Shape.lifecycle` e `Shape.declarations`) ou em **post-arch**
(verificações de grafo e crônica).

---

## AP-033 — RetractedCitationUse {#ap-033}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** cve-ah

**Predicado.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒
forall (_, lc) ∈ DiagnosticContext.cited_lifecycles.
¬ matches(lc, Lifecycle.Retracted(..))`. Nenhum cog ativo (não retratado)
pode citar um cog `[✗]` `Lifecycle.Retracted`.

**Por que importa.** Distinto de
[AP-009 LifecycleRegression](./classical.md#ap-009): o AP-009 dispara sobre
regressão de posto em geral; o AP-033 dispara especificamente sobre a
citação `[✗]` independentemente do posto citante. O campo de motivo da
retratação é de carga — a citação silenciosa derrota o papel de exemplo
negativo da crônica de auditoria conforme a
[spec de arquitetura CVE §3.5](../cve/seven-symbols.md#37-retracted--withdrawn).

**Remediação.** Remova a citação ou migre para o artefato substituto
declarado no registro de retratação.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**Severidade:** erro no modo estrito, aviso caso contrário · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒
DiagnosticContext.has_plan_attribute`.

**Por que importa.** Conforme a
[spec de arquitetura CVE §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
uma Hipótese `[H]` carrega um compromisso estrutural com um caminho de
amadurecimento articulado. Sem `@plan(...)`, o cog se degrada
operacionalmente para Interpretação `[I]` — um violador de CVE não
reconhecido.

**Remediação.** Adicione `@plan(target: "...", milestones: [...])` ao cog,
ou rebaixe explicitamente para `Lifecycle.Interpretation("...")`.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒
¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**Por que importa.** Conforme a
[spec de arquitetura CVE §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself),
corpora maduros ou estritos devem conter zero entradas `[I]`. O status
`[I]` marca todos os três eixos CVE ausentes sem nenhum plano de
formalização. Feche cada `[I]` provando-o (`[T]`/`[C]`), rebaixando-o para
`[H]` com `@plan(...)`, ou removendo o cog.

**Remediação.** Aplique uma das três transformações acima em vez de
deixar entradas `[I]` dentro de corpora estritos ou maduros.

---

## AP-036 — ObserverImpersonation {#ap-036}

**Severidade:** erro · **Fase:** post-arch · **Faixa:** cve-ah

**Predicado.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`.
Cada emissão marcada com observador na crônica de auditoria deve ter seu
registro de asserção correspondente ao papel de observador declarado.

**Por que importa.** Conforme a
[spec de arquitetura CVE §6.7 L6 + §16](../cve/articulation-hygiene.md),
uma colisão de registro entre papéis de observador (por exemplo, uma
asserção `EndUser` anexada a uma alegação de formato arquitetural no
registro `Auditor` ou `Architect`) introduz um defeito silencioso na
crônica de auditoria. Distinto de
[AP-029 MissedAdjoint](./mtac.md#ap-029): o AP-029 dispara em
refatorações não pareadas; o AP-036 dispara em incompatibilidades de
observador/registro na prosa da crônica.

**Remediação.** Restrinja o papel do observador a um que corresponda ao
conteúdo da asserção, ou qualifique a asserção para especificar a camada
sobre a qual ela incide. Este é um critério de revisão de articulação;
`verum audit --bundle` não estabelece uma prova universal em L6 dessa
propriedade.

---

## AP-037 — BoundlessAudit {#ap-037}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**Por que importa.** Conforme a
[spec de arquitetura CVE §14.6](../audit-protocol.md#purpose-termination),
uma auditoria termina em relação a um `Purpose` declarado. Sem um, o
protocolo não tem critério de parada e degenera em polimento sem fim.

**Remediação.** Adicione um `Purpose` dentro de
`@arch_module(declarations: ...)`:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // ou TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // ou FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // ou DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**Severidade:** erro · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒
Shape.declarations.substrate.is_some()`.

**Por que importa.** Conforme a
[spec de arquitetura CVE §1.5](../cve/overview.md#substrate-disclosure),
declarar o substrato cognitivo faz parte da higiene operacional — o CVE
divulga seu modo analítico em vez de se apresentar como um aparato
universal neutro.

**Remediação.** Adicione `substrate` a `@arch_module(declarations: ...)`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... ou HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**Severidade:** erro no modo estrito, aviso caso contrário · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation))
⇒ Shape.declarations.anchoring.is_some()`.

O domínio CHL é `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`;
`CustomFoundation(name, corpus)` está **fora** do domínio CHL.

**Por que importa.** Conforme a
[spec de arquitetura CVE §4.5](../cve/overview.md#anchoring-disclosure),
estender a lei CVE além da ancoragem de Curry-Howard-Lawvere (teoria de
autômatos, teoria de controle, protocolos distribuídos, sistemas
funcionais, design institucional) exige declaração explícita para que o
artefato não herde silenciosamente uma semântica CHL que não satisfaz.

**Remediação.** Forneça `anchoring` dentro de `ShapeDeclarations` sempre que
um cog `Lifecycle.Theorem(...)` operar sob uma fundação personalizada não-CHL.
Como `verum_kernel::arch_parse::parse_foundation` atualmente aceita apenas
as seis variantes simples canônicas de CHL (`ZfcTwoInacc`, `Hott`, `Cubical`,
`Cic`, `Mltt`, `Eff`) em `@arch_module(foundation: ...)` e rejeita
`CustomFoundation(...)` com `ArchParseError.UnknownVariant`, uma fundação
personalizada é construída programaticamente em `ModuleShape` (ou citada via
`@framework(<corpus>, "<citation>")` juntamente com a declaração de atributo):

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... ou ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

Ao usar `@arch_module(...)` em um módulo cujo corpus externo reside fora de
CHL, anexe `@framework(dfa_corpus, "...")` e declare
`declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`
diretamente no atributo.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**Severidade:** erro no modo estrito, aviso caso contrário · **Fase:** arch-check · **Faixa:** cve-ah

**Predicado.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
onde `self_path` é o caminho de módulo totalmente qualificado do cog
(`DiagnosticContext.self_module_path`; a detecção é ignorada quando vazio).

**Por que importa.** Conforme a higiene de articulação da
[spec de arquitetura CVE §16](../cve/articulation-hygiene.md#self-reference-spec),
toda afirmação auto-X deve ser rearticulada como
`(operador T_X, ponto fixo Fix(T_X))` com um teorema citado de classe de
ponto fixo. Uma asserção auto-X nua (um cog citando a si mesmo em
`composes_with` ou apontando para seu próprio caminho em uma capacidade)
não pode ser distinguida de uma construção circular não sólida sem a
testemunha. O AP-040 aplica o
[invariante de revisão arquitetural **R4**](../cve/architectural-revisions.md#7-open-invariants).

**Escopo de detecção.** A verificação inspeciona três superfícies textuais:

1. `shape.composes_with` — autocitação direta.
2. `shape.exposes` e `shape.requires` — rótulos de recurso `Read`/`Write`
   e rótulos `CustomCapability` cujo texto de destino contém `self_path`:
   - `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`
     declarado por `synarc.governance.constitution`.
   - `Capability.CustomCapability("synarc:holon/<self>")` declarado pelo
     cog cujo caminho corresponde a `<self>`.
3. A verificação é **em nível de string**, não semântica; ciclos entre
   múltiplos cogs são capturados por
   [AP-003 `DependencyCycle`](./classical.md#ap-003).

**Remediação.** Adicione `declarations.self_reference: Maybe.Some(...)` a
`@arch_module(...)` usando um dos construtores inteligentes
`FixpointClass` de `core.architecture.types` (analisados por
`verum_kernel::arch_parse::parse_fixpoint_class`):

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // ou fixpoint_class_tarski() / fixpoint_class_adamek()
            // ou fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass` é um registro `{ category: FixpointCategory,
endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` cujos
construtores inteligentes selecionam o teorema que descarrega a
existência (e unicidade, quando aplicável) de `Fix(T_X)`:

| Construtor inteligente | `FixpointTheorem` | Categoria e classe de endomorfismo |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | Teorema citado pelo usuário (exige `@framework(...)`) |

O cog operador deve ter ciclo de vida ≥ `Conditional` e descarregar a
obrigação da classe de ponto fixo citada.

**Exemplo prático.** Um cog de emenda constitucional sem testemunha
versus com testemunha:

```verum
// Dispara AP-040 no modo estrito:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omitido
)
module synarc.governance.constitution;
```

```verum
// Admitido (constituição como ponto fixo do operador de emenda):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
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

A segunda forma rearticula o auto-X nu como o ponto fixo único de
`synarc.governance.amendment_operator` sob o teorema do ponto fixo de
Banach. O cog operador de emenda descarrega o limite do coeficiente de
contração; o AP-040 admite o cog porque a testemunha está presente.

---

## Veja também {#see-also}

- [Visão geral do catálogo de antipadrões](./overview.md) — página de
  indexação com a tabela completa de 46 entradas e a faixa de honestidade
  de prova (AP-041..AP-046).
- [Núcleo de capacidades e composição (AP-001..AP-010)](./classical.md)
- [Antipadrões modal-temporais (AP-027..AP-032)](./mtac.md)
- [Torre de reflexão](../../verification/reflection-tower) — base do
  Teorema 5.1 do MSFS para o AP-011 (`LAbs`).
- [Modelo de referências de três níveis](../../language/memory-model) —
  disciplina subestrutural relacionada ao AP-016 `CapabilityDuplication`.
- [Visão geral do CVE](../cve/overview.md) — primitivas operacionalizadas
  pela faixa CVE-AH (AP-033..AP-040).
- [Protocolo de auditoria — terminação através de Purpose](../audit-protocol.md#purpose-termination)
  — disciplina de terminação para o AP-037.
- [Higiene de articulação — autorreferência](../cve/articulation-hygiene.md#self-reference-spec)
  — disciplina de operador + ponto fixo por trás do AP-040.
- [Crônica de revisões arquiteturais — fechamento R4](../cve/architectural-revisions.md)
  — invariante aplicado pelo AP-040.

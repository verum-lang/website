---
sidebar_position: 12
title: "Cálculo Arquitetural Modal-Temporal (MTAC)"
description: "Raciocinando sobre QUANDO decisões arquiteturais são tomadas, QUEM as observa e sob QUAL modalidade são válidas. Seis operadores MAL, cinco observadores canônicos, seis antipadrões."
slug: "/pt-br/docs/architecture-types/mtac"
locale: "pt-br"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Cálculo Arquitetural Modal-Temporal (MTAC) {#modal-temporal-architectural-calculus-mtac}

A tipagem arquitetural estática responde *o que é permitido agora*.
Sistemas reais também precisam de respostas para *quando isso foi
decidido?*, *quem observa isso?* e *sob qual modalidade isso é
válido?*. O **Cálculo Arquitetural Modal-Temporal (MTAC)** é a extensão
do ATS-V para tempo ramificado, decisões arquiteturais, observadores
de Yoneda e qualificação modal/temporal.

Notações estáticas clássicas tratam a arquitetura como um único ponto
no espaço de formas. O MTAC trata a arquitetura como um funtor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

O MTAC adiciona primitivos em `core.architecture.mtac` (espelhando
`crates/verum_kernel/src/arch_mtac.rs`) que impõem uma classe
dedicada de antipadrões — defeitos que envolvem *quando*, *sob qual
ramo de decisão* e *para qual observador*, em vez de *o quê*. Os seis
antipadrões do MTAC (`AP-027` .. `AP-032`) residem nesta camada.

Esta página cobre os primitivos, os cinco observadores canônicos, os
seis operadores da Lógica Arquitetural Modal (MAL) e como as portas
de auditoria os consomem.

## 1. Por que uma camada temporal/modal? {#1-why-a-temporal-modal-layer}

Três classes concretas de defeitos que a tipagem estática pura não
consegue capturar:

### 1.1 Inconsistência temporal {#1-1-temporal-inconsistency}

As propriedades arquiteturais de um cog falham em permanecer estáveis
ao longo dos pontos temporais amostrados. O que valia em `t₀` sofre
deriva até `t₁`.

Exemplo: os `temporal_samples` de um cog registram `Foundation.Hott`
em `TimePoint.Now` e `Foundation.Cubical` em `TimePoint.Future(...)`
sem uma ponte explícita de fundação — o invariante
`Always(FoundationStable)` falha ao longo da trajetória.

Este é o [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilidade contrafactual {#1-2-counterfactual-brittleness}

Um par de decisões contrafactual é declarado sem invariantes de
estabilidade explícitos (`stability_invariants: []`), ou um invariante
de estabilidade vale em apenas um ramo da troca (`HoldsBaseOnly` /
`HoldsAltOnly`).

Exemplo: avaliar uma troca entre duas escolhas de transporte ou de
fundação sem declarar quais `ArchProposition`s (como
`PublicApiUnchanged` ou `FoundationStable`) devem sobreviver à troca
reivindica estabilidade a partir da ausência de evidência.

Este é o [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violação de propriedade universal {#1-3-universal-property-violation}

Uma reivindicação de unicidade por propriedade universal é feita sem
uma testemunha de unicidade (`claimed_universal_property` definido com
`uniqueness_witness: None`). Sem exibir a testemunha, o cog não pode
servir como um modelo canônico de Yoneda.

Exemplo: um cog reivindica uma garantia de unicidade por propriedade
universal para uma fatoração sem fornecer o identificador
`uniqueness_witness` que descarrega a unicidade.

Este é o [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. O conjunto de primitivos MTAC {#2-the-mtac-primitive-set}

O módulo `core.architecture.mtac` do Verum (espelhando
`verum_kernel::arch_mtac`) define os tipos canônicos do MTAC:

```verum
public type TimePoint is
    | Past(Int)              // Segundos desde a época Unix (passado concreto)
    | Now                    // Momento atual
    | Future(Int)            // Carimbo de tempo projetado
    | Counterfactual(Text);  // Tag de ramo de história alternativa

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` forma uma ordem parcial não linear (não uma ordem total
estrita): `time_point_precedes` ordena `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, enquanto rótulos distintos de
`Counterfactual(branch)` são incomparáveis
(`time_counterfactual_branches_isolated()`).

No lado do núcleo (`verum_kernel::arch_mtac`),
`ModalAssertion::Counterfactual` e `ArchProposition::Custom` usam
campos de registro nomeados correspondentes às mesmas tags
(`"counterfactual"` e `"custom"`), fixadas em ambos os lados por
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. O conjunto de cinco observadores canônicos {#3-the-five-roster-observer-set}

Os cinco tipos canônicos de observador do MTAC são exaustivos e
retornados por `observer_full_canonical_roster()` (tamanho fixado em 5
por `observer_roster_size_invariant()`). Pelo lema algorítmico de
Yoneda aplicado à arquitetura, a `ModuleShape` de um cog é
caracterizada de forma única por suas projeções sobre todos os cinco
observadores (veja `core.architecture.yoneda.ShapeObservation`):

| Observador | Tag | Superfície de projeção |
|------------|-----|------------------------|
| **`EndUser(kind)`** | `end_user` | Interface pública: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Pertencimento à composição + capacidades de fronteira (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Perfil em nível de implantação: `at_tier`, `foundation`, `lifecycle`, capacidades de persistência. |
| **`Auditor(audit_kind)`** | `auditor` | Projeção completa da `ModuleShape` (o observador mais rigoroso). |
| **`Adversary(threat_model)`** | `adversary` | Superfície de ataque: `exposes` + capacidades de rede de saída / execução. |

Os observadores *não* são um sistema de permissões em tempo de
execução — eles são as projeções de funtores representáveis usadas
para equivalência de Yoneda e atribuição de auditoria. Uma refatoração
é equivalente segundo Yoneda somente quando cada observador na lista
completa de 5 concorda (o fechamento `AT-3`
`kernel_arch_yoneda_canonical_roster_complete` rejeita subconjuntos
selecionados).

Incompatibilidades de registro do observador na prosa da crônica de
auditoria são capturadas pelo
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
da faixa CVE-AH, que dispara quando um papel de observador afirma em
um registro conflitante (por exemplo, uma observação `EndUser` fazendo
uma afirmação em registro de auditor ou de lei arquitetural). Isso é
distinto do [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029),
que dispara em refatorações arquiteturais declaradas sem seu adjunto
inverso.

## 4. Os seis operadores modais {#4-the-six-modal-operators}

Os seis operadores de `ModalAssertion` formam a **Lógica Arquitetural
Modal (MAL)** — combinando dois operadores modais S4/S5, três
operadores temporais LTL e uma condicional contrafactual:

| Operador | Notação | Classificação | Significado operacional |
|----------|---------|---------------|-----------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` deve valer em todo futuro possível / ramo de decisão. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` vale em pelo menos um futuro possível / ramo de decisão. |
| `Eventually(A)` | `◇F A` | Temporal (`modal_is_temporal`) | `A` vale em algum `TimePoint` futuro. |
| `Always(A)` | `□G A` | Temporal (`modal_is_temporal`) | `A` vale em todo `TimePoint` futuro. |
| `Until(A, B)` | `A U B` | Temporal (`modal_is_temporal`) | `A` vale até que `B` passe a valer. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Contrafactual (nem modal nem temporal) | Se `A` valesse sob uma decisão alternativa, `B` valeria; conecta-se ao [mecanismo contrafactual](./counterfactual.md). |

O pino de solidez `modal_temporal_disjoint()` impõe que
`modal_is_modal` e `modal_is_temporal` sejam estritamente disjuntos
em todas as seis variantes, com `CounterfactualImpl` ocupando seu
próprio ramo.

## 5. O contexto de diagnóstico {#5-the-diagnostic-context}

O tipo `verum_kernel::arch_anti_pattern::DiagnosticContext` do núcleo
carrega os compartimentos de entrada do MTAC consumidos pelos
verificadores da fase de pacote:

| Campo em `DiagnosticContext` | Tipo (núcleo) | O que rastreia |
|------------------------------|---------------|----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Formas amostradas ao longo de pontos temporais para estabilidade temporal. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Trocas de decisão e seus `stability_invariants` declarados. |
| `refactorings_without_adjoint` | `Vec<String>` | Refatorações reivindicadas sem uma testemunha adjunta inversa. |
| `claimed_universal_property` | `Option<String>` | Reivindicação de unicidade por propriedade universal anexada ao cog. |
| `uniqueness_witness` | `Option<String>` | Termo testemunha que descarrega `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Evoluções futuras declaradas e suas strings de gatilho. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Sinalizadores de concordância por observador para uma refatoração reivindicada como equivalente segundo Yoneda. |

Cada antipadrão do MTAC consome seu(s) compartimento(s) dedicado(s),
enquanto `AP-036` na faixa CVE-AH consome
`observer_role_register_mismatches`:

| Antipadrão | Campos consumidos |
|------------|-------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjunções — refatoração como transformação tipada {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` é o ponto de entrada para o
[analisador de adjunções](./adjunctions.md), que reconhece **quatro
adjunções arquiteturais canônicas** (além de `CustomAdjunction(Text)`)
e reporta seus manifestos de preservação/ganho:

- **Inline ⊣ Extract** (`InlineExtract`) — dobrar um módulo/auxiliar
  em linha (adjunto à esquerda) vs extraí-lo para seu próprio cog
  (adjunto à direita).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — tornar
  concreta uma interface genérica (esquerda) vs elevar uma concreta
  para genérica (direita).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — dividir um cog em
  sub-cogs (esquerda) vs fundir sub-cogs em um só (direita).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — endurecer
  invariantes de fronteira em `preserves` (esquerda) vs relaxá-los
  (direita).

Para cada par reconhecido, o analisador verifica simetria especular
(`adjunction_witness_is_adjoint_of(f, g)`) e emite um **manifesto de
preservação/ganho** (`PreservedCoverage` e `GainedCoverage`). Crônicas
de auditoria arquivam esses manifestos para que o próprio histórico de
evolução arquitetural do projeto seja auditável.

## 7. A faixa de antipadrões MTAC {#7-the-mtac-anti-pattern-band}

Todos os seis antipadrões do MTAC (`AP-027` .. `AP-032`) disparam na
**fase de pacote** — eles exigem amostras temporais multiponto, pares
de decisão, testemunhas de refatoração ou projeções de observador
fornecidas ao longo do grafo do projeto, em vez de uma única AST de
módulo estática.

Um resumo:

- **AP-027 TemporalInconsistency** — a fundação sofre deriva entre
  dois ou mais pontos temporais amostrados em `temporal_samples`
  (erro).
- **AP-028 CounterfactualBrittleness** — um `CounterfactualPair`
  declara uma lista `stability_invariants` vazia (aviso).
- **AP-029 MissedAdjoint** — uma refatoração é declarada sem seu par
  adjunto inverso (aviso).
- **AP-030 UniversalPropertyViolation** — uma reivindicação de
  unicidade por propriedade universal é feita com
  `uniqueness_witness: None` (erro).
- **AP-031 PhantomEvolution** — uma `ArchEvolution` declarada tem um
  gatilho vazio ou `"never"` (aviso).
- **AP-032 YonedaInequivalentRefactor** — uma refatoração reivindicada
  como equivalente segundo Yoneda altera pelo menos uma projeção de
  observador em `yoneda_observer_diff` (erro).

Incompatibilidades de papel-registro de observador na prosa da crônica
de auditoria são capturadas pelo
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
da faixa CVE-AH, e não por um antipadrão do MTAC.

Cada um está totalmente especificado em
[Antipadrões modal-temporais](./anti-patterns/mtac.md).

## 8. Exemplo prático — evolução e compromissos modais {#8-worked-example-evolution-and-modal-commitments}

Usando os tipos de dados `core.architecture.mtac` diretamente em
código Verum para declarar uma decisão resolvida de rotação de chaves,
um caminho de evolução reversível e um par de estabilidade
contrafactual:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

O que as verificações do MTAC verificam nesses dados:

- `trigger` é não vazio e diferente de `"never"`
  (`"key_age_exceeds_90_days"`) — `AP-031 PhantomEvolution` não
  dispara.
- `stability_invariants` é não vazio (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` não
  dispara.
- Ambos os valores `Decision` resolvem para opções declaradas
  (`decision_is_resolved` retorna `true`).

No nível de atributo, `verum_kernel::arch_parse::parse_mtac_decision`
também analisa a forma auxiliar `@mtac_decision(...)` usando nomes de
variantes sem parâmetros (`TimePoint.Now`, qualquer um dos cinco nomes
de `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` e qualquer uma das seis modalidades MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Por que o MTAC faz parte do ATS-V, e não do sistema de propriedades {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Uma pergunta natural: *por que o MTAC é arquitetural em vez de por
função?* Dois motivos:

1. **Granularidade.** O MTAC rastreia decisões e caminhos de evolução
   ao longo do *tempo de vida do projeto* — uma decisão de fundação
   ou de composição tomada na v1.0 pode continuar sendo estrutural na
   v3.5. Anotações modais por função multiplicariam o ônus de anotação
   sem acrescentar precisão.
2. **Projeções de observador.** O conjunto canônico de cinco
   observadores (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
   `Adversary`) projeta a `ModuleShape` de um cog (`exposes`,
   `requires`, `foundation`, `at_tier`, `lifecycle`, `composes_with`).
   Essas projeções são inerentemente em nível de cog e em nível de
   corpus.

O MTAC, portanto, reside na superfície arquitetural, onde decisões,
evoluções e equivalências de observadores são verificadas sobre
formas e registradas na crônica de auditoria.

## 10. Referências cruzadas {#10-cross-references}

- [Antipadrões MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Raciocínio contrafactual](./counterfactual.md) — o mecanismo que
  avalia `CounterfactualPair` e `InvariantStatus`.
- [Adjunções](./adjunctions.md) — as quatro adjunções arquiteturais
  canônicas.
- [Protocolo de auditoria](./audit-protocol.md) — as portas
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) que
  consomem primitivos do MTAC.
- [Operacionalização](./operationalisation.md) — auxiliares de dados
  puros do MTAC e pinos de solidez em `core.architecture.mtac`.
- [Três eixos ortogonais](./orthogonality.md) — por que o MTAC é
  arquitetural, e não por função.

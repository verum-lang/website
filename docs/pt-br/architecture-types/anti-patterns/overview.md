---
sidebar_position: 1
title: "Catálogo de antipadrões — visão geral"
description: "Quarenta e seis defeitos arquiteturais canônicos que o ATS-V detecta em cinco faixas: núcleo, ontologia, MTAC, higiene de articulação CVE e honestidade de provas."
slug: "/pt-br/docs/architecture-types/anti-patterns"
locale: "pt-br"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# Catálogo de antipadrões — visão geral {#anti-pattern-catalog-overview}

O Sistema de Tipos Arquiteturais para Verum (ATS-V) mantém um **catálogo
canônico de 46 defeitos arquiteturais**, cada um registrado como um predicado
verificado em `crates/verum_kernel/src/arch_anti_pattern.rs` e espelhado em
`core/architecture/anti_patterns.vr`. Esta página indexa o catálogo, documenta
a faixa de honestidade de provas (`AP-041` .. `AP-046`) e aponta para as
páginas de referência específicas de cada faixa.

A enumeração fechada `AntiPatternCode` é a fonte única de verdade; a
documentação segue o catálogo diretamente. O catálogo é *enumerável* via
`verum audit --arch-discharges` e *somente de acréscimo*: versões futuras podem
acrescentar novos códigos, enquanto códigos existentes nunca são renumerados
ou reutilizados.

## Diagnosticar e corrigir uma violação `AP-001` {#diagnose-and-fix-ap-001}

Suponha que `src/fetcher.vr` abra uma conexão TCP de saída sem declarar `Capability.Network` na lista `requires` de seu `@arch_module`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **Verifique o módulo:** execute `verum arch query --at src/fetcher.vr --json` para comparar a superfície de capacidades inferida a partir do corpo com a marcação `@arch_module(...)` escrita pelo autor, ou execute `verum check` / `verum build` (`phase_ats_v`) para emitir diagnósticos `ATS-V-AP-NNN` em tempo de compilação (`verum arch check src/fetcher.vr` verifica apenas a consistência do atributo `@arch_module(...)`, sem inferência de capacidades do corpo).
2. **Leia o diagnóstico:** o ATS-V relata **`AP-001` (`CapabilityEscalation`)** porque o corpo inferido usa `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`, que está ausente em `requires`.
3. **Corrija de uma de duas maneiras:**
   - **Autorize a capacidade** adicionando `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` a `requires: [...]` (e `BoundaryInvariant.AuthenticatedFirst` a `preserves: [...]` caso atravesse uma fronteira de rede, evitando `AP-014`).
   - **Remova a chamada não intencional** (por exemplo, injete um contexto mock somente leitura nos testes) para que o corpo corresponda a `requires: []`.
4. **Execute novamente** `verum arch query --at src/fetcher.vr --json` e `verum check` (além de `verum audit --arch-discharges` para a autoverificação do catálogo/intrínsecos) para confirmar zero violações.

## 1. As cinco faixas {#1-the-four-bands}

Os 46 padrões particionam-se em cinco faixas que correspondem a
`verum_kernel::arch_anti_pattern::AntiPatternBand`:

| Faixa | Intervalo | Preocupação | Página |
|---|---|---|---|
| **Núcleo de capacidades / composição** (`Core`) | AP-001 .. AP-010 | Disciplina de capacidades, álgebra de composição, ordenação de ciclo de vida, deriva de fundação, mistura de registros, atravessamento de transação / recurso, completude de fechamento CVE | [classical](./classical.md) |
| **Ontologia de fronteira / ciclo de vida / capacidades** (`Base`) | AP-011 .. AP-026 | Admissibilidade de estrato, invariantes de fronteira, declarações de mensagens, autenticação, disciplina `@deterministic`, variedades lineares / afins / relevantes de capacidade, contratos de persistência e limite temporal, ciclo de vida transitivo, deriva entre declaração e corpo, alinhamento entre fundação e conteúdo | [ontology](./articulation.md) |
| **Cálculo arquitetural modal-temporal** (`Mtac`) | AP-027 .. AP-032 | Estabilidade temporal, fragilidade contrafactual, adjunções de refatoração, unicidade por propriedade universal, satisfatibilidade de gatilho de evolução, invariância do funtor-observador de Yoneda | [mtac](./mtac.md) |
| **Higiene de articulação CVE** (`CveAh`) | AP-033 .. AP-040 | Operacionaliza primitivas de [arquitetura CVE](../cve/overview.md): uso de citação retratada, hipótese sem plano de maturação, interpretação em corpus maduro, falsificação de observador, auditoria sem limites, substrato implícito, extensão excessiva de ancoragem, autorreferência sem operador + ponto fixo | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **Honestidade de provas e anti-reward-hacking** (`ProofHonesty`) | AP-041 .. AP-046 | Operacionaliza invariantes de honestidade de provas: contratos vazios, vazamentos silenciosos de `admit`/`sorry`, campos de testemunha `bool` nus, ausência de testemunhas de não vacuidade, builtins/axiomas não certificados, ausência de controles negativos semânticos | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

As faixas `Core` e `Base` cobrem defeitos de arquitetura estática decidíveis a
partir de formas por cog e grafos de pares entre cogs. A faixa `Mtac` cobre a
superfície modal-temporal (reticulado de tempo não linear, pares
contrafactuais, adjunções de refatoração, observadores de Yoneda). A faixa
`CveAh` impõe regras de divulgação e articulação CVE (`Purpose`,
`CognitiveSubstrate`, `FormalAnchoring`, `SelfReferenceWitness` declarados e
higiene de ciclo de vida `[I]` / `[H]` / `[✗]`). A faixa `ProofHonesty`
protege contra especificações vazias, admissões não rastreadas e alegações de
verificação infalsificáveis.

## 2. Visão rápida do catálogo {#2-the-catalog-at-a-glance}

| Código | Nome | Faixa | Disparado por |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | corpo usa capacidade não declarada em `requires` escrito pelo autor |
| AP-002 | CapabilityLeak | core | capacidade linear / afim passada além de seu escopo declarado |
| AP-003 | DependencyCycle | core | grafo `composes_with` contém um ciclo |
| AP-004 | TierMixing | core | cog de nível N chama um cog de nível M incompatível sem ponte |
| AP-005 | FoundationDrift | core | composição de cogs com fundações incompatíveis e sem ponte |
| AP-006 | RegisterMixing | core | prova / quitação cita um registro proibido |
| AP-007 | TxStraddling | core | transação afim atravessa uma fronteira `await` sem escopo |
| AP-008 | ResourceStraddling | core | recurso linear (descritor de arquivo, conexão de banco) sobrevive ao seu escopo |
| AP-009 | LifecycleRegression | core | citação direta regride para um posto de ciclo de vida estritamente inferior |
| AP-010 | CveIncomplete | core | cog em modo estrito ou `Lifecycle.Theorem` sem um eixo de fechamento CVE |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog declara `MsfsStratum.LAbs` (violação de AFN-T α) |
| AP-012 | InvariantViolation | ontology | `BoundaryInvariant` declarado em `preserves` não é respeitado |
| AP-013 | DanglingMessageType | ontology | tipo de mensagem entre módulos não declarado em `messages_in` / `messages_out` |
| AP-014 | UnauthenticatedCrossing | ontology | fronteira de rede sem `BoundaryInvariant.AuthenticatedFirst` |
| AP-015 | DeterministicViolation | ontology | função `@deterministic` invoca primitivas não determinísticas |
| AP-016 | CapabilityDuplication | ontology | capacidade linear (`@quantity(1)`) consumida mais de uma vez |
| AP-017 | OrphanCapability | ontology | capacidade relevante declarada em `requires`, mas nunca exercida |
| AP-018 | MissingHandoff | ontology | par em `composes_with` exige uma capacidade ausente em `exposes` |
| AP-019 | FoundationDowngrade | ontology | fundação forte rebaixada para uma mais fraca sem ponte |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound` usada após seu TTL declarado |
| AP-021 | PersistenceMismatch | ontology | `Capability.Persist` declarada para uma operação não durável |
| AP-022 | CapabilityLaundering | ontology | cadeia de escalonamento de privilégios em múltiplos saltos (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | fundação declarada contradiz o corpus `@framework` citado |
| AP-024 | TransitiveLifecycleRegression | ontology | citação transitiva em múltiplos saltos alcança um posto de ciclo de vida inferior |
| AP-025 | DeclarationDrift | ontology | forma `@arch_module` declarada diverge da forma inferida (ou `consumes` malformado) |
| AP-026 | FoundationContentMismatch | ontology | corpo do código usa construtos de uma fundação estrangeira sem ponte |
| AP-027 | TemporalInconsistency | mtac | fundação sofre deriva entre instantes de tempo amostrados |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair` omite `stability_invariants` |
| AP-029 | MissedAdjoint | mtac | refatoração declarada sem sua contraparte adjunta inversa |
| AP-030 | UniversalPropertyViolation | mtac | alegação de unicidade por propriedade universal sem `uniqueness_witness` |
| AP-031 | PhantomEvolution | mtac | `ArchEvolution` declarada tem gatilho vazio ou `"never"` |
| AP-032 | YonedaInequivalentRefactor | mtac | refatoração altera uma projeção canônica de observador ou omite observadores canônicos |
| AP-033 | RetractedCitationUse | cve-ah | cog ativo cita um artefato `[✗]` `Lifecycle.Retracted` |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | cog `[H]` `Lifecycle.Hypothesis` sem `@plan(...)` |
| AP-035 | InterpretationInMatureCorpus | cve-ah | `[I]` `Lifecycle.Interpretation` em modo estrito ou em corpus maduro |
| AP-036 | ObserverImpersonation | cve-ah | papel de observador não corresponde ao registro de asserção na prosa da crônica |
| AP-037 | BoundlessAudit | cve-ah | cog em modo estrito sem critério de terminação `Purpose` declarado |
| AP-038 | ImplicitSubstrate | cve-ah | cog estrito `[T]` `Lifecycle.Theorem` sem `CognitiveSubstrate` declarado |
| AP-039 | AnchoringOverextension | cve-ah | cog `[T]` sob fundação não-CHL sem `FormalAnchoring` declarado |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | `Shape` autorreferencial sem `SelfReferenceWitness` declarado |
| AP-041 | VacuousContract | proof-honesty | contrato, teorema ou axioma é vazio (`ensures true`), ecoa a suposição (`requires == ensures`) ou possui premissas insatisfatíveis |
| AP-042 | SilentAdmitLeak | proof-honesty | meta de prova fechada via `admit` / `sorry` sem registrar incompletude da prova |
| AP-043 | BareBoolWitnessField | proof-honesty | campo de testemunha `Bool` nu usado no lugar de um termo de prova verificado pelo núcleo |
| AP-044 | MissingNonVacuityWitness | proof-honesty | especificação ou portão de verificação carece de uma testemunha de satisfatibilidade de não vacuidade |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | builtin, intrínseco ou axioma não certificado reivindicado como autoridade de prova sem reprodução pelo núcleo |
| AP-046 | MissingNegativeControl | proof-honesty | alegação de verificação ou suíte de testes carece de um controle negativo semântico que comprove falseabilidade |

## Faixa de honestidade de provas e anti-reward-hacking (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

Os padrões `AP-041` .. `AP-046` impõem honestidade de verificação por máquina
entre especificações, termos de prova e portões de verificação. Todos os seis
disparam com severidade `Error` durante a análise `arch-check` / `ats_v_phase`
(veja também [Auditoria de honestidade de provas](../../verification/proof-honesty.md)).

### AP-041 — VacuousContract {#ap-041}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.vacuous_contracts.is_empty()`. Sinaliza
contratos, teoremas ou axiomas cuja pós-condição é trivialmente verdadeira
(`ensures true`, `x == x`, `x - x == 0`), repete sua própria pré-condição
(`requires == ensures`) ou assume uma pré-condição insatisfatível
(`requires false`, `P && !P`).

**Remediação.** Substitua cláusulas vazias por uma especificação substantiva
que relacione entradas, pré-estado e saídas, e verifique a satisfatibilidade
da pré-condição.

### AP-042 — SilentAdmitLeak {#ap-042}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.silent_admit_leaks.is_empty()`. Sinaliza
obrigações de prova quitadas via `admit` ou `sorry` sem registrar a
incompletude da prova no resultado de verificação ou na superfície de
auditoria.

**Remediação.** Conclua o corpo da prova sem `admit`/`sorry` ou garanta que o
avaliador execute com `allow_admits = false` e registre explicitamente as
metas incompletas.

### AP-043 — BareBoolWitnessField {#ap-043}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. Sinaliza
estruturas de prova ou testemunha categórica que carregam flags `Bool` não
verificadas (como `has_universal_property: Bool`) no lugar de termos de prova
verificados pelo núcleo.

**Remediação.** Substitua campos de testemunha booleanos nus por um termo de
prova tipado verificável pelo núcleo ou classifique o módulo explicitamente
como `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
Sinaliza especificações, pré-condições ou portões de verificação que carecem de
uma testemunha de não vacuidade demonstrando que suas premissas são
conjuntamente satisfatíveis.

**Remediação.** Forneça um modelo concreto ou testemunha de satisfatibilidade
mostrando que as pré-condições declaradas admitem ao menos um habitante válido.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
Sinaliza builtins, intrínsecos de núcleo ou axiomas de framework invocados como
autoridade de prova sem verificação pelo núcleo vinculada ao enunciado ou
reprodução.

**Remediação.** Reproduza o termo de prova por meio de
`verum_kernel::verify_full` ou registre a dependência explicitamente como uma
citação não verificada em vez de
`verum_kernel::intrinsic_dispatch::Evidence::Computed`.

### AP-046 — MissingNegativeControl {#ap-046}

**Severidade:** error · **Fase:** arch-check · **Faixa:** proof-honesty

**Predicado.** `DiagnosticContext.missing_negative_controls.is_empty()`.
Sinaliza alegações de verificação, verificadores de antipadrões ou suítes de
testes que carecem de um controle negativo semântico comprovando que entradas
inválidas ou vazias são rejeitadas.

**Remediação.** Emparelhe controles positivos com um teste de contraexemplo
falseador que afirme que o verificador rejeita uma entrada inválida ou vazia.

## 3. A anatomia de um antipadrão {#3-the-anatomy-of-an-anti-pattern}

Cada entrada no catálogo é estruturada de forma idêntica. Todo padrão é um
predicado em nível de refinamento, e todo diagnóstico é um contraexemplo
estruturado.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC-locked)                                    │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [canonical fix recipe]                              │
│                                                                   │
│  Probe:       smallest synthetic Shape + ctx counterexample       │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

Três propriedades são estruturantes:

1. **O código RFC é estável.** `ATS-V-AP-001` sempre identifica
   `CapabilityEscalation`. Ferramentas que consomem relatórios de auditoria
   podem confiar no código como um identificador permanente.
2. **O predicado é publicado.** Toda verificação invocada por
   `check_all_anti_patterns` mapeia para uma entrada registrada em
   `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`.
3. **Todo padrão possui uma sonda executável.** `verum_kernel::arch_probe`
   emparelha cada código tanto com um contraexemplo violador (controle
   positivo) quanto com a linha de base limpa padrão (controle negativo),
   impedindo remoção silenciosa de verificadores ou disparo indiscriminado.

## 4. Níveis de severidade {#4-severity-levels}

`Severity` define três níveis de diagnóstico:

- **Error** — violação rígida relatada como erro de compilador/auditoria.
- **Warning** — diagnóstico não bloqueante exibido pelo compilador e por
  `verum audit`. Usado para escalonamentos em modo brando (`AP-001`, `AP-034`,
  `AP-039`, `AP-040` quando `strict: false`) e verificações consultivas
  (`AP-017`, `AP-021`, `AP-025`, `AP-028`, `AP-029`, `AP-031`).
- **Hint** — definido em `Severity` para sugestões de baixa prioridade
  (`Error | Warning | Hint`).

A seleção de severidade é codificada por função `check_*` em
`verum_kernel::arch_anti_pattern`. Quatro verificações (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) escalate de `Warning` para `Error` quando
`@arch_module(strict: true)` está definido. `AP-010` (`CveIncomplete`) é
adicionalmente classificado como uma obrigação não cumprida via
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`:
a compilação comum o exibe como aviso com o mesmo código estável para que
dívidas de prova devidas não se propaguem em cascata pelos módulos dependentes,
enquanto `verum arch check --strict` e `verum audit` o tratam como erro de falha.

## 5. Fases {#5-phases}

Os padrões disparam em três fases de verificação arquitetural:

- **arch-check** — durante `phase_ats_v`
  (`verum_compiler::pipeline::ats_v_phase`, invocada uma vez que cada módulo é
  analisado sintaticamente via `on_module_parsed` e antes da geração de código/execução),
  cog por cog. Verificações centrais de capacidades/CVE, verificações de
  ontologia, verificações locais de CVE-AH e verificações de honestidade de
  provas disparam aqui.
- **post-arch** — percorrendo o registro de pares entre cogs e o grafo
  transitivo de dependências (`AP-003`, `AP-005`, `AP-009`, `AP-012`,
  `AP-018`, `AP-019`, `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — em tempo de auditoria, quando `verum audit --bundle` exercita
  entradas modal-temporais de escopo do projeto (`AP-027` .. `AP-032` via
  os campos de `verum_kernel::arch_anti_pattern::DiagnosticContext`
  `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions` e `yoneda_observer_diff`).

## 6. Pontes explícitas e testemunhas (sem supressões silenciosas) {#6-suppressions-and-exceptions}

O ATS-V não possui flag global de supressão e nenhuma válvula de escape
`@allow(...)`; defeitos arquiteturais permanecem observáveis na saída do
compilador e da auditoria. Quando um cruzamento ou padrão estrutural é
intencional, o autor declara a ponte tipada ou testemunha correspondente em
vez de silenciar o diagnóstico:

- **Composição entre fundações** (`AP-005`, `AP-019`, `AP-023`, `AP-026`)
  — declare uma ponte via `@framework(bridge_corpus, ...)` ou
  `@arch_corpus(foundation_bridges: [...])`.
- **Chamadas entre níveis** (`AP-004`) — declare `@bridge_tier(from: Tier.X, to: Tier.Y)`
  ou liste os níveis permitidos em `at_tier: Tier.MultiTier([...])`.
- **Autorreferência intencional** (`AP-040`) — forneça uma
  `SelfReferenceWitness` dentro de `@arch_module(declarations: ShapeDeclarations { ... })`.
- **Adoção gradual** — omita `strict: true` enquanto traz um cog para
  conformidade para que as verificações escaladas em modo estrito (`AP-001`,
  `AP-034`, `AP-039`, `AP-040`) emitam avisos em vez de erros.

## 7. Crescimento do catálogo {#7-catalog-growth}

O catálogo é somente de acréscimo:

- Novos padrões são acrescentados no próximo código RFC não utilizado
  (`ATS-V-AP-NNN`).
- Códigos existentes nunca são reutilizados; remover ou descontinuar um padrão
  exige um ciclo de descontinuação de pelo menos duas versões menores.
- Adicionar um código exige atualizar
  `verum_kernel::arch_anti_pattern::AntiPatternCode`, sua função `check_*`,
  sua sonda em `verum_kernel::arch_probe`, `core/architecture/anti_patterns.vr`
  e o teste de alinhamento entre lados
  `crates/verum_kernel/tests/k_arch_v_alignment.rs` na mesma alteração.

## 8. O portão de auditoria {#8-the-audit-gate}

`verum audit --arch-discharges` despacha os intrínsecos de quitação pelo
núcleo do ATS-V, enumera
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()` e grava
`target/audit-reports/arch-discharges.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

Passe `--format json` para imprimir o relatório JSON diretamente na saída
padrão. O comando sai com código diferente de zero se qualquer intrínseco do
núcleo listado falhar ao despachar.

## 9. Severidade padrão de relance {#9-default-severity-at-a-glance}

No modo `strict: true`, as 46 funções `check_*` em
`crates/verum_kernel/src/arch_anti_pattern.rs` distribuem-se da seguinte
forma:

| Severidade | Quantidade | Padrões |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, exceto `consumes` malformado AT-5 que emite `Error`), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint` é definido na enumeração; nenhuma das 46 verificações padrão emite `Hint` |

Quando `strict: false`, quatro erros do modo estrito (`AP-001`, `AP-034`,
`AP-039`, `AP-040`) suavizam para `Warning`, e `AP-010` (`CveIncomplete`)
dispara apenas quando `lifecycle` é `Lifecycle.Theorem(...)` (via
verificação de fechamento AT-2).

## 10. Superfície do lado Verum {#10-verum-side-surface}

O catálogo de 46 padrões é exposto no lado Verum como um tipo soma de
primeira classe em `core.architecture.anti_patterns`:

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 43 more variants
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // all 46
public fn anti_pattern_roster_size_invariant() -> Bool;           // pin: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Cogs em Verum podem iterar `anti_pattern_full_roster()` para construir
percursos em tempo de execução. O tamanho da lista é fixado por
`crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) e por sondas executáveis em
`verum_kernel::arch_probe` (`every_roster_code_has_a_probe` recusa qualquer
entrada da lista que não possa ser falseada).

Tipos auxiliares:

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation` transporta a carga útil de público duplo — tanto a
explicação legível por humanos quanto o código RFC legível por máquina —
exposta pela fase ATS-V como um diagnóstico estruturado do compilador.

## 11. Status de implementação {#11-implementation-status}

Todo código na lista canônica de 46 padrões possui uma implementação
`pub fn check_*` correspondente em
`crates/verum_kernel/src/arch_anti_pattern.rs`:

| Código AP | Função de verificação | Faixa |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

Cada verificação retorna `Option<AntiPatternViolation>` — `None` significa que
o predicado vale (nenhuma violação), e `Some(v)` transporta o diagnóstico
estruturado. `check_all_anti_patterns` executa todos os 46 verificadores mais
as quatro verificações de fechamento adversarial e agrega as violações. O
teste de alinhamento
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`
verifica que toda variante em `AntiPatternCode` possui sua implementação
`pub fn check_*` correspondente.

## 12. Como um padrão é quitado {#12-how-a-pattern-is-discharged}

Uma citação `@kernel_discharge("kernel_arch_…")` invoca a sonda do núcleo
para aquele padrão em `verum_kernel::arch_probe`. O núcleo executa o
contraexemplo canônico do padrão contra o driver ativo
`check_all_anti_patterns` com ambos os controles:

- o contraexemplo violador deve ser relatado com o código daquele padrão, de
  modo que uma verificação excluída, desconectada ou vazia falhe
  (`CheckerSilent`);
- a linha de base limpa
  (`verum_kernel::arch::Shape::default_for_unannotated()` com um
  `verum_kernel::arch_anti_pattern::DiagnosticContext` vazio) deve permanecer
  silenciosa, de modo que uma verificação indiscriminada falhe
  (`CheckerIndiscriminate`).

Todos os 46 padrões são, portanto, sondas diagnósticas separadamente
falseáveis. O veredicto distingue verificações diagnósticas *computadas* de
reprodução formal de provas — veja
[honestidade de provas](/pt-br/docs/verification/proof-honesty#evidence-not-just-a-count)
para saber como os tipos de evidência são registrados e auditados.

### Axiomas de fechamento adversarial {#adversarial-closure-axioms}

Além dos 46 padrões declarativos, `core.architecture.anti_patterns` declara
axiomas de quitação pelo núcleo fechando vetores de ataque conhecidos contra
a superfície declarativa:

- `kernel_arch_capability_ontology_check` (AT-1) — validação de registro para
  `Capability.CustomCapability(Text)` (`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)` exige
  fechamento CVE completo independentemente de `strict`.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — veredictos de
  equivalência de Yoneda devem cobrir todos os cinco observadores canônicos.
- `kernel_arch_consumes_format_check` (AT-5) — entradas `consumes` devem
  corresponder a `<resource>/<positive_int> <unit>`.

A faixa de higiene de articulação CVE (`AP-033` .. `AP-040`) expõe
endpoints individuais de quitação: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check` e
`kernel_arch_self_reference_check`.

Veja [modelagem de ameaças adversariais](../red-team.md) para a análise dos
vetores de ataque.

## 13. Referências cruzadas {#13-cross-references}

- [Núcleo de capacidades / composição (AP-001 .. AP-010)](./classical.md)
- [Ontologia de fronteira / ciclo de vida / capacidades + higiene de articulação CVE (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [Antipadrões modal-temporais (AP-027 .. AP-032)](./mtac.md)
- [Índice completo de padrões (AP-001 .. AP-046)](./coherence.md)
- [Auditoria de honestidade de provas](../../verification/proof-honesty.md) —
  auditoria sintática de corpos de prova e classificação de evidências.
- [Protocolo de auditoria](../audit-protocol.md) — executando os portões.
- [Modelagem de ameaças adversariais](../red-team.md) — vetores de ataque e
  seus axiomas de fechamento.
- [Superfície de operacionalização](../operationalisation.md) — catálogo de
  auxiliares de dados puros, incluindo a superfície enumerável de antipadrões.
- [Testes de fixação entre lados](../cross-side-pin.md) — disciplina de
  alinhamento núcleo ↔ Verum que fixa a lista de 46 padrões.
- [Três eixos ortogonais](../orthogonality.md) — por que `AP-001` captura uma
  classe diferente de defeito em relação ao sistema de propriedades
  computacionais.

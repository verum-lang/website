---
sidebar_position: 9
title: "Torre de reflexão — diagnósticos estruturais"
description: "Inspecione pegadas de universos declaradas e amostras finitas de reflexão com verum audit --reflection-tower sem confundi-las com provas matemáticas verificadas."
slug: "/pt-br/docs/verification/reflection-tower"
locale: "pt-br"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# Torre de reflexão {#reflection-tower}

`verum audit --reflection-tower` inspeciona pegadas declaradas de regras do núcleo,
quatro descritores nomeados de estágios de reflexão e amostras escalares finitas
sobre índices de universo. Ele **não** reproduz uma prova de consistência,
estabilização de metaclassificação, limite cardinal ou estrato absoluto
vazio. Seu `proof_status` é sempre `structural_only` e `load_bearing` é
sempre `false`, mesmo quando todo diagnóstico estrutural observado é satisfeito.

:::caution{title="Sempre retorna código diferente de zero como porta de prova"}
Como nenhum teorema matemático é reproduzido por esta auditoria, `verum audit
--reflection-tower` encerra com status `1` após gravar
`target/audit-reports/reflection-tower.json`. Diagnósticos estruturais positivos
não podem converter um relatório `structural_only` em uma porta de prova aprovada.
:::

Essa distinção determina como usar o relatório. Ele expõe desvios de
metadados, violações de teto de pegada e regressões em cálculos escalares
amostrados. Ele não pode estabelecer um teorema universal a partir de um
conjunto finito de índices, transformar uma citação bibliográfica em uma
prova ou contornar os teoremas da incompletude de Gödel.

## Início rápido {#quick-start}

Modele o passeio limitado de estabilidade de ponto fixo acompanhado ao longo dos estágios da torre de reflexão:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## Invocação do comando {#command-invocation}

```bash
# Tabela de diagnóstico legível por humanos (também grava relatório JSON)
verum audit --reflection-tower

# JSON schema v4 legível por máquina em stdout (também grava relatório JSON)
verum audit --reflection-tower --format json
```

Ambos os modos gravam o payload JSON completo `schema_version: 4` em
`target/audit-reports/reflection-tower.json` relativo ao diretório do manifesto
do projeto, emitem seu relatório formatado em stdout e então encerram com
código diferente de zero e um diagnóstico apontando para esse caminho de relatório.

## O que os quatro estágios descrevem {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` retém quatro descritores
nomeados de estágios em ordem canônica, cada um pareado com uma tag histórica
`MsfsCitation` e um caminho no corpus:

| Construtor | Nome do estágio | Tag do estágio | Tag de citação | Dados estruturais inspecionados | O que não é estabelecido |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | Axiomas de ZFC por regra declarados e pegada de cardinal inacessível (`kernel_meta_soundness_holds()`). | Que as regras do núcleo sejam deriváveis ou semanticamente sólidas a partir dessas suposições. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | Reutiliza a flag de pegada base juntamente com descritores de índice amostrados (`k ∈ {0, 1, 2, 3, 7, 42}`) e um passeio finito de estabilidade (`k ∈ 0..=10`). | Estabilização em todo índice de universo ou equivalência categórica das teorias subjacentes. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | Compara `max_inaccessible_required()` no registro de 7 regras com o teto configurado (`<= 3`). | Um teorema de consistência relativa para toda uma torre reflexiva. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | Registra a flag constante de fronteira do modelo (`true`) e o caminho histórico de citação. | Inexistência de um objeto matemático que satisfaça o enunciado de origem. |

Nomes históricos de API como `ConstructiveMetaStabilisationWitness`,
`ConstructiveDischarge` e campos contendo `discharge` são mantidos para
compatibilidade de consumidores. Seus valores booleanos são observações
escalares, não habitantes das proposições nomeadas pelo modelo. Os campos
autoritativos `proof_status: "structural_only"` e `discharges: false` os
acompanham explicitamente em cada entrada de estágio e de amostra.

## Índices amostrados e passeio finito de estabilidade {#sampled-indices-and-finite-stability-walk}

Quando `build_tower_report()` constrói um `ReflectionTowerReport`, ele avalia
`discharge_at_universe_index(k)` em seis índices de universo reproduzíveis:
`k ∈ {0, 1, 2, 3, 7, 42}`.

Para cada índice amostrado `k`:

1. `synthesize_witness(k)` constrói um `ConstructiveMetaStabilisationWitness` com
   `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)` e
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`.
2. `dispatch_intrinsic` avalia dois diagnósticos escalares:
   `kernel_truncate_to_level(k, 0)` e
   `kernel_straightening_equivalence(k)`.
3. Para `k = 0`, `diagnostic_holds` é igual a `base_discharges()`. Para `k >= 1`,
   `diagnostic_holds` exige que as flags da testemunha e ambas as decisões de
   intrínsecos sejam satisfeitas.

Em paralelo, `walk_stability_up_to(10)` compara índices `k = 1..=10` com
o descritor `k = 1` para verificar se as flags escalares permanecem invariantes
ao longo desse intervalo finito.

## Sub-bloco embutido `base_footprint` {#embedded-basefootprint-sub-block}

O relatório JSON embute a pegada declarada de 7 regras `KernelRuleId` de
`verum_kernel::zfc_self_recognition` sob `base_footprint`:

| Regra (`KernelRuleId`) | Axiomas de ZFC declarados | Inacessíveis declarados |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

Entre todas as sete regras, a união cobre seis dos nove axiomas de ZFC
(`Pairing`, `Union`, `Separation`, `Replacement`, `Foundation`, `PowerSet`)
e dois níveis inacessíveis (`κ_1`, `κ_2`), resultando em
`max_inaccessible_required: 2` (dentro do teto `3`).

## Exemplo de saída em texto simples {#sample-plain-text-output}

Executar `verum audit --reflection-tower` imprime a tabela de estágios,
observações numéricas amostradas, contagens resumidas e o caminho do relatório:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

Observe a separação deliberada na linha de resumo: todos os quatro estágios e
seis amostras relatam `✓ yes` para seus diagnósticos estruturais, enquanto
`Stages discharged: 0/4` e `Constructive discharges held: 0/6` confirmam zero
provas reproduzidas.

## Esquema JSON (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` grava o seguinte esquema tanto
em stdout quanto em `target/audit-reports/reflection-tower.json`:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### Referência de campos do esquema {#schema-field-reference}

| Campo | Valor / Tipo | Significado |
|---|---|---|
| `schema_version` | `4` | Versão atual do esquema do relatório. |
| `discipline` | `"reflection_structure_inspection"` | Identifica a disciplina de auditoria. |
| `proof_status` | `"structural_only"` | Nenhuma prova matemática foi reproduzida por esta auditoria. |
| `load_bearing` | `false` | Diagnósticos estruturais não descarregam as obrigações de prova declaradas. |
| `structurally_consistent` | `bool` | `true` sse todos os quatro diagnósticos de estágio valem, todos os seis índices amostrados valem e `walk_stability_up_to(10)` não relata divergência. |
| `structurally_positive_stage_count` | `0..=4` | Número de estágios com `diagnostic_holds == true`. |
| `structurally_positive_sample_count` | `0..=6` | Número de índices amostrados com `diagnostic_holds == true`. |
| `discharged_stage_count` | `0` | Contagem de estágios com prova descarregada; nunca um apelido para `structurally_positive_stage_count`. |
| `constructive_discharged_count` | `0` | Contagem de amostras com prova descarregada; nunca um apelido para `structurally_positive_sample_count`. |
| `max_inaccessible_required` | `u32` | Maior índice inacessível declarado em `KernelRuleId::full_list()`. |
| `stages[]` | array de 4 objetos | Cada um traz `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"` e `discharges: false`. |
| `constructive_discharges_at_sampled_indices[]` | array de 6 objetos | Flags de testemunha por índice (`0, 1, 2, 3, 7, 42`), booleanos de intrínsecos, `diagnostic_holds`, `proof_status: "structural_only"` e `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | Se a união de todas as 7 pegadas de regras declaradas permanece dentro de ZFC + 2 inacessíveis. |
| `base_footprint.rules[]` | array de 7 objetos | Lista de axiomas de ZFC por regra, lista de inacessíveis, citação e verificação de teto. |

## Exemplos práticos de interpretação {#worked-interpretation-examples}

### 1. Distinguindo consistência estrutural de descarga de prova na CI {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

Um pipeline de CI inspecionando `target/audit-reports/reflection-tower.json` deve
ler saúde estrutural e autoridade de prova em campos separados:

- `structurally_consistent == true` e
  `base_footprint.declared_footprint_within_ceiling == true` confirmam que a
  pegada declarada de 7 regras permanece dentro de `ZFC + 2·κ`, que a comparação de teto
  `max_inaccessible_required <= 3` vale e que os seis índices amostrados mais o
  passeio de estabilidade `0..=10` permanecem internamente consistentes.
- `proof_status == "structural_only"`, `load_bearing == false` e
  `discharged_stage_count == 0` confirmam que o código de saída `1` é esperado para
  uma porta de admissão de prova: nenhum teorema de reflexão foi provado ao
  executar este comando.

### 2. Diagnosticando uma violação de teto de pegada ou regressão de intrínseco {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

Se `structurally_consistent` cair para `false`, inspecione o relatório de cima para baixo:

1. Verifique `base_footprint.declared_footprint_within_ceiling` e cada entrada de regra
   em `base_footprint.rules[]`. Uma regra recém-adicionada que exceda o teto
   `ZFC + 2·κ` altera `REF^0` (`base_discharges()`) e `REF^≥1` para
   `diagnostic_holds: false`.
2. Verifique `max_inaccessible_required`. Exceder `3` altera `REF^ω`
   (`omega_bounded_discharges()`) para `diagnostic_holds: false`.
3. Verifique `constructive_discharges_at_sampled_indices[]` em busca de
   `kernel_truncate_to_level_holds: false` ou
   `kernel_straightening_equivalence_holds: false`, o que aponta para uma alteração em
   `verum_kernel::intrinsic_dispatch` em vez de uma violação de pegada.

### 3. Por que `k = 0` tem `b_* = false` enquanto `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

Em `k = 0`, as flags de testemunha `b_pi_inf_inf_plus_1_equivalent` e
`b_universe_ascent_with_theory_idempotence` são `false` por construção porque
a convenção do descritor habilita o ramo de índice positivo apenas para `k >= 1`.
A linha `k = 0` ainda relata `diagnostic_holds: true` quando `base_discharges()`
vale.

## Fronteira de confiança {#trust-boundary}

`VerificationVerdict::StructuralOnly` impede que a agregação de auditoria (como
`verum audit --bundle`) promova diagnósticos estruturais positivos a
provas descarregadas. Um certificado nativo aceito para algum enunciado não
relacionado não pode descarregar essas obrigações de reflexão restantes.

Para estabelecer qualquer uma das reivindicações matemáticas nomeadas, forneça
seu enunciado formal exato, todas as suposições e um termo de prova verificado
contra esse enunciado. A rota de prova nativa reproduz juízos fechados usando
os verificadores de substituição e normalização em `verum_proof`. A certificação
em nível de código-fonte exige adicionalmente a elaboração fiel da declaração-fonte
selecionada. Nenhuma das rotas deriva um metateorema externo a partir das
flags do modelo de reflexão.

O modelo diagnóstico reside em `crates/verum_kernel/src/reflection_tower.rs`
(consumindo `crates/verum_kernel/src/zfc_self_recognition.rs`); a serialização
da CLI, emissão de relatório e comportamento de saída residem em
`crates/verum_cli/src/commands/audit.rs`.

## Documentação relacionada {#related-documentation}

- [Auditoria de honestidade de prova](./proof-honesty.md): formato de corpo de prova e inventários de evidência.
- [Exportação de provas](./proof-export.md): correspondência de código-fonte e fronteiras de certificados.
- [Núcleo confiável](./trusted-kernel.md): registro de pegada de 7 regras da Camada C e predicado de metassolidez.
- [Mapa de módulos do núcleo](./kernel-module-map.md): superfícies distintas de verificação e auditoria.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md): interpretação dos relatórios por porta.

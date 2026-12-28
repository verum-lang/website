---
sidebar_position: 11
title: "Motor de raciocínio contrafactual"
description: "Raciocínio não destrutivo do tipo 'e se?' sobre Shapes arquiteturais — compare decisões base e alternativas ao longo de 11 métricas de linha de base e quatro vereditos relacionais de InvariantStatus."
slug: "/pt-br/docs/architecture-types/counterfactual"
locale: "pt-br"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Motor de raciocínio contrafactual {#counterfactual-reasoning-engine}

O ATS-V fornece um **avaliador contrafactual não destrutivo** — um
motor de raciocínio que avalia o shape arquitetural de um cog sob
uma decisão base e uma decisão alternativa sem modificar nenhum
código-fonte, sem alternar implementações e sem perturbar a
compilação em execução.

Ambas as decisões permanecem como dados puros (`Shape` no lado do núcleo,
`ModuleShape` no lado Verum). O motor é implementado em
`crates/verum_kernel/src/arch_counterfactual.rs`, espelhado em
`core/architecture/counterfactual.vr` e exercitado pela porta de
auditoria `verum audit --counterfactual`, que grava
`target/audit-reports/counterfactual.json`.

Esta página documenta o veredito de quatro ramos do motor, seus
catálogos canônicos de proposições e métricas, o esquema
`CounterfactualReport`, o contrato de solidez para invariantes vazios
e a bateria padrão de auditoria.

## 1. Os casos de uso motivadores {#1-the-motivating-use-cases}

Três questões arquiteturais concretas que o motor responde.

### 1.1 *"Este invariante é frágil?"* {#1-1-is-this-invariant-fragile}

Um cog declara invariantes de estabilidade em um `CounterfactualPair` — por
exemplo, que sua fundação permanece inalterada (`FoundationStable`)
e suas capacidades expostas permanecem intactas (`PublicApiUnchanged`)
ao alternar de uma decisão de backend (`use_pgsql`) para uma
alternativa (`use_sqlite`).

O motor avalia cada `ArchProposition` declarado em ambos
`(base_shape, alt_shape)`, classifica cada resultado em um dos quatro
ramos de `InvariantStatus` e relata se `overall_stable` se mantém.

### 1.2 *"Quais métricas mudam sob uma decisão alternativa?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

Antes de se comprometer com uma mudança de armazenamento, rede ou framework, o
engenheiro constrói o shape alternativo e o compara ao
shape base ao longo do catálogo de linha de base de 11 métricas `ArchMetric`.
O motor projeta cada métrica em ambos os shapes, sinaliza cada entrada
`diverges: true` e conta `diverging_metric_count` sem
instanciar nenhuma das duas implementações.

### 1.3 *"O próprio avaliador contrafactual permanece ativo?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Um revisor cético pergunta se a porta contrafactual pode
colapsar silenciosamente vereditos distintos em um único ramo de aprovação. A
porta `verum audit --counterfactual` executa uma bateria de solidez
de cinco entradas exercitando todos os quatro ramos de `InvariantStatus` (`HoldsBoth`,
`HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`). Se o roteamento de ramos
derivar no motor do núcleo, pelo menos uma entrada falha em sua pinagem e
a porta encerra com código diferente de zero.

## 2. O veredito de quatro ramos {#2-the-four-arm-verdict}

Para cada invariante de estabilidade avaliado em `(base_shape, alt_shape)`,
o motor emite uma das quatro variantes de `InvariantStatus`:

| Veredito | Marca de diagnóstico | Significado |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | A proposição é válida tanto no shape base quanto no shape alternativo. Este é o **único** ramo que satisfaz a estabilidade contrafactual (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | A proposição é válida apenas no shape base e quebra na alternativa — a arquitetura é frágil sob a troca. |
| **`HoldsAltOnly`** | `holds_alt_only` | A proposição é válida apenas no shape alternativo e não no base — a troca introduziria a propriedade, portanto ela depende da decisão em vez de ser estável. |
| **`HoldsNeither`** | `holds_neither` | A proposição falha em ambos os shapes, ou um invariante relacional (`FoundationStable` / `PublicApiUnchanged`) diverge entre base e alternativa. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

A estabilidade é estritamente relacional: `overall_stable` é `true` se
e somente se `invariant_evaluations` não for vazio e **cada**
entrada for avaliada como `HoldsBoth`. A pinagem de solidez
`invariant_status_uniqueness_pin()` em
`core/architecture/counterfactual.vr` (espelhada por
`architectural_pin_only_holds_both_is_stable` em
`crates/verum_kernel/src/arch_counterfactual.rs`) garante que
`HoldsBoth` seja o único ramo estável.

## 3. Tipos primitivos — `ArchProposition` e `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

O motor opera sobre dois enums canônicos mais o
registro de entrada `CounterfactualPair` de `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — invariantes simbólicos {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (declarado em `core/architecture/mtac.vr` e
`crates/verum_kernel/src/arch_mtac.rs`) possui quatro variantes canônicas:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (marca `"has_capability"`, no núcleo
  `HasCapability { capability_tag }`): verifica se alguma capacidade
  em `shape.exposes` ou `shape.requires` corresponde a `capability_tag`
  via `capability_tag(c)` / `c.tag()`. Avaliada de forma independente em
  ambos os shapes, portanto pode produzir todos os quatro ramos de `InvariantStatus`.
- **`FoundationStable`** (marca `"foundation_stable"`): verificação
  relacional no par — `HoldsBoth` quando
  `base_shape.foundation == alt_shape.foundation`, caso contrário
  `HoldsNeither`.
- **`PublicApiUnchanged`** (marca `"public_api_unchanged"`): verificação
  relacional no par — `HoldsBoth` quando
  `base_shape.exposes == alt_shape.exposes`, caso contrário
  `HoldsNeither`.
- **`CustomProposition(description)`** (marca `"custom"`, no núcleo
  `Custom { name }`): ramo de extensibilidade sem avaliador embutido
  no núcleo; `proposition_holds` retorna conservadoramente
  `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — linha de base quantitativa {#3-2-archmetric-quantitative-baseline}

`ArchMetric` projeta medições numéricas ou categóricas de um
`Shape` / `ModuleShape` em um `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`
no lado Verum; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` no lado do núcleo).

Quando um chamador passa uma fatia de métricas vazia para
`evaluate_counterfactual`, o motor executa a **linha de base de 11 métricas**
canônica (`ArchMetric::baseline_set()`):

| Variante | Marca de diagnóstico | Projetada a partir de `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Entradas `Capability.Read` em `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Entradas `Capability.Write` em `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Entradas `Capability.Network` em `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` quando `shape.strict` é `true`, senão `0` |

Uma décima segunda variante extensível, `CustomMetric(Text)` (no núcleo
`Custom { name }`, marca `"custom"`), projeta para `UnknownMetric` /
`MetricValue::Unknown` como um ponto de extensão para análise
auto-hospedada.

Cada `MetricComparison` compara `base` e `alt` usando
`MetricValue::equivalent` e define `diverges: !base.equivalent(&alt)`.

## 4. O esquema `CounterfactualReport` {#4-the-counterfactualreport-schema}

Cada chamada a `evaluate_counterfactual` retorna um
`CounterfactualReport` (`core/architecture/counterfactual.vr` e
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Quando serializado com `schema_version: 1`, um `CounterfactualReport`
possui o seguinte layout JSON (aqui comparando um shape sem anotações
com um que expõe `Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

O comando de CLI `verum audit --counterfactual` grava um envelope de
relatório externo em `target/audit-reports/counterfactual.json`
contendo `schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` e `entries`
(um objeto por caso da bateria com `entry`, `pair_name`,
`base_decision`, `alt_decision`, `expected_status`,
`observed_statuses`, `diverging_metric_count`, `overall_stable`,
`metric_comparisons`, `invariant_evaluations`, `pin_ok` e
`schema_version`).

## 5. Tratamento de invariantes vazios {#5-empty-invariant-handling}

Quando `pair.stability_invariants` está vazio, o motor define
**`overall_stable: false`** com `invariant_evaluations: []` —
recusando-se a sintetizar um veredito positivo de estabilidade a partir da ausência
de evidência.

Ambos os lados impõem este contrato:

- Lado do núcleo (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  pinado por `report_no_invariants_is_unstable_by_default`.
- Lado Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` retorna `false` quando
  `r.invariant_evaluations.len() == 0`, pinado por
  `empty_invariants_unstable_pin()`.
- Catálogo de antipadrões: submeter um `CounterfactualPair` com uma
  lista `stability_invariants` vazia dispara
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. A bateria padrão de cinco entradas {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
executa uma bateria sintética de cinco entradas contra a linha de base de 11 métricas
(`ArchMetric::baseline_set()`) para pinar cada ramo de `InvariantStatus`:

| # | Entrada da bateria | `pair_name` | Invariante(s) | Status esperado |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` vs `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` vazio vs `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (vazio vs `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` vs vazio) | `holds_base_only` (`HoldsBaseOnly`) |

Todos os quatro ramos de `InvariantStatus` são exercitados. Cada entrada verifica
que o status observado pelo motor corresponde a `expected_status`
(`pin_ok: true`); `load_bearing` é `true` somente quando cada entrada
na bateria passa na pinagem.

## 7. Lendo um relatório `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (e sua contraparte simétrica `HoldsAltOnly`)
sinaliza que uma propriedade arquitetural depende de qual decisão
foi escolhida:

1. Inspecione `invariant_evaluations` no `CounterfactualReport` para
   ver qual `ArchProposition` retornou `HoldsBaseOnly` ou
   `HoldsAltOnly` (fazendo com que `overall_stable` seja `false`).
2. Inspecione as entradas de `metric_comparisons` com `diverges: true` e
   `diverging_metric_count` para ver exatamente quais contagens de capacidades,
   invariantes de fronteira, grau de composição, estrato, grau de CVE ou
   flag de modo estrito mudaram entre `base_decision` e
   `alt_decision`.
3. Decida se a dependência é intencional:
   - **Intencional** — a capacidade ou superfície de API pertence
     genuinamente a um dos ramos; mantenha a decisão explícita no
     registro arquitetural.
   - **Acidental** — alinhe o shape alternativo (ou restrinja a
     superfície de capacidades exposta/exigida) e reavalie até que
     todo invariante de estabilidade declarado relate `HoldsBoth`.

## 8. Cenários contrafactuais personalizados {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` executa a bateria de solidez
embutida de cinco entradas; ele não carrega tabelas de cenários personalizados de
`verum.toml`. Comparações contrafactuais personalizadas são construídas
programaticamente contra o motor do núcleo ou representadas com o
espelho de dados do lado Verum:

- **Par único (núcleo):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — passar `&[]` para `metrics` avalia automaticamente todas as 11
  métricas de linha de base.
- **Lote multi-alternativa (núcleo):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — avalia um shape base contra uma fatia de pares `(alt_name, alt_shape)`,
  retornando um `CounterfactualReport` por alternativa com
  `pair_name` formatado como `"{pair_name}::{alt_name}"`.
- **Superfície de análise no lado Verum:** `core.architecture.counterfactual`
  expõe `ArchMetric`, `MetricValue`, `InvariantStatus`,
  `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`,
  predicados de dados puros (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) e o axioma de ponte
  `@kernel_discharge("kernel_arch_counterfactual_engine")`
  `kernel_arch_counterfactual_engine`.

## 9. A tabela de despacho — predicados de invariantes {#9-the-dispatch-table-invariant-predicates}

A avaliação de invariantes em `crates/verum_kernel/src/arch_counterfactual.rs`
despacha estaticamente sobre as quatro variantes de `ArchProposition` em
`evaluate_invariant` (apoiada por `proposition_holds` para predicados
por shape):

| Variante de `ArchProposition` | Regra de avaliação em `evaluate_invariant` | Resultados possíveis de `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` se iguais, `HoldsNeither` se diferentes |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` se iguais, `HoldsNeither` se diferentes |
| `HasCapability(tag)` | `proposition_holds` verifica `exposes ∪ requires` para `c.tag() == tag` em cada shape | Todos os quatro ramos (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Sem avaliador embutido (`proposition_holds` retorna `false` em ambos os shapes) | `HoldsNeither` |

No lado Verum, `core/architecture/counterfactual.vr` fornece
auxiliares correspondentes de marca de dados puros e solidez; sete são
pinados diretamente por `pin_counterfactual_helpers_present` em
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` também é definido em
`core/architecture/counterfactual.vr` ao lado desses sete auxiliares
pinados.)

## 10. Referências cruzadas {#10-cross-references}

- [Visão geral de antipadrões](./anti-patterns/overview.md) — catálogo completo
  de 46 padrões incluindo `AP-028 CounterfactualBrittleness`.
- [Adjunções](./adjunctions.md) — analisador complementar que classifica
  refatorações arquiteturais reversíveis (`F ⊣ G`).
- [MTAC](./mtac.md) — vocabulário modal-temporal que define
  `CounterfactualPair`, `Decision` e `ArchProposition`.
- [Protocolo de auditoria](./audit-protocol.md) — executor de portas e
  integração de `verum audit --counterfactual`.
- [Verificação → portas de solidez](../verification/soundness-gates.md)
  — formalização em nível de predicado entre portas de auditoria.

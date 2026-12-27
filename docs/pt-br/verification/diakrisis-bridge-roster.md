---
sidebar_position: 7
title: Registro de pontes Diakrisis
description: "Superfície de fronteira confiável — admissões explícitas e nomeadas que trazem resultados da teoria de tipos bloqueados por pré-publicação para o núcleo do Verum."
locale: "pt-br"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/pt-br/docs/verification/diakrisis-bridge-roster"
---

# Registro de pontes Diakrisis {#diakrisis-bridge-roster}

O mecanismo de **ponte Diakrisis** torna dependências de pré-publicação no
núcleo do Verum **explícitas na superfície do núcleo**, em vez de silenciosas
nos corpos de prova. Cada admissão de ponte nomeia um resultado específico de Diakrisis
(parágrafo + número do teorema) e é exposta por meio da
trilha de auditoria [`BridgeAudit`](#bridgeaudit-api).

## Início rápido {#quick-start}

Modele um registro do elenco de pontes pareando cada identificador de ponte com seu veredicto de descarga:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## Por que pontes? {#why-bridges}

Quando um núcleo de provas encontra uma obrigação da teoria de tipos fora de seu
fragmento decidível, uma escolha binária entre **rejeitar** (a prova falha)
e **admitir silenciosamente** (uma suposição implícita descarrega o objetivo) é
insatisfatória para um assistente de provas auditável.

Admissões de ponte nomeadas oferecem uma terceira opção: o núcleo registra QUAL
resultado de Diakrisis está sendo admitido, classifica seu regime de
decidibilidade algorítmica, produz uma trilha de auditoria estruturada e expõe a
dependência a auditores externos por meio de `verum audit --bridge-admits`.

## Registro {#roster}

O inventário completo de admissões de ponte em
`verum_kernel::diakrisis_bridge::BridgeId` respeita a tricotomia de
decidibilidade de Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness`
e `ConditionalAxiom`):

| `BridgeId` | String de auditoria | Regime de decidibilidade | Resultado de Diakrisis | Consumidor do núcleo |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Teoremas 16.5 e 16.10 (confluência de reescrita modal em `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Teoremas 16.5 e 16.10 (representante canônico de quociente restrito a `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Teorema 16.7 (indecidibilidade geral de `~_gauge`) + Teorema 16.6 (verificação de testemunha `Σ₁`) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Teorema 14.3 (adjunção tripla coesiva `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposição 5.1 [C] / MSFS `(O-AC2)` / Axioma A-3 (testemunha `τ` de `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lema 131.L4 (reflexão de Drake estendida além de `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Confluência de reescrita modal {#diakrisis-16-10-confluence-of-modal-rewrite}

**Enunciado** (pré-publicação, parafraseado): o sistema de reescrita sobre os
operadores modais `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalidades
coesivas) é confluente e canonicalizável no fragmento convergente
`D_conv` (Definição 16.3a, Teoremas 16.5 e 16.10). Duas reduções distintas
de um termo com modalidades em `D_conv` encontram-se em um reduto
comum posterior.

**Por que bloqueado por pré-publicação**: a prova baseia-se na interação da adjunção
tripla coesiva `(∫ ⊣ ♭ ⊣ ♯)` com a necessidade de `Box`/`Diamond`,
que carece de um algoritmo estrutural de reduto comum no núcleo. A
pré-publicação Diakrisis contém a prova; o núcleo registra uma admissão de ponte
explícita enquanto o algoritmo estrutural permanece externo.

**Onde invocado**: `verum_kernel::round_trip::canonical_form` —
quando o orçamento de iterações (`CANONICALIZE_ITERATION_BUDGET = 64`) é
esgotado, `admit_confluence_of_modal_rewrite` registra
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Caminho de promoção**: substituir o corpo de
`admit_confluence_of_modal_rewrite` pelo cálculo estrutural de reduto comum
faz com que os pontos de chamada anteriormente admitidos passem de
`audit = {diakrisis-16.10}` para `audit = {}`, reduzindo monotonicamente a
fronteira confiável.

### Diakrisis 16.10 (`D_conv`) — Representante canônico de quociente {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Enunciado**: seleção decidível de representante canônico para
`Quotient(base, equiv)` **estritamente restrita ao fragmento convergente
`D_conv`** (Definição 16.3a, Teoremas 16.5 e 16.10).

**Fronteira importante**: esta ponte NÃO DEVE citar o Teorema 16.7. O Teorema
16.7 prova o oposto — que a equivalência `~_gauge` geral é
algoritmicamente indecidível mesmo para teorias finitamente axiomatizadas
(via Novikov–Boone / Adian–Rabin). Apresentações gerais finitamente axiomatizadas e
recursivamente enumeráveis são rejeitadas com
`QuotientSelectionError::UndecidableOutsideDConv` sem mutar
`BridgeAudit`.

**Pré-condições (`ConvergentFragmentCert`)**: `check_d_conv_membership`
e `admit_quotient_canonical_representative` verificam todos os três
requisitos da Definição 16.3a antes de registrar
`diakrisis-16.10-dconv`:

1. `presentation` é `EquationalPresentation::GroundCongruenceClosure`
   ou um `EquationalPresentation::ConvergentTrs` certificado (regras
   orientadas, certificado de confluência não vazio e medida de terminação
   bem-fundada) — nunca `GeneralFinitelyAxiomatized` ou
   `RecursivelyEnumerable`.
2. `finite_skeleton_objects` é um esqueleto de objetos finito e não vazio para
   `Syn_fin(α)`.
3. `gauge_orbit_bound` é um limitante superior finito e positivo para
   `|Orb_D(α)|`.

**Onde invocado**: `admit_quotient_canonical_representative` e o
ponto de entrada unificado `select_quotient_representative` sob
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Testemunha de equivalência de gauge geral {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Enunciado**: fora de `D_conv`, a equivalência `~_gauge` geral é
algoritmicamente indecidível (Teorema 16.7) e no máximo `Σ₁`
semidecidível mediante verificação de um certificado de equivalência finito e explícito
(Teorema 16.6).

**Validação (`GaugeEquivalenceWitness`)**: chamadores fora de `D_conv`
fornecem uma `GaugeEquivalenceWitness` contendo extremidades `(lhs, rhs)`,
`forward_morphism` / `inverse_morphism` não vazios e testemunhas de 2-células
invertíveis `left_round_trip_cell` / `right_round_trip_cell` (rejeitando
formações `CoreTerm::PathTy` não provadas e extremidades `Refl(_)` incompatíveis
via `QuotientSelectionError::InvalidGaugeWitness` sem
mutar `BridgeAudit`).

**Onde invocado**: `admit_general_gauge_equivalence_with_witness` e
`select_quotient_representative` sob
`QuotientSelectionGate::ExplicitGaugeWitness`, registrando
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Unidade/counidade da adjunção coesiva {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Enunciado**: naturalidade de unidade/counidade para o triplo de adjunção
coesiva `(∫ ⊣ ♭ ⊣ ♯)`.

**Por que bloqueado por pré-publicação**: necessária para o colapso de `Flat(Sharp(x))` e
`Sharp(Flat(x))` no lado apropriado da adjunção.
Diakrisis 14.3 contém a prova.

**Onde invocado**: `admit_cohesive_adjunction_unit_counit` (não conectado em
`canonical_form`; reservado para reescritas de adjunção coesiva).

### Diakrisis A-3 — Testemunha τ de K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Enunciado**: construção da testemunha `τ` de `σ_α / π_α` para a regra de
naturalidade `K-Eps-Mu` (Proposição 5.1 [C] / MSFS `(O-AC2)` / Axioma A-3).
Concretamente: dados um 2-funtor `M` e uma articulação `α`, construir a
equivalência natural `τ : ε ∘ M ≃ A ∘ ε`.

**Por que bloqueado por pré-publicação**: a testemunha é o morfismo `Code_S`
combinado com a naturalidade de `Perform_{ε_math}` por meio do Axioma A-3. A
pré-publicação contém a construção completa; a mecanização no núcleo está
pendente.

**Onde invocado**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
registra `EpsMuTauWitness` (`diakrisis-A-3`) para quadrados canônicos de
naturalidade não identidade após a aceitação pelos portões estruturais decidíveis.

**Cobertura dos portões decidíveis**: os portões de preservação de profundidade, preservação
de variáveis livres e invariância por β-normalização são decidíveis
e não invocam a ponte — eles cobrem o fragmento decidível central
mais os subcasos de identidade `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Reflexão de Drake estendida {#diakrisis-131-l4-extended-drake-reflection}

**Enunciado**: reflexão de Drake `κ_n → κ_n` em níveis inacessíveis
arbitrários `n ≥ 3`, além do limitante justo `κ_2` do Teorema 134.T.

**Por que bloqueado por pré-publicação**: o Teorema 134.T estabelece que o universo `κ_2`
é suficiente para o modelo de `(∞,2)`-stacks; o Lema 131.L4
estende o fechamento da reflexão de Drake para níveis mais altos da torre `κ` por meio de um
argumento de ascensão em múltiplos passos que permanece não mecanizado no núcleo.

**Onde invocado**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
admite isso para qualquer ascensão envolvendo `KappaN(n)` com `n ≥ 3` ou
saltos em múltiplos passos `κ_s → κ_t` com `t > s + 1`.

## API BridgeAudit {#bridgeaudit-api}

A trilha de auditoria é `verum_kernel::diakrisis_bridge::BridgeAudit`.
Sua superfície:

`BridgeAudit` é um coletor de auditoria opaco com as seguintes
operações:

| Operação        | Efeito |
|-----------------|--------|
| `new()`         | Constrói uma auditoria vazia. |
| `record(bridge, context)` | Registra que `bridge` foi admitida em `context`. Idempotente sobre pares `(bridge, context)`. |
| `admits()`      | Retorna as entradas `BridgeAdmit` registradas na ordem de inserção. |
| `is_decidable()`| Retorna `true` se e somente se a trilha de auditoria estiver vazia (nenhuma admissão de ponte registrada). |
| `bridges()`     | Retorna os identificadores `as_audit_str()` ordenados e sem duplicatas registrados nesta trilha de auditoria. |

**Invariante de idempotência**: `record(bridge, ctx)` é idempotente sobre
pares `(bridge, context)`. A mesma ponte invocada a partir do mesmo
ponto de chamada registra apenas uma vez.

**Invariante de decidibilidade**: `audit.is_decidable() == audit.admits().is_empty()`.
Uma execução que se conclui dentro do fragmento decidível deixa a auditoria
vazia.

## Invariante estritamente mais forte {#strict-stronger-invariant}

Todo verificador estendido por pontes é **estritamente mais forte** que o fragmento
decidível central:

> ∀ par `p` aceito pelo verificador decidível central, `p` também é
> aceito pelo verificador estendido por pontes com uma auditoria vazia
> (`audit.is_decidable() == true`).

Pares que exigem uma admissão de ponte produzem **trilhas de auditoria não vazias**.
A fronteira confiável reduz-se monotonicamente à medida que pontes são substituídas por
algoritmos estruturais no núcleo.

## Fluxo de trabalho do auditor {#auditor-workflow}

Auditores externos usam `verum audit --bridge-admits` (JSON versão de esquema 1)
para enumerar cada teorema em um corpus que depende de uma admissão
de ponte. Uma execução limpa relata:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Uma pegada não vazia:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Fronteira de exportação de provas externas {#foreign-proof-export-boundary}

`verum export` atualmente **recusa** alvos de prova externos (`lean`, `coq`,
`agda`, `dedukti` e `metamath`) antes de criar ou modificar arquivos de saída
(código de saída `106`), pois a tradução exata de projetos preservando o
enunciado ainda não está habilitada. Consulte [Exportação de provas](proof-export.md)
para os requisitos de admissão e os alvos atualmente habilitados (`typed-ir` e
`owl2-fs`).

Dentro dos componentes internos de renderização de `verum_codegen::proof_export`,
admissões de ponte são representadas como suposições explícitas no nível de
destino em vez de derivações ocultas:

| Renderizador de destino | Representação de uma admissão de ponte |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (símbolo sem corpo) |
| Metamath | enunciado axiomático `$a` no rótulo correspondente |

Até que a exportação de provas externas satisfaça a preservação integral do
enunciado e a reprodução no verificador de destino, `verum audit --bridge-admits`
é a trilha de auditoria autoritativa para suposições de ponte.

## Promovendo uma ponte para um algoritmo estrutural {#v3-promotion-roadmap}

Quando uma ponte Diakrisis se torna mecanizável, promovê-la para um
algoritmo no núcleo é uma alteração localizada:

1. Substitua o corpo de `admit_<bridge>` pelo algoritmo estrutural.
2. O maquinário `BridgeAudit` permanece inalterado — cada ponto de chamada que
   anteriormente registrava uma admissão conclui sem invocar `audit.record`.
3. O percorredor `verum audit --bridge-admits` relata `0` para a
   ponte descarregada.
4. Trilhas de auditoria a jusante e qualquer futuro exportador de provas externas
   não carregam mais uma suposição de ponte para aquela regra.

A fronteira confiável reduz-se monotonicamente.

## Relatórios de auditoria {#audit-reports}

A auditoria de admissões de ponte emite JSON legível por máquina (`schema_version: 1`)
na saída padrão quando invocada com `--format json` (redirecionável para um
arquivo como `audit-reports/bridge-admits.json`). Exemplo:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Consumo em CI:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Veja também {#see-also}

- [Núcleo confiável](trusted-kernel.md) — referência central das regras K
- [Honestidade de provas](proof-honesty.md) — auditoria de corpos de teoremas em todo o corpus
- [Exportação de provas](proof-export.md) — alvos de exportação habilitados, recusa de alvos de prova externos e limites de certificados
- [Axiomas de framework](framework-axioms.md) — atribuição `@framework(name, "citation")`

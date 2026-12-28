---
sidebar_position: 14
title: "Superfície para duplo público"
description: "Todo artefato do ATS-V é renderizado simultaneamente para dois públicos: ergonomia concisa para desenvolvedores + superfície exaustiva legível por máquina para auditores."
slug: "/pt-br/docs/architecture-types/dual-audience"
locale: "pt-br"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Superfície para duplo público {#dual-audience-surface}

O ATS-V atende a dois públicos com necessidades materialmente
distintas:

- **Desenvolvedores** — querem sintaxe concisa e ergonômica,
  feedback em uma única linha e iteração rápida. Eles leem e
  escrevem código centenas de vezes por dia.
- **Auditores** — querem JSON exaustivo e legível por máquina,
  afirmações enumeráveis com identificadores estáveis e relatórios
  com qualidade de arquivamento. Eles revisam o mesmo código em
  eventos de aprovação com semanas ou meses de intervalo.

Uma única superfície de anotação que atendesse a ambas as
necessidades seria verbosa demais para o uso diário ou superficial
demais para a aprovação formal. O ATS-V resolve essa assimetria
renderizando *cada artefato para ambos os públicos a partir da
mesma fonte*. Esta página documenta essa disciplina.

## 1. Duas visões da mesma Shape {#1-two-views-of-the-same-shape}

Um cog declara sua `Shape` uma única vez. A cadeia de ferramentas
renderiza a Shape e sua superfície de capacidades inferida em duas
visões:

### 1.1 Visão do desenvolvedor — o código-fonte {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

A anotação é o que o desenvolvedor lê enquanto edita. Cada campo é
nomeado, os padrões são implícitos para campos opcionais omitidos, e
o modo estrito verifica se o fechamento CVE e as declarações CVE-AH
estão presentes.

### 1.2 Visão do auditor — o JSON {#1-2-auditor-view-the-json}

Uma projeção JSON normalizada ilustrativa da mesma `Shape` compilada
(o contrato JSON ativo da consulta de capacidade de arquivo único é
emitido por `verum arch query --at FILE --json` e documentado em
[Contrato de consulta do ATS-V-2](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

O JSON é o que o auditor consome. Cada campo é explícito, cada
valor padrão é materializado, e cada variante carrega seus metadados
associados (nível de classificação, glifo, tag estável).

## 2. Duas visões do mesmo diagnóstico {#2-two-views-of-the-same-diagnostic}

As renderizações ilustrativas a seguir mostram as informações que um
diagnóstico de capacidade precisa preservar. A consulta de capacidade
legível por máquina atual está documentada no
[contrato de consulta](./ats-v2-direction.md#what-ships-today).

### 2.1 Visão do desenvolvedor — a mensagem {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Compacta, apontando o trecho exato, com orientação de correção e um
link estável de documentação. O desenvolvedor corrige em segundos.

### 2.2 Visão do auditor — o JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Cada campo é enumerável. Auditores podem filtrar por código, por cog
ou por fase, calcular deltas entre revisões e arquivar o JSON como
registro permanente.

## 3. Duas visões da mesma porta de auditoria {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` produz ambas as visões simultaneamente (use
`--format json` para imprimir o payload JSON do pacote diretamente
na saída padrão).

### 3.1 Visão do desenvolvedor — o resumo {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Uma única linha de resumo acompanhada das linhas de aprovação/falha
por porta de verificação para a descrição do PR.

### 3.2 Visão do auditor — o pacote {#3-2-auditor-view-the-bundle}

`verum audit --bundle` grava `bundle.json` e invoca os executores
de portas subjacentes em `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # o recibo agregado de execução
```

Flags autônomas de auditoria (como `--arch-coverage`,
`--framework-axioms`, `--kernel-rules`, `--kernel-recheck` e
`--kernel-soundness`, que emite arquivos de esquema Coq e Lean sob
`kernel-soundness/`) gravam relatórios adicionais no mesmo diretório
quando invocadas diretamente.

O pacote carrega recibos de execução atuais, identificados por
execução e porta. Arquivos por porta são diagnósticos separados; o
pacote não os lê como evidência de prova porque lhes falta vinculação
exata de entrada/execução. Seu campo `l4_load_bearing` é `false`.
Veja o [protocolo de auditoria](./audit-protocol.md) para a
fronteira de confiança.

## 4. A disciplina — uma única fonte, duas renderizações {#4-the-discipline-one-source-two-renderings}

Três princípios fazem a superfície para duplo público funcionar:

1. **Uma única fonte de verdade.** Ambas as visões são computadas a
   partir da *mesma* `Shape` compilada e dos resumos de inferência
   resolvidos por linhas. Não há um "formato de desenvolvedor" e um
   "formato de auditor" paralelos com possível deriva.
2. **Códigos estáveis.** Todo diagnóstico, todo Lifecycle, toda
   capacidade e todo antipadrão carrega um código RFC estável ou uma
   tag de variante (`ATS-V-AP-001` .. `ATS-V-AP-046`). Os códigos
   sobrevivem a reescritas da prosa; as ferramentas dependem deles
   como identificadores permanentes.
3. **JSON versionado por esquema.** Todo relatório legível por máquina
   carrega um campo `schema_version` (ou contrato apenas de acréscimo,
   como em `verum arch query --at <FILE> --json`). Mudanças de esquema são
   versionadas explicitamente, em vez de quebrar consumidores a
   jusante silenciosamente.

O resultado: desenvolvedores leem texto conciso, auditores leem JSON
estruturado, e ambas as visões descrevem o *mesmo* artefato
subjacente.

## 5. Os renderizadores {#5-the-renderers}

O compilador e a CLI expõem ambas as superfícies de público sobre os
mesmos tipos do núcleo (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` e
`verum_compiler::arch_query::ArchQueryReport`):

- **Superfície simples / de desenvolvedor** — diagnósticos do
  compilador emitidos por `phase_ats_v`, grafias canônicas de
  `Display` para capacidades (que fazem ida e volta diretamente em
  `@arch_module(...)`) e a saída `--format plain` de
  `verum arch check` / `catalog` / `explain` e `verum audit`
  (`verum arch query --at FILE` imprime texto simples por padrão e usa
  `--json`, não `--format`, para saída JSON).
- **Superfície JSON / de auditor** — `--format json` em
  `verum audit` e `verum arch check` / `catalog` / `explain`, além
  de `verum arch query --at FILE --json`.

Ambas são projeções puras sobre a `Shape` compilada, as linhas
inferidas e as estruturas de violação. Não há estado mutável de
renderização compartilhado: um ajuste de formatação na saída simples
não pode alterar o esquema JSON, e vice-versa.

## 6. Padrões de integração em CI {#6-ci-integration-patterns}

Dois padrões de CI recomendados que aproveitam a superfície dupla:

### 6.1 A descrição do PR recebe a visão do desenvolvedor {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

A descrição do PR recebe a linha de resumo mais os vereditos por
porta. Revisores enxergam o veredito num relance.

### 6.2 A crônica de auditoria recebe a visão do auditor {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

O JSON estruturado é arquivado por commit. A crônica de auditoria
forma um registro cronológico dos vereditos do projeto; auditores
comparam revisões para ver como as afirmações do projeto evoluíram.

## 7. Por que não um único formato? {#7-why-not-a-single-format}

Um instinto natural de design: *"por que não um único formato com
flags opcionais de verbosidade?"* Dois motivos:

- **Consumidores diferentes.** Uma flag `--verbose` na saída de
  desenvolvedor ainda renderizaria texto; auditores querem JSON. Uma
  flag `--format json` na saída JSON não satisfaria desenvolvedores;
  o JSON é verboso demais para diagnósticos em linha.
- **Garantias de estabilidade diferentes.** O formato de texto é
  otimizado para legibilidade humana e pode ser reformatado entre
  versões (tipografia, cores, estilo de ponteiro de trecho). O formato
  JSON é *travado por esquema* — campos são versionados ou apenas de
  acréscimo e não podem ser removidos nem renomeados sem um incremento
  de versão do esquema.

Os dois formatos são intencionalmente distintos *em suas garantias de
estabilidade*. A visão do desenvolvedor evolui livremente; a visão do
auditor evolui apenas com versionamento explícito de esquema.

## 7.5. A fronteira da zona CVE {#7-5-the-cve-zone-boundary}

A superfície para duplo público mecaniza o **contorno articulável
transmissível** de cada artefato. Todo artefato de conhecimento tem
uma parte que sobrevive à transferência entre executores sem perda de
identidade (a **zona CVE**) e uma parte que surge apenas no trabalho
de um mestre individual e não é transmissível por instrução (**fora
da zona CVE**); veja
[CVE — zona CVE vs fora da zona CVE](./cve/overview.md#cve-zone)
para a distinção canônica.

| | Zona CVE | Fora da zona CVE |
|---|----------|------------------|
| **Substrato** | `AnalyticDecompositional` (padrão); além do contorno articulável de `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | A superfície não articulável desses substratos — gosto estético, estilo idiossincrático, decisões únicas em situações sem precedentes |
| **O que o ATS-V audita** | Disciplina de capacidades, ciclo de vida, fechamento CVE, propósito declarado, substrato declarado, ancoragem declarada | Nada — esses aspectos são legítimos, mas estão fora da auditoria do ATS-V por construção |
| **Transmissibilidade** | Um segundo executor consegue reproduzir o artefato a partir da `Shape` declarada e do procedimento documentado | A reprodução requer trabalho individual de maestria; não derivável apenas a partir do artefato |
| **Postura da prática madura** | Sabe o que é transmissível (zona CVE) e o que é vinculado à maestria (fora da zona CVE) e não confunde os registros | — |

Um cog artesanal cujo ciclo de vida declarado é `[T]` Theorem deve
ter sua zona CVE totalmente fechada (o protocolo, os marcadores
mensuráveis, a superfície de certificação). Aspectos que ficam fora
da zona CVE (o ritmo idiossincrático do mestre, a calibração estética
única) são **legítimos**, mas não sujeitos à auditoria do ATS-V. A
superfície para duplo público renderiza apenas a zona CVE — a visão
do auditor não é deficiente quando omite maestria não articulável; ela
é corretamente delimitada.

Confundir os dois registros — reivindicar `[T]` enquanto a identidade
do artefato na verdade reside fora da zona CVE — dispara
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(se o substrato for omitido) ou
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(se o artefato for silenciosamente `[I]` apesar da reivindicação `[T]`).

## 8. Referências cruzadas {#8-cross-references}

- [Protocolo de auditoria](./audit-protocol.md) — o executor de portas
  que produz ambas as visões.
- [Contrato de consulta do ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  o contrato legível por máquina de `verum arch query --at <FILE> --json`.
- [Visão geral de antipadrões](./anti-patterns/overview.md) — o
  catálogo de 46 padrões cujos diagnósticos são renderizados em duplo
  formato.
- [Autoaplicação](./self-application.md) — a auto-atestação do ATS-V,
  também renderizada em duplo formato.
- [Visão geral CVE — divulgação de substrato cognitivo](./cve/overview.md#substrate-disclosure)
  — o primitivo de especificação que delimita a zona CVE.

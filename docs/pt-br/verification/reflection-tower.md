---
sidebar_position: 9
title: "Torre de reflexão — diagnósticos estruturais"
description: "Inspecione pegadas de regras declaradas e amostras finitas de reflexão sem confundi-las com provas matemáticas verificadas."
slug: "/pt-br/docs/verification/reflection-tower"
locale: "pt-br"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Torre de reflexão {#reflection-tower}

`verum audit --reflection-tower` inspeciona pegadas de regras declaradas e
amostras finitas de reflexão. Ele não executa a reprodução de uma prova de
consistência, de estabilização de metaclassificação, de um limite cardinal
ou de um estrato absoluto vazio. Seu status de prova é `structural_only`,
mesmo quando todas as condições estruturais observadas são satisfeitas.

Essa distinção determina como usar o relatório. Ele pode expor desvios em
metadados e cálculos amostrados. Ele não pode estabelecer um teorema
universal a partir de um conjunto finito de índices, transformar uma
citação em uma prova ou contornar os teoremas da incompletude de Gödel.

## O que os estágios descrevem {#what-the-stages-describe}

O relatório retém quatro estágios nomeados do modelo de reflexão:

| Construtor | Dados inspecionados | O que não é estabelecido |
|---|---|---|
| `Base` | Axiomas por regra declarados e pegada de cardinal inacessível. | Que a regra é derivável a partir dessas suposições. |
| `StableUnderUniverseAscent` | Sinalizadores de testemunha amostrados em índices de universo selecionados. | Estabilização em todo índice ou equivalência das teorias subjacentes. |
| `BoundedByOneInaccessible` | Comparação dos índices cardinais declarados com o teto configurado. | Um teorema de consistência relativa para toda uma torre reflexiva. |
| `AbsoluteBoundaryEmpty` | A condição de fronteira registrada pelo modelo e sua citação. | Inexistência de um objeto matemático que satisfaça o enunciado de origem. |

Nomes como `ConstructiveMetaStabilisationWitness` e campos legados
contendo `discharge` pertencem à API do modelo. Seus valores booleanos
são observações, não habitantes das proposições nomeadas pelo modelo. O
status de prova autoritativo os acompanha explicitamente.

## Executar o diagnóstico {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

O comando grava `target/audit-reports/reflection-tower.json`. Ele termina
com código diferente de zero porque o relatório contém obrigações de
prova não verificadas. Uma observação estrutural positiva não faz essa
barreira de prova passar.

O relatório usa `schema_version: 4` e separa estes campos:

| Campo | Significado |
|---|---|
| `proof_status` | `structural_only`: nenhuma prova matemática foi reproduzida por esta auditoria. |
| `load_bearing` | `false`: diagnósticos estruturais não descarregam as obrigações declaradas. |
| `structurally_consistent` | Se as condições estruturais inspecionadas concordam entre si. |
| `structurally_positive_stage_count` | Número de estágios com diagnósticos positivos. |
| `structurally_positive_sample_count` | Número de índices amostrados com diagnósticos positivos. |
| `discharged_stage_count` | Zero; não é um apelido para a contagem de estágios positivos. |
| `constructive_discharged_count` | Zero; não é um apelido para a contagem de amostras positivas. |
| `base_footprint.declared_footprint_within_ceiling` | Se a pegada declarada cabe no teto configurado. |

Cada entrada em `stages` contém `diagnostic_holds`,
`proof_status: "structural_only"` e `discharges: false`. Entradas no
arranjo legado `constructive_discharges_at_sampled_indices` têm a mesma
separação. Referências bibliográficas e caminhos de origem identificam a
matemática pretendida; elas não certificam sua tradução ou prova.

## Limite de confiança {#trust-boundary}

`VerificationVerdict::StructuralOnly` impede que a agregação trate um
diagnóstico positivo como uma prova. Um certificado aceito para algum
outro enunciado não pode descarregar essas obrigações restantes.

Para estabelecer uma das afirmações matemáticas, forneça seu enunciado
formal exato, todas as suposições e um termo de prova verificado contra
esse enunciado. A rota nativa de provas reproduz julgamentos usando os
verificadores de substituição e normalização em `verum_proof`. A
certificação no nível de código-fonte também exige elaboração fiel da
declaração de origem selecionada. Nenhuma das rotas deriva um teorema
externo a partir dos sinalizadores do modelo de reflexão.

A implementação está em `crates/verum_kernel/src/reflection_tower.rs`;
a serialização da CLI e o comportamento de saída estão em
`crates/verum_cli/src/commands/audit.rs`.

## Documentação relacionada {#related-documentation}

- [Auditoria de honestidade de provas](./proof-honesty.md): formato do corpo de prova e inventários de evidências.
- [Exportação de provas](./proof-export.md): correspondência com o código-fonte e limites de certificado.
- [Mapa de módulos do núcleo](./kernel-module-map.md): superfícies distintas de verificação e auditoria.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md): interpretação de relatórios por barreira.

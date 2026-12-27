---
sidebar_position: 10
title: Verificação por Provadores Externos
description: "Escopo, suposições e cobertura de backends dos esquemas de regras do núcleo exportados."
locale: "pt-br"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/pt-br/docs/architecture/external-prover-verification"
---

# Verificação por Provadores Externos {#external-prover-verification}

O Verum exporta um julgamento de tipagem abstrato para revisão externa. O Lean e o Coq
conseguem verificar que a conclusão de uma regra decorre de suas premissas declaradas
aplicando o construtor correspondente desse julgamento. Por exemplo, a regra de aplicação
recebe evidência de que a função possui um tipo de função dependente e de que seu argumento
possui o tipo do domínio. Ela conclui que a aplicação possui o codomínio com o argumento
substituído no vinculador.

Esse resultado diz respeito à definição de tipagem no arquivo exportado. Mostrar que
o Rust verifica essas premissas requer uma prova de correspondência para o verificador
executável. Relacionar o julgamento ao código-fonte em Verum também exige uma justificativa
da análise sintática e da elaboração. [Pipeline de verificação](./verification-pipeline.md)

## Início rápido {#quick-start}

Verifique localmente uma afirmação sólida de monotonicidade por meio do pipeline SMT do Verum antes de executar a bateria de auditoria com provadores externos:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Cobertura de regras {#rule-coverage}

O registro de regras em Rust e o inventário em Verum em
`core/verify/kernel_soundness/` descrevem 38 identificadores de regras.

| Status no inventário | Regras | Significado |
|---|---:|---|
| `Proved` | 21 | Os modelos em Lean e Coq possuem uma derivação local da regra declarada a partir de suas premissas. |
| `UnverifiedFrameworkReference` | 7 | Uma regra estrutural possui uma derivação local do esquema e uma citação separada. A aplicabilidade do resultado citado permanece não verificada. |
| `Unsupported` | 5 | O núcleo executável recusa a operação ou não possui regra que autorize a inferência declarada. A exportação omite a regra de inferência. |
| `ModelUnavailable` | 5 | A verificação nativa exige informações ausentes no modelo. A exportação omite a regra de inferência. |
| `Admitted` | 0 | O exportador registra o motivo da obrigação não resolvida e omite seu teorema. |

As sete referências acompanham a formação de função dependente, introdução de lambda,
aplicação, formação de tipo de par dependente, pareamento e as duas projeções.
Os lemas de regras associados em Lean e Coq utilizam construtores locais. Um verificador
de provas que lista as dependências desses lemas enxerga as declarações que eles utilizam.
Os identificadores de framework e as citações bibliográficas estão disponíveis no relatório
de confiança. [Axiomas de framework](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

As cinco entradas `Unsupported` cobrem recusas distintas.

| Regras | Motivo da omissão |
|---|---|
| `K_HComp`, `K_Glue` | O verificador nativo recusa composição e colagem porque suas verificações de fronteira e coerência não estão disponíveis. |
| `K_Smt` | Um envelope de resolvedor opaco não fornece reconstrução verificada. O núcleo o recusa mesmo quando reconhece a marca do resolvedor. |
| `K_Eps_Mu`, `K_Round_Trip` | Nenhuma regra nativa autoriza transferir um tipo arbitrário de uma execução para uma articulação ou atribuir um tipo recuperado apenas com base em uma alegação de ida e volta. |

Para `ModelUnavailable`, a distinção é visível no ponto de entrada nativo.
Uma referência de axioma obtém seu tipo do registro de axiomas. A formação indutiva
precisa do registro de declarações e das verificações de parâmetros. A positividade exige
uma análise dos argumentos de construtores, e a eliminação verifica os ramos em relação à
declaração registrada. A formação de refinamento ômega verifica um limite ordinal na
profundidade modal. O modelo carece desses julgamentos para `K_FwAx`, `K_Inductive`, `K_Pos`,
`K_Elim` e `K_Refine_Omega`. Omitir uma regra de inferência ainda permite que a exportação
descreva a sintaxe de termos para essa operação.

## O que cada backend verifica {#what-each-backend-checks}

| Backend | Escopo |
|---|---|
| Lean 4 | Codifica os esquemas suportados como uma relação indutiva `Typing`. Os lemas por regra aplicam seus construtores. |
| Coq / Rocq | Codifica os esquemas suportados como uma relação indutiva `Typing` e verifica provas por construtores dos lemas correspondentes. |
| Isabelle/HOL | Verifica as nove regras estruturais para variáveis, universos, funções dependentes e pares dependentes. Sua cobertura de provas termina nesse fragmento. |
| Cubical Agda | Representa o inventário de regras e registra citações e omissões. Não fornece provas de tipagem por regra. |

Para a introdução de refinamento, as premissas declaradas incluem uma testemunha do
predicado instanciado no valor proposto. Para a eliminação de quociente, elas incluem
evidência de que a função de caso respeita a relação. Para a conjunção modal, cada
componente possui uma premissa de tipagem e a conclusão possui espécie `Prop`. A solidez
da substituição, a correspondência dessas premissas com o Rust e a consistência do cálculo
completo são obrigações metateóricas separadas.

## Executando as auditorias {#running-the-audits}

Em um checkout do Verum, execute estes comandos a partir do diretório de projeto `core/`
com a CLI do Verum em seu `PATH`. O primeiro comando relata a cobertura declarada e emite
os arquivos Lean e Coq em `target/audit-reports/kernel-soundness/`. Suas entradas JSON
`backend_models` contam as derivações de esquemas de tipagem em relação a todas as 38 regras
do catálogo. O Lean e o Coq cobrem 28 cada, o Isabelle cobre nove e o Agda cobre zero.
Os campos de autoridade indicam `external_replay: "not_run"` e
`implementation_correspondence: "not_established"`. O segundo comando lista classificações,
citações e motivos de omissão.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` regenera os arquivos Lean (`KernelSoundness.lean`),
Coq (`kernel_soundness.v`) e Isabelle (`KernelSoundness.thy`) em
`target/audit-reports/kernel-soundness/`, e em seguida invoca o Lean via `lake build`,
o Coq via `coqc` e o Isabelle via `isabelle build`. `--backend` aceita `lean`, `coq`,
`isabelle` ou `all`, e assume por padrão todos os três backends reproduzíveis. Com
`--format json`, o driver também grava
`target/audit-reports/kernel-soundness/external-prover-replay.json`.
Instale a versão do Lean indicada em `verification/external/lean/lean-toolchain`.
O inventário em Agda em `verification/external/agda/KernelSoundness.agda` fica fora
dessa reprodução via CLI.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Veredito JSON da reprodução | Interpretação |
|---|---|
| `SchemaElaborated` | A ferramenta aceitou seu esquema gerado sob as definições e suposições do alvo. |
| `IouOnly` | O driver de reprodução relatou um marcador explícito de admissão. |
| `HardError` | A reprodução falhou. O relatório inclui a saída diagnóstica. |
| `NotAvailable` | A ferramenta selecionada ou seu projeto não pôde ser encontrado. Com `--strict`, isso faz o comando falhar. |

O resumo em JSON distingue `execution_passes` de `schema_elaboration_complete`.
Por exemplo, um provador ausente pode ser meramente informativo enquanto deixa a
elaboração incompleta. Leia os campos de escopo em conjunto com o resultado do processo.
O driver relata `axiom_dependencies: "not_inspected"` e
`implementation_correspondence: "not_established"`.

Para comparar decisões executáveis em um conjunto de certificados, utilize o verificador
diferencial. Ele compara a aceitação ou rejeição entre Rust e Lean para cada entrada na
bateria. Seu resultado se aplica aos certificados exercitados. [Verificador diferencial em Lean](./differential-lean-checker.md)

---
title: "Auditoria de honestidade de provas"
sidebar_position: 18
description: "Classifique axiomas, teoremas, lemas e corolários de nível superior pelo formato do corpo da prova com verum audit --proof-honesty."
locale: "pt-br"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/pt-br/docs/verification/proof-honesty"
---

# Auditoria de honestidade de provas {#proof-honesty-audit}

`verum audit --proof-honesty` classifica axiomas, teoremas, lemas e corolários de nível superior
pelo formato do corpo da prova. Ele ajuda a localizar corpos ausentes, wrappers rasos e
dependências concentradas. Ele não faz verificação de tipos dos termos de prova relatados
nem estabelece que um enunciado formal expressa fielmente um teorema de origem.

Um corpo longo pode provar a proposição errada. Um termo de uma linha pode provar a
correta. Use contagens de passos para organizar a revisão. A reprodução de certificados é uma
verificação separada.

## Auditorias complementares {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Flag | Evidência observada |
|---|---|
| `--proof-honesty` | Tipo de declaração e formato sintático do corpo da prova. |
| `--kernel-discharged-axioms` | Anotações intrínsecas, cálculos diagnósticos e citações. |
| `--apply-graph` | Dependências nomeadas e sua resolução. |
| `--reflection-tower` | Pegadas de universo declaradas e amostras finitas de reflexão. |
| `--bridge-admits` | Suposições de ponte registradas e sua proveniência. |
| `--framework-soundness` | Metadados de citação de framework e sua classificação. |
| `--coord-consistency` | Coordenadas atribuídas às declarações e suas dependências. |

### Evidência, não autoridade de prova {#evidence-not-just-a-count}

`--kernel-discharged-axioms` usa a versão de esquema 3. Ele relata
`proof_status: "structural_only"`, `discharge_count: 0` e um
`citation_count` separado. Seu `evidence_breakdown` preserva a origem da evidência:

- `computed`: uma computação diagnóstica foi executada; isso por si só não fornece nenhum termo de prova
  para o teorema anotado.
- `cited`: uma referência foi registrada; seu conteúdo e tradução formal não foram
  verificados apenas por citá-la.
- `needs_structural_args`: o despachante carece das entradas estruturais necessárias para
  seu diagnóstico.

O comando sai com código diferente de zero quando encontra essas obrigações intrínsecas
não verificadas ou anotações malformadas. O nome histórico do comando não
altera esse contrato.

`--apply-graph` relata de forma semelhante `dependencies_resolved` separadamente de
`proof_status`, contabiliza `unverified_theorems` e falha o portão de prova quando
essas obrigações estão presentes. Um nome resolvido não verifica uma aplicação,
seus argumentos ou suas premissas.

O veredicto comum do núcleo `StructuralOnly` preserva essa fronteira durante a
agregação. Consulte [Torre de reflexão](./reflection-tower.md) para a separação análoga
entre amostras positivas e descarga de prova.

## Cobertura de provas da biblioteca padrão {#standard-library-proof-coverage}

Não há nenhuma estimativa sólida de cobertura obtida contando declarações `theorem`
ou subtraindo declarações `axiom`. Revise cada resultado reivindicado em relação
ao seu enunciado matemático, objetos quantificados, suposições e
prova real. Um acessor de portador, limite numérico, ano de citação ou marcador de declaração
pode expressar metadados úteis sem provar o teorema nomeado.

Um inventário de cobertura no nível do código-fonte deve distinguir um enunciado não verificado,
um enunciado assumido, um julgamento verificado sob suposições explícitas e um
julgamento verificado com correspondência validada com sua fonte. Mantenha as
suposições e identidades de verificador disponíveis para cada resultado aceito.

## Início rápido {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Use o resultado para selecionar declarações para inspeção. Execute a certificação
real de provas separadamente; este comando não a executa implicitamente.

### Contrato substantivo executável {#runnable-substantive-contract}

Escreva pós-condições não vácuas que relacionem a saída à entrada para que o verificador de honestidade de provas aceite o teorema sem diagnósticos de tautologia:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Semântica de classificação {#classification-semantics}

| Tipo | O que a auditoria encontrou |
|---|---|
| `axiom-placeholder` | Uma declaração `axiom`, incluindo uma privada. |
| `theorem-admitted` | Um `admit` ou `sorry` no corpo, mesmo dentro de uma tática aninhada. |
| `theorem-vacuous` | A verificação de contrato sinalizou o enunciado, por exemplo porque a conclusão repete uma premissa. |
| `theorem-no-proof-body` | A declaração não possui corpo de prova. |
| `theorem-trivial-true` | O corpo não contém passos contados. O rótulo nada diz sobre a verdade da proposição. |
| `theorem-axiom-only` | A única cabeça de prova corresponde a uma declaração `axiom` no mesmo arquivo. Um parâmetro do teorema com o mesmo nome tem precedência. |
| `theorem-single-application` | Uma única aplicação com outro alvo, incluindo um nome não resolvido. |
| `theorem-single-step` | Um outro passo, como uma tática de resolvedor ou uma hipótese simples. |
| `theorem-multi-step` | Mais de um passo contado. |

O percorredor conta chamadas aninhadas e closures em termos de prova e expressões
`exact`. Ele conta `apply` como uma tática, incluindo seus argumentos.
Ele visita ramos mesmo que uma execução particular possa pulá-los.
Uma admissão tem precedência sobre todas as outras classificações de corpo.

A cabeça é uma pista sintática. A auditoria não consegue estabelecer a qual declaração
importada uma chamada resolve nem quais axiomas um certificado utiliza
transitivamente. Um parâmetro pode fornecer evidência, e uma cláusula `requires` pode tornar
o resultado condicional. Nenhum dos dois estabelece que exista uma testemunha.

## Esquema JSON (v3) {#json-schema-v3}

| Campo | Conteúdo |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Arquivos inspecionados e arquivos com uma árvore sintática utilizável. |
| `parse_errors`, `parse_error_details` | Arquivos que o inventário não conseguiu ler ou analisar sintaticamente, com o caminho e o motivo. |
| `rejected_files`, `source_errors`, `source_error_details` | Arquivos analisados com diagnósticos bloqueantes, o número de diagnósticos e seus detalhes. Linhas desses arquivos permanecem visíveis. |
| `totals`, `by_lineage` | Contagens por tipo. Os componentes de caminho `msfs` e `diakrisis` definem os dois grupos de linhagem. |
| `rows` | Arquivo, nome da declaração, tipo, contagens de passos, `parameter_count` e `requires_count`. |

Para um único passo nomeado, `head` fornece o nome e `head_origin` descreve
a declaração ou parâmetro correspondente. Um nome sem correspondência tem origem
`unresolved`. Os dois campos são nulos quando não há um único nome simples.
A flag `review_required` destaca corpos rasos ou ausentes, admissões,
achados de contrato e declarações `axiom`. Um valor falso deixa a prova
não verificada.

Uma verificação de arquivo com falha produz um status de saída diferente de zero mesmo quando o inventário
JSON contém linhas. Verifique tanto o status de saída quanto os arrays de diagnóstico
antes de usar as contagens.

## Padrão de portão de CI {#ci-gate-pattern}

Um projeto pode usar o inventário para rejeitar corpos de prova ausentes ou declarações
`axiom` inesperadas. Essas verificações impõem higiene de código-fonte. Não exija mais
passos de prova como substituto para correção: isso recompensa dividir um termo em
ligações intermediárias irrelevantes.

Para admissão de prova, exija um enunciado formal correspondente, suposições
explícitas e reprodução bem-sucedida do certificado. Adicione controles negativos que
alterem a conclusão, uma premissa ou uma variável ligada e exija rejeição.
O inventário sintático e o portão de certificado servem a propósitos diferentes.

## Promovendo `axiom` para `theorem` {#promoting-axiom-to-theorem}

1. Enuncie a afirmação matemática original com seu escopo e suposições completos.
2. Defina os portadores e relações que dão significado formal a essas palavras.
3. Construa um termo de prova exatamente desse enunciado. Qualquer premissa remanescente faz
   parte do teorema condicional resultante e deve permanecer visível.
4. Verifique o termo, preserve sua correspondência com o código-fonte e confirme que
   conclusões materialmente alteradas são rejeitadas.

Substituir uma asserção por um acessor que retorna `true`, assumir a
conclusão ou adicionar passos `apply` não conclui esse processo. Um teorema abstrato
útil pode quantificar sobre uma interface, mas aplicá-lo a um modelo concreto
ainda exige estabelecer as condições dessa interface.

## Protocolos portadores fornecidos em `core.math` {#carrier-protocols-shipped-in-core-math}

Módulos como `core.math.s_definable.class_s_s`,
`core.math.absolute_layer`, `core.math.strata` e
`core.math.diakrisis_primitive` fornecem interfaces de portadores. Seus nomes e
acessores booleanos não certificam os resultados matemáticos correspondentes.
Por exemplo, um campo não negativo de profundidade de fechamento não estabelece pertinência
a uma classe de fechamento semântico sem as provas de representação e de fechamento.

## Declarações `theorem` agregadoras {#aggregator-theorem-declarations}

Combinar resultados nomeados exige verificar os tipos e premissas exatos de
suas aplicações. Resolver toda dependência em um grafo `apply` é útil,
mas não prova a conclusão agregada. A mesma regra se aplica quando
algumas dependências já possuem certificados nativos válidos: seus julgamentos
devem corresponder aos enunciados usados pela prova agregada.

## Superfícies relacionadas {#related-surfaces}

- [Exportação de provas](./proof-export.md): formatos admitidos e certificação vinculada ao código-fonte.
- [Axiomas de framework](./framework-axioms.md): inventário explícito de confiança.
- [Mapa de módulos do núcleo](./kernel-module-map.md): verificadores e módulos de diagnóstico.
- [Protocolo de auditoria](../architecture-types/audit-protocol.md): evidência por portão e comportamento de saída.

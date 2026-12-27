---
sidebar_position: 13
title: Reparo de provas
description: "Documentação do Verum: Reparo de provas."
locale: "pt-br"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/pt-br/docs/tooling/proof-repair"
---

# `verum proof-repair` — Sugestões estruturadas de reparo {#verum-proof-repair-structured-repair-suggestions}

Quando o núcleo rejeita um termo ou o verificador de tipos falha em uma
obrigação, as ferramentas posteriores (IDE / REPL / CLI) precisam de mais
do que apenas uma mensagem de erro — elas precisam de **sugestões de
reparo acionáveis** ranqueadas por probabilidade, com dicas de teoremas
relacionados, documentação via deep-link e campos estruturados adequados
para ações de código na IDE.

`verum proof-repair` é a interface de CLI para esse mecanismo.

## Início rápido {#quick-start}

Uma função verificada mostrando a pré-condição fortalecida que `verum proof-repair` sugere quando um contrato de subtração falha na verificação:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Modelo mental {#mental-model}

Uma falha de prova / núcleo é classificada como um de nove **tipos de
falha** tipados:

| Tipo | Causa |
|---|---|
| `refine-depth`  | K-Refine rejeitado: compreensão estrita em profundidade falha em `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos rejeitado: violação de positividade estrita em um tipo indutivo. |
| `universe`      | K-Univ rejeitado: inconsistência de nível de universo. |
| `fwax-not-prop` | K-FwAx rejeitado: o corpo do axioma de framework não está em `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit rejeitado: falha de ida e volta. |
| `type-mismatch` | A unificação de tipos falhou. |
| `unbound-name`  | Referência a nome não vinculado. |
| `apply-mismatch`| A assinatura do alvo de aplicação não corresponde ao objetivo. |
| `tactic-open`   | A tática retornou `Open` — não conseguiu fechar a obrigação. |

Para cada tipo, o mecanismo emite de 1 a 4 **sugestões de reparo**
ranqueadas. Cada sugestão traz:

- `snippet` — fragmento de código pronto para uso (que uma IDE aplica como ação de código).
- `rationale` — justificativa em uma linha.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — probabilidade em `[0, 1]`.
- `doc_link` — URI de referência simbólica opcional (`null` quando omitido).

## Subcomando {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` é repetível. Os campos obrigatórios por tipo são validados
antecipadamente e a mensagem de erro informa a chave ausente.

### Esquema de campos por tipo {#field-schema-per-kind}

| Tipo | Chaves `--field` obrigatórias |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (deve ser `unit` ou `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Exemplos {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="URIs de doc_link provisórias"}
As strings `doc_link` emitidas por `DefaultRepairEngine` (por exemplo,
`https://docs.verum.lang/kernel/k-refine`) são URIs simbólicas de
referência a regras, em vez de URLs web ativas neste site. Para documentação
ativa das regras do núcleo do Verum, consulte
[Verificação → Núcleo confiável](/pt-br/docs/verification/trusted-kernel).
:::

## Contrato de validação — `verum proof-repair` {#validation-contract}

| Regra | Mensagem de erro |
|---|---|
| `--kind` desconhecido | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| `--field` obrigatório ausente | `--kind X requires --field <key>=<value>` |
| `--field` malformado (sem `=`) | `--field must be 'key=value', got '...'` |
| `--field` com chave vazia | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` diferente de `plain`/`json` | `--format must be 'plain' or 'json'` |

## Contrato de classificação {#ranking-contract}

As sugestões são ordenadas por pontuação decrescente; empates são
resolvidos pela ordem de origem. Cada tipo produz ≥ 1 sugestão para que
consumidores de IDE nunca recebam uma lista vazia.

## Catálogo de sugestões por tipo {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine rejeita um refinamento estrito em profundidade quando a
profundidade modal do predicado não é estritamente menor que a
profundidade do tipo portador + 1. O reparo oferece:

1. **Reduzir a profundidade do predicado** (pontuação 0.85,
   `has_placeholders`) — a correção fundamentada; reformular o predicado
   para que satisfaça `dp(P) < dp(A) + 1`.
2. **Habilitar K-Refine-omega** (pontuação 0.45, `speculative`) — quando
   a profundidade finita for genuinamente restritiva demais, solicite a
   regra de profundidade com valor ordinal via `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos rejeita recursão que não seja estritamente positiva (Berardi 1998
deriva `False` a partir de qualquer ocorrência negativa).

1. **Reposicionar a referência recursiva** (pontuação 0.9,
   `has_placeholders`) — mova o tipo recursivo para uma posição
   estritamente positiva (à direita de toda seta, nunca dentro de um
   argumento com tipo de função).
2. **Declarar o tipo como coindutivo** (pontuação 0.35, `speculative`) —
   se você deseja uma autorreferência produtiva (em vez de bem-fundada),
   use a palavra-chave `coinductive` (`type T is coinductive { ... };`)
   em vez de uma declaração indutiva.

### `universe` {#universe}

K-Univ exige que o universo da origem seja ≤ ao esperado.

1. **Adicionar ascensão explícita de universo** (pontuação 0.8) —
   envolva em `Lift<T>(_)` ou anote o tipo para elevar o nível do
   universo.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx admite apenas corpos de axiomas de framework tipados como `Prop`.
Qualquer outra coisa permite aos usuários postular funções computáveis
arbitrárias.

1. **Reformular como predicado com valor em `Prop`**, ou
2. **Usar uma vinculação definicional comum** (`fn`, `const` ou `type`)
   em vez de uma declaração `axiom` se você desejar uma definição computável.
   (Observação: o trecho de comentário bruto emitido por `DefaultRepairEngine`
   usa `@def` como prosa abreviada; o Verum não possui atributo `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit impõem a identidade de ida e volta α ⊣ ε.

1. **Verificar a identidade de ida e volta** (pontuação 0.7) — verifique
   `alpha_of(epsilon(α)) ≡ α` (ou o dual no lado do counit) módulo
   equivalência de calibre (*gauge equivalence*).

### `type-mismatch` {#type-mismatch}

O tipo inferido e o tipo esperado diferem.

1. **Adicionar conversão / coerção explícita** (pontuação 0.75) ou
   corrigir o termo ao redor.

### `unbound-name` {#unbound-name}

O identificador citado não resolve no escopo atual.

1. **Adicionar um `mount`** (pontuação 0.8) — `mount <module>.{name};`.
2. **Consultar `verum proof-draft`** (pontuação 0.5, `speculative`) para
   candidatos ranqueados de lema/tática usando
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (observação: o trecho de comentário bruto emitido por `DefaultRepairEngine`
   imprime uma dica provisória `verum proof-draft --suggest`, que não é uma
   flag válida da CLI; consulte
   [Rascunho de provas](/pt-br/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

A conclusão do lema aplicado não se unifica com o objetivo atual.

1. **Instanciar o lema com argumentos explícitos** (pontuação 0.78,
   `has_placeholders`) — consulte `apply X with [a, b]`.
2. **Recorrer a `apply auto;`** (pontuação 0.35, `maybe_incorrect`) — a
   busca SMT em portfólio pode descarregar o objetivo automaticamente.

### `tactic-open` {#tactic-open}

A tática não conseguiu fechar o objetivo; encadeie alternativas ou
entre em uma prova manual.

1. **Encadear estratégia mais restrita** (pontuação 0.55,
   `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Integração típica com IDE {#typical-ide-integration}

```bash
# Quando uma execução de verify falha com rejeição de regra do núcleo, a IDE
# executa o comando com os dados estruturados da falha e renderiza as principais
# sugestões como ações de código.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Cada sugestão traz um campo `doc_link` (`null` ou uma URI simbólica de
referência a regra) juntamente com `snippet`, `rationale`, `applicability` e
`score` para renderização de ações de código na IDE.

## Compondo mecanismos de reparo personalizados {#composing-custom-repair-engines}

Mecanismos locais ao projeto se conectam ao lado do catálogo padrão —
adaptadores de reparo por LLM, adaptadores com reconhecimento de corpus
MSFS e catálogos de atalhos locais ao projeto. A interface da CLI
permanece a mesma; as sugestões mescladas são reclassificadas por
pontuação com empates resolvidos pela ordem de origem.

## Escopo de invocação {#future-integration}

`verum proof-repair` aceita `--kind` e entradas estruturadas
`--field key=value` explicitamente na linha de comando e emite sugestões
de reparo ranqueadas em texto simples ou JSON versionado
(`schema_version: 1`). Integrações de IDE e scripts de automação invocam
o comando diretamente usando metadados de falha extraídos de diagnósticos
do compilador ou da verificação, em vez de projeção automática embutida
dentro de `verum verify`.

## Referências cruzadas {#cross-references}

- **[Verificação → contraexemplos](/pt-br/docs/verification/counterexamples)**
  — quando o SMT retorna SAT, o modelo é o detalhe da falha; este
  mecanismo de reparo é o complemento *construtivo*.
- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — muitos
  trechos de reparo citam uma invocação de tática (`apply auto;`,
  `mount X;`); o catálogo é a fonte da verdade para formas de táticas.
- **[Referência → glossário](/pt-br/docs/reference/glossary)** —
  referência cruzada para descrições de códigos de erro.

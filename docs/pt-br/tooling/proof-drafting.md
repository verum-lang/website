---
sidebar_position: 12
title: Rascunho de provas
description: "Documentação do Verum: Rascunho de provas."
locale: "pt-br"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/pt-br/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Rascunho de provas sem atrito {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` é a interface de IDE / REPL / CI para o
**mecanismo de sugestão ranqueada de táticas** do Verum. Dado um nome
de teorema + uma descrição do objetivo focado + uma lista de lemas
disponíveis, ele emite sugestões ranqueadas de táticas para o próximo
passo com justificativas, pontuações e categorias — exatamente os dados
que sua IDE exibe ao passar o cursor sobre um objetivo de prova aberto.

## Início rápido {#quick-start}

Um arquivo executável com um lema limitado e um teorema cujos objetivos abertos podem ser fornecidos diretamente ao `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Modelo mental {#mental-model}

Um estado de prova focado possui:

- Um **objetivo** (*goal*) — a proposição que você está tentando provar
  neste momento.
- Um **nome de teorema** — o proprietário do corpo da prova, usado para
  atribuição de diagnósticos.
- Um conjunto de **lemas disponíveis** no escopo, cada um com um nome,
  uma assinatura e uma linhagem (`core` / `corpus` / local ao projeto).

O mecanismo de sugestão projeta esse estado em uma lista ranqueada de
**sugestões**. Cada sugestão traz:

- `snippet` — uma invocação de tática pronta para uso (por exemplo, `apply succ_pos`).
- `rationale` — justificativa em uma linha.
- `score` — probabilidade em `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

A CLI é a camada de transporte: seu editor / script de build / shell
executa o comando e lê a saída estruturada. As mesmas sugestões
aparecem nos painéis de hover da IDE, listas de ações de código e
itens de autocompletar.

## Subcomando {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

A flag `--lemma` é repetível e usa `:::` como separador de múltiplos
componentes (escolhido para evitar colisão com identificadores, tipos e
qualquer metacaractere comum de shell):

```text
--lemma name:::signature[:::lineage]

  name      — identificador estável (o nome que você citaria via `apply name`)
  signature — representação legível do tipo / proposição
  lineage   — etiqueta de proveniência; o padrão é "corpus" se ausente
```

Exemplo:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` trunca a lista ranqueada (padrão 5). `--format json` emite um
payload estruturado adequado para integração com IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Contrato de classificação {#ranking-contract}

O mecanismo padrão segue três regras:

1. **A unificação direta vence.** Um lema cuja conclusão corresponde
   estruturalmente ao objetivo recebe pontuação 1.0 e é classificado em
   primeiro lugar.
2. **Objetivos em forma de Π oferecem `intro`.** Quando o objetivo é um
   quantificador ou implicação, o mecanismo exibe o passo de navegação
   correspondente (`intro h`, `witness e`, etc.) com pontuação ≥ 0.6.
3. **Alternativa de reserva sempre presente.** Mesmo quando não há
   correspondência direta, o mecanismo emite candidatos de táticas de
   reserva (`apply auto;` em 0.20, `apply lia;` em 0.18 e `apply decide;`
   em 0.16) para que o usuário nunca fique com uma lista vazia.

Sugestões com pontuação zero são filtradas: lemas cujas assinaturas não
compartilham nenhum elemento estrutural com o objetivo são descartados
(sem ruído de `apply unrelated_lemma;`).

## Contrato de validação — `verum proof-draft` {#validation-contract}

O manipulador valida as entradas antecipadamente e exibe erros
acionáveis:

| Regra | Mensagem de erro |
|---|---|
| `--theorem` vazio | `--theorem must be non-empty` |
| `--goal` vazio | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` diferente de `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformado (sem `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` com `name` vazio | `--lemma name component must be non-empty` |
| `--lemma` com `signature` vazia | `--lemma signature component must be non-empty` |

Cada regra produz um código de saída diferente de zero para que
pipelines de CI possam confiar no contrato.

## Integração típica com IDE {#typical-ide-integration}

Um loop de shell simples obtido do hook "mostrar sugestões" de qualquer
editor:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

O cache por IDE é responsabilidade do consumidor; a CLI em si é sem
estado (*stateless*).

## Usando sugestões em suas provas {#using-suggestions-in-your-proofs}

Quando a IDE retorna uma lista ranqueada, o fluxo de trabalho natural é
aplicar a primeira sugestão ao corpo da prova aberto e repetir:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // sugestão #1: apply succ_pos;
        apply succ_pos
    };
```

Se a sugestão #1 não fechar o objetivo, o mecanismo foi executado no
estado **original** — invoque `verum proof-draft` novamente sobre o novo
objetivo produzido pela prova parcial. A maioria das integrações com IDE
atualiza automaticamente a cada tecla pressionada.

## Compondo mecanismos de sugestão personalizados {#composing-custom-suggestion-engines}

A CLI `verum proof-draft` executa `DefaultSuggestionEngine`. Integrações
de bibliotecas e IDEs podem implementar e compor backends adicionais de
`verum_verification::proof_drafting::SuggestionEngine` — como um
adaptador de propostas ou um buscador aproximado no registro —
mesclando e reclassificando suas listas de `Suggestion` por pontuação
antes de apresentá-las ao usuário.

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — a
  superfície de combinadores subjacente a partir da qual toda sugestão é
  construída.
- **[Reparo de provas](/pt-br/docs/tooling/proof-repair)** — quando um
  objetivo *falhou*, solicite correções estruturadas ranqueadas ao
  mecanismo de reparo.
- **[Verificação → DSL de táticas](/pt-br/docs/verification/tactic-dsl)** —
  a sintaxe de script de prova na qual as sugestões são compiladas.
- **[Verificação → provas](/pt-br/docs/verification/proofs)** — gramática
  completa do corpo de prova e modelo de execução.

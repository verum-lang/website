---
sidebar_position: 18
title: REPL de provas
description: "Documentação do Verum: REPL de provas."
locale: "pt-br"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/pt-br/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL de provas interativo com retorno passo a passo {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` é um driver em lote não interativo para a máquina de
estados do REPL de provas. Aplique táticas, navegue com desfazer /
refazer, solicite dicas e emita a árvore de provas resultante como
Graphviz DOT — tudo a partir do shell, com retorno completo em nível de
núcleo em cada passo.

Ele foi projetado para três públicos:

- **Matemáticos** elaborando uma prova passo a passo em um arquivo de
  script, reproduzindo-a de forma determinística.
- **Integrações de IDE / TUI** (o consumidor natural em produção) que
  incorporam a mesma máquina de estados e a expõem como um painel.
- **Scripts de CI** que fixam transcrições de provas como testes de
  regressão.

## Início rápido {#quick-start}

Um pequeno lema aritmético e uma verificação executável prontos para execução passo a passo no `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Modelo mental {#mental-model}

Uma sessão de REPL possui três elementos:

1. Um **teorema** (nome + proposição focada) e um **escopo de lemas**
   que o verificador do núcleo usa para validar os passos `apply NAME`.
2. Uma **pilha de histórico** de táticas aceitas — todo `apply` empilha
   em caso de sucesso. `undo` desempilha o topo para uma pilha de
   refazer; um novo `apply` após `undo` limpa a pilha de refazer.
3. Uma **árvore de provas** — o grafo acíclico direcionado de passos
   aceitos, adequado para visualização em Graphviz DOT.

Cada comando produz uma resposta tipada contendo o snapshot do novo
estado mais o veredicto do passo (Accepted / Rejected com causa / NoOp /
Hints / Tree). Passos rejeitados **não mutam o estado** — o contrato
fail-closed no estilo LCF é mantido integralmente.

A sessão em lote da CLI (`DefaultReplSession`) valida cada passo de
tática por meio de `PatternKernelChecker` (verificando formas canônicas
de táticas e resolvendo `apply NAME` contra o escopo `--lemma`
fornecido). O descarregamento semântico completo da prova é executado
por `verum verify` e `verum elaborate-proof`.

## Referência do subcomando {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Executa uma sequência de comandos do REPL de forma não interativa. Os
comandos vêm de um arquivo (`--commands`) e/ou de flags `--cmd`
repetidas; os dois fluxos são concatenados na ordem da CLI (arquivo
primeiro, depois em linha).

#### Sintaxe do script de comandos {#command-script-syntax}

Um comando por linha. Linhas em branco e comentários com `#` são
ignorados.

| Linha | Comando |
|---|---|
| `apply <tactic>` (ou `<tactic>` simples) | Aplica uma tática. |
| `undo` | Desfaz o último passo aceito. |
| `redo` | Reaplica o passo desfeito mais recentemente. |
| `status` | Imprime o snapshot dos objetivos abertos. |
| `show-goals` | Igual a `status` (apelido). |
| `show-context` | Igual a `status` (hipóteses + lemas no escopo). |
| `visualise` (ou `visualize`) | Renderiza a árvore de provas atual como DOT. |
| `hint` | Até 5 sugestões ranqueadas de próximo passo. |
| `hint <N>` | Até `N` sugestões. |
| `# anything` | Comentário, ignorado. |

Linhas simples que não correspondem a uma palavra-chave são tratadas
como `apply <line>` por ergonomia — `intro` e `apply intro` são
equivalentes.

#### Saída em texto simples {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Saída em JSON {#json-output}

O payload estruturado é adequado para consumo em IDE / CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Código de saída {#exit-code}

`batch` sai com código diferente de zero em **qualquer rejeição do
núcleo** — esse é o contrato amigável para CI: uma regressão que quebre
uma transcrição aceita anteriormente falha o build.

### `tree` {#tree}

Aplica uma sequência de flags `--apply <STEP>` e emite a árvore de
provas resultante como Graphviz DOT. Equivalente em espírito a `batch`
com todos os comandos sendo `apply`, seguido de um `visualise` final,
mas emite apenas o DOT — sem transcrição, sem resumo. Redirecione para
o Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Código de saída diferente de zero em qualquer rejeição do núcleo.

## Contrato de validação — `verum proof-repl batch` {#validation-contract}

| Regra | Erro |
|---|---|
| `--theorem` vazio | `--theorem must be non-empty` |
| `--goal` vazio | `--goal must be non-empty` |
| `--format` diferente de `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformado (sem `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` com nome ou assinatura vazios | `--lemma name + signature must be non-empty` |
| `apply` simples sem tática | `line <N>: apply: tactic must be non-empty` |
| Erro de sintaxe no script de comandos | `line <N>: <error>` |
| Qualquer rejeição durante `batch` | saída diferente de zero, ``REPL rejected `<tactic>`: <reason>`` |
| Qualquer rejeição durante `tree` | saída diferente de zero, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Escopo de lemas {#lemma-scope}

A flag `--lemma name:::signature[:::lineage]` espelha a interface de
**[rascunho de provas](/pt-br/docs/tooling/proof-drafting)**: cada lema
no escopo é reconhecido pelo verificador do núcleo como um alvo válido de
`apply NAME`. O padrão de `lineage` é `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## O formato DOT da árvore de provas {#the-proof-tree-dot-format}

Cada passo aceito torna-se um nó; arestas encadeiam sucessores:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Redirecione para `dot -Tsvg` / `dot -Tpng` para visualização; o grafo
renderizado pode ser incorporado na saída de artigo automático (consulte
**[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)**).

## Uso em CI {#ci-usage}

Fixe uma transcrição de prova para que uma mudança futura no corpus
apareça imediatamente:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Qualquer regressão em nível de núcleo ou renomeação de alvo de `apply`
produz um código de saída diferente de zero, falhando o build. O arquivo
`.repl` é um script de prova legível por humanos — fácil de comparar em
diffs, fácil de revisar.

## Resumo do modelo mental {#mental-model-summary}

- Uma sessão de REPL percorre a pilha de objetivos abertos desde o
  teorema inicial até a pilha vazia, um `apply` por vez.
- Cada comando produz uma resposta tipada (Accepted / Rejected / Undone
  / Redone / NoOp / Hints / Tree / Status / Error).
- A pilha de histórico (com suporte a refazer) torna barata a exploração
  interativa: desfaça um passo errado e tente outro diferente.
- A árvore de provas registra cada passo aceito para visualização +
  documentação.
- `batch` é o driver não interativo; a TUI interativa é um consumidor
  separado da mesma máquina de estados.

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — a
  superfície de combinadores que toda tática deve respeitar.
- **[Rascunho de provas](/pt-br/docs/tooling/proof-drafting)** — quando
  travar em um objetivo, o comando `hint` do REPL consome o mesmo
  mecanismo de sugestão.
- **[Reparo de provas](/pt-br/docs/tooling/proof-repair)** — quando um
  passo falha, o mecanismo de reparo produz correções estruturadas
  ranqueadas.
- **[Protocolo de táticas por LLM](/pt-br/docs/tooling/llm-tactic)** — o
  laço fail-closed no estilo LCF que permite que LLMs proponham táticas;
  o verificador do núcleo do REPL é a mesma superfície.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** —
  cada teorema renderizado pode incorporar sua árvore de provas (DOT)
  para o rascunho do artigo.

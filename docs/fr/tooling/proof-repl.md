---
sidebar_position: 18
title: REPL de preuves
description: "Documentation Verum : REPL de preuves."
locale: "fr"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/fr/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL de preuves en direct avec retour pas à pas {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` est un pilote non interactif en mode lot (batch) pour la
machine à états du REPL de preuves. Appliquez des tactiques, naviguez avec
annulation / rétablissement (`undo` / `redo`), demandez des indices et émettez
l’arbre de preuve résultant au format Graphviz DOT — le tout depuis le shell,
avec un retour complet de niveau noyau à chaque étape.

Il est conçu pour trois publics :

- **Les mathématiciens** élaborant une preuve pas à pas dans un fichier de
  script et la rejouant de manière déterministe.
- **Les intégrations IDE / TUI** (le consommateur naturel en production) qui
  embarquent la même machine à états et l’exposent dans un panneau.
- **Les scripts CI** qui figent des transcriptions de preuves comme tests de
  non-régression.

## Démarrage rapide {#quick-start}

Un petit lemme arithmétique et une vérification exécutable prêts à être déroulés pas à pas dans `verum proof-repl` :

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

## Modèle mental {#mental-model}

Une session REPL comporte trois éléments :

1. Un **théorème** (nom + proposition ciblée) et une **portée de lemmes** que
   le vérificateur du noyau utilise pour valider les étapes `apply NAME`.
2. Une **pile d’historique** des tactiques acceptées — chaque `apply` empile en
   cas de succès. `undo` dépile le sommet vers une pile de rétablissement ; un
   nouvel `apply` après `undo` vide la pile de rétablissement.
3. Un **arbre de preuve** — le graphe orienté acyclique des étapes acceptées,
   prêt pour une visualisation avec Graphviz DOT.

Chaque commande produit une réponse typée portant l’instantané du nouvel état
ainsi que le verdict d’étape (Accepted / Rejected avec cause / NoOp / Hints /
Tree). Les étapes rejetées **ne modifient pas l’état** — le contrat LCF à
échec fermé (*fail-closed*) est maintenu de bout en bout.

La session CLI en mode lot (`DefaultReplSession`) valide chaque étape de
tactique via `PatternKernelChecker` (en vérifiant les formes canoniques de
tactiques et en résolvant `apply NAME` dans la portée `--lemma` fournie).
La décharge sémantique complète des preuves est assurée par `verum verify`
et `verum elaborate-proof`.

## Référence des sous-commandes {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Exécute une séquence de commandes REPL de façon non interactive. Les commandes
proviennent d’un fichier (`--commands`) et/ou d’options `--cmd` répétées ; les
deux flux sont concaténés dans l’ordre de la ligne de commande (le fichier
d’abord, puis les commandes en ligne).

#### Syntaxe des scripts de commandes {#command-script-syntax}

Une commande par ligne. Les lignes vides et les commentaires `#` sont ignorés.

| Ligne | Commande |
|---|---|
| `apply <tactic>` (ou `<tactic>` nu) | Appliquer une tactique. |
| `undo` | Annuler la dernière étape acceptée. |
| `redo` | Réappliquer l’étape la plus récemment annulée. |
| `status` | Afficher l’instantané des buts ouverts. |
| `show-goals` | Identique à `status` (alias). |
| `show-context` | Identique à `status` (hypothèses + lemmes dans la portée). |
| `visualise` (ou `visualize`) | Générer l’arbre de preuve courant au format DOT. |
| `hint` | Jusqu’à 5 suggestions classées pour l’étape suivante. |
| `hint <N>` | Jusqu’à `N` suggestions. |
| `# anything` | Commentaire, ignoré. |

Les lignes nues qui ne correspondent pas à un mot-clé sont traitées comme
`apply <line>` par commodité — `intro` et `apply intro` sont équivalents.

#### Sortie texte brut {#plain-output}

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

#### Sortie JSON {#json-output}

La charge utile structurée est adaptée à une consommation par IDE ou CI :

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

#### Code de sortie {#exit-code}

`batch` sort avec un code non nul sur **tout rejet du noyau** — c’est le
contrat adapté à la CI : toute régression qui casse une transcription
précédemment acceptée fait échouer la compilation.

### `tree` {#tree}

Applique une séquence d’options `--apply <STEP>` et émet l’arbre de preuve
résultant au format Graphviz DOT. Équivalent dans l’esprit à `batch` avec
uniquement des commandes `apply` suivies d’un `visualise` final, mais n’émet que
le graphe DOT — sans transcription ni résumé. À rediriger vers Graphviz :

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Sortie non nulle sur tout rejet du noyau.

## Contrat de validation — `verum proof-repl batch` {#validation-contract}

| Règle | Erreur |
|---|---|
| `--theorem` vide | `--theorem must be non-empty` |
| `--goal` vide | `--goal must be non-empty` |
| `--format` différent de `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` mal formé (pas de `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` nom ou signature vide | `--lemma name + signature must be non-empty` |
| `apply` nu sans tactique | `line <N>: apply: tactic must be non-empty` |
| Erreur de syntaxe dans le script de commandes | `line <N>: <error>` |
| Tout rejet pendant `batch` | sortie non nulle, ``REPL rejected `<tactic>`: <reason>`` |
| Tout rejet pendant `tree` | sortie non nulle, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Portée des lemmes {#lemma-scope}

L’option `--lemma name:::signature[:::lineage]` reflète l’interface
**[d’ébauche de preuve](/fr/docs/tooling/proof-drafting)** : chaque lemme dans
la portée est reconnu par le vérificateur du noyau comme une cible `apply NAME`
valide. La lignée (`lineage`) vaut `repl` par défaut.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Format DOT de l’arbre de preuve {#the-proof-tree-dot-format}

Chaque étape acceptée devient un nœud ; les arêtes relient les successeurs :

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

Redirigez vers `dot -Tsvg` / `dot -Tpng` pour la visualisation ; le graphe
produit peut être intégré à la sortie de l’auto-article (voir
**[Générateur d’auto-articles](/fr/docs/tooling/auto-paper)**).

## Utilisation en CI {#ci-usage}

Figez une transcription de preuve afin qu’une modification ultérieure du corpus
remonte immédiatement :

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Toute régression au niveau du noyau ou renommage d’une cible d’`apply` produit
un code de sortie non nul et fait échouer le build. Le fichier `.repl` est un
script de preuve lisible par l’humain — facile à comparer en diff et facile à
relire.

## Résumé du modèle mental {#mental-model-summary}

- Une session REPL parcourt la pile des buts ouverts du théorème initial
  jusqu’à la pile vide, un `apply` à la fois.
- Chaque commande produit une réponse typée (Accepted / Rejected /
  Undone / Redone / NoOp / Hints / Tree / Status / Error).
- La pile d’historique (avec prise en charge de `redo`) rend l’exploration
  interactive peu coûteuse : annulez une mauvaise étape, essayez-en une autre.
- L’arbre de preuve enregistre chaque étape acceptée pour la visualisation et la
  documentation.
- `batch` est le pilote non interactif ; la TUI interactive est un autre
  consommateur de la même machine à états.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — l’interface
  de combinateurs que toute tactique doit respecter.
- **[Ébauche de preuves](/fr/docs/tooling/proof-drafting)** — lorsque vous êtes
  bloqué sur un but, la commande `hint` du REPL consomme le même moteur de
  suggestions.
- **[Réparation de preuves](/fr/docs/tooling/proof-repair)** — lorsqu’une étape
  échoue, le moteur de réparation produit des correctifs structurés classés.
- **[Protocole de tactiques LLM](/fr/docs/tooling/llm-tactic)** — la boucle
  de style LCF à échec fermé qui permet aux LLM de proposer des tactiques ; le
  vérificateur du noyau du REPL repose sur la même surface.
- **[Générateur d’auto-articles](/fr/docs/tooling/auto-paper)** — chaque
  théorème mis en forme peut embarquer son arbre de preuve (DOT) pour le
  brouillon de l’article.

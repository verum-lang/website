---
sidebar_position: 12
title: "Assistance à la rédaction de preuves"
description: "Documentation Verum : Assistance à la rédaction de preuves."
locale: "fr"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/fr/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Assistance sans friction à la rédaction de preuves {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` est l’interface IDE / REPL / CI du **moteur de
suggestion classée de tactiques** de Verum. À partir d’un nom de
théorème, d’une description du but ciblé et d’une liste de lemmes
disponibles, il émet des suggestions classées pour l’étape suivante, avec
justifications, scores et catégories — les données exactes que votre IDE
affiche lorsque vous survolez un but de preuve ouvert.

## Démarrage rapide {#quick-start}

Un fichier exécutable contenant un lemme borné et un théorème dont les buts ouverts peuvent être transmis directement à `verum proof-draft` :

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

## Modèle mental {#mental-model}

Un état de preuve ciblé comporte :

- Un **but** — la proposition que vous essayez de prouver à cet instant.
- Un **nom de théorème** — le propriétaire du corps de preuve, utilisé
  pour l’attribution des diagnostics.
- Un ensemble de **lemmes disponibles** dans la portée, chacun doté
  d’un nom, d’une signature et d’une lignée (`core` / `corpus` /
  local au projet).

Le moteur de suggestion projette cet état en une liste classée de
**suggestions**. Chaque suggestion contient :

- `snippet` — une invocation de tactique prête à insérer (par ex. `apply succ_pos`).
- `rationale` — justification en une ligne.
- `score` — vraisemblance dans `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

La CLI sert de couche de transport : votre éditeur, script de build ou
shell l’invoque et lit la sortie structurée. Les mêmes suggestions
apparaissent dans les panneaux de survol de l’IDE, les listes d’actions
de code et les éléments de complétion.

## Sous-commande {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Le drapeau `--lemma` est répétable et utilise `:::` comme séparateur
multi-composants (choisi pour éviter toute collision avec les
identifiants, les types et tout métacaractère shell courant) :

```text
--lemma name:::signature[:::lineage]

  name      — identifiant stable (le nom à citer via `apply name`)
  signature — représentation formatée du type / de la proposition
  lineage   — étiquette de provenance, vaut "corpus" par défaut si absente
```

Exemple :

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

`--max` tronque la liste classée (5 par défaut). `--format json` émet
une charge utile structurée adaptée à l’intégration dans un IDE :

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

## Contrat de classement {#ranking-contract}

Le moteur par défaut suit trois règles :

1. **L’unification directe l’emporte.** Un lemme dont la conclusion
   correspond structurellement au but obtient le score 1.0 et est
   classé premier.
2. **Les buts en forme Π proposent `intro`.** Lorsque le but est un
   quantificateur ou une implication, le moteur fait remonter l’étape de
   navigation correspondante (`intro h`, `witness e`, etc.) avec un
   score ≥ 0.6.
3. **Solution de repli systématique.** Même lorsqu’aucune correspondance
   directe n’existe, le moteur émet des tactiques candidates de repli
   (`apply auto;` au score 0.20, `apply lia;` à 0.18 et `apply decide;`
   à 0.16) afin que l’utilisateur ne se retrouve jamais face à une liste vide.

Les suggestions de score nul sont filtrées : les lemmes dont la
signature ne partage aucun élément structurel avec le but sont écartés
(pas d’encombrement avec `apply unrelated_lemma;`).

## Contrat de validation — `verum proof-draft` {#validation-contract}

Le gestionnaire valide les entrées en amont et remonte des erreurs
exploitables :

| Règle | Message d’erreur |
|---|---|
| `--theorem` vide | `--theorem must be non-empty` |
| `--goal` vide | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` différent de `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` malformé (sans `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` avec `name` vide | `--lemma name component must be non-empty` |
| `--lemma` avec `signature` vide | `--lemma signature component must be non-empty` |

Chaque règle produit un code de sortie non nul afin que les pipelines CI
puissent s’appuyer sur le contrat.

## Intégration IDE typique {#typical-ide-integration}

Une simple boucle shell appelée depuis le point d’extension « afficher
les suggestions » de n’importe quel éditeur :

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

La mise en cache par IDE relève du consommateur ; la CLI elle-même est
sans état.

## Utiliser les suggestions dans vos preuves {#using-suggestions-in-your-proofs}

Lorsque l’IDE renvoie une liste classée, le flux de travail naturel
consiste à appliquer la première suggestion au corps de preuve ouvert et
à recommencer :

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // suggestion n° 1 : apply succ_pos;
        apply succ_pos
    };
```

Si la suggestion n° 1 ne ferme pas le but, le moteur a travaillé sur
l’état **initial** — réinvoquez `verum proof-draft` sur le nouveau but
produit par la preuve partielle. La plupart des intégrations IDE se
rafraîchissent automatiquement à chaque frappe.

## Composer des moteurs de suggestion personnalisés {#composing-custom-suggestion-engines}

La CLI `verum proof-draft` exécute `DefaultSuggestionEngine`. Les
intégrations bibliothèque et IDE peuvent implémenter et composer des
moteurs `verum_verification::proof_drafting::SuggestionEngine`
supplémentaires — tels qu’un adaptateur de propositions ou un moteur de
recherche floue dans le registre — en fusionnant et reclassant leurs
listes de `Suggestion` par score avant de les présenter à l’utilisateur.

## Références croisées {#cross-references}

- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — la
  surface de combinateurs sous-jacente à partir de laquelle chaque
  suggestion est construite.
- **[Réparation de preuves](/fr/docs/tooling/proof-repair)** — lorsqu’un
  but a *échoué*, demandez au moteur de réparation des correctifs
  structurés et classés.
- **[Vérification → DSL de tactiques](/fr/docs/verification/tactic-dsl)** —
  la syntaxe de script de preuve dans laquelle les suggestions se
  compilent.
- **[Vérification → preuves](/fr/docs/verification/proofs)** — grammaire
  complète du corps de preuve et modèle d’exécution.

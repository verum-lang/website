---
sidebar_position: 13
title: Réparation de preuves
description: "Documentation Verum : Réparation de preuves."
locale: "fr"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/fr/docs/tooling/proof-repair"
---

# `verum proof-repair` — Suggestions de réparation structurées {#verum-proof-repair-structured-repair-suggestions}

Lorsque le noyau rejette un terme ou que le vérificateur de types échoue sur une
obligation, l’outillage en aval (IDE / REPL / CLI) a besoin de plus qu’un
simple message d’erreur : il lui faut des **suggestions de réparation exploitables**,
classées par vraisemblance, accompagnées d’indices de théorèmes associés, de
liens profonds vers la documentation et de champs structurés adaptés aux
actions de code des IDE.

`verum proof-repair` est l’interface CLI de ce moteur.

## Démarrage rapide {#quick-start}

Une fonction vérifiée illustrant la précondition renforcée que `verum proof-repair` suggère lorsqu’un contrat de soustraction échoue à la vérification :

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

## Modèle mental {#mental-model}

Un échec de preuve ou du noyau est classé selon l’un des neuf **types
d’échec** typés suivants :

| Type | Cause |
|---|---|
| `refine-depth`  | K-Refine rejeté : la compréhension à profondeur stricte ne satisfait pas `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos rejeté : violation de positivité stricte dans un type inductif. |
| `universe`      | K-Univ rejeté : incohérence de niveau d’univers. |
| `fwax-not-prop` | K-FwAx rejeté : le corps d’un axiome de cadre n’est pas dans `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit rejeté : échec de l’aller-retour. |
| `type-mismatch` | Échec de l’unification des types. |
| `unbound-name`  | Référence à un nom non lié. |
| `apply-mismatch`| La signature de la cible d’application ne correspond pas au but. |
| `tactic-open`   | La tactique a renvoyé `Open` — elle n’a pas pu clore l’obligation. |

Pour chaque type d’échec, le moteur émet 1 à 4 **suggestions de réparation** classées.
Chaque suggestion comporte :

- `snippet` — fragment de code prêt à l’emploi (qu’un IDE applique en tant qu’action de code).
- `rationale` — justification en une ligne.
- `applicability` — `machine_applicable` / `maybe_incorrect` /
  `has_placeholders` / `speculative`.
- `score` — vraisemblance dans `[0, 1]`.
- `doc_link` — URI de référence symbolique optionnel (`null` lorsqu’il est omis).

## Sous-commande {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` est répétable. Les champs requis pour chaque type d’échec sont validés
d’emblée et le message d’erreur nomme la clé manquante.

### Schéma des champs par type d’échec {#field-schema-per-kind}

| Type | Clés `--field` requises |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (doit valoir `unit` ou `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Exemples {#examples}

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

:::note{title="URI doc_link symboliques"}
Les chaînes `doc_link` émises par `DefaultRepairEngine` (par exemple
`https://docs.verum.lang/kernel/k-refine`) sont des URI symboliques de référence
aux règles plutôt que des URL web actives sur ce site. Pour la documentation
en ligne des règles du noyau de Verum, consultez
[Vérification → Noyau de confiance](/fr/docs/verification/trusted-kernel).
:::

## Contrat de validation — `verum proof-repair` {#validation-contract}

| Règle | Message d’erreur |
|---|---|
| `--kind` inconnu | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| `--field` requis manquant | `--kind X requires --field <key>=<value>` |
| `--field` mal formé (pas de `=`) | `--field must be 'key=value', got '...'` |
| Clé `--field` vide | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` différent de `plain`/`json` | `--format must be 'plain' or 'json'` |

## Contrat de classement {#ranking-contract}

Les suggestions sont triées par score décroissant ; les égalités sont départagées
selon l’ordre source. Chaque type d’échec produit au moins 1 suggestion afin que
les consommateurs IDE ne reçoivent jamais une liste vide.

## Catalogue des suggestions par type d’échec {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine rejette un raffinement à profondeur stricte lorsque la profondeur modale
du prédicat n’est pas strictement inférieure à la profondeur du type porteur + 1.
La réparation propose :

1. **Réduire la profondeur du prédicat** (score 0.85, `has_placeholders`) —
   le correctif de principe ; reformuler le prédicat pour qu’il satisfasse
   `dp(P) < dp(A) + 1`.
2. **Activer K-Refine-omega** (score 0.45, `speculative`) — lorsque la
   profondeur finie est réellement trop restrictive, demander la règle de
   profondeur à valeurs ordinales via `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos rejette la récursion non strictement positive (Berardi 1998 dérive `False`
de toute occurrence négative).

1. **Repositionner la référence récursive** (score 0.9,
   `has_placeholders`) — déplacer le type récursif vers une position strictement
   positive (à droite de chaque flèche, jamais à l’intérieur d’un argument de type fonction).
2. **Déclarer le type comme coinductif** (score 0.35, `speculative`) — si vous souhaitez
   une autoréférence productive (plutôt que bien fondée), utilisez le mot-clé
   `coinductive` (`type T is coinductive { ... };`) au lieu d’une déclaration
   inductive.

### `universe` {#universe}

K-Univ exige que l’univers source soit ≤ à l’univers attendu.

1. **Ajouter une montée d’univers explicite** (score 0.8) — envelopper dans
   `Lift<T>(_)` ou annoter le type pour incrémenter le niveau d’univers.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx n’admet que des corps d’axiomes de cadre typés `Prop`. Tout autre type
permettrait aux utilisateurs de postuler des fonctions calculables arbitraires.

1. **Reformuler en prédicat à valeurs dans `Prop`**, ou
2. **Utiliser une liaison définitionnelle ordinaire** (`fn`, `const` ou `type`)
   à la place d’une déclaration `axiom` si vous souhaitez une définition
   calculable. (Note : l’extrait de commentaire brut émis par
   `DefaultRepairEngine` emploie `@def` comme abréviation informelle ; Verum
   ne possède pas d’attribut `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit garantissent l’identité d’aller-retour α ⊣ ε.

1. **Vérifier l’identité d’aller-retour** (score 0.7) — vérifier
   `alpha_of(epsilon(α)) ≡ α` (ou l’identité duale côté co-unité) à une
   équivalence de jauge près.

### `type-mismatch` {#type-mismatch}

Le type inféré et le type attendu diffèrent.

1. **Ajouter une conversion / coercition explicite** (score 0.75) ou corriger
   le terme englobant.

### `unbound-name` {#unbound-name}

L’identifiant cité ne se résout pas dans la portée courante.

1. **Ajouter un `mount`** (score 0.8) — `mount <module>.{name};`.
2. **Interroger `verum proof-draft`** (score 0.5, `speculative`) pour obtenir
   des candidats de lemmes/tactiques classés à l’aide de
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (note : l’extrait de commentaire brut émis par `DefaultRepairEngine` affiche
   une indication factice `verum proof-draft --suggest`, qui n’est pas une
   option CLI valide ; consultez
   [Ébauche de preuves](/fr/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

La conclusion du lemme appliqué ne s’unifie pas avec le but courant.

1. **Instancier le lemme avec des arguments explicites** (score 0.78,
   `has_placeholders`) — voir `apply X with [a, b]`.
2. **Se rabattre sur `apply auto;`** (score 0.35, `maybe_incorrect`) — la
   recherche par portefeuille SMT peut décharger le but automatiquement.

### `tactic-open` {#tactic-open}

La tactique n’a pas pu clore le but ; enchaînez des alternatives ou passez à
une preuve manuelle.

1. **Enchaîner une stratégie plus stricte** (score 0.55, `speculative`) —
   `apply <tactic> || apply auto || apply lia`.

## Intégration IDE typique {#typical-ide-integration}

```bash
# Lorsqu’une exécution verify échoue sur un rejet d’une règle du noyau, l’IDE
# appelle la commande avec les données d’échec structurées et affiche les
# meilleures suggestions comme actions de code.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Chaque suggestion porte un champ `doc_link` (`null` ou un URI symbolique de
référence à une règle) aux côtés de `snippet`, `rationale`, `applicability`
et `score` pour le rendu des actions de code dans l’IDE.

## Composition de moteurs de réparation personnalisés {#composing-custom-repair-engines}

Des moteurs locaux au projet se branchent aux côtés du catalogue par défaut —
adaptateurs de réparation par LLM, adaptateurs sensibles au corpus MSFS, catalogues
de raccourcis locaux au projet. L’interface CLI reste identique ; les suggestions
fusionnées sont reclassées par score, les égalités étant départagées selon
l’ordre source.

## Périmètre d’invocation {#future-integration}

`verum proof-repair` accepte explicitement `--kind` et des entrées
structurées `--field key=value` en ligne de commande et émet des suggestions
de réparation classées en texte brut ou en JSON versionné
(`schema_version: 1`). Les intégrations IDE et les scripts d’automatisation
invoquent directement la commande à partir des métadonnées d’échec extraites
des diagnostics du compilateur ou de la vérification, plutôt que via une
projection automatique en ligne dans `verum verify`.

## Références croisées {#cross-references}

- **[Vérification → Contre-exemples](/fr/docs/verification/counterexamples)**
  — lorsque le solveur SMT renvoie SAT, le modèle constitue le détail de l’échec ;
  ce moteur de réparation en est le complément *constructif*.
- **[Catalogue des tactiques](/fr/docs/tooling/tactic-catalogue)** — de nombreux
  fragments de réparation citent un appel de tactique (`apply auto;`,
  `mount X;`) ; le catalogue est la source de vérité pour la forme des tactiques.
- **[Référence → Glossaire](/fr/docs/reference/glossary)** —
  renvois vers les descriptions des codes d’erreur.

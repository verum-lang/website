---
sidebar_position: 11
title: Catalogue des tactiques
description: "Documentation Verum : Catalogue des tactiques."
locale: "fr"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/fr/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Catalogue industriel des combinateurs de tactiques {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Cette page constitue la référence complète du système de tactiques de Verum —
rédigée pour un développeur qui n’a jamais prouvé de théorème auparavant.
Nous partons des principes fondamentaux (qu’est-ce *qu’une* tactique ? pourquoi en
avons-nous besoin ?), construisons le modèle mental de la pile de buts, puis
explorons les 15 combinateurs canoniques et leurs lois algébriques.

À l’issue de cette lecture, vous saurez :

- Ce qu’est un but de preuve et comment Verum le représente.
- Pourquoi les preuves sont construites une tactique à la fois, le noyau
  vérifiant chaque étape.
- Les 15 combinateurs canoniques qui se composent pour former n’importe quelle
  preuve Verum.
- Les 12 lois algébriques utilisées par le simplificateur de preuves pour
  canoniser les expressions de tactiques.
- Comment `verum tactic list / explain / laws` expose le catalogue par
  programmation.

Si vous connaissez déjà Coq / Lean / Isabelle, passez directement à
**[Les 15 combinateurs canoniques](#the-15-canonical-combinators)**.
Si vous n’avez jamais écrit de preuve, commencez ici.

---

## Démarrage rapide {#quick-start}

Déchargez deux théorèmes d’identité algébrique avec `proof by auto` dans le même
module qu’une fonction exécutable `fn main()` :

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Qu’est-ce qu’une tactique ? {#what-is-a-tactic}

Un **théorème** est une affirmation : « pour tout entier `x`, si `x > 0` alors
`succ(x) > 0` ». Une **preuve** est la construction qui justifie cette
affirmation.

Dans un langage de programmation dépourvu de prise en charge des preuves,
l’affirmation n’est qu’un commentaire. Dans Verum, vous écrivez le théorème aux
côtés de sa preuve, et le **noyau** — le petit cœur de confiance de Verum —
n’accepte la preuve que si chaque étape d’inférence est valide. Une fois que le
noyau l’accepte, le théorème fait partie du corpus pour toujours et aucune
modification future ne peut l’affaiblir.

Mais comment *construire* la preuve ? Vous pourriez écrire le terme de preuve
entier à la main — chaque liaison de variable, chaque montée de type, chaque
invocation de règle du noyau. Pour un théorème d’une ligne, c’est envisageable ;
pour un vrai corpus, c’est impossible à écrire. Un théorème Verum typique
produit des dizaines d’applications de règles du noyau en coulisses.

Une **tactique** est une petite instruction qui dit : « exécute cette étape de
preuve sur le but courant ». Exemples :

- `intro` — « si le but est `forall x. P(x)`, introduis `x` et réduis le but à
  `P(x)` ».
- `apply succ_pos` — « le lemme `succ_pos` prouve quelque chose dont la
  conclusion correspond à mon but ; utilise-le ».
- `auto` — « essaie l’automatisation standard : simplification, réflexivité,
  procédures de décision, etc. ».

Vous écrivez les preuves comme des **séquences de tactiques**. Le noyau parcourt
chaque tactique, vérifie son effet, et soit accepte (le but est déchargé), soit
rejette (une erreur vous indique ce qui s’est mal passé). Vous ne construisez
jamais de termes du noyau directement — les tactiques s’en chargent pour vous.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // introduit x et l’hypothèse x > 0
        apply add_pos_pos        // succ(x) = x + 1 ; les deux termes sont positifs
        auto                     // décharge les éventuels buts triviaux restants
    };
```

Trois tactiques → un théorème accepté par le noyau. Pas un seul terme brut du
noyau en vue.

---

## Le modèle de pile de buts {#the-goal-stack-model}

Lorsque le noyau commence la vérification d’une preuve, il vous présente un
**but** : le théorème que vous cherchez à prouver (la clause `ensures` combinée
au contexte local — variables, hypothèses, lemmes dans la portée).

Chaque tactique effectue l’une des trois actions suivantes :

1. **Clôt le but** — le noyau marque la preuve comme achevée pour ce but. Plus
   rien à faire.
2. **Remplace le but par un but plus petit** — par exemple `intro` sur `P -> Q`
   réduit le but à `Q` (en déplaçant `P` dans le contexte d’hypothèses).
3. **Scinde le but en plusieurs buts** — par exemple `split` sur `A ∧ B` produit
   deux buts : `A` et `B`. Chacun doit être déchargé séparément.

À tout instant, votre état de preuve est donc une **pile de buts ouverts**.
Le corps de preuve doit se terminer avec la pile vide. Si une tactique clôt un
des trois buts, il vous en reste deux ; la tactique suivante opère sur le sommet
de la pile.

C’est le fondement des **combinateurs de focalisation** ci-dessous
(`all_goals`, `index_focus`, `named_focus`, `per_goal_split`) : ils vous
permettent d’orienter l’attention sur toute la pile de buts ouverts plutôt que
sur le seul sommet.

---

## Que signifie « vérifié par le noyau » ? {#what-does-kernel-checked-mean}

Verum suit le **principe LCF** : seul un petit cœur (le noyau de confiance) est
digne de confiance pour construire des termes de preuve. Toute tactique, aussi
ingénieuse soit-elle, finit par émettre une application de règle du noyau que le
noyau vérifie. Si le noyau la rejette, la tactique échoue — il est impossible
d’enregistrer une preuve erronée.

Cela signifie que :

- Une tactique définie par l’utilisateur contenant un bogue peut échouer
  bruyamment, mais ne peut pas produire un théorème faux.
- Une étape de preuve générée par LLM (voir **[Protocole de tactiques
  LLM](/fr/docs/tooling/llm-tactic)**) est revérifiée par le noyau ; les
  hallucinations d’un LLM ne peuvent pas polluer le corpus.
- Une automatisation mal configurée (`auto` renvoyant un mauvais terme) est
  interceptée à la frontière, et non après validation de la preuve.

Le noyau est petit (un ensemble fixe de règles d’inférence — 17 règles de typage
et de conversion dans le vérificateur natif portable `proof_checker`, 25 règles
auditées exposées par `verum audit --kernel-rules`, et 38 variantes typées dans
`verum_kernel::proof_tree::KernelRule` ; voir **[Noyau de
confiance](/fr/docs/verification/trusted-kernel)**). Tout ce que vous lisez sur
cette page se situe **en dehors** du noyau : tactiques, combinateurs,
simplificateurs, recherche de preuves. Le noyau ne se soucie pas de la tactique
qui a produit un terme ; il vérifie uniquement que ce terme est bien formé.
Cette séparation est ce qui rend la frontière de confiance de Verum aussi
stricte.

---

## Pourquoi des combinateurs ? {#why-combinators}

Un petit jeu de tactiques traite des buts individuels, mais il faut pouvoir les
composer : « fais ceci, puis cela » ; « essaie ceci et, en cas d’échec, rabats-toi
sur cela » ; « répète ceci jusqu’à ce que le but cesse de changer » ; « fais ceci
sur chaque but restant ». Ces compositions sont les **combinateurs**.

Verum fournit exactement 15 combinateurs canoniques parce qu’ils couvrent chaque
schéma de composition sans chevauchement ni lacune :

| Besoin | Combinateur |
|---|---|
| exécuter deux tactiques dans l’ordre | `seq` (`a ; b`) |
| essayer `a` ; en cas d’échec, essayer `b` | `orelse` (`a \|\| b`) |
| essayer plusieurs alternatives, garder la première qui fonctionne | `first_of` (`first { … }`) |
| exécuter une tactique jusqu’à un point fixe | `repeat` |
| idem mais borné par un compteur | `repeat_n` |
| essayer une tactique ; ne rien faire si elle échoue | `try` |
| s’engager à clore entièrement le but | `solve` |
| une tactique qui réussit toujours sans rien faire | `skip` |
| une tactique qui échoue toujours | `fail` |
| exécuter une tactique sur chaque but ouvert | `all_goals` |
| se focaliser sur le i-ième but ouvert | `index_focus` |
| se focaliser sur un but par étiquette | `named_focus` |
| répartir les branches un à un sur les buts ouverts | `per_goal_split` |
| introduire un fait intermédiaire en chaînage avant | `have` |
| appliquer un lemme avec des arguments explicites | `apply_with` |

Ensemble, ils forment une algèbre petite et complète. Le simplificateur de
preuves utilise les lois algébriques ci-dessous pour canoniser les expressions
de tactiques avant que le noyau ne les voie — `skip ; t` devient `t`,
`(t || u) || v` devient `t || (u || v)`, et ainsi de suite.

---

## Exemple complet pas à pas {#end-to-end-worked-example}

Prouvons un théorème à partir de zéro en n’utilisant que les combinateurs
canoniques.

L’affirmation : **pour tout entier x, si x est positif, alors x + 1 est
également positif**.

```verum
mount core.proof.tactics.*;          // importe les tactiques standard dans la portée

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Étape 1 : introduit l’hypothèse `x > 0` dans le contexte
        // local sous le nom d’hypothèse `h`.
        intro h

        // Étape 2 : réécrit le but par arithmétique simple.
        // `linarith` est une procédure de décision pour l’arithmétique
        // linéaire sur les entiers — elle voit `h : x > 0` et prouve
        // `x + 1 > 0`.
        linarith
    };
```

Deux tactiques. Le noyau les déroule :

- `intro h` — voit `forall x. x > 0 -> x + 1 > 0` (le but élaboré) ; introduit
  `x` et lie `x > 0` comme `h` ; nouveau but : `x + 1 > 0`.
- `linarith` — voit le but `x + 1 > 0` avec `h : x > 0` dans la portée ;
  exécute la procédure de décision d’arithmétique linéaire ; produit une preuve
  close ; la pile de buts est désormais vide.

Preuve achevée. Le noyau émet le certificat, le hachage de fermeture est
enregistré (voir **[Cache incrémental](/fr/docs/tooling/incremental-cache)**), et
le théorème intègre définitivement le corpus.

Si vous écrivez une tactique erronée — par exemple `apply some_nonsense_lemma` —
le noyau produit un rejet structuré vous indiquant quelle étape a échoué et
pourquoi. Consultez **[Réparation de preuves](/fr/docs/tooling/proof-repair)**
pour découvrir le moteur de suggestions structurées qui transforme ces rejets en
correctifs exploitables.

---

## Les 15 combinateurs canoniques {#the-15-canonical-combinators}

Le catalogue constitue la **source de vérité unique** du système de tactiques de
Verum. La complétion IDE, le générateur de documentation, le simplificateur de
preuves et le verrouillage de forme en CI lisent tous depuis ce catalogue. La
sous-commande `verum tactic` l’expose par programmation.

### Catégories {#categories}

Les 15 combinateurs se regroupent en 5 catégories conceptuelles :

| Catégorie | Membres | Rôle |
|---|---|---|
| **identity** | `skip`, `fail` | Éléments neutres pour `seq` / `orelse` (neutralité algébrique). |
| **composition** | `seq`, `orelse`, `first_of` | Combiner plusieurs tactiques en une seule. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Contrôler le flux d’évaluation (boucles, échec doux, garde de décharge totale). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Orienter l’attention sur la pile de buts ouverts. |
| **forward** | `have`, `apply_with` | Chaînage avant dans le style Lean / SSReflect. |

`verum tactic list --category <C>` filtre par catégorie ; `verum
tactic explain <name>` affiche la documentation complète d’un combinateur donné.

### Identité {#identity}

#### `skip` {#skip}

Tactique identité. Réussit toujours et laisse l’état de preuve inchangé.
Élément neutre de `seq` : `skip ; t ≡ t ≡ t ; skip`.

Vous n’écririez jamais `skip` isolément, mais il est structurellement indispensable
dans les combinateurs conditionnels :

```verum
if has_hypothesis(h) { intro } else { skip }
```

Si `h` est dans la portée, `intro` s’exécute ; sinon la conditionnelle
se réduit à une opération neutre.

#### `fail` {#fail}

Tactique toujours en échec. Élément neutre de `orelse` : `fail || t ≡ t`.
Contraint l’utilisateur à fournir une branche qui réussit dans les chaînes où
tomber sur « ne rien faire » constituerait un bogue :

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      DOIT clore le but ; aucun repli.
```

### Composition {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Composition séquentielle : exécute `t1`, puis exécute `t2` sur chaque sous-but
résultant. Associative ; le simplificateur canonise vers une associativité à
droite.

```verum
intro ; split ; auto
```

Cela exécute `intro`, puis sur chaque but ouvert exécute `split`, puis sur
chaque but résultant exécute `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Choix : essaie `primary` ; en cas d’échec, essaie `fallback`. Le premier succès
l’emporte. Très utilisé dans les chaînes de répartition :

```verum
ring || nlinarith
```

`ring` est rapide mais ne traite que les identités d’anneau ; `nlinarith` est
plus lent mais plus général. Essayez d’abord `ring` ; en cas d’échec, rabattez-vous
sur `nlinarith`.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Choix au premier succès sur une liste. Équivalent à des `orelse` imbriqués mais
plus lisible à partir de trois alternatives. La forme singleton se réduit :
`first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Accepte également la forme en liste avec virgules :
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Contrôle {#control}

#### `repeat` {#repeat}

Répétition non bornée. S’arrête au point fixe ou lorsque le corps échoue / ne
progresse plus. La terminaison est garantie par le détecteur de « but inchangé »
du gestionnaire d’état de preuve — toute tactique qui ne fait pas avancer l’état
interrompt la boucle.

```text
repeat { simp ; rewrite_with(assoc) }
```

Cela continue de simplifier et de réécrire jusqu’à stabilisation du terme.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Répétition bornée ; exécute `body` au plus `count` fois. Deux raccourcis
algébriques exploités par le simplificateur :

- `repeat_n(0, t) ≡ skip` — zéro itération ne peut effectuer aucun travail et
  se réduit donc à `skip`.
- `repeat_n(1, t) ≡ t` — une unique itération n’est que le corps ; le surcoût de
  boucle n’est observable qu’à partir de `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Échec doux. Exécute `body` ; en cas d’échec, l’état de preuve demeure inchangé
et `try` réussit tout de même. Se désucrerise en `t || skip`.

```verum
try { norm_num } ; auto
```

Exécute `norm_num` s’il s’applique ; sinon laisse l’état intact et poursuit.
Utile comme préfixe optionnel.

#### `solve` (`solve { t }`) {#solve-solve-t}

**Garde de décharge totale.** Exécute `body` ; si le moindre but reste ouvert,
ÉCHOUE l’ensemble de la tactique. C’est le contrat le plus strict qu’un
combinateur puisse déclarer : il s’engage à clore intégralement le but ciblé.

```verum
solve { intro ; auto }   // s’engage à clore entièrement le but
```

Loi algébrique : `solve { skip } ≡ fail` dès lors que des buts restent ouverts.
Utilisez `solve` aux feuilles de preuve où vous attendez une décharge totale —
si votre « automatisation » laisse un but ouvert par erreur, `solve` le met en
évidence au lieu de laisser la preuve réussir silencieusement à moitié.


### Focalisation {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Applique `body` à chaque but ouvert indépendamment. Échoue si `body` échoue sur
l’un des buts. Souvent associée aux tactiques de branchement :

```verum
split ; all_goals { auto }
```

Après que `split` a produit deux buts (`A` et `B`), `all_goals { auto }`
exécute `auto` sur chacun.

`all_goals { skip } ≡ skip` — appliquer `skip` à chaque but équivaut
opérationnellement à ne rien faire.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Se focalise sur le `i`-ième but (indexé à partir de 1). Exécute `body` sur ce
but uniquement ; les autres buts sont conservés pour plus tard.

```text
split ; 1: { auto } ; 2: { ring }
```

Après que `split` a produit deux buts, exécute `auto` sur le premier et `ring`
sur le second.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Se focalise sur le but étiqueté `label`. Les étiquettes de buts proviennent des
introductions `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Lorsque `destruct h` produit deux buts nommés (`left` et `right`), chaque
gestionnaire ne s’exécute que sur sa branche étiquetée.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Répartit les branches un à un sur les buts ouverts. Échoue si le nombre de
buts diffère du nombre de branches — cette correspondance stricte est
intentionnelle : ignorer silencieusement une branche lorsque le nombre de buts
est inférieur aux attentes masque des erreurs de logique.

```verum
split ; [ auto ; ring ]
```

La première branche traite le premier but, la seconde branche traite le second.
Si `split` a produit trois buts au lieu de deux, la tactique échoue
immédiatement.

### Chaînage avant {#forward}

Les combinateurs de chaînage avant introduisent des faits intermédiaires que la
suite de la preuve peut citer par nom. Cela contraste avec le chaînage arrière
(`intro` / `apply`), qui procède à rebours depuis le but.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Introduction d’hypothèse en chaînage avant. Prouve `T` via `proof`, la lie sous
le nom `h`, et poursuit avec le but initial.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Ensuite, `h` est une hypothèse que vous pouvez citer plus loin dans la preuve.
Échoue si `proof` ne décharge pas `T` — le nom lié n’entre dans la portée qu’en
cas de succès.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Application de lemme avec instanciation explicite. Utilisée lorsque l’inférence
de types ne parvient pas à choisir le bon témoin. Les arguments sont substitués
dans les variables de type du lemme selon l’ordre de déclaration ; une arité
discordante échoue immédiatement.

```text
apply add_comm with [a, b]
```

Équivalent dans l’esprit à `apply add_comm; instantiate(a); instantiate(b)`,
mais sur une seule ligne.

---

## Les 12 lois algébriques {#the-12-algebraic-laws}

Le simplificateur de preuves exploite ces identités pour canoniser les
expressions de tactiques avant l’évaluation. Les connaître est utile lorsque
vous lisez ou déboguez un terme de preuve — il se peut que le simplificateur
ait réécrit ce que vous avez écrit.

| Loi | Énoncé |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Chaque loi est rattachée aux combinateurs qui y participent dans le schéma
JSON ci-dessous.

:::note{title="Ce que signifie « être vérifiée » pour ces lois"}
Huit des douze lois disposent d’un prédicat dédié
(`check_andthen_left_identity` et ses équivalents dans
`crates/verum_smt/src/tactic_laws.rs`) qui les décide par égalité structurelle
d’arbres de combinateurs ; les quatre autres sont exercées via `normalize()`.
Une suite de tests unitaires les couvre sur les tactiques primitives, et deux
d’entre eux verrouillent l’inventaire lui-même — vérifiant que
`SIMPLIFIER_APPLIES` comporte exactement douze entrées et que chaque loi du
catalogue y figure — afin qu’une loi ne puisse pas devenir discrètement purement
documentaire.

Elles sont vérifiées en tant **qu’identités de règles de réécriture sur
l’algèbre des combinateurs**, le niveau auquel le simplificateur les consomme.
Elles ne sont pas vérifiées formellement par machine comme des équivalences
sémantiques sur des états de preuve : les combinateurs de tactiques ne
disposent pas aujourd’hui d’un corpus de preuves côté Verum, et
`core/proof/tactics/` ne contient aucun `theorem`.
:::

---

## Interface CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Affiche chaque combinateur du catalogue canonique accompagné d’un résumé de
sémantique en une ligne. La sortie JSON fournit un schéma stable :

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Sans `--category`, `count` vaut toujours 15. Avec `--category <C>`, `count` est
la cardinalité de cette catégorie. La somme des cinq catégories vaut 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Documentation complète d’un combinateur donné : signature, sémantique, exemple,
lois algébriques auxquelles ce combinateur participe (avec rendu `lhs ≡ rhs` et
justification), ainsi qu’un `doc_anchor` stable utilisé par le générateur de
documentation.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Un nom inconnu entraîne une sortie non nulle :

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

Les 12 lois algébriques canoniques sous forme de liste structurée. Toute loi
référencée depuis une entrée de combinateur DOIT figurer dans cet inventaire —
le catalogue est la source de vérité unique tant pour le générateur de
documentation que pour le simplificateur de preuves.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Arborescence d’importation de la bibliothèque standard {#standard-library-mount-tree}

La bibliothèque standard de Verum fournit huit modules thématiques sous
`core.proof.tactics`. Chaque module exporte des déclarations `tactic` qui
enveloppent les combinateurs canoniques sous des noms propres au domaine :

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Une importation globale met toute la bibliothèque dans la portée :

```verum
mount core.proof.tactics.*;
```

Pour chaque tactique enveloppée, le combinateur sous-jacent est documenté sur
cette page ; pour les enveloppes elles-mêmes, consultez la référence par module
sous **[Référence → Tactiques](/fr/docs/reference/tactics)**.

---

## Composer vos propres combinateurs {#composing-your-own-combinators}

Les tactiques définies par l’utilisateur avec `tactic` sont de première classe —
elles peuvent prendre d’autres tactiques en argument et appeler n’importe quel
combinateur du catalogue :

```verum
// Raccourci propre au domaine : essaie ring, puis linarith, puis auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Variante « résoudre ou échouer » de auto.
tactic auto_solve() {
    solve { auto }
}

// Applique un lemme avec jusqu’à deux arguments inférés.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Le simplificateur applique les 12 lois algébriques à toute expression de
tactique avant l’exécution, de sorte que `algebra_try() ; skip` se réduit
automatiquement à `algebra_try()`.

---

## Utilisation en CI {#ci-usage}

Verrouiller la forme du catalogue constitue le garde-fou CI standard :

```bash
# Bloque tout futur commit qui ajouterait ou retirerait un combinateur sans
# mettre à jour le reste de la chaîne d’outils.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Cela intercepte toute classe de bogues où une interface de tactiques évolue sans
que les pipelines du simplificateur ou de documentation soient mis à jour en
conséquence.

---

## Résumé du modèle mental {#mental-model-summary}

- Une **tactique** est une petite instruction correspondant à une étape de preuve.
- Un **corps de preuve** est une séquence de tactiques qui réduit la pile de
  buts ouverts jusqu’à la vider.
- Le **noyau** vérifie chaque étape ; les tactiques situées hors du noyau ne
  peuvent pas construire de théorèmes faux.
- Un **combinateur** compose des tactiques : séquencement, choix, itération,
  focalisation, chaînage avant.
- Verum fournit 15 combinateurs canoniques et 12 lois algébriques, tous exposés
  via `verum tactic`.
- Le catalogue est la source de vérité unique — IDE / documentation /
  simplificateur / CI lisent tous depuis ce catalogue.

---

## Références croisées {#cross-references}

- **[Vérification → DSL de tactiques](/fr/docs/verification/tactic-dsl)** —
  syntaxe de surface et sémantique au niveau macro pour *écrire* des tactiques
  personnalisées.
- **[Vérification → Preuves](/fr/docs/verification/proofs)** — la grammaire des
  corps de preuve et la façon dont les tactiques s’articulent avec le noyau.
- **[Référence → Tactiques](/fr/docs/reference/tactics)** — référence complète
  par tactique pour chaque `tactic` dans `core.proof.tactics.*`.
- **[Générateur d’auto-articles](/fr/docs/tooling/auto-paper)** — utilise le
  champ `doc_anchor` pour produire des hyperliens inter-formats stables.
- **[Ébauche de preuves](/fr/docs/tooling/proof-drafting)** — lorsque vous êtes
  bloqué sur un but, demandez au moteur de suggestions quelle tactique appliquer
  ensuite.
- **[Réparation de preuves](/fr/docs/tooling/proof-repair)** — lorsque le noyau
  rejette une tactique, demandez au moteur de réparation des correctifs
  structurés classés.
- **[Protocole de tactiques LLM](/fr/docs/tooling/llm-tactic)** — la boucle
  de style LCF à échec fermé qui permet aux LLM de proposer des tactiques sans
  compromettre la frontière de confiance du noyau.
- **[Cache incrémental](/fr/docs/tooling/incremental-cache)** — une fois qu’une
  preuve est acceptée, son hachage de fermeture est mis en cache afin que les
  exécutions suivantes évitent la revérification par le noyau.

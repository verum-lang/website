---
sidebar_position: 30
title: "Portes de sûreté dans la validation de preuves"
description: "Documentation Verum : portes de sûreté dans la validation de preuves."
locale: "fr"
canonicalId: "verification/soundness-gates"
canonicalSha256: "bfb88f99ed2ab752"
slug: "/fr/docs/verification/soundness-gates"
---

# Portes de sûreté dans la validation de preuves {#soundness-gates-in-proof-validation}

Le validateur de preuves (`verum_verification::proof_validator`) se place
entre les termes de preuve fournis par l’utilisateur et le noyau. Son rôle
est de transformer chaque chemin « faire confiance à l’utilisateur » en
une porte de vérification explicite qui soit accepte une preuve pour une
raison réelle, soit la rejette avec un diagnostic. Cette page énumère les
portes de sûreté qui protègent chaque règle de preuve, ce qui se produit
lorsque la porte se déclenche et comment étendre cet ensemble de portes
lors de l’ajout d’une nouvelle règle.

:::note{title="Deux couches de portes distinctes"}
Les portes documentées ici sont les **portes de `proof_validator`** — le
vérificateur d’arbres de preuve de haut niveau qui élabore les tactiques
écrites par l’utilisateur et les preuves structurées en termes
vérifiables par le noyau.

Il existe une **seconde** couche de portes de sûreté à l’intérieur même du
noyau de confiance (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`) : η-complétude,
vérification stricte du débordement d’univers, `whnf` borné par carburant,
vérification que chaque type revendiqué est lui-même bien typé comme un
univers, contrôle `Neutral::NStuck` rejetant l’application de
non-fonctions, et contrat d’accord unanime imposé par la
[vérification différentielle à trois noyaux](../architecture/three-kernel-differential.md).
Un bogue dans l’une ou l’autre couche est intercepté indépendamment — les
deux couches réalisent ensemble la chaîne complète de sûreté.
:::

La règle architecturale commune à toutes les portes est la même : **le
validateur ne fait jamais progresser l’état à partir d’un terme de preuve
à moins que ce terme ne corresponde structurellement au but qu’il prétend
décharger**. La similarité syntaxique n’est pas une preuve de propriété
mathématique ; une forme partagée sous un mauvais opérateur n’est pas une
égalité.

## Démarrage rapide {#quick-start}

Exécutez un classificateur de variantes vérifié par contrat qui satisfait les portes de sûreté et de non-vacuité de Verum :

```verum
/// Exhaustive variant check paired with a non-vacuous contract accepted by every soundness gate.
type GateOutcome is Pass(Int) | Reject(Text);

fn evaluate_score(score: Int) -> GateOutcome
    requires score >= 0 && score <= 100
{
    if score >= 80 {
        GateOutcome.Pass(score)
    } else {
        GateOutcome.Reject("below threshold")
    }
}

fn main() {
    let res = evaluate_score(92);
    assert(res is GateOutcome.Pass(92));
    print("soundness-gates passed with score 92");
}
```

## Catalogue des portes {#catalogue-of-gates}

### `apply` — règles d’inférence définies par l’utilisateur {#apply-user-defined-inference-rules}

Chemin : `validate_apply` → `apply_inference_rule` → branche générique.

La branche générique passe par `lookup_registered_rule`, qui lit
`self.inference_rules` alimenté via
`register_inference_rule(name, premises, conclusion)`. Il n’y a **aucun
repli** vers « faire confiance à l’utilisateur » lorsque le nom de la
règle est inconnu : la porte renvoie
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
avec un indice pointant vers `register_inference_rule` comme remède.

La vérification d’arité s’effectue à la même porte : l’utilisateur doit
fournir exactement le nombre de prémisses déclaré par le schéma de la
règle, sinon `"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — règles de quantificateurs {#forallelim-existsintro-quantifier-rules}

Chemin : `apply_inference_rule` → branches `"forall_elim" | "univ_elim"` et
`"exists_intro" | "exist_intro"`.

La porte `forall_elim` exige que `premises[0]` soit syntaxiquement
`ExprKind::Forall { .. }`. La porte `exists_intro` exige que la
conclusion attendue soit syntaxiquement `ExprKind::Exists { .. }`. Sans ces
portes, les deux règles acceptaient n’importe quelle prémisse avec
n’importe quelle conclusion attendue, reproduisant la faille de sûreté de
la branche générique.

L’unification complète d’ordre supérieur (vérifier que
expected = body[x := t] pour un certain t) fait l’objet d’un suivi séparé ;
les portes de forme actuelles interceptent l’erreur courante consistant à
appliquer ces règles à des termes non quantifiés.

### `Hypothesis { id, formula }` — référencer une hypothèse {#hypothesis-id-formula-referencing-a-hypothesis}

Chemin : `validate_hypothesis`.

Trois portes se déclenchent :

1. **Cohérence** : `formula == expected` (la formule de l’utilisateur
   correspond à l’énoncé).
2. **Référence** : `h{id}` est dans la portée.
3. **Contenu** : l’hypothèse en `h{id}` porte effectivement `formula` comme
   proposition. Sans cette porte, une hypothèse `h0 : P` pouvait être
   réétiquetée par l’utilisateur comme prouvant `Q` dès que
   `Q == expected` syntaxiquement.

Une discordance sur (3) renvoie
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — substitution par égalité {#rewrite-hypothesis-substitution-via-equality}

Chemin : `try_rewrite` dans `proof_search` (prenant `target: Option<&Text>`
pour gérer à la fois les réécritures de but et d’hypothèse).

L’hypothèse nommée est résolue via `find_hypothesis_index`. L’hypothèse
résolue doit structurellement être un `Binary { op: Eq, .. }` ; sinon, la
porte renvoie `"rewrite: hypothesis '<name>' is not an equality"`. Il n’y
a aucun repli consistant à parcourir les hypothèses pour trouver la
première égalité sans tenir compte du nom — le choix d’hypothèse de
l’utilisateur est respecté, y compris pour le diagnostic lorsque ce choix
est erroné.

Le parcours récursif `try_rewrite_once` couvre l’ensemble des formes
d’`ExprKind` — `Call`, `MethodCall`, `Field`, `TupleIndex`, `Index`,
`Tuple`, `Array`, `Cast`, `Pipeline`, `NullCoalesce`, `Try` — afin que
l’appariement de sous-termes atteigne les appels de fonction et les
littéraux structurés, et pas uniquement les arbres arithmétiques ou
booléens.

### `Exact { term }` — décharge par exhibition {#exact-term-discharging-by-exhibition}

Chemin : `apply_exact` (tactic_evaluation).

Décharge le but uniquement lorsque le terme satisfait l’une des conditions
suivantes :

1. Un `Path` dont le nom se résout vers une hypothèse dont la proposition
   est structurellement égale au but — la forme canonique `exact h`.
2. L’expression du but elle-même, par égalité structurelle (couvre le
   littéral `true ⊢ true`, les égalités réflexives et la ré-énonciation à
   l’identique du but).

Tout autre cas renvoie `TacticError::Failed` en nommant la forme du terme
de preuve et le but qu’il n’a pas réussi à décharger.

### `Commutativity { left, right }` — équation algébrique {#commutativity-left-right-algebraic-equation}

Chemin : `validate_commutativity` → `is_commutative_pair`.

L’opérateur doit figurer dans une liste blanche d’opérateurs
mathématiquement commutatifs : `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`,
`BitAnd`, `BitOr`, `BitXor`. Tout autre opérateur (notamment `Sub`, `Div`,
`Imply`, `Lt`, `Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`) fait
renvoyer `false` à l’appariement structurel, même lorsque les opérandes
sont syntaxiquement échangés. Sans cette porte, des preuves de
« commutativité » pour `5 - 3 = 3 - 5` étaient acceptées.

La branche `Call` de `is_commutative_pair` renvoie `false`
inconditionnellement — les fonctions arbitraires définies par l’utilisateur
ne sont pas supposées commutatives par le validateur. L’enregistrement de
fonctions commutatives spécifiques est une extension future.

### `QuickExplain { unsat_core, explanation }` — conclusion d’un noyau insatisfiable {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Chemin : `validate_quick_explain`.

Sémantique de `QuickExplain` : la conjonction de `unsat_core` est
insatisfiable, donc la règle conclut `false`. La conclusion doit être le
littéral `false`, quelle que soit la taille du noyau. La porte vérifie
uniformément `expr_eq(make_false(), expected)` pour les noyaux vides
comme non vides, rejetant toute tentative de revendiquer une proposition
arbitraire à partir d’une liste `unsat_core` non vide. Une discordance
renvoie un diagnostic précisant la taille du noyau et ce que
l’utilisateur a revendiqué.

La sûreté complète du noyau insatisfiable — revérifier la conjonction via
SMT pour confirmer qu’elle est réellement insatisfiable — fait l’objet d’un
suivi séparé.

### `ApplyDef { def_proof, original, name }` — dépliage de définition {#applydef-defproof-original-name-definition-unfolding}

Chemin : `validate_apply_def`.

La sémantique de la règle est « déplier la définition `name` dans `original`
pour obtenir `expected` ». La porte exige que `def_proof.conclusion()`
soit un `Binary { op: Eq, .. }` — la forme d’une égalité définitionnelle
`name == body` — rejetant les preuves dont la conclusion n’est pas une
égalité définitionnelle, qu’elle corresponde ou non à `expected`.

La sûreté complète de `apply-def` — vérifier que
`expected = original[name := body]` — nécessite une mécanique de
substitution et fait l’objet d’un suivi séparé. La porte de forme
intercepte les erreurs d’usage où `def_proof` ne conclut pas du tout une
égalité.

### `SkHack { formula, skolemized }` — forme de prémisse de skolémisation {#skhack-formula-skolemized-skolemization-premise-shape}

Chemin : `validate_sk_hack`.

La skolémisation est la transformation `∃x. P(x) → P(f(free_vars))`.
La porte exige que `formula.kind` soit `ExprKind::Exists { .. }` —
rejetant la skolémisation de formules non existentielles telles que le
littéral `true` ou les expressions arithmétiques même lorsque
`skolemized == expected` coïncide syntaxiquement.

La sûreté complète de la skolémisation — vérifier que
`skolemized = body[x := f(free_vars)]` pour un `f` frais — requiert une
substitution d’ordre supérieur et fait l’objet d’un suivi séparé. La porte
de forme garantit que la formule d’entrée est authentiquement existentielle.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — réécritures de quantificateurs {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Chemin : `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Chaque règle valide un prérequis structurel sur sa formule d’entrée en
plus de `result == expected` :

- **Pull** : `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` exige que l’entrée soit un
  `Binary { left, right, .. }` dont au moins un opérande est un
  quantificateur. Sinon, il n’y a rien à extraire.
- **Push** : `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` exige un quantificateur dont
  le corps est un `Binary { .. }`. Sinon, il n’y a pas de structure interne
  dans laquelle pousser le quantificateur.
- **ElimUnusedVars** : `∀x.P → P` (lorsque x ∉ FV(P)) exige que l’entrée
  soit un quantificateur. Les formules non quantifiées n’ont rien à
  éliminer.

Chaque règle rejette les entrées de forme incompatible (telles que le
littéral `true` ou des termes non quantifiés) avec un diagnostic nommant
la formule qui a échoué au contrôle de forme. Les vérifications complètes
de variables libres et de fraîcheur font l’objet d’un suivi séparé.

### `IffOEq { iff_proof, left, right }` — biconditionnel vers égalité orientée {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Chemin : `validate_iff_oeq`.

Après avoir validé `iff_proof` en interne et vérifié la forme de
l’énoncé `(left = right) == expected`, la porte vérifie que
`iff_proof.conclusion()` est structurellement
`Binary { op: Iff | Eq, left: l, right: r }` où `l == left` et
`r == right`. Cela rejette l’association d’une preuve d’équivalence
valide `P <=> Q` à un énoncé d’égalité sans rapport `A = B`.

La symétrie n’est PAS inférée silencieusement : `B <=> A` ne satisfait pas
un énoncé `A = B` même si l’égalité est commutative, car la porte vérifie
la forme structurelle plutôt que l’équivalence sémantique — une symétrie
explicite doit provenir d’une étape de preuve séparée.

### `Distributivity { formula }` — équation algébrique {#distributivity-formula-algebraic-equation}

Chemin : `validate_distributivity` → `is_distributivity_shape`.

La formule doit correspondre structurellement à l’une des formes canoniques
de distributivité pour l’une des paires d’opérateurs `(outer, inner)`
reconnues :

| Externe  | Interne  | Domaine          |
|----------|----------|------------------|
| `Mul`    | `Add`    | arithmétique     |
| `And`    | `Or`     | logique          |
| `Or`     | `And`    | logique, dual    |
| `BitAnd` | `BitOr`  | bit à bit        |
| `BitOr`  | `BitAnd` | bit à bit, dual  |

Les deux sens sont vérifiés : distributivité à gauche
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` et distributivité à
droite `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`. La
comparaison des sous-expressions utilise `expr_eq`, de sorte que des
sous-expressions arbitraires fonctionnent — la règle est structurelle, et
non littérale. Une formule comme `BoolLit(true)` ne correspond à aucune
forme et est rejetée.

### Conditions des règles de réécriture — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Chemin : `validate_rewrite_rule_application` → pour chaque
`rule.conditions[i]` : `discharge_rewrite_condition`.

Une réécriture conditionnelle (par ex. `safe_div(a, b) → a / b` exigeant
`b ≠ 0`) n’est sûre que lorsque chaque condition instanciée est vérifiée.
La porte accepte exactement quatre formes :

1. Le littéral `true`.
2. L’égalité réflexive `x == x`.
3. La condition correspond à un axiome enregistré.
4. La condition correspond à une hypothèse actuellement dans la portée.

Tout autre cas renvoie
`ValidationError::RewriteError { "unverified condition" }` en nommant la
condition. Il n’y a aucune acceptation silencieuse — sans l’une de ces
correspondances structurelles, la réécriture est rejetée avec un indice de
remédiation pointant vers `register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — traduction des hypothèses {#recheckwithsmt-translating-hypotheses}

Chemin : `recheck_with_smt`.

Chaque hypothèse dans la portée est traduite en une expression SMT via le
traducteur partagé et assertée sur le solveur, préservant la proposition
effective portée par l’hypothèse plutôt que d’asserter un booléen
substitut opaque. Les hypothèses qui ne se traduisent pas proprement sont
ignorées de manière conservatrice (fonctionnant sans cette hypothèse
plutôt que d’asserter une vérité vacuitaire).

### `recheck_with_smt` — suivi des sortes pour les variables libres {#recheckwithsmt-sort-tracking-for-free-variables}

Chemin : `interpolation::quantifier_eliminate`.

Parcourt l’AST de la formule via `collect_typed_variables_from_bool` afin
de recueillir la sorte réelle de chaque variable (`Int`, `Bool`,
`Real`, …). La construction de variables liées utilise
`Dynamic::fresh_const(name, &sort)` afin que le quantificateur existentiel
lie exactement les constantes SMT (correspondant à la fois en nom et en
sorte) qui apparaissent libres dans le corps, évitant toute
quantification vacuitaire entre sortes incompatibles.

## Contexte d’hypothèses {#hypothesis-context}

`HypothesisContext::iter_propositions` parcourt chaque hypothèse dans
chaque portée, offrant au code de vérification de sûreté un moyen en O(n)
de reconnaître qu’une proposition cible est actuellement supposée quel que
soit le nom auquel elle a été liée. Utilisé par
`discharge_rewrite_condition` et par des portes ad hoc ayant besoin de
reconnaître qu’une condition instanciée figure déjà dans le contexte.

## Hypothèses typées `Bool` {#bool-typed-hypotheses}

Le moteur de recherche de preuves porte un registre
`bool_typed_hypotheses: HashSet<Text>` alimenté de l’extérieur. Les
appelants enregistrent une hypothèse comme étant de type `Bool` via
`register_bool_hypothesis(name)`. Lorsque le flux `cases_on h` rencontre
une hypothèse en forme de `Path` dont le nom figure dans cet ensemble, il
se divise en deux sous-buts : l’un portant `hyp == true` et l’autre
portant `hyp == false` comme hypothèses dérivées (et non de simples
littéraux booléens — les égalités relient la branche choisie à la variable
en cours d’analyse).

Le moteur est livré avec un registre vide : il n’existe aucune heuristique
codée en dur du type « ce nom ressemble à un Bool ». Le caractère booléen
provient du contexte de typage de l’appelant.

## Métadonnées des types variantes {#variant-type-metadata}

Un registre unique, `variant_map: HashMap<TypeName, Vec<CtorName>>`
alimenté via `register_variant_type(type_name, ctors)`, pilote plusieurs
portes :

- **Analyse par cas de constructeurs** (`try_cases_on`) : un `Call` dont
  la tête appartient à une variante enregistrée produit un sous-but par
  constructeur enregistré de cette variante.
- **Inférence du type de variable** (`infer_variable_type`) : parcourt le
  but et les hypothèses à la recherche de formes `var == Ctor(...)`,
  recherche `Ctor` dans `variant_map` et renvoie le type parent. Aucune
  heuristique sur les noms, aucun choix par défaut vers « Nat ».
- **Recherche de constructeurs pour l’induction** (`get_type_constructors`) :
  lit les noms des constructeurs depuis le registre ; les métadonnées
  d’arguments récursifs proviennent du registre parallèle
  `variant_recursive_args` alimenté via `register_variant_recursion`.

Le moteur de preuves ne contient aucune connaissance codée en dur des noms
de types de la bibliothèque standard. Chaque décision sensible aux types
variantes passe par les registres.

## Lire un diagnostic de sûreté {#reading-a-soundness-diagnostic}

Lorsqu’une porte se déclenche, le diagnostic comporte suffisamment
d’informations pour localiser l’étape de preuve fautive et le remède.
Formes typiques :

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

Chaque diagnostic indique ce qui a échoué, pourquoi, et l’appel d’API qui
corrige le problème. Le validateur n’émet jamais de générique
« proof failed » — si la tactique de l’utilisateur est erronée, il sait
quelle porte s’est déclenchée.

## Ajouter une nouvelle règle {#adding-a-new-rule}

Lors de l’implémentation de `validate_<new_rule>` :

1. Identifiez la **prémisse structurelle** dont dépend la règle (par ex.
   « la formule doit être une égalité à deux membres », « la prémisse
   doit être quantifiée »).
2. Implémentez cette prémisse comme un prédicat séparé `is_<shape>` afin
   qu’elle puisse être testée indépendamment.
3. La fonction de validation appelle `is_<shape>(args)` en premier ; en
   cas de discordance, elle renvoie `ValidationError::ValidationFailed`
   avec un diagnostic nommant la forme réelle et la forme attendue.
4. Ne renvoyez **jamais** `Ok(expected.clone())` après une passe sans
   effet. La branche générique de `apply_inference_rule` a été la source
   de plusieurs failles de sûreté (voir les suites de régression
   `inference_rule_soundness.rs` et `commutativity_soundness.rs`)
   précisément parce qu’elle prenait ce raccourci.

## Corpus de tests de régression {#regression-test-corpus}

Chaque porte est verrouillée par des tests de régression négatifs qui
construisent des termes de preuve mal formés ou discordants et vérifient
que le validateur les rejette. Le corpus se trouve sous
`crates/verum_verification/tests/` :

- `inference_rule_soundness.rs` — règles inconnues + arité + portes de
  forme des quantificateurs.
- `hypothesis_content_check.rs` — porte de contenu d’hypothèse.
- `rewrite_condition_soundness.rs` — porte de réécriture conditionnelle.
- `recheck_smt_hypothesis_translation.rs` — contexte de revérification SMT.
- `expr_eq_alpha_equivalence.rs` — α-équivalence dans `expr_eq_with_binding`.
- `commutativity_soundness.rs` — liste blanche d’opérateurs commutatifs.
- `exact_tactic_soundness.rs` — vérification structurelle de `exact`.
- `vcgen_errdefer_normal_path.rs` — `errdefer` sans effet sur le chemin normal.
- `iff_oeq_soundness.rs` — lien entre `iff_proof` et la paire revendiquée
  dans `IffOEq`.
- `apply_def_soundness.rs` — porte imposant que `def_proof` conclue une
  égalité dans `ApplyDef`.

Dans l’ensemble du corpus, chaque chemin « pour l’instant, faire simplement
confiance à l’utilisateur » documenté dans le code source dispose d’au
moins un test négatif qui exerce la porte de sûreté.

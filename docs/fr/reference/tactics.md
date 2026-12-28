---
sidebar_position: 10
title: Catalogue des tactiques
description: Toutes les tactiques intégrées — signatures, sémantique et quand utiliser chacune.
locale: "fr"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/fr/docs/reference/tactics"
---

# Catalogue des tactiques {#tactic-catalogue}

Les tactiques sont les verbes du DSL de preuve de Verum. Une tactique transforme un état
de preuve — zéro ou plusieurs buts ouverts, chacun doté d’un contexte d’hypothèses —
en un nouvel état de preuve. Un `proof by T` réussit lorsque `T` réduit
l’état de preuve à zéro but.

Cette page constitue la référence de toutes les tactiques **intégrées**. Pour la syntaxe
du DSL, voir [DSL de preuve](/fr/docs/language/proof-dsl).

Grammaire :

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Démarrage rapide {#quick-start}

Déchargez automatiquement des identités arithmétiques à l’aide de
`proof by auto` dans des déclarations `theorem`, accompagnées d’une
fonction `fn main()` exécutable :

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Tactiques triviales {#trivial-tactics}

### `trivial` {#trivial}

Résout les buts qui sont vrais par définition : `true`, `0 <= 0`,
`forall x: Unit. x == ()`, et les égalités réflexives simples.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Clôt un but s’il correspond **exactement** à l’une des hypothèses courantes.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Clôt n’importe quel but si les hypothèses contiennent une contradiction logique
(par ex. `h: False`, ou `a > b` conjointement avec `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Tactiques d’introduction {#introduction-tactics}

### `intro` {#intro}

Introduit une variable ou une hypothèse à partir du but :

- `forall x: T. P(x)` → `P(x)` avec `x: T` dans le contexte.
- `P -> Q` → le but devient `Q` avec `h: P` dans le contexte.

```text
// But : forall n: Int. n == n
proof {
    intro n;
    // Maintenant : n: Int, but : n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Répète `intro` jusqu’à ce que le but ne soit plus un `forall` ni une
implication. Un coup d’ouverture courant.

### `exact(term)` {#exact-term}

Fournit le terme de preuve exact — utilisé lorsque l’appelant dispose d’un témoin.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Applique un lemme ou une hypothèse. Met en correspondance le but avec la conclusion
du lemme ; les prémisses restantes deviennent de nouveaux sous-buts. Le moteur de tactiques
substitue les mêmes arguments inférés dans la conclusion et dans chaque prémisse.
Seuls les paramètres déclarés du lemme peuvent être inférés ; les noms de fonctions et de prédicats
restent fixes. Les arguments explicites conservent leur structure d’expression et doivent
correspondre à l’arité déclarée. Ils ne peuvent pas être remplacés par d’autres valeurs inférées
pour faire correspondre un but. Les lieurs existentiels ne sont pas des paramètres de lemme
instanciables universellement.

```text
// But : 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Tactiques de simplification {#simplification-tactics}

### `simp` {#simp}

Simplificateur par réécriture. Applique l’ensemble intégré de lemmes de
simplification et les égalités dans la portée jusqu’à atteindre un point fixe.

```text
proof by simp
```

`simp` est la première tactique à essayer pour les identités algébriques, les conteneurs
triviaux et les lemmes de la bibliothèque standard.

Verum ne possède pas de syntaxe d’appel par arguments nommés ; pour fournir des
lemmes supplémentaires à la simplification, utilisez `simp_with([lemma1, lemma2])`.
Le moteur de tactiques refuse `simp at hypothesis` tant qu’il ne peut pas vérifier la
transformation de cette hypothèse particulière ; il ne substitue pas un dépliage
ou une simplification du but à l’opération demandée.

### `unfold(name)` {#unfold-name}

Déplie une définition d’un pas. Utile lorsque `simp` échoue en raison d’une
opacité :

```text
proof {
    unfold is_sorted;          // déplie le prédicat
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Réécrit le but de gauche à droite selon l’égalité donnée (`rewrite` ou son
alias court `rw`). Pour une réécriture de droite à gauche (inverse), placez
`<` avant le terme d’égalité (`rewrite < eq`). Une clause optionnelle `at hyp`
cible une hypothèse lorsque le backend de preuve le prend en charge :

```text
proof {
    rewrite add_comm(a, b);    // remplace `a + b` par `b + a`
    rewrite < add_zero(a);     // sens inverse
    simp
}
```

## Tactiques arithmétiques {#arithmetic-tactics}

### `omega` {#omega}

Procédure de décision pour l’**arithmétique de Presburger** — arithmétique linéaire
sur les entiers avec +, −, multiplication par une constante, <, ≤, =, ≠ et quantificateurs.

Résout :

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

Ne résout **pas** les buts non linéaires (`a * b == b * a` peut échouer,
`a * a >= 0` échoue). Utilisez `ring` pour ceux-là.

### `ring` {#ring}

Décide les égalités dans les anneaux commutatifs — identités polynomiales dans
`Int`, `Float`, `Rational` et les anneaux définis par l’utilisateur.

```verum
proof by ring          // pour (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Comme `ring`, mais sur les corps — autorise la division par un élément non nul. Exige
des hypothèses garantissant que les dénominateurs sont non nuls.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Tactiques structurelles {#structural-tactics}

### `induction(target)` {#induction-target}

Le moteur de tactiques historique prend en charge l’induction sur les entiers signés. Il crée
des obligations en zéro, en `k + 1` pour `k` positif ou nul, et en `k - 1` pour
`k` négatif ou nul. Les préconditions du théorème sont substituées à chaque cible ;
elles ne sont pas accordées pour un prédécesseur sans rapport.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Chaque obligation générée nécessite une branche. Les preuves de branche écrites sont vérifiées
que le but d’origine soit ou non automatiquement décidable. Un `have` doit
être prouvé à partir du contexte réellement généré ; il ne peut pas inventer une hypothèse
d’induction. Les motifs à constructeurs nommés, l’induction structurelle générale, l’induction
forte et l’induction bien fondée exigent des éliminateurs typés vérifiés que ce
moteur ne fournit pas encore, et sont explicitement refusés.

### `cases(target)` {#cases-target}

Une tactique nommée peut diviser un paramètre booléen ou une hypothèse disjonctive.
Les cas structurés utilisent des motifs littéraux sans liaison ou des prédicats explicites.
Ils doivent prouver la couverture des gardes et établir la conclusion d’origine dans
chaque branche. Les motifs à lieurs et à constructeurs exigent des preuves de correspondance
typées distinctes.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Recherche structurelle lourde — tente `intro`, `cases`, `simp`,
`assumption` et un ensemble borné d’applications de lemmes. Idéale lorsque
`auto` n’est pas assez puissant mais que le but reste propositionnel ou
simplement quantifié.

## Automatisation {#automation}

### `auto` {#auto}

Le cheval de bataille. Compose `intros`, `simp`, `assumption`, `omega` et une
recherche bornée parmi les lemmes dans la portée. Valeur par défaut lorsqu’aucune tactique n’est
spécifiée par une fonction `@verify(formal)`.

`auto` ne prend **aucun paramètre** — `tactic auto() { auto }`. Il n’existe aucun
réglage `depth`, `lemmas` ou `timeout` à passer, ni aucune forme d’appel par arguments
nommés dans le langage : `arg_list` dans `grammar/verum.ebnf` est
une liste d’expressions, si bien que `auto(depth = 8)` analyse `depth = 8` comme une
affectation et échoue avec `unbound variable: depth`.

La manière dont la bibliothèque fait varier une tactique consiste en une **tactique distincte**, et non un
sac d’options — `simp()` à côté de `simp_with(lemmas)`, `intro()` à côté de
`intro_as(name)`, `destruct(var)` à côté de `destruct_as(...)`. Pour injecter des
lemmes supplémentaires dans une recherche, nommez-les :

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Transmet le but à la couche SMT — un adaptateur unique ou un portefeuille,
sélectionné par le routeur. Voir
[verification/smt-routing](/fr/docs/verification/smt-routing).

```text
proof by smt
```

`smt` ne prend aucun paramètre non plus — `tactic smt() { smt }`. Le backend,
la logique et le délai d’expiration relèvent de la décision du routeur, et non d’un argument d’appel ; voir
[verification/smt-routing](/fr/docs/verification/smt-routing) pour connaître ce qui
le pilote.

## Théorie des types cubique {#cubical-type-theory}

### `cubical` {#cubical}

Résout les égalités par raisonnement cubique : `transport`, `hcomp` et
lois de cohérence en théorie des types cubique. Requis pour les preuves mettant en jeu
des chemins `HottPath<T>(a, b)`.

Voir [verification/cubical-hott](/fr/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Théorie des catégories {#category-theory}

### `category_simp` {#categorysimp}

Simplifie les diagrammes commutatifs et les identités catégoriques. Connaît
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, les lois des foncteurs, les lois des monades et
les lois d’adjonction.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Déclarée dans `core.math.tactics` sous la forme `tactic category_law<C: Category>()`
(sans paramètre de valeur). Répartit automatiquement selon le but catégorique —
en appliquant les lois d’identité, d’associativité et de foncteur/monade sans
prendre d’argument de nom de loi.

### `descent_check` {#descentcheck}

Vérifie qu’une construction au-dessus d’une catégorie de recouvrements est cohérente — utilisé
dans les contextes de vérification en théorie des faisceaux et des schémas.

## Combinateurs {#combinators}

### `;`  (séquencement) {#sequencing}

Exécute les tactiques dans l’ordre. Idiome courant :

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Si `t` échoue (laisse les buts inchangés ou produit une erreur), exécute `t2` à la place.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Raccourci pour `try { t } else { trivial }` — n’échoue jamais, même si `t`
n’a rien fait.

### `repeat { t }` et `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` applique `t` jusqu’à ce qu’elle cesse de progresser
(`TacticExpr::Repeat(Heap<TacticExpr>)`). La forme bornée `repeat(n) { t }`
est réservée dans `grammar/verum.ebnf` et n’est pas encore acceptée par
`verum_fast_parser` ni par l’évaluateur de tactiques.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Essaie chaque `t_i` dans l’ordre ; la première qui réussit l’emporte. Si toutes
échouent, `first` échoue.

```text
proof by first {
    omega ;         // peu coûteux, fonctionne souvent
    ring ;
    smt             // dernier recours lourd
}
```

### `all_goals { t }` {#allgoals-t}

Applique `t` à chaque sous-but généré par la tactique précédente :

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

La forme non indexée implémentée applique `t` au but actif. La sélection
indexée sur une pile explicite de buts n’est pas prise en charge par cette surface
de tactiques ; ne comptez pas sur `focus(i)` pour sélectionner une branche. Utilisez des corps
de cas explicites vérifiés lorsque les branches nécessitent des preuves différentes.

## Tactiques définies par l’utilisateur {#user-defined-tactics}

:::caution{title="Le corps d’un tactic est analysé syntaxiquement mais non vérifié"}

La résolution de noms et la vérification de types n’entrent pas dans le corps d’un
`tactic`. Les mêmes deux lignes sont refusées dans `fn` et acceptées
dans `tactic` :

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepté, rc=0
    let best: Int = "not an int";                 // accepté, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Seuls les défauts syntaxiques sont interceptés — l’analyseur syntaxique entre bien dans le corps. Ainsi, un
`verum check` sans erreur sur un fichier contenant une tactique ne dit rien sur
ce à quoi le corps de la tactique fait référence ni sur la cohérence de ses types. Lisez les
corps sur cette page comme des illustrations de forme, et n’attendez aucune aide
du compilateur lors de l’écriture des vôtres.

:::

`tactic name<generics>(params) { body }` déclare une tactique qui
compose des tactiques intégrées et définies par l’utilisateur. Les tactiques sont polymorphes,
typées et structurées — elles peuvent accepter des paramètres typés avec des valeurs par défaut,
des variables de type ouvertes, et construire leur recherche de preuve avec `let`, `match`,
`if` et `fail` en plus des combinateurs usuels.

### Forme minimale {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Tactiques génériques {#generic-tactics}

Les tactiques peuvent être paramétrées par des types — essentiel pour écrire une fois et
appliquer à tous les modèles d’une théorie :

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Les arguments de type sont passés entre chevrons aux sites d’appel :
`category_law<C>()`, `functor_law<F.Source>()`.

### Paramètres typés {#typed-parameters}

Les paramètres acceptent aussi bien les formes classiques de *sortes* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) que n’importe quel type concret. Une
valeur par défaut optionnelle est fournie avec `= expr` :

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle n’est pas une méta-fonction enregistrée"}

`@llm_oracle` n’est pas enregistré dans `verum_ast::meta_fn::REGISTRY`. En
position d’expression ordinaire, appeler un `@name(...)` inconnu est refusé
avec `error<E0410>: unknown meta-function`. À l’intérieur du corps d’un
`tactic` (tel que `core/math/tactics.vr`, qui utilise `TacticProp`), le corps
est analysé syntaxiquement sans vérification de types. Lisez le bloc ci-dessus
comme la forme attendue d’une tactique oracle ; le tableau des sortes de
paramètres ci-dessous n’est pas affecté.
:::

| Sorte de paramètre | Signification                                                 |
|--------------------|---------------------------------------------------------------|
| `Expr`             | N’importe quelle expression — liée telle quelle, substituée dans le corps |
| `Type`             | Une expression de type                                        |
| `Tactic`           | Une tactique d’ordre supérieur (une tactique qui prend des tactiques) |
| `Hypothesis`       | Un identifiant simple désignant une hypothèse dans la portée  |
| `Int`              | Un littéral entier                                            |
| `Prop`             | Une proposition de première classe                            |
| *tout type*        | Paramètre typé arbitraire — `Float`, `List<T>`, `Maybe<U>`, … |

### Corps de tactiques structurés {#structured-tactic-bodies}

Les corps de tactiques ne sont pas uniquement des séquences de combinateurs — ils peuvent propager
un état local et effectuer des branchements sur des valeurs :

- `let name: T = expr;` — liaison locale, analogue au `let x ← …` monadique de
  Lean. La valeur liée reste disponible pour le reste de la séquence
  de tactiques.
- `match scrutinee { P => tactic, … }` — branchement guidé par motifs ;
  chaque branche est une expression de tactique complète.
- `if cond { t1 } else { t2 }` — exécution conditionnelle de tactique.
- `fail("reason")` — interrompt cette branche de preuve avec un diagnostic ; remonte
  aux combinateurs `try`/`first` englobants pour récupération.

### Grammaire {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Aide-mémoire : quelle tactique choisir {#cheat-sheet-when-to-reach-for-which}

| Nature du but                               | Premier essai   | Solution de repli  |
|---------------------------------------------|-----------------|--------------------|
| Égalité triviale                            | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| Arithmétique entière linéaire               | `omega`         | `smt`              |
| Identité polynomiale                        | `ring`          | `field`, `smt`     |
| Induction sur les entiers signés            | `induction`     | `auto` sur chaque obligation générée |
| Disjonction de cas ponctuelle               | `cases`         | `blast`            |
| Réécriture par un lemme connu               | `rewrite`       | `simp_with([...])` |
| Déplier une définition nommée               | `unfold`        | `simp`             |
| Inconnu — théorie SMT générale              | `smt`           | `auto`             |
| Chemin cubique / HoTT                       | `cubical`       | —                  |
| Loi de catégorie / foncteur / monade        | `category_simp` | `category_law`     |
| « J’ai un témoin »                          | `exact`         | `apply`            |
| « Éliminer universels et implications »     | `intros`        | `auto`             |
| Je ne sais pas — laisser le moteur essayer  | `auto`          | `smt`, `blast`     |

## Voir aussi {#see-also}

- **[DSL de preuve](/fr/docs/language/proof-dsl)** — déclarations de théorèmes/lemmes/axiomes,
  `calc`, preuves structurées.
- **[verification/smt-routing](/fr/docs/verification/smt-routing)** — comment
  `smt` choisit entre un adaptateur unique et un portefeuille.
- **[verification/cubical-hott](/fr/docs/verification/cubical-hott)** —
  la tactique `cubical` en détail.
- **[cookbook/calc-proofs](/fr/docs/cookbook/calc-proofs)** — exemples de chaînes
  `calc`.

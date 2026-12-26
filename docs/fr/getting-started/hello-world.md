---
sidebar_position: 4
title: "Hello, World"
description: "Votre premier programme Verum — le print canonique, un type de raffinement et le solveur SMT en action."
locale: "fr"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/fr/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

Cet exercice dure cinq minutes. À la fin, vous aurez :

- Créé un projet.
- Exécuté un programme Verum.
- Vu les types de raffinement et le solveur SMT en action.
- Compris la structure d’un fichier Verum typique.

**Prérequis :** [Installation](/fr/docs/getting-started/installation) —
`verum --version` doit fonctionner.

## Créer un projet {#create-a-project}

`verum new` demande quel profil de langage utiliser — Verum en propose trois
(`application`, `systems`, `research`) qui sélectionnent différents réglages
par défaut de vérification et de sûreté. Passez `--profile` pour répondre
d’emblée :

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

L’échafaudage génère :

- **`verum.toml`** — le manifeste du paquet (également accepté sous le nom
  `Verum.toml`). Nom du cog, version, dépendances, valeurs par défaut de
  vérification, profils de compilation, paramètres d’exécution.
- **`src/main.vr`** — le point d’entrée (pour les binaires) ou
  `src/lib.vr` (pour les bibliothèques).
- **`tests/`**, **`benches/`**, **`examples/`** — sous-arborescences standard
  que le système de compilation prend en charge automatiquement.

Choisissez le profil adapté au projet :

| Profil         | Valeurs par défaut                                    |
|----------------|-------------------------------------------------------|
| `application`  | aucun bloc `unsafe`, types de raffinement + vérifications à l’exécution, sûr par défaut (recommandé) |
| `systems`      | blocs `unsafe` et `&unsafe T` autorisés, contrôle manuel de la mémoire, FFI activée |
| `research`     | types dépendants + preuves formelles + vérification SMT |

Consultez [Structure d’un projet](/fr/docs/getting-started/project-structure)
pour le schéma complet du manifeste.

## Le programme par défaut {#the-default-program}

`src/main.vr` (tel que généré par le profil `application`) :

```verum
// hello — application Verum
// Profil : application (sûr par défaut, aucun @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Types sémantiques : List (et non Vec), Text (et non String), Maybe (et non Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Deux points méritent d’être soulignés :

1. **`print` est une fonction**, pas une macro. Pas de `!`, pas de `println!`.
   La sortie standard fait partie d’un petit ensemble d’opérations intégrées
   qui ne nécessitent pas de contexte explicite — consultez
   [reference/builtins](/fr/docs/reference/builtins) pour la liste complète.
2. **Les dépendances de contexte sont explicites.** Lorsque votre fonction a
   besoin d’une base de données, d’un journaliseur, d’une horloge ou de quoi
   que ce soit d’autre au-delà des primitives intégrées, vous le déclarez :
   `fn handle(...) using [Database, Logger, Clock]`. Pas de variables
   globales, pas de `@Autowired`. Le chapitre sur le
   [système de contextes](/fr/docs/language/context-system) couvre
   l’ensemble des règles de propagation.

## Compiler et exécuter {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (raccourci pour `--tier interpret`) compile vers le bytecode VBC
(Verum Bytecode) et l’exécute immédiatement sans éditer les liens d’un
exécutable natif. Bien que `verum new` indique `verum build` et `verum run`
comme étapes suivantes, commencer par `--interp` évite la compilation LLVM AOT
initiale lorsque vous souhaitez simplement un retour rapide. La CLI affiche
également une durée d’exécution, qui dépend de votre machine et de votre
programme.

Sans mode explicite, l’exécution du projet suit `[codegen].tier` dans le
manifeste ; sa valeur par défaut est `"aot"`. Utilisez `verum run --aot`
pour compiler et exécuter un binaire natif, ou compilez-en un pour une
exécution ultérieure :

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Le profil release active l’optimisation et désactive les assertions de
débogage par défaut. Pour supprimer les symboles de l’exécutable, demandez
explicitement le dénudage :

```bash
verum build --release --strip
```

La taille du binaire et le temps d’exécution dépendent de votre programme, de
la cible et de la configuration de compilation. Mesurez les charges de travail
que vous prévoyez de déployer.

## Jouer avec une chaîne de formatage {#play-with-a-format-string}

Les chaînes de formatage utilisent `f"..."` :

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Sortie :

```
Hello, Verum v1!
```

L’interpolation dans `f"..."` exécute la vérification de types sur chaque
expression ; `{name}` et `{version}` sont tous deux inférés et convertis
à l’aide de leurs implémentations de `Display`. Consultez
[language/tagged-literals](/fr/docs/language/tagged-literals) pour la
grammaire complète des littéraux formatés, y compris les spécificateurs de
format de style `{value:04}`.

## Ajouter un type de raffinement {#adding-a-refinement-type}

Les types de raffinement attachent un prédicat à un type. Chaque valeur doit
le satisfaire — vérifié à la compilation.

Mettez à jour `src/main.vr` :

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` est un `Text` contraint par un prédicat de raffinement, et `name`
est borné à `self.len() <= 50`. Borner le paramètre d’entrée est ce qui rend
le contrat de retour prouvable : avec un `Text` arbitraire non borné,
`"Hello, " + name + "!"` pourrait dépasser 100 octets et aucun solveur ne
pourrait prouver `Greeting`. Avec `name.len() <= 50`, chaque valeur retournée
a une longueur comprise entre 8 et 58, donc
`!self.is_empty() && self.len() < 100` est toujours vérifié.

Lorsqu’un raffinement relève du fragment décidable du solveur, le backend SMT
décharge l’obligation statiquement et **aucune vérification à l’exécution
n’est émise**. Sous le profil `application`, toute vérification que le
solveur ne peut pas décharger statiquement se replie sur une assertion à
l’exécution.

## Voir le compilateur rejeter un raffinement impossible {#seeing-the-compiler-reject-an-impossible-refinement}

Utilisez `verum verify` pour décharger les obligations de raffinement via le
backend SMT. Essayez un raffinement que le compilateur peut clairement
réfuter :

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ERREUR DE COMPILATION : 0 ne satisfait pas {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` dans le profil `application` se replie sur des vérifications à
l’exécution pour les raffinements que l’analyse statique ne peut pas traiter.
Le point d’entrée distinct `verum verify` exécute le pipeline SMT dédié —
acheminé via `verum_smt::SmtBackendSwitcher`, qui choisit un adaptateur ou un
portefeuille selon la combinaison de théories du prédicat. Les raffinements
que le solveur prouve sont effacés à l’exécution ; ceux qu’il ne peut pas
décharger basculent vers des assertions à l’exécution sous `application`.

Pour les raffinements portant sur des entrées non bornées (par ex. borner
supérieurement la longueur d’une f-string formée à partir d’un paramètre
`Text` arbitraire), la capacité SMT dépend du fait que le prédicat entre dans
le fragment décidable du solveur choisi. Consultez
[verification/gradual-verification](/fr/docs/verification/gradual-verification)
pour la matrice de décision complète.

## Ajouter un test {#adding-a-test}

`verum new` a déjà généré `tests/main_test.vr` avec deux tests de départ
(`test_example`, `test_semantic_types`) — ils s’exécutent en même temps que
ceux que vous ajoutez maintenant, ne soyez donc pas surpris de voir quatre
tests au lieu de deux. Créez `tests/greet_test.vr`. Un fichier de test n’a
pas besoin de `mount` pour le cog auquel il appartient ; `greet` est dans la
portée parce que le test fait partie du même cog :

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Exécutez les tests :

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` compile et exécute chaque test comme un binaire natif — le
`tier=aot` dans l’en-tête — de sorte que la première exécution paie le coût
d’une compilation AOT par test. Les durées sont omises ici car elles sont
dominées par cette compilation et par votre machine.

:::note{title="Pourquoi `let result: Text` dans le second test"}

`greet` retourne `Greeting`, un raffinement de `Text`. Appeler `.contains`
sur cette valeur passe par le dispatch de méthode AOT, qui perd actuellement
le type de base et interrompt l’exécution — `verum test` s’exécute à
`tier=aot` par défaut, le test échouerait donc à ce niveau tout en réussissant
sous l’interpréteur. Lier via le type de base permet d’éviter cela. `.len()`
et `.is_empty()` sur la même valeur ne sont pas affectés, c’est pourquoi le
premier test n’a pas besoin d’annotation.

:::

`@test` marque une fonction comme test. Les tests s’exécutent en parallèle
par défaut ; consultez [tooling/cli](/fr/docs/tooling/cli) pour le filtrage et
les options de test.

## Ce que vous venez de faire {#what-you-just-did}

Vous avez :

- Créé un projet avec `verum new`.
- Appelé la primitive intégrée du compilateur `print` (qui ne nécessite aucune
  clause `using [...]`) et vu comment les dépendances d’exécution telles que
  `FileSystem`, `Logger` ou un contexte `IO` personnalisé sont déclarées
  explicitement avec `using [...]` lorsqu’une fonction en a besoin.
- Écrit une fonction vérifiée par type de raffinement avec une entrée bornée
  afin que son invariant de retour soit prouvable.
- Vu `verum verify` rejeter un raffinement insatisfiable avec une erreur à la
  compilation.
- Écrit et exécuté des tests.

C’est toute la physionomie de Verum au quotidien. Chaque programme :

1. Garde les primitives intégrées comme `print` concises tout en déclarant
   explicitement les dépendances externes d’exécution avec des contextes
   `using [...]` (distincts des propriétés computationnelles inférées à la
   compilation telles que `IO` ou `Pure`).
2. Attache des invariants aux types (raffinements) et aux fonctions
   (`requires` / `ensures`).
3. Laisse le compilateur vérifier ce que l’analyseur statique peut prouver ;
   le solveur SMT décharge le reste.
4. Ne se replie sur des assertions à l’exécution que là où les preuves ne
   sont pas encore écrites.

## Et ensuite {#next}

- **[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)** —
  correspondance syntaxique côte à côte depuis Rust, TypeScript, Go et C++,
  ainsi que les cinq changements de paradigme fondamentaux.
- **[Tour du langage](/fr/docs/getting-started/tour)** — le reste du langage
  en dix minutes.
- **[Structure d’un projet](/fr/docs/getting-started/project-structure)** —
  `verum.toml`, modules, paquets cog, organisation de l’espace de travail.
- **[Tutoriel : outil CLI typé](/fr/docs/tutorials/cli-tool)** — construire un
  petit programme réel de zéro (30 min).
- **[Principes d’ingénierie](/fr/docs/foundations/principles)** — les dix
  principes d’ingénierie qui façonnent chaque décision de Verum.

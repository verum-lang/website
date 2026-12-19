---
sidebar_position: 2
title: "Bonjour, le monde"
description: "Votre premier programme Verum — l'affichage canonique, un type de raffinement et SMT en action."
locale: "fr"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/fr/docs/getting-started/hello-world"
---

# Bonjour, le monde {#hello-world}

Voici un exercice de cinq minutes. À la fin, vous aurez :

- Créé un projet.
- Exécuté un programme Verum.
- Vu les types de raffinement et le solveur SMT en action.
- Compris la structure d'un fichier Verum typique.

**Prérequis :** [Installation](/fr/docs/getting-started/installation) — `verum --version` doit fonctionner.

## Créer un projet {#create-a-project}

`verum new` demande quel profil de langage utiliser — Verum en propose trois (`application`, `systems`, `research`) qui sélectionnent différents paramètres par défaut de vérification et de sûreté. Passez `--profile` pour répondre directement :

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

Le squelette généré vous fournit :

- **`verum.toml`** — le manifeste du paquet (également accepté sous le nom `Verum.toml`). Nom du cog, version, dépendances, valeurs par défaut de vérification, profils de compilation, paramètres d'exécution.
- **`src/main.vr`** — le point d'entrée (pour les binaires) ou `src/lib.vr` (pour les bibliothèques).
- **`tests/`**, **`benches/`**, **`examples/`** — sous-arborescences standard automatiquement prises en charge par le système de compilation.

Choisissez le profil adapté au projet :

| Profil | Valeurs par défaut |
|----------------|-------------------------------------------------------|
| `application` | pas de `@unsafe`, types de raffinement + vérifications à l'exécution, sûr par défaut (recommandé) |
| `systems` | `@unsafe` autorisé, contrôle manuel de la mémoire, FFI activé |
| `research` | types dépendants + preuves formelles + vérification SMT |

Consultez [Structure d'un projet](/fr/docs/getting-started/project-structure) pour le schéma complet du manifeste.

## Le programme par défaut {#the-default-program}

`src/main.vr` (tel que généré par le profil `application`) :

```verum
// hello — application Verum
// Profil : application (sûr par défaut, sans @unsafe)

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

Deux éléments méritent d'être relevés :

1. **`print` est une fonction**, pas une macro. Pas de `!`, pas de `println!`. La sortie standard fait partie d'un petit ensemble d'opérations intégrées qui ne nécessitent pas de contexte explicite — consultez [reference/builtins](/fr/docs/reference/builtins) pour la liste complète.
2. **Les dépendances de contexte sont explicites.** Lorsque votre fonction a besoin d'une base de données, d'un journaliseur, d'une horloge ou de toute autre ressource au-delà des primitives intégrées, vous le déclarez : `fn handle(...) using [Database, Logger, Clock]`. Pas de variables globales, pas de `@Autowired`. Le chapitre sur le [système de contextes](/fr/docs/language/context-system) couvre l'ensemble des règles de propagation.

## Compiler et exécuter {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` compile en bytecode VBC (Verum Bytecode) et l'exécute sans lier d'exécutable natif. La CLI rapporte également le temps d'exécution, qui dépend de votre machine et de votre programme.

Sans mode explicite, l'exécution du projet suit `[codegen].tier` dans le manifeste ; sa valeur par défaut est `"aot"`. Utilisez `verum run --aot` pour compiler et exécuter un binaire natif, ou compilez-en un pour une exécution ultérieure :

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

Le profil release active les optimisations et désactive les assertions de débogage par défaut. Pour supprimer les symboles de l'exécutable, demandez explicitement le stripping :

```bash
verum build --release --strip
```

La taille du binaire et le temps d'exécution dépendent de votre programme, de la cible et de la configuration de compilation. Mesurez les charges de travail que vous prévoyez de déployer.

## Jouer avec une chaîne formatée {#play-with-a-format-string}

Les chaînes formatées utilisent `f"..."` :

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

L'interpolation à l'intérieur de `f"..."` effectue le typage de chaque expression ; `{name}` et `{version}` sont tous deux inférés et convertis via leurs implémentations de `Display`. Consultez [language/tagged-literals](/fr/docs/language/tagged-literals) pour la grammaire complète des littéraux formatés, y compris les spécifications de format de style `{value:04}`.

## Ajouter un type de raffinement {#adding-a-refinement-type}

Les types de raffinement attachent un prédicat à un type. Chaque valeur doit le satisfaire — ce qui est vérifié à la compilation.

Mettez à jour `src/main.vr` :

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` est un `Text` contraint par un prédicat de raffinement. `greet` doit retourner un `Greeting` — le compilateur doit prouver que chaque chemin de retour satisfait `!self.is_empty() && self.len() < 100`.

Dans ce cas — un littéral `"Hello, "` concaténé avec un nom court — le solveur SMT décharge l'obligation de manière triviale, et **aucune vérification à l'exécution n'est émise**.

## Voir le compilateur rejeter un raffinement impossible {#seeing-the-compiler-reject-an-impossible-refinement}

Utilisez `verum verify` pour décharger les obligations de raffinement via le moteur SMT. Essayez un raffinement que le compilateur peut clairement réfuter :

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

Dans le profil `application`, `verum build` se rabat sur des vérifications à l'exécution pour les raffinements que l'analyse statique ne peut pas traiter. Le point d'entrée distinct `verum verify` lance le pipeline SMT dédié — acheminé via `verum_smt.BackendSwitcher`, qui sélectionne un adaptateur ou un portefeuille selon la combinaison de théories du prédicat. Les raffinements prouvés par le solveur sont effacés à l'exécution ; ceux qu'il ne peut pas décharger deviennent des assertions à l'exécution sous `application`.

Pour les raffinements portant sur des entrées non bornées (par exemple, borner supérieurement la longueur d'une chaîne `f"..."` construite à partir d'un paramètre `Text` arbitraire), la capacité du solveur SMT dépend de l'appartenance du prédicat au fragment décidable du solveur choisi. Consultez [verification/gradual-verification](/fr/docs/verification/gradual-verification) pour la matrice de décision complète.

## Ajouter un test {#adding-a-test}

`verum new` a déjà généré `tests/main_test.vr` avec deux tests de démarrage (`test_example`, `test_semantic_types`) — ceux-ci s'exécutent en même temps que ceux que vous ajoutez maintenant, ne soyez donc pas surpris de voir quatre tests au lieu de deux. Créez `tests/greet_test.vr`. Un fichier de test n'a pas besoin de `mount` pour le cog auquel il appartient ; `greet` est dans la portée parce que le test fait partie du même cog :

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

`verum test` compile et exécute chaque test comme un binaire natif — d'où le `tier=aot` dans l'en-tête — de sorte que la première exécution paie une compilation AOT par test. Les durées sont omises ici car elles sont dominées par cette compilation et par votre machine.

:::note{title="Pourquoi `let result: Text` dans le second test"}

`greet` retourne `Greeting`, un raffinement de `Text`. L'appel à `.contains` sur cette valeur passe par la résolution de méthode AOT, qui perd actuellement le type de base et interrompt l'exécution — `verum test` s'exécute à `tier=aot` par défaut, de sorte que le test y échouerait tout en réussissant sous l'interpréteur. Lier via le type de base évite ce problème. `.len()` et `.is_empty()` sur la même valeur ne sont pas affectés, c'est pourquoi le premier test n'a besoin d'aucune annotation.

:::

`@test` marque une fonction comme test. Les tests s'exécutent en parallèle par défaut ; consultez [tooling/cli](/fr/docs/tooling/cli) pour le filtrage des tests et les options.

## Ce que vous venez de faire {#what-you-just-did}

Vous avez :

- Créé un projet avec `verum new`.
- Appelé une fonction avec un contexte `IO` explicite.
- Écrit une fonction vérifiée par un type de raffinement.
- Vu le solveur SMT trouver un contre-exemple.
- Écrit et exécuté des tests.

C'est toute la dynamique du travail quotidien en Verum. Chaque programme :

1. Déclare les contextes dont il a besoin dans les signatures de fonctions.
2. Attache des invariants aux types (types de raffinement) et aux fonctions (`requires` / `ensures`).
3. Laisse le compilateur vérifier ce que l'analyseur statique peut prouver ; SMT décharge le reste.
4. Ne se rabat sur des assertions à l'exécution que là où les preuves ne sont pas encore écrites.

## Suite {#next}

- **[Tour du langage](/fr/docs/getting-started/tour)** — le reste du langage en dix minutes.
- **[Structure d'un projet](/fr/docs/getting-started/project-structure)** — `verum.toml`, modules, paquets cog, organisation d'espace de travail.
- **[Tutoriel d'outil CLI typé](/fr/docs/tutorials/cli-tool)** — construire un petit programme réel à partir de zéro (30 min).
- **[Philosophie](/fr/docs/foundations/principles)** — les six principes de conception qui façonnent chaque décision de Verum.
